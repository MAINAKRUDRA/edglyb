// The DOM natives that skip the general binding against the binding itself, and against Chrome:
//   node bench/js/dom-test.mjs BROWSER [--chrome PATH] [--seeds N] [--from N]
// Each page takes random steps over a pool of nodes, twice: with ordinary calls, and through Reflect.apply, which always
// goes the general way. Everything that can be seen goes into a log: results, errors, records of observers, events, callbacks of
// custom elements, ranges, the focus and the tree. Seeds differ in what the page has: an observer, a registry, a shadow tree, a policy.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const run = promisify(execFile), arg = (n, or) => { const i = process.argv.indexOf('--' + n); return i < 0 ? or : process.argv[i + 1]; };
const blood = process.argv[2], chrome = arg('chrome', ''), seeds = +arg('seeds', 48), from = +arg('from', 1);

function page(seed) {
  const has = { observer: seed & 1, custom: seed & 2, shadow: seed & 4, range: seed & 8, focus: seed & 16 };
  const scenario = (direct) => {
    let state = seed * 7919; const rnd = (n) => { state = (state * 1103515245 + 12345) & 0x7fffffff; return (state >> 8) % n; };
    const log = [], host = document.body.appendChild(document.createElement('section')), root = host.appendChild(document.createElement('div'));
    root.innerHTML = '<p id="a" class="x y" title="t">one<b>two</b><!--c--></p><input id="i"><svg><path d="M0"></path></svg><template><u>in</u></template><details><summary>s</summary></details><select><option>1</option></select>';
    const get = (o, k) => { while (!Object.getOwnPropertyDescriptor(o, k)) o = Object.getPrototypeOf(o); return Object.getOwnPropertyDescriptor(o, k); };
    const N = Node.prototype, E = Element.prototype, D = Document.prototype;
    const setters = { textContent: get(N, 'textContent').set, nodeValue: get(N, 'nodeValue').set, id: get(E, 'id').set, className: get(E, 'className').set };
    const methods = { appendChild: N.appendChild, insertBefore: N.insertBefore, removeChild: N.removeChild, setAttribute: E.setAttribute, getAttribute: E.getAttribute, removeAttribute: E.removeAttribute, hasAttribute: E.hasAttribute, createElement: D.createElement, createTextNode: D.createTextNode };
    const gets = ['nodeType', 'firstChild', 'lastChild', 'nextSibling', 'previousSibling', 'parentNode', 'parentElement', 'ownerDocument', 'isConnected', 'nodeName', 'textContent', 'nodeValue'], getters = Object.fromEntries(gets.map((k) => [k, get(N, k).get]));
    const egets = ['id', 'className', 'tagName', 'localName', 'namespaceURI'], egetters = Object.fromEntries(egets.map((k) => [k, get(E, k).get]));
    const call = { direct: {
      appendChild: (o, a) => o.appendChild(a), insertBefore: (o, a, b) => o.insertBefore(a, b), removeChild: (o, a) => o.removeChild(a), setAttribute: (o, a, b) => o.setAttribute(a, b), getAttribute: (o, a) => o.getAttribute(a),
      removeAttribute: (o, a) => o.removeAttribute(a), hasAttribute: (o, a) => o.hasAttribute(a), createElement: (o, a) => o.createElement(a), createTextNode: (o, a) => o.createTextNode(a) } };
    const store = { textContent: (o, v) => { o.textContent = v; }, nodeValue: (o, v) => { o.nodeValue = v; }, id: (o, v) => { o.id = v; }, className: (o, v) => { o.className = v; } };
    const read = { nodeType: (o) => o.nodeType, firstChild: (o) => o.firstChild, lastChild: (o) => o.lastChild, nextSibling: (o) => o.nextSibling, previousSibling: (o) => o.previousSibling, parentNode: (o) => o.parentNode, parentElement: (o) => o.parentElement, ownerDocument: (o) => o.ownerDocument, isConnected: (o) => o.isConnected, nodeName: (o) => o.nodeName, textContent: (o) => o.textContent, nodeValue: (o) => o.nodeValue,
      id: (o) => o.id, className: (o) => o.className, tagName: (o) => o.tagName, localName: (o) => o.localName, namespaceURI: (o) => o.namespaceURI };
    const pool = [root, ...root.querySelectorAll('*'), root.firstChild.firstChild, root.firstChild.lastChild, document.createDocumentFragment(), document.createElementNS('http://www.w3.org/2000/svg', 'g'), document.createComment('d'), document.implementation.createHTMLDocument('o').body, document.createElement('script'), document.createAttribute('q')];
    if (has.custom) pool.push(document.createElement('x-' + seed), document.createElement('x-' + seed));
    if (has.shadow) { const h = document.createElement('div'); root.appendChild(h); const s = h.attachShadow({ mode: 'open' }); s.innerHTML = '<slot></slot><i>s</i>'; pool.push(h, s, s.lastChild); }
    const label = new Map(); const name = (v) => { if (v === null || v === undefined || typeof v !== 'object') return typeof v + ':' + String(v); if (v === document) return 'document'; if (!label.has(v)) label.set(v, v.nodeName + label.size); return label.get(v); };
    pool.forEach(name); globalThis.__note = (s) => log.push(s);
    let observer; if (has.observer) { observer = new MutationObserver(() => {}); observer.observe(root, { childList: true, subtree: !!(seed & 32), attributes: true, attributeOldValue: true, characterData: true, characterDataOldValue: true }); }
    let range; if (has.range) { range = document.createRange(); range.setStart(root.firstChild, 1); range.setEnd(root, 3); }
    root.addEventListener('focusout', (e) => log.push('out ' + name(e.target)));
    const names = ['title', 'class', 'id', 'data-k', 'DATA-K', 'hidden', 'style', 'open', 'x y', '', 'a:b', 'href', 'd', 'é', 'onclick', 'name', 7, null, 'w' + 'x'.repeat(80)];
    const values = ['v', '', 'a b', 5, -1, 1.5, null, undefined, true, 'é', '一', 'color: red', 'x'.repeat(300), { toString() { log.push('text'); return 'obj'; } }];
    const tags = ['div', 'span', 'P', 'h1', 'x-' + seed, 'x-none', 'script', 'template', '1a', '', 'a b', 'input', 'my_tag', 'é', 'table'];
    const odd = [null, undefined, 3, {}, document, Object.create(root), window]; label.set(odd[5], 'heir'); label.set(odd[3], 'object'); label.set(window, 'window');
    const any = () => rnd(14) === 0 ? odd[rnd(odd.length)] : pool[rnd(pool.length)];
    // The page around the test stays as it is.
    const safe = (n) => n && typeof n === 'object' && n !== root && Object.getPrototypeOf(n) !== root && n.nodeType && n !== document && n.contains(root) ? null : n;
    const act = (what, o, ...args) => { let r; try {
        if (what in methods) r = direct ? call.direct[what](o, ...args) : Reflect.apply(methods[what], o, args);
        else if (what.startsWith('=')) { const k = what.slice(1); if (direct) store[k](o, args[0]); else Reflect.apply(setters[k], o, args); }
        else r = direct ? read[what](o) : Reflect.apply(getters[what] ?? egetters[what], o, []);
        log.push(what + ' ' + name(o) + ' ' + args.map((a) => a && typeof a === 'object' && !label.has(a) && Object.getPrototypeOf(a) === Object.prototype ? 'o' : name(a)).join() + ' -> ' + name(r));
        if (r && r.nodeType && r !== document && !pool.includes(r) && pool.length < 60 && typeof r === 'object' && Object.getPrototypeOf(r) !== root && !r.contains(root)) pool.push(r);
      } catch (e) { log.push(what + ' ' + name(o) + ' threw ' + e.name + (e instanceof DOMException ? e.code : '')); } };
    for (let i = 0; i < 1400; i++) {
      const o = any(), k = rnd(19); if (o === document && k < 7) continue;
      // Only where an ordinary call finds the very function that is applied in the other round.
      const has = (p, store) => { if (o === null || o === undefined) return false; let at = Object(o), d; while (at && !(d = Object.getOwnPropertyDescriptor(at, p))) at = Object.getPrototypeOf(at);
        return !!d && (store ? d.set === setters[p] : d.value ? d.value === methods[p] : d.get === (getters[p] ?? egetters[p])); };
      let kids = []; try { kids = o.childNodes ?? []; } catch { }
      if (k < 3) { if (has('appendChild')) act('appendChild', o, safe(any())); }
      else if (k < 5) { if (has('insertBefore')) act('insertBefore', o, safe(any()), rnd(3) ? kids[rnd(Math.max(1, kids.length))] ?? null : safe(any())); }
      else if (k < 7) { if (has('removeChild')) act('removeChild', o, rnd(4) && kids.length ? safe(kids[rnd(kids.length)]) : safe(any())); }
      else if (k < 9) { if (has('setAttribute')) act('setAttribute', o, names[rnd(names.length)], values[rnd(values.length)]); }
      else if (k === 9) { if (has('getAttribute')) act('getAttribute', o, names[rnd(names.length)]); }
      else if (k === 10) { if (has('removeAttribute')) act('removeAttribute', o, names[rnd(names.length)]); }
      else if (k === 11) { if (has('hasAttribute')) act('hasAttribute', o, names[rnd(names.length)]); }
      else if (k === 12) act('createElement', document, tags[rnd(tags.length)]);
      else if (k === 13) act('createTextNode', document, values[rnd(values.length)]);
      else if (k === 14) { const p = ['textContent', 'nodeValue', 'id', 'className'][rnd(4)]; if (has(p, true) && o !== document && o !== root && !(p === 'textContent' && o === document.body)) act('=' + p, o, values[rnd(values.length)]); }
      else { const p = rnd(3) ? gets[rnd(gets.length)] : egets[rnd(egets.length)]; if (has(p)) act(p, o); }
      if (has_focus && rnd(40) === 0) { const f = root.querySelector('input'); if (f) f.focus(); log.push('focus ' + name(document.activeElement)); }
      if (range && rnd(20) === 0) log.push('range ' + name(range.startContainer) + range.startOffset + name(range.endContainer) + range.endOffset);
      if (observer && rnd(30) === 0) for (const r of observer.takeRecords()) log.push(r.type + name(r.target) + r.attributeName + name(r.oldValue) + [...r.addedNodes].map(name) + '/' + [...r.removedNodes].map(name) + name(r.previousSibling) + name(r.nextSibling));
      if (i % 100 === 0) log.push(root.outerHTML);
      if (!host.contains(root)) host.appendChild(root);
    }
    log.push(root.outerHTML); host.remove(); if (observer) observer.disconnect();
    return log;
  };
  const has_focus = has.focus;
  if (has.custom) customElements.define('x-' + seed, class extends HTMLElement { static observedAttributes = ['title', 'class', 'data-k']; connectedCallback() { __note('connected'); } disconnectedCallback() { __note('disconnected'); } attributeChangedCallback(n, a, b) { __note(`changed ${n} ${a} ${b}`); } });
  const a = scenario(true), b = scenario(false);
  let first = -1; for (let i = 0; i < Math.max(a.length, b.length) && first < 0; i++) if (a[i] !== b[i]) first = i;
  return JSON.stringify({ n: a.length, first, a: first < 0 ? null : a.slice(Math.max(0, first - 2), first + 2), b: first < 0 ? null : b.slice(Math.max(0, first - 2), first + 2), log: a });
}

// Where a node is, read by compiled code: every link of every node after each step, and everything that has to stop that.
function places() {
  const log = [], read = { type: (o) => o.nodeType, first: (o) => o.firstChild, last: (o) => o.lastChild, next: (o) => o.nextSibling, prev: (o) => o.previousSibling, parent: (o) => o.parentNode, element: (o) => o.parentElement, owner: (o) => o.ownerDocument };
  const names = new Map(), name = (v) => v === null ? 'null' : typeof v !== 'object' ? typeof v + v : names.get(v) ?? (names.set(v, v.nodeName + names.size), names.get(v));
  const all = (list) => { for (const k in read) for (const o of list) { let r; try { r = name(read[k](o)); } catch (e) { r = e.name; } log.push(k + r); } };
  const box = document.createElement('div'); box.innerHTML = '<p>a<b>c</b></p><!--d--><svg><g></g></svg><i></i>';
  const list = [document, document.doctype ?? box, box, box.firstChild, ...box.querySelectorAll('*'), document.createDocumentFragment(), document.createTextNode('t'), document.createAttribute('q'), document.implementation.createHTMLDocument('o')];
  for (let i = 0; i < 90; i++) { log.length = 0; all(list); } log.push('|');
  document.body.appendChild(box); all(list); box.firstChild.appendChild(list[list.length - 3]); all(list); box.removeChild(box.lastChild); all(list); list[list.length - 1].body.appendChild(box); all(list); document.body.appendChild(box); all(list);
  // Nodes that no script has seen: reading one makes its object.
  box.innerHTML = '<u>1</u><u>2</u><u>3</u>'; const seen = []; for (let n = read.first(box); n; n = read.next(n)) { seen.push(name(n), name(read.first(n)), read.type(read.first(n))); } log.push(seen.join());
  const own = document.createElement('p'); own.extra = 1; own.__x$1 = 2; all([own]); Object.defineProperty(own, 'firstChild', { value: 'mine', configurable: true }); all([own]); delete own.firstChild; all([own]);
  const odd = document.createElement('p'); Object.setPrototypeOf(odd, { __proto__: HTMLParagraphElement.prototype, get nodeType() { return 'above'; } }); all([odd, Object.create(odd), {}, 'text', 5, new Proxy(own, {})]); for (const v of [null, undefined]) for (const k in read) try { read[k](v); } catch (e) { log.push(e.name); }
  const was = Object.getOwnPropertyDescriptor(Node.prototype, 'nextSibling'); Object.defineProperty(Node.prototype, 'nextSibling', { get() { return this.nodeType; }, configurable: true }); all(list); Object.defineProperty(Node.prototype, 'nextSibling', was); all(list);
  Object.defineProperty(HTMLElement.prototype, 'parentNode', { get() { return 7; }, configurable: true }); all(list); delete HTMLElement.prototype.parentNode; all(list); const type = Object.getOwnPropertyDescriptor(Node.prototype, 'nodeType'); delete Node.prototype.nodeType; log.push(String(read.type(own))); Object.defineProperty(Node.prototype, 'nodeType', type); all(list);
  box.remove(); return JSON.stringify({ n: log.length, log });
}

const dir = mkdtempSync(join(tmpdir(), 'dom-test-'));
const open = async (browser, seed, env = {}) => {
  const file = join(dir, seed + '.html'), code = seed === 'places' ? `(${places})()` : `(${page})(${seed})`;
  writeFileSync(file, `<!doctype html><body><script>const T = ${code}; document.body.textContent = ''; document.body.appendChild(document.createElement('pre')).textContent = btoa(encodeURIComponent(T)); globalThis.T = T;</script></body>`);
  if (browser === chrome) { const out = (await run(chrome, ['--headless=new', '--no-sandbox', '--disable-gpu', '--user-data-dir=' + join(dir, 'c' + seed), '--dump-dom', 'file://' + file], { maxBuffer: 1 << 28, timeout: 30000, killSignal: 'SIGKILL' })).stdout; return JSON.parse(decodeURIComponent(atob(out.match(/<pre>([^<]*)/)[1]))); }
  const out = (await run(browser, ['eval', 'file://' + file, '--wait-until', 'load', '--script', 'T', '--json'], { maxBuffer: 1 << 28, timeout: 30000, env: { ...process.env, ...env } })).stdout; return JSON.parse(JSON.parse(out).data);
};
let bad = 0, steps = 0, apart = 0; const list = Array.from({ length: seeds }, (_, i) => from + i);
const say = (s) => { if (++bad < 12) console.log(s); };
await Promise.all(Array.from({ length: 5 }, async () => { while (list.length) { const seed = list.shift(); try {
  const on = await open(blood, seed, { BLOOD_JS_JIT: 'baseline' }), off = await open(blood, seed, { BLOOD_JS_JIT: '0' }); steps += on.n;
  for (const [l, r] of [['tier on', on], ['tier off', off]]) if (r.first >= 0) say(`seed ${seed}, ${l}: the direct way differs from the binding\n  direct  ${r.a.join('\n          ').slice(0, 700)}\n  binding ${r.b.join('\n          ').slice(0, 700)}`);
  if (JSON.stringify(on.log) !== JSON.stringify(off.log)) say(`seed ${seed}: tier on and off differ`);
  if (chrome) { const c = await open(chrome, seed); const i = c.log.findIndex((x, k) => x !== on.log[k]); if (i >= 0) { apart++; if (process.argv.includes('--show')) console.log(`seed ${seed}, step ${i}: Chrome ${c.log[i].slice(0, 400)}\n    Blood ${String(on.log[i]).slice(0, 400)}`); } }
} catch (e) { say(`seed ${seed}: ${String(e.stderr || e).slice(0, 400)}`); } } }));
const want = await open(blood, 'places', { BLOOD_JS_JIT: '0' }), truth = chrome ? await open(chrome, 'places') : want;
for (const tier of ['', 'heat=1 exit=0', 'heat=4 exit=0 poison=1']) { const got = await open(blood, 'places', { BLOOD_JS_JIT: 'baseline', BLOOD_JS_TIER: tier }); const i = got.log.findIndex((x, k) => x !== want.log[k]); steps += got.n; if (i >= 0 || got.n !== want.n) say(`places, tier on [${tier}], ${i}: ${got.log.slice(i - 1, i + 3)} and off ${want.log.slice(i - 1, i + 3)}`); }
{ const i = truth.log.findIndex((x, k) => x !== want.log[k]); if (i >= 0) say(`places, ${i}: Chrome ${truth.log.slice(i - 1, i + 3)} and Blood ${want.log.slice(i - 1, i + 3)}`); }
rmSync(dir, { recursive: true });
console.log(`${seeds} pages, ${steps} steps, ${bad} differ${chrome ? `; ${apart} differ from Chrome somewhere` : ''}`);
process.exit(bad ? 1 : 0);
