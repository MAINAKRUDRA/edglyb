// Do two builds lay out every document of a directory the same, also after edits?
//   PLAYWRIGHT=/dir/with/node_modules node tests/layout/builds.mjs /path/old /path/new ~/.cache/layout-wpt css/css-grid css/CSS2 [--edits 6] [--jobs 12] [--shard 0/4]
// Loads each .html, .htm, .xht and .svg file below the directories in both builds and compares all rectangles and sizes that
// scripts can read, then again after each of a few seeded edits. Nothing may differ. No reference browser is needed.
import fs from 'node:fs';
import path from 'node:path';
import { boxes, differs, edit } from '../../bench/sites/boxes.mjs';
import { args, count as integer, playwright } from '../../bench/sites/lib.mjs';

const o = args(['jobs', 'edits', 'shard'], true), [before, after, root, ...dirs] = o._;
if (!dirs.length) throw Error('Expected BEFORE AFTER ROOT DIR [...]');
const edits = integer(o.edits ?? 6, 'edits', 0), jobs = integer(o.jobs ?? 8, 'jobs');
const shard = o.shard ?? '0/1', [part, parts] = shard.split('/').map(Number);
if (!/^\d+\/\d+$/.test(shard) || !Number.isSafeInteger(parts) || part >= parts) throw Error('Expected --shard i/n with 0 <= i < n');
const types = { '.html': 'text/html', '.htm': 'text/html', '.xht': 'application/xhtml+xml', '.xhtml': 'application/xhtml+xml', '.svg': 'image/svg+xml', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.ttf': 'font/ttf', '.woff': 'font/woff', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.gif': 'image/gif' };
const checkout = fs.realpathSync(root);
function inside(file) {
  const relative = path.relative(checkout, file);
  return relative.split(path.sep)[0] !== '..' && !path.isAbsolute(relative);
}

const files = dirs.flatMap(d => {
  const relative = path.relative(root, path.resolve(root, d));
  if (relative.split(path.sep)[0] === '..' || path.isAbsolute(relative)) throw Error('Directory outside root: ' + d);
  return fs.readdirSync(path.join(root, relative), { recursive: true }).map(f => path.join(relative, f));
}).filter(f => /\.(html?|xht|svg)$/.test(f) && !/crash|support[\\/]/.test(f) && fs.statSync(path.join(root, f)).isFile())
  .sort().filter((_, i) => i % parts === part);
if (!files.length) throw Error('No layout documents selected');
const { chromium } = playwright(), count = { same: 0, differ: 0, failed: 0, unsupported: 0, unstable: 0, layouts: 0 };

const open = bin => chromium.launch({ executablePath: path.resolve(bin) });
// tools/serve/serve.py builds the product of these labels to depth two.
// HTTP(S) ports from tools/wptrunner/wptrunner/environment.py, including h2.
const labels = new Set(['www', 'www1', 'www2', 'xn--n8j6ds53lwwkrqhv28a', 'xn--lve-6lad']);
function fixtureOrigin(url) {
  if (url.origin === 'http://wpt.test') return true;
  const host = url.hostname.split('.');
  const domain = host.splice(-2).join('.');
  if (domain !== 'web-platform.test' && domain !== 'not-web-platform.test') return false;
  if (host.length > 2 || !host.every(label => labels.has(label))) return false;
  return url.protocol === 'http:' && ['', '8000', '8001', '8002', '8003'].includes(url.port) ||
    url.protocol === 'https:' && ['', '8443', '8444', '8445', '8446', '9000'].includes(url.port);
}

function documentURL(file) {
  return 'http://wpt.test/' + file.split(path.sep).map(encodeURIComponent).join('/');
}

async function comparePage(browser, file, state) {
  // Isolate requests by document, including popups and late loads.
  const p = await browser.newPage({ viewport: { width: 800, height: 600 }, serviceWorkers: 'block', offline: true });
  try {
    const context = p.context();
    await context.routeWebSocket('**', socket => {
      state.unsupported ??= socket.url();
      return socket.close();
    });
    await context.route('**', route => {
      const request = route.request(), raw = request.url();
      const unsupported = () => {
        state.unsupported ??= raw;
        return route.abort();
      };
      // Some builds report relative CSS image requests on the CDP pipe.
      let url;
      try {
        url = new URL(raw, documentURL(file));
        if (!URL.canParse(raw) && request.frame().url()) url = new URL(raw, request.frame().url());
      } catch { return unsupported(); }
      if (!fixtureOrigin(url)) return unsupported();
      let pathname;
      try { pathname = decodeURIComponent(url.pathname); } catch { return unsupported(); }
      const f = path.join(checkout, pathname);
      if (!inside(f)) return unsupported();
      try {
        if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: '' });
        if (!inside(fs.realpathSync(f))) return unsupported();
        if (!fs.statSync(f).isFile()) return route.fulfill({ status: 404, body: '' });
        return route.fulfill({ contentType: types[path.extname(f)] ?? 'application/octet-stream', body: fs.readFileSync(f) });
      } catch (error) {
        state.error ??= error;
        return route.abort();
      }
    });
    p.on('dialog', d => d.dismiss().catch(() => {}));
    return await trace(p, file, state);
  } finally { await p.close(); }
}

async function trace(p, f, state) {
  const out = [];
  const response = await p.goto(documentURL(f), { waitUntil: 'load', timeout: 8000 });
  if (!response?.ok()) throw Error('Cannot load ' + f);
  // A test's own script may still be changing things: it has to come to rest in both.
  const waiting = await p.evaluate(async () => {
    const frames = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    await frames(); document.body?.offsetHeight; await document.fonts.ready; await frames();
    return document.documentElement.classList.contains('reftest-wait');
  });
  // Some reftests deliberately mutate several frames after load.
  if (waiting) {
    try {
      await p.waitForFunction(() => !document.documentElement.classList.contains('reftest-wait'), null, { timeout: 2000 });
    } catch (e) {
      if (e.name !== 'TimeoutError') throw e;
      state.unsupported ??= 'reftest-wait did not clear';
      return [];
    }
  }
  await p.evaluate(() => {
    // Whatever moves by the clock is somewhere else in each of them.
    for (const a of document.getAnimations()) a.cancel();
    const still = document.createElementNS('http://www.w3.org/1999/xhtml', 'style');
    still.textContent = '*, ::before, ::after { animation: none !important; transition: none !important }';
    (document.head ?? document.documentElement).append(still);
  });
  out.push(['load', JSON.parse(await p.evaluate(boxes))]);
  if (!await p.evaluate(() => !!document.body?.querySelector('*'))) return out;
  for (let i = 0; i < edits; i++) { const what = await p.evaluate(edit, i); out.push([`edit ${i}: ${what}`, JSON.parse(await p.evaluate(boxes))]); }
  return out;
}

async function worker() {
  const browsers = [];
  async function close() {
    const results = await Promise.allSettled(browsers.splice(0).map(b => b.close()));
    for (const result of results) if (result.status === 'rejected') throw result.reason;
  }
  try {
    browsers.push(await open(before));
    browsers.push(await open(after));
    for (let f; (f = files.shift());) {
      for (let attempt = 0; attempt < 2; attempt++) {
        const state = {};
        const r = await Promise.allSettled(browsers.map(b => comparePage(b, f, state)));
        if (state.error) throw state.error;
        if (state.unsupported !== undefined) {
          count.unsupported++;
          console.error(f, 'unsupported:', state.unsupported);
          break;
        }
        if (r.some(x => x.status === 'rejected')) {
          if (browsers.some(b => !b.isConnected())) throw Error('Browser disconnected while comparing ' + f);
          if (r[0].status !== r[1].status) count.differ++;
          else count.failed++;
          console.error(f, 'before', r[0].reason?.message.split('\n')[0] ?? 'fine', '| after', r[1].reason?.message.split('\n')[0] ?? 'fine');
          break;
        }
        const d = differs(r[0].value, r[1].value);
        if (d && !attempt) continue;
        if (attempt && !d) { count.unstable++; break; }
        count.layouts += r[0].value.length;
        if (d) { count.differ++; console.log(f, d); } else count.same++;
        break;
      }
    }
  } finally { await close(); }
}

const workers = await Promise.allSettled(Array.from({ length: Math.min(jobs, files.length) }, worker));
for (const result of workers) if (result.status === 'rejected') throw result.reason;
console.log(JSON.stringify(count));
process.exitCode = count.differ || count.failed || count.unsupported ? 1 : 0;
