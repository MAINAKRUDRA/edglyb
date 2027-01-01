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
import { args, playwright, seeded, sites, sleep, view } from './lib.mjs';

const o = args(), edits = +(o.edits ?? 40), { chromium } = playwright();
const ids = o.only ? o.only.split(',') : Object.keys(sites).filter(id => fs.existsSync(path.join(o.rec, id, 'meta.json')));

/// In the page: every box a script can see, in document order.
function boxes() {
  const out = [], range = document.createRange();
  const rects = list => Array.from(list, r => [r.x, r.y, r.width, r.height]);
  const walk = n => {
    if (n.nodeType === 3) { range.selectNodeContents(n); const r = rects(range.getClientRects()); if (r.length) out.push(['#text', r]); return; }
    if (n.nodeType === 1) out.push([n.localName, rects(n.getClientRects()), n.offsetLeft, n.offsetTop, n.offsetWidth, n.offsetHeight, n.clientWidth, n.clientHeight, n.scrollWidth, n.scrollHeight]);
    if (n.shadowRoot) for (const c of n.shadowRoot.childNodes) walk(c);
    for (const c of n.childNodes) walk(c);
  };
  walk(document.documentElement);
  // As text: Playwright would otherwise walk the list with a script of its own.
  return JSON.stringify(out);
}

/// In the page: edit number `i`. Nothing here depends on geometry, so both builds do the same.
function edit(i) {
  let s = Math.imul(i + 1, 0x9e3779b1) | 1;
  const next = n => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) % n; };
  const all = document.body.querySelectorAll('*'), pick = () => all[next(all.length)];
  const e = pick(), f = pick(), held = window.__held ??= [];
  const css = ['display:none', 'width:137px', 'padding:3px 7px', 'color:red', 'float:left', 'position:absolute;top:5px;left:9px',
    'margin-top:-11px', 'font-size:21px', 'display:flex', 'overflow:hidden;height:40px', 'border:2px solid', 'position:relative;left:4px',
    'transform:translate(3px,4px)', 'line-height:2', 'display:inline-block', 'white-space:nowrap', 'max-width:50%', 'height:30%'];
  switch (next(9)) {
    case 0: case 1: e.style.cssText += ';' + css[next(css.length)]; return 'style';
    case 2: e.className = f.className instanceof Object ? '' : f.className; return 'class';
    case 3: e.removeAttribute('class'); return 'no class';
    case 4: { const t = document.createTreeWalker(e, 4).nextNode(); if (t) t.data = t.data.slice(next(9)) + ' some other words'; return 'text'; }
    case 5: { const c = f.cloneNode(f.querySelectorAll('*').length < 200); e.parentNode.insertBefore(c, e); return 'insert'; }
    case 6: if (e.querySelectorAll('*').length < 300) { held.push([e, e.parentNode]); e.remove(); } return 'remove';
    case 7: { const h = held.pop(); if (h?.[1].isConnected) h[1].append(h[0]); return 'put back'; }
    default: e.setAttribute(['hidden', 'aria-expanded', 'data-x', 'dir', 'title'][next(5)], ['true', 'rtl'][next(2)]); return 'attribute';
  }
}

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

const text = x => JSON.stringify(x);
function differs(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i]?.[1] ?? [], y = b[i]?.[1] ?? [];
    if (text(x) === text(y)) continue;
    let n = 0, first;
    for (let k = 0; k < Math.max(x.length, y.length); k++) if (text(x[k]) !== text(y[k])) { n++; first ??= `box ${k}: ${text(x[k])?.slice(0, 160)} is now ${text(y[k])?.slice(0, 160)}`; }
    return `${a[i]?.[0]}: ${n} of ${x.length} boxes differ, ${first}`;
  }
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
      console.log(id.padEnd(10), a[0][1].length, 'boxes,', a.length, 'layouts,', createHash('sha256').update(text(a)).digest('hex').slice(0, 12), d ?? 'equal');
    } catch (e) { bad++; console.log(id.padEnd(10), 'failed:', e.message.split('\n')[0]); }
  }
}));
process.exitCode = bad ? 1 : 0;
