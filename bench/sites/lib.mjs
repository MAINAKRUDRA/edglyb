// What the recorder and the runner share. Recordings are other people's pages: they stay outside the repository.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

export const here = import.meta.dirname;
export const sites = JSON.parse(fs.readFileSync(path.join(here, 'sites.json')));

/// --name value, --name (true), and the rest.
export function args(argv = process.argv.slice(2)) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) { o._.push(argv[i]); continue; }
    const name = argv[i].slice(2), value = argv[i + 1];
    const v = value === undefined || value.startsWith('--') ? true : (i++, value);
    if (name in o) o[name] = [].concat(o[name], v); else o[name] = v;
  }
  return o;
}

/// Playwright isn't a dependency of the repository: PLAYWRIGHT names the directory it is installed in.
export function playwright() {
  const from = process.env.PLAYWRIGHT || process.cwd();
  return createRequire(path.resolve(from, 'package.json'))('playwright');
}

/// The headless shell lies beside the full browser that `executablePath` names.
export function shell(chromium) {
  const cache = chromium.executablePath().split(path.sep + 'chromium')[0];
  const found = fs.globSync(path.join(cache, 'chromium_headless_shell-*', '*', '{chrome-headless-shell,headless_shell}'));
  if (!found.length) throw Error('npx playwright install chromium-headless-shell');
  return found.sort().at(-1);
}

/// The same random numbers on every run, so that the addresses scripts make up are in the recording.
export function seeded() {
  let s = 0x2545f491;
  Math.random = function random() {
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

export const view = { viewport: { width: 1280, height: 720 }, serviceWorkers: 'block', locale: 'en-US', timezoneId: 'UTC' };

export const median = xs => {
  const s = xs.filter(x => x != null && !Number.isNaN(x)).sort((a, b) => a - b), n = s.length;
  return n ? (s[(n - 1) >> 1] + s[n >> 1]) / 2 : null;
};

export const sleep = ms => new Promise(r => setTimeout(r, ms));
