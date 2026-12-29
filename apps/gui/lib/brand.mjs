import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const WEB_PUBLIC = resolve(__dirname, '..', '..', 'web', 'public');

// Reuse existing brand assets and fonts from apps/web/public to avoid duplicating binaries in git.
const ASSET_MAP = new Map([
  ['/brand/logomark-red.svg', { rel: 'brand/context-dev-logomark-red.svg', type: 'image/svg+xml' }],
  ['/brand/logomark-white.svg', { rel: 'brand/context-dev-logomark-white.svg', type: 'image/svg+xml' }],
  ['/brand/logo-red-black.svg', { rel: 'brand/context-dev-logo-red-black.svg', type: 'image/svg+xml' }],
  ['/brand/logo-red-white.svg', { rel: 'brand/context-dev-logo-red-white.svg', type: 'image/svg+xml' }],
  ['/brand/app-icon.svg', { rel: 'brand/context-dev-app-icon.svg', type: 'image/svg+xml' }],
  ['/brand/mark-blood-dithered.svg', { rel: 'brand/context-dev-mark-blood-dithered.svg', type: 'image/svg+xml' }],
  ['/fonts/rethink-sans.woff2', { rel: 'fonts/rethink-sans.woff2', type: 'font/woff2' }],
  ['/fonts/ibm-plex-mono-400.woff2', { rel: 'fonts/ibm-plex-mono-400.woff2', type: 'font/woff2' }],
  ['/fonts/doto.woff2', { rel: 'fonts/doto.woff2', type: 'font/woff2' }],
]);

const FALLBACK_MARK_SVG = (color) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none">` +
  `<rect x="11" y="4" width="17" height="17" rx="3" fill="${color}"/>` +
  `<circle cx="11" cy="21" r="7" fill="${color}"/>` +
  `<circle cx="17.5" cy="14.5" r="4.5" fill="none" stroke="${color === '#FFFFFF' ? '#DC1F3A' : '#FFFFFF'}" stroke-width="2"/>` +
  `</svg>`;

const cache = new Map();

export function readBrandAsset(urlPath) {
  const spec = ASSET_MAP.get(urlPath);
  if (!spec) return null;

  if (cache.has(urlPath)) return cache.get(urlPath);

  const abs = join(WEB_PUBLIC, spec.rel);
  if (existsSync(abs)) {
    const entry = { body: readFileSync(abs), type: spec.type };
    cache.set(urlPath, entry);
    return entry;
  }

  if (urlPath === '/brand/logomark-red.svg' || urlPath === '/brand/app-icon.svg') {
    const entry = { body: Buffer.from(FALLBACK_MARK_SVG('#DC1F3A')), type: 'image/svg+xml' };
    cache.set(urlPath, entry);
    return entry;
  }
  if (urlPath === '/brand/logomark-white.svg') {
    const entry = { body: Buffer.from(FALLBACK_MARK_SVG('#FFFFFF')), type: 'image/svg+xml' };
    cache.set(urlPath, entry);
    return entry;
  }
  return null;
}

export function listBrandAssets() {
  return [...ASSET_MAP.keys()];
}
