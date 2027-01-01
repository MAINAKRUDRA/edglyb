// Do two builds lay out every document of a directory the same, also after edits?
//   PLAYWRIGHT=/dir/with/node_modules node tests/layout/builds.mjs /path/old /path/new ~/.cache/layout-wpt css/css-grid css/CSS2 [--edits 6] [--jobs 12] [--shard 0/4]
// Loads each .html, .htm, .xht and .svg file below the directories in both builds and compares all rectangles and sizes that
// scripts can read, then again after each of a few seeded edits. Nothing may differ. No reference browser is needed.
import fs from 'node:fs';
import path from 'node:path';
import { boxes, differs, edit } from '../../bench/sites/boxes.mjs';
import { args, count as integer, playwright } from '../../bench/sites/lib.mjs';

const o = args(), [before, after, root, ...dirs] = o._;
if (!dirs.length) throw Error('Expected BEFORE AFTER ROOT DIR [...]');
const edits = integer(o.edits ?? 6, 'edits', 0), jobs = integer(o.jobs ?? 8, 'jobs');
const shard = o.shard ?? '0/1', [part, parts] = shard.split('/').map(Number);
if (!/^\d+\/\d+$/.test(shard) || !Number.isSafeInteger(parts) || part >= parts) throw Error('Expected --shard i/n with 0 <= i < n');
const types = { '.html': 'text/html', '.htm': 'text/html', '.xht': 'application/xhtml+xml', '.xhtml': 'application/xhtml+xml', '.svg': 'image/svg+xml', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.ttf': 'font/ttf', '.woff': 'font/woff', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.gif': 'image/gif' };
const files = dirs.flatMap(d => {
  const relative = path.relative(root, path.resolve(root, d));
  if (relative.split(path.sep)[0] === '..' || path.isAbsolute(relative)) throw Error('Directory outside root: ' + d);
  return fs.readdirSync(path.join(root, relative), { recursive: true }).map(f => path.join(relative, f));
}).filter(f => /\.(html?|xht|svg)$/.test(f) && !/crash|support\//.test(f) && fs.statSync(path.join(root, f)).isFile())
  .sort().filter((_, i) => i % parts === part);
if (!files.length) throw Error('No layout documents selected');
const { chromium } = playwright(), count = { same: 0, differ: 0, failed: 0, unstable: 0, layouts: 0 };

const open = bin => chromium.launch({ executablePath: path.resolve(bin) });
async function page(browser) {
  const p = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await p.route('**', r => {
    let f;
    const url = new URL(r.request().url());
    if (url.origin !== 'http://wpt.test') return r.abort();
    try { f = path.join(root, decodeURIComponent(url.pathname)); } catch { return r.abort(); }
    if (path.relative(root, f).split(path.sep)[0] === '..') return r.abort();
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: '' });
    return r.fulfill({ contentType: types[path.extname(f)] ?? 'application/octet-stream', body: fs.readFileSync(f) });
  });
  p.on('dialog', d => d.dismiss().catch(() => {}));
  return p;
}
async function trace(p, f) {
  const out = [];
  const response = await p.goto('http://wpt.test/' + f.split(path.sep).map(encodeURIComponent).join('/'), { waitUntil: 'load', timeout: 8000 });
  if (!response?.ok()) throw Error('Cannot load ' + f);
  // A test's own script may still be changing things: it has to come to rest in both.
  await p.evaluate(async () => {
    const frames = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    await frames(); document.body?.offsetHeight; await document.fonts.ready; await frames();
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
  async function fresh() {
    await close();
    browsers.push(await open(before));
    browsers.push(await open(after));
    return Promise.all(browsers.map(page));
  }
  try {
    let pages = await fresh();
    for (let f; (f = files.shift());) {
      const pair = () => Promise.allSettled(pages.map(p => trace(p, f)));
      const r = await pair();
      if (r.some(x => x.status === 'rejected')) {
        // Two failed traces are not evidence of identical geometry.
        if (r[0].status !== r[1].status) count.differ++;
        else count.failed++;
        console.error(f, 'before', r[0].reason?.message.split('\n')[0] ?? 'fine', '| after', r[1].reason?.message.split('\n')[0] ?? 'fine');
        if (files.length) pages = await fresh();
        continue;
      }
      const d = differs(r[0].value, r[1].value);
      if (d) {
        pages = await fresh();
        const again = await pair();
        if (again.every(x => x.status === 'fulfilled') && !differs(again[0].value, again[1].value)) { count.unstable++; continue; }
      }
      count.layouts += r[0].value.length;
      if (d) { count.differ++; console.log(f, d); } else count.same++;
    }
  } finally { await close(); }
}

const workers = await Promise.allSettled(Array.from({ length: Math.min(jobs, files.length) }, worker));
for (const result of workers) if (result.status === 'rejected') throw result.reason;
console.log(JSON.stringify(count));
process.exitCode = count.differ || count.failed ? 1 : 0;
