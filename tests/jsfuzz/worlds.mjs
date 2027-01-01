// Wrappers of detached trees with two worlds on them, as Playwright's utility world is. Both worlds put
// expandos, listeners and weak map entries on the nodes of trees; one world, or both, or none, keeps a tree
// through one node or something that refers to it. After collections whoever kept it puts it back, and every
// node has to have what each world left there. What the registries report gone is compared with BASE.
//   BROWSER=... [BASE=...] node worlds.mjs START COUNT DIR [JOBS]      CHROME=... checks the rule itself
import fs from 'node:fs';
import http from 'node:http';
import {fork} from 'node:child_process';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const {chromium} = createRequire(new URL('../cdp/package.json', import.meta.url))('playwright-core');
const SETUP = tag => `var box = document.getElementById("box"), kept = {}, keys = {}, weak = new WeakMap, deep = new WeakMap, gone = [], reg = new FinalizationRegistry((i) => { gone.push(i); });
var all = (r, out = []) => { out.push(r); if (r.shadowRoot) all(r.shadowRoot, out); if (r.content) all(r.content, out); for (const c of r.childNodes) all(c, out); return out; };
var stamp = (t) => { let k = 0; for (const n of all(box.querySelector("[t='" + t + "']"))) { const id = "${tag}" + t + "." + k++; n.mine = { id }; n.addEventListener("ask", () => { n.heard = id; }); weak.set(n, { id }); reg.register(n, id); } return k; };
var ways = { node: (n) => [n, () => n], /* a live range would move out when the tree is taken */ range: (n) => [new StaticRange({ startContainer: n, startOffset: 0, endContainer: n, endOffset: 0 }), (r) => r.startContainer], iter: (n) => [document.createNodeIterator(n), (i) => i.root], walk: (n) => [document.createTreeWalker(n), (i) => i.currentNode],
  rec: (n) => { const o = new MutationObserver(() => {}); o.observe(n, { childList: true, attributes: true, characterData: true }); if (n.setAttribute) n.setAttribute("q", 1); else if (n.data !== undefined) n.data += "."; else { const c = n.appendChild(document.createComment("")); c.remove(); } const r = o.takeRecords()[0]; o.disconnect(); return [r, (r) => r.target]; },
  attr: (n) => n.getAttributeNode && n.getAttributeNode("z") ? [n.getAttributeNode("z"), (a) => a.ownerElement] : ways.node(n), map: (n) => n.attributes && n.attributes.length ? [n.attributes, (a) => a[0].ownerElement] : ways.node(n), list: (n) => n.parentNode && n.parentNode !== box ? [n.parentNode.querySelectorAll("*").length ? n.parentNode.querySelectorAll("*") : [n.parentNode], (l) => l[0]] : ways.node(n), exp: (n) => n.parentNode && n.parentNode !== box ? (n.parentNode.link = n, ways.node(n.parentNode)) : ways.node(n) };
var keep = (t, at, way, how) => { const l = all(box.querySelector("[t='" + t + "']")), [v, back] = ways[way](l[at % l.length]), e = { v, get() { return back(this.v); } }; if (how === "strong") kept[t] = e; else if (how === "weak") { keys[t] = {}; deep.set(keys[t], e); } else { const a = keys[t] = {}; let k = a; for (let i = 0; i < how; i++) { const q = i & 1 ? Symbol("s") : {}; deep.set(k, q); k = q; } deep.set(k, e); kept["d" + t] = how; } return 1; };
var find = (t) => { if (kept[t]) return kept[t].get(); let k = keys[t]; for (let i = kept["d" + t] ?? 0; i > 0; i--) k = deep.get(k); return deep.get(k).get(); };
var take = (t) => { box.querySelector("[t='" + t + "']").remove(); return 1; };
var back = (t) => { let n = find(t); for (let up; (up = n.parentNode ?? n.host);) n = up; if (n.nodeType === 11) return "content"; box.appendChild(n); return 1; };
var drop = (t) => { delete kept[t]; delete keys[t]; delete kept["d" + t]; return 1; };
var look = (t) => { const r = box.querySelector("[t='" + t + "']"), bad = []; if (!r) return "no tree"; let k = 0; for (const n of all(r)) { if (n.fresh) continue; const id = "${tag}" + t + "." + k++; if (!n.mine || n.mine.id !== id) bad.push(id + " expando " + (n.mine && n.mine.id)); n.heard = 0; n.dispatchEvent(new Event("ask")); if (n.heard !== id) bad.push(id + " listener " + n.heard); if (!weak.has(n) || weak.get(n).id !== id) bad.push(id + " weak entry"); } return bad.slice(0, 4).join("; "); };
var junk = (n) => { let k = null; for (let i = 0; i < n; i++) k = { a: [i, {}], k: i & 7 ? k : null }; return 1; };
var early = (t) => { let r = ""; [2, 1].sort(() => { const m = new WeakMap, a = {}, p = document.createElement("i"), c = p.appendChild(document.createElement("b")); p.mine = { t }; let k = a; for (let i = 0; i < 6; i++) { const q = {}; m.set(k, q); k = q; } m.set(k, c); junk(60000); for (let i = 0; i < 6; i++) k = i ? m.get(k) : m.get(a); const d = m.get(k); if (!d || !d.parentNode || !d.parentNode.mine || d.parentNode.mine.t !== t) r = "young tree lost"; return 0; }); return r; };
1`;
export function scenario(seed) {
  let state = seed >>> 0; const int = n => { state = (state + 0x6d2b79f5) >>> 0; let x = Math.imul(state ^ state >>> 15, state | 1); x ^= x + Math.imul(x ^ x >>> 7, x | 61); return ((x ^ x >>> 14) >>> 0) % n; }, pick = l => l[int(l.length)], chance = (a, b) => int(b) < a;
  const html = (t, d = 0) => `<div z="1"${d ? '' : ` t="${t}"`}>${Array.from({ length: 1 + int(3) }, () => d < 3 && chance(1, 2) ? html(t, d + 1) : pick(['text', '<b z="2">b</b>', '<i></i>', '<!--c-->', '<template><p z="3">in</p></template>', '<u z="4"><template shadowrootmode="open"><s z="5">s</s></template></u>'])).join('')}</div>`;
  const steps = [], trees = new Map; let t = 0; const out = new Set;
  const S = (w, code, want) => steps.push([w, code, want]), worlds = ['main', 'other'];
  for (let r = 2 + int(4); r >= 0; r--) {
    for (let k = 1 + int(3); k > 0; k--) { const id = 't' + t++, h = html(id); S('main', `box.insertAdjacentHTML("beforeend", ""), (() => { const d = Document.parseHTMLUnsafe ? Document.parseHTMLUnsafe(${JSON.stringify(h)}).body.firstChild : null; box.appendChild(document.importNode ? document.adoptNode(d) : d); return 1; })()`); for (const w of worlds) S(w, `stamp("${id}")`);
      const who = pick([['main'], ['main'], ['other'], ['other'], ['main', 'other'], []]); for (const w of who) S(w, `keep("${id}", ${int(12)}, "${pick(['node', 'node', 'range', 'iter', 'walk', 'rec', 'attr', 'map', 'list', 'exp'])}", ${pick(['"strong"', '"weak"', '"weak"', 3, 5, 8, 40])})`); trees.set(id, who); }
    for (const id of trees.keys()) if (!out.has(id) && chance(4, 5)) { steps.push([pick(worlds), `take("${id}")`, undefined, id]); out.add(id); }
    for (let k = 1 + int(2); k > 0; k--) pick([() => S(pick(worlds), `junk(${pick([60000, 130000])})`), () => steps.push(['gc']), () => S(pick(worlds), `early(${int(99)})`, ''), () => { S('main', 'junk(60000)'); steps.push(['gc']); }])();
    for (const [id, who] of [...trees]) {
      if (out.has(id)) { if (!who.length) { trees.delete(id); continue; } if (chance(1, 2)) continue; steps.push([pick(who), `back("${id}")`, 'back', id]); out.delete(id); }
      for (const w of worlds) if (chance(4, 5)) steps.push([w, `look("${id}")`, 'look', id]);
      if (who.length && chance(1, 4)) { steps.push([who[0], `drop("${id}")`, undefined, id]); who.shift(); }
    }
  }
  for (const w of worlds) S(w, 'junk(130000)'); steps.push(['gc'], ['gc']); for (const w of worlds) steps.push([w, 'gone.sort().join()', 'gone']);
  return steps;
}
let origin; const server = http.createServer((q, a) => { a.writeHead(200, { 'content-type': 'text/html' }); a.end('<!doctype html><div id="box"></div>'); });
async function run(browser, steps) {
  const context = await browser.newContext(), bad = [], gone = [];
  try {
    const page = await context.newPage(), cdp = await context.newCDPSession(page); await page.goto(origin);
    const frameId = (await cdp.send('Page.getFrameTree')).frameTree.frame.id, other = (await cdp.send('Page.createIsolatedWorld', { frameId, worldName: 'other' })).executionContextId;
    const ask = async (w, code) => { let t; const r = await Promise.race([cdp.send('Runtime.evaluate', { expression: code, returnByValue: true, ...(w === 'other' ? { contextId: other } : {}) }), new Promise((_, no) => { t = setTimeout(() => no(Error('step timed out')), 15000); })]).finally(() => clearTimeout(t)); return r.exceptionDetails ? 'throw ' + (r.exceptionDetails.exception?.description ?? r.exceptionDetails.text).split('\n')[0] : r.result.value; };
    await ask('main', SETUP('m')); await ask('other', SETUP('o')); const skip = new Set;
    for (const [w, code, want, id] of steps) {
      if (w === 'gc') { await cdp.send('HeapProfiler.collectGarbage'); continue; }
      if (skip.has(id) && want !== 'gone') continue;
      const v = await ask(w, code);
      if (want === 'gone') gone.push(...String(v).split(',').filter(Boolean)); else if (v === 'content') skip.add(id); else if (want === 'look' || want === '') { if (v !== '') bad.push(`${w} ${code}: ${v}`); } else if (typeof v === 'string') bad.push(`${w} ${code}: ${v}`);
    }
  } catch (e) { bad.push('error ' + String(e.message).split('\n')[0]); } finally { await context.close().catch(() => {}); }
  return { bad, gone };
}
const [first, count, out, jobs = '2', id] = process.argv.slice(2), { BROWSER, BASE, CHROME } = process.env, plans = (process.env.TIERS || 'off;off;heat=1 exit=0;heat=2').split(';');
if (first === 'show') { for (const s of scenario(+count)) console.log(s.join(' | ')); }
else if (id === undefined) { fs.mkdirSync(out, { recursive: true }); for (let j = 0; j < +jobs; j++) { let n = 0; const go = () => fork(fileURLToPath(import.meta.url), [first, count, out, jobs, j]).on('exit', c => { if (c && (c === 75 || n++ < 50)) go(); }); go(); } }
else {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); origin = 'http://127.0.0.1:' + server.address().port;
  const state = `${out}/stats-${id}.json`, stats = fs.existsSync(state) ? JSON.parse(fs.readFileSync(state)) : { next: +id, done: 0, gone: 0, results: {}, plans: {} }, open = {};
  const get = async (exe, tier) => open[exe + tier] ??= await chromium.launch({ executablePath: exe, headless: true, env: { ...process.env, BLOOD_JS_JIT: tier === 'off' ? '0' : 'baseline', BLOOD_JS_TIER: tier === 'off' ? '' : tier } });
  for (let turn = 0; stats.next < +count && !fs.existsSync(out + '/STOP'); turn++) {
    if (turn === 150) { for (const b of Object.values(open)) await b.close().catch(() => {}); process.exit(75); }
    const n = stats.next; stats.next += +jobs; const seed = +first + n, tier = plans[(n / +jobs | 0) % plans.length], steps = scenario(seed), a = await run(await get(BROWSER, tier), steps);
    let kind = a.bad.length ? 'bad' : 'ok', text = a.bad.slice(0, 3).join(' | '), base;
    if (BASE) { base = await run(await get(BASE, 'off'), steps); const has = new Set(a.gone), kept = base.gone.filter(i => !has.has(i)); if (kind === 'ok' && kept.length) { kind = 'kept'; text = kept.slice(0, 12).join(); } if (base.bad.length) { stats.results['base bad'] = (stats.results['base bad'] || 0) + 1; text += ' || base: ' + base.bad.slice(0, 2).join(' | '); } }
    if (kind === 'bad' && /error/.test(text)) for (const k in open) { await open[k].close().catch(() => {}); delete open[k]; }
    stats.done++; stats.gone += a.gone.length; stats.results[kind] = (stats.results[kind] || 0) + 1; stats.plans[tier] = (stats.plans[tier] || 0) + 1; if (kind !== 'ok') fs.appendFileSync(`${out}/failures-${id}.jsonl`, JSON.stringify({ seed, tier, kind, text }) + '\n');
    fs.writeFileSync(state, JSON.stringify(stats));
  }
  for (const b of Object.values(open)) await b.close().catch(() => {}); process.exit();
}
