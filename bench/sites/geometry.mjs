// Is everything laid out where it was? Compares two builds box by box on recorded pages:
//   PLAYWRIGHT=/dir node bench/sites/geometry.mjs --rec DIR --before /path/blood-browser --after /path/blood-browser
//     [--only bbc,css] [--edits 40] [--jobs 4] [--live]
// Each page is first kept as the document its scripts had made in Chromium (still.html, beside the recording) and
// loaded without them, so both builds lay out the same tree. Scripting stays on: the engine keeps what it needs to
// continue a layout only for pages that could ask again. Then come edits at seeded places: classes, inline
// styles, attributes, text, nodes that come, go and move. After every one, all rectangles of all elements and lines
// of text, and all scroll and client sizes, have to be equal. --live compares the page with its scripts instead,
// beside the older build against itself, because such a page needn't come out the same twice.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { boxes, differs, edit } from './boxes.mjs';
import { args, playwright, seeded, sites, sleep, view } from './lib.mjs';

const o = args(), edits = +(o.edits ?? 40), { chromium } = playwright();
const ids = o.only ? o.only.split(',') : Object.keys(sites).filter(id => fs.existsSync(path.join(o.rec, id, 'meta.json')));

async function open(browser, id, still) {
  const dir = path.join(path.resolve(o.rec), id), { url } = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json')));
  const context = await browser.newContext(view);
  if (!still) await context.addInitScript(seeded);
  await context.routeFromHAR(path.join(dir, 'page.har'), { notFound: 'abort' });
  const page = await context.newPage(), file = path.join(dir, 'still.html');
  if (still) await context.route(u => u.href.split('#')[0] === url.split('#')[0], r => r.request().isNavigationRequest() && r.request().frame() === page.mainFrame()
    ? r.fulfill({ contentType: 'text/html; charset=utf-8', body: fs.readFileSync(file) }) : r.fallback());
  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  await sleep(still ? 300 : 2000);
  return page;
}

/// Requests can still be on their way through the recording.
async function shut(browser) {
  for (const c of browser.contexts()) await c.unrouteAll({ behavior: 'ignoreErrors' }).catch(() => {});
  await browser.close().catch(() => {});
}

async function keep(id) {
  const file = path.join(path.resolve(o.rec), id, 'still.html');
  if (fs.existsSync(file)) return;
  const browser = await chromium.launch(), page = await open(browser, id, false);
  const html = await page.evaluate(() => {
    for (const s of document.querySelectorAll('script')) s.remove();
    // What moves or loads by the clock would be somewhere else each time.
    for (const e of document.querySelectorAll('[loading]')) e.removeAttribute('loading');
    for (const e of document.querySelectorAll('*')) for (const a of e.getAttributeNames()) if (/^on/i.test(a)) e.removeAttribute(a);
    // What scripts put into sheets through the CSSOM isn't in the markup.
    for (const s of document.styleSheets) if (s.ownerNode?.localName === 'style') try { s.ownerNode.textContent = Array.from(s.cssRules, r => r.cssText).join('\n'); } catch {}
    document.head.append(Object.assign(document.createElement('style'), { textContent: '*, ::before, ::after { animation: none !important; transition: none !important }' }));
    return '<!doctype html>\n' + document.documentElement.getHTML({ serializableShadowRoots: true, shadowRoots: [] }).replace(/^/, '<html ' + Array.from(document.documentElement.attributes, a => `${a.name}="${a.value.replaceAll('&', '&amp;').replaceAll('"', '&quot;')}"`).join(' ') + '>');
  });
  fs.writeFileSync(file, html);
  await shut(browser);
}

async function trace(bin, id, still) {
  const browser = await chromium.launch({ executablePath: path.resolve(bin) });
  try {
    const page = await open(browser, id, still), out = [['load', JSON.parse(await page.evaluate(boxes))]];
    if (still) for (let i = 0; i < edits; i++) { const what = await page.evaluate(edit, i); out.push([`edit ${i}: ${what}`, JSON.parse(await page.evaluate(boxes))]); }
    return out;
  } finally { await shut(browser); }
}

let bad = 0;
const queue = [...ids];
await Promise.all(Array.from({ length: +(o.jobs ?? 4) }, async () => {
  for (let id; (id = queue.shift());) {
    try {
      if (o.live) {
        const [a, a2, b] = [await trace(o.before, id, false), await trace(o.before, id, false), await trace(o.after, id, false)];
        console.log(id.padEnd(10), a[0][1].length, 'boxes | before against itself:', differs(a, a2) ?? 'equal', '| after:', differs(a, b) ?? 'equal');
        continue;
      }
      await keep(id);
      const [a, b] = await Promise.all([trace(o.before, id, true), trace(o.after, id, true)]), d = differs(a, b);
      if (d) bad++;
      console.log(id.padEnd(10), a[0][1].length, 'boxes,', a.length, 'layouts,', createHash('sha256').update(JSON.stringify(a)).digest('hex').slice(0, 12), d ?? 'equal');
    } catch (e) { bad++; console.log(id.padEnd(10), 'failed:', e.message.split('\n')[0]); }
  }
}));
process.exitCode = bad ? 1 : 0;
