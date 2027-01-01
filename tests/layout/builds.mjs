// Do two builds lay out every document of a directory the same, also after edits?
//   PLAYWRIGHT=/dir/with/node_modules node tests/layout/builds.mjs /path/old /path/new ~/.cache/layout-wpt css/css-grid css/CSS2 [--edits 6] [--jobs 12] [--shard 0/4]
// Loads each .html, .htm, .xht and .svg file below the directories in both builds and compares all rectangles and sizes that
// scripts can read, then again after each of a few seeded edits. Nothing may differ. No reference browser is needed.
import fs from 'node:fs';
import path from 'node:path';
import { boxes, differs, edit } from '../../bench/sites/boxes.mjs';
import { args, playwright } from '../../bench/sites/lib.mjs';

const o = args(), [before, after, root, ...dirs] = o._, edits = +(o.edits ?? 6), [part, parts] = (o.shard ?? '0/1').split('/').map(Number);
const types = { '.html': 'text/html', '.htm': 'text/html', '.xht': 'application/xhtml+xml', '.xhtml': 'application/xhtml+xml', '.svg': 'image/svg+xml', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.ttf': 'font/ttf', '.woff': 'font/woff', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.gif': 'image/gif' };
const files = dirs.flatMap(d => fs.readdirSync(path.join(root, d), { recursive: true }).map(f => path.join(d, f)))
  .filter(f => /\.(html?|xht|svg)$/.test(f) && !/crash|support\//.test(f)).sort().filter((_, i) => i % parts === part);
const { chromium } = playwright(), count = { same: 0, differ: 0, failed: 0, unstable: 0, layouts: 0 };

const open = bin => chromium.launch({ executablePath: path.resolve(bin) });
async function page(browser) {
  const p = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await p.route('**', r => {
    let f;
    try { f = path.join(root, decodeURIComponent(new URL(r.request().url()).pathname)); } catch { return r.abort(); }
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ contentType: types[path.extname(f)] ?? 'application/octet-stream', body: fs.readFileSync(f) });
  });
  p.on('dialog', d => d.dismiss().catch(() => {}));
  return p;
}
async function trace(p, f) {
  const out = [];
  await p.goto('http://wpt.test/' + f.split(path.sep).map(encodeURIComponent).join('/'), { waitUntil: 'load', timeout: 8000 });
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

await Promise.all(Array.from({ length: +(o.jobs ?? 8) }, async () => {
  let all = [await open(before), await open(after)], ps = await Promise.all(all.map(page));
  for (let f; (f = files.shift());) {
    const r = await Promise.allSettled(ps.map(p => trace(p, f)));
    if (r.some(x => x.status === 'rejected')) {
      // Both failing in the same way is no difference: navigations, endless tests.
      const [a, b] = r.map(x => x.status);
      if (a !== b) { count.differ++; console.log(f, 'before', r[0].reason?.message.split('\n')[0] ?? 'fine', '| after', r[1].reason?.message.split('\n')[0] ?? 'fine'); } else count.failed++;
      await Promise.all(all.map(b => b.close().catch(() => {})));
      all = [await open(before), await open(after)]; ps = await Promise.all(all.map(page));
      continue;
    }
    let d = differs(r[0].value, r[1].value);
    if (d) {
      // Fonts and frames come when they come. A real difference is there again, on new pages.
      const again = await Promise.allSettled(ps.map(p => trace(p, f)));
      if (again.every(x => x.status === 'fulfilled') && !differs(again[0].value, again[1].value)) { count.unstable++; continue; }
    }
    count.layouts += r[0].value.length;
    if (d) { count.differ++; console.log(f, d); } else count.same++;
  }
  await Promise.all(all.map(b => b.close().catch(() => {})));
}));
console.log(JSON.stringify(count));
process.exitCode = count.differ ? 1 : 0;
