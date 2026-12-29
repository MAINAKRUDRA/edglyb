import { randomBytes, timingSafeEqual } from 'node:crypto';
import { isLoopbackHost } from './args.mjs';

export function createToken() {
  return randomBytes(24).toString('base64url');
}

export function tokensMatch(expected, actual) {
  if (typeof expected !== 'string' || typeof actual !== 'string') return false;
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(actual, 'utf8');
  if (a.length !== b.length || a.length === 0) return false;
  return timingSafeEqual(a, b);
}

export function extractHostname(hostHeader) {
  const raw = String(hostHeader || '').trim();
  if (!raw) return '';
  if (raw.startsWith('[')) {
    const close = raw.indexOf(']');
    return close === -1 ? '' : raw.slice(1, close).toLowerCase();
  }
  const colon = raw.lastIndexOf(':');
  return (colon === -1 ? raw : raw.slice(0, colon)).toLowerCase();
}

export function isAllowedHostHeader(hostHeader, boundHost) {
  const incoming = extractHostname(hostHeader);
  if (!incoming) return false;
  const cleanBound = String(boundHost || '').replace(/^\[|\]$/g, '').toLowerCase();
  if (incoming === cleanBound) return true;
  if (isLoopbackHost(cleanBound) && isLoopbackHost(incoming)) return true;
  return false;
}

export function isAllowedOrigin(originHeader, hostHeader, boundHost) {
  if (!originHeader) return true;
  try {
    const parsed = new URL(originHeader);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    return parsed.host.toLowerCase() === String(hostHeader || '').trim().toLowerCase()
      && isAllowedHostHeader(parsed.host, boundHost);
  } catch {
    return false;
  }
}

export function securityHeaders({ isApi = false, isHtml = false } = {}) {
  const headers = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY',
  };
  if (isHtml) {
    headers['Content-Security-Policy'] = [
      "default-src 'self'",
      "img-src 'self' data: blob:",
      "style-src 'self' 'unsafe-inline'",
      "script-src 'self'",
      "connect-src 'self'",
      "font-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
      "form-action 'self'",
    ].join('; ');
    headers['Cache-Control'] = 'no-store';
  } else if (isApi) {
    headers['Cache-Control'] = 'no-store';
  }
  return headers;
}

export function normalizeTargetUrl(raw, { allowFile = false } = {}) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return { ok: false, error: 'Enter a URL or switch to HTML mode.' };
  if (trimmed === 'about:blank') return { ok: true, url: 'about:blank' };

  const schemeMatch = trimmed.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):/);
  if (schemeMatch) {
    const scheme = schemeMatch[1].toLowerCase();
    if (scheme === 'http' || scheme === 'https') {
      try {
        const u = new URL(trimmed);
        return { ok: true, url: u.toString() };
      } catch {
        return { ok: false, error: `Invalid URL: ${trimmed}` };
      }
    }
    if (scheme === 'file') {
      if (!allowFile) {
        return { ok: false, error: 'file:// URLs are disabled. Restart with --allow-file to enable local files.' };
      }
      return { ok: true, url: trimmed };
    }
    // Check host:port like localhost:3000 before rejecting unknown scheme.
    if (/^(localhost|127\.\d+\.\d+\.\d+|\[::1\]):\d+(\/|$)/i.test(trimmed)) {
      try {
        return { ok: true, url: new URL(`http://${trimmed}`).toString() };
      } catch {
        return { ok: false, error: `Invalid URL: ${trimmed}` };
      }
    }
    return { ok: false, error: `Unsupported URL scheme "${scheme}:". Use http:// or https://.` };
  }

  // Match blood-browser CLI convention: default to http:// for localhost/loopback, https:// otherwise.
  const isLocal = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])([:/]|$)/i.test(trimmed);
  const candidate = `${isLocal ? 'http' : 'https'}://${trimmed}`;
  try {
    const u = new URL(candidate);
    if (!u.hostname) return { ok: false, error: `Invalid URL: ${trimmed}` };
    return { ok: true, url: u.toString() };
  } catch {
    return { ok: false, error: `Invalid URL: ${trimmed}` };
  }
}

export async function readJsonBody(req, maxBytes = 4 * 1024 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) {
      const err = new Error(`Request body exceeds ${maxBytes} bytes`);
      err.status = 413;
      throw err;
    }
    chunks.push(chunk);
  }
  if (total === 0) return {};
  const text = Buffer.concat(chunks).toString('utf8');
  try {
    const value = JSON.parse(text);
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      const err = new Error('JSON body must be an object');
      err.status = 400;
      throw err;
    }
    return value;
  } catch (e) {
    if (e.status) throw e;
    const err = new Error('Invalid JSON body');
    err.status = 400;
    throw err;
  }
}
