// What does a collection keep? Programs that build graphs of weak maps, WeakRefs, registries and DOM trees,
// drop parts of them, collect and look. The generator keeps a model of the graph, so a program knows for every
// object whether it has to be alive and by which way to get there: what it finds missing or changed is `bad`,
// no reference needed. What a registry reports as gone is compared with a reference binary: an object that
// BASE collects and BROWSER keeps is `kept`.
//
//   BROWSER=... [BASE=...] node weak.mjs run START COUNT DIR [JOBS]    through `eval`; collections by allocation
//   PROBE=... [BASEPROBE=...] node weak.mjs probe START COUNT DIR      in the test262 host; $262.gc(), 40 a process
//   node weak.mjs show SEED [dom]      BROWSER=... node weak.mjs reduce SEED
// TIERS: settings of BLOOD_JS_TIER, one by seed; `off` is the interpreter.
import fs from 'node:fs';
import path from 'node:path';
import {fork, spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const RUNTIME = `
const gone = [], bad = [], R = Object.create(null); let got, BOX;
const reg = new FinalizationRegistry((i) => { gone.push(i); });
const Stamp = (() => { class Ret { constructor(o) { return o; } } return class S extends Ret { #p; static set(o, v) { if (!(#p in o)) new S(o); o.#p = v; } static get(o) { return #p in o ? o.#p : undefined; } }; })();
const text = (i) => "n" + i + ":" + "xy".repeat(i % 9);
const make = { o: (i) => ({ id: text(i) }), f: (i) => { const f = function() { return i; }; f.id = text(i); return f; }, a: (i) => { const a = [i, i]; a.id = text(i); return a; }, c: (i) => new (class Q { constructor() { this.id = text(i); this.more = { i }; } }),
  s: (i) => Symbol(text(i)), m: (i) => { const m = new WeakMap; m.id = text(i); return m; }, w: (i) => { const m = new WeakSet; m.id = text(i); return m; }, t: (i) => text(i) + text(i + 1), b: (i) => 10n ** 25n + BigInt(i), x: (i) => { const p = new Proxy({ id: text(i) }, {}); return p; },
  el: (i) => { const e = document.createElement(i % 5 ? "div" : "x-" + i % 7); e.setAttribute("z", i); e.id_ = text(i); return e; }, tx: (i) => { const e = document.createTextNode("t" + i); e.id_ = text(i); return e; }, fr: (i) => { const e = document.createDocumentFragment(); e.id_ = text(i); return e; },
  tp: (i) => { const e = document.createElement("template"); e.setAttribute("z", i); e.id_ = text(i); return e; } };
const named = (v, i) => typeof v === "symbol" ? v.description === text(i) : typeof v === "string" ? v === text(i) + text(i + 1) : typeof v === "bigint" ? v === 10n ** 25n + BigInt(i) : v !== null && v !== undefined && (v.id_ ?? v.id) === text(i);
const E = {
  prop: [(a, n, b) => { a["e" + n] = b; }, (a, n) => a["e" + n], (a, n) => delete a["e" + n]],
  arr: [(a, n, b) => { a["a" + n] = [b, n]; }, (a, n) => a["a" + n]?.[0], (a, n) => a["a" + n].length = 0],
  clo: [(a, n, b) => { a["c" + n] = () => b; }, (a, n) => a["c" + n]?.(), (a, n) => delete a["c" + n]],
  map: [(a, n, b) => { a["M" + n] = new Map([["k" + n, b]]); }, (a, n) => a["M" + n]?.get("k" + n), (a, n) => a["M" + n].delete("k" + n)],
  set: [(a, n, b) => { a["S" + n] = new Set([b]); }, (a, n) => { for (const v of a["S" + n] ?? []) return v; }, (a, n) => a["S" + n].clear()],
  priv: [(a, n, b) => Stamp.set(a, b), (a) => Stamp.get(a), (a) => Stamp.set(a, undefined)],
  proto: [(a, n, b) => { a["P" + n] = Object.create(b); }, (a, n) => a["P" + n] && Object.getPrototypeOf(a["P" + n]), (a, n) => { a["P" + n] = 0; }],
  bound: [(a, n, b) => { a["B" + n] = function() { "use strict"; return this; }.bind(b); }, (a, n) => a["B" + n]?.(), (a, n) => delete a["B" + n]],
  get: [(a, n, b) => { Object.defineProperty(a, "g" + n, { configurable: true, get() { return b; } }); }, (a, n) => a["g" + n], (a, n) => delete a["g" + n]],
  gen: [(a, n, b) => { a["G" + n] = function*(v) { for (;;) yield v; }(b); a["G" + n].next(); }, (a, n) => a["G" + n]?.next().value, (a, n) => a["G" + n].return()],
  key: [(a, n, b) => { a["K" + n] = { [b]: 1 }; }, (a, n) => Object.getOwnPropertySymbols(a["K" + n] ?? {})[0], (a, n) => { a["K" + n] = 0; }],
  ref: [(a, n, b) => { a["R" + n] = new WeakRef(b); }, (a, n) => a["R" + n].deref(), (a, n) => delete a["R" + n]],
  lis: [(a, n, b) => { a["L" + n] = 1; a.addEventListener("k" + n, a["l" + n] = () => { got = b; }); }, (a, n) => { got = undefined; a.dispatchEvent(new Event("k" + n)); const v = got; got = undefined; return v; }, (a, n) => { a.removeEventListener("k" + n, a["l" + n]); delete a["l" + n]; }],
  hid: [(a, n, b) => { a.addEventListener("h" + n, () => { got = b; }); }, (a, n) => { got = undefined; a.dispatchEvent(new Event("h" + n)); const v = got; got = undefined; return v; }],
  ran: [(a, n, b) => { const r = a["r" + n] = new Range; r.setStart(b, 0); }, (a, n) => a["r" + n]?.startContainer, (a, n) => delete a["r" + n]],
  ite: [(a, n, b) => { a["i" + n] = document.createNodeIterator(b); }, (a, n) => a["i" + n]?.root, (a, n) => delete a["i" + n]],
  wal: [(a, n, b) => { a["w" + n] = document.createTreeWalker(b); }, (a, n) => a["w" + n]?.currentNode, (a, n) => delete a["w" + n]],
  nnm: [(a, n, b) => { a["m" + n] = b.attributes; }, (a, n) => a["m" + n]?.[0]?.ownerElement, (a, n) => delete a["m" + n]],
  att: [(a, n, b) => { a["z" + n] = b.getAttributeNode("z"); }, (a, n) => a["z" + n]?.ownerElement, (a, n) => delete a["z" + n]],
  rec: [(a, n, b) => { const o = new MutationObserver(() => {}); o.observe(b, { attributes: true, characterData: true }); if (b.setAttribute) b.setAttribute("q", n); else b.data += "."; a["x" + n] = o.takeRecords()[0]; o.disconnect(); }, (a, n) => a["x" + n]?.target, (a, n) => delete a["x" + n]],
  eve: [(a, n, b) => { const e = a["v" + n] = new Event("nobody"); b.dispatchEvent(e); }, (a, n) => a["v" + n]?.target, (a, n) => delete a["v" + n]],
  xpa: [(a, n, b) => { a["X" + n] = document.evaluate("self::node()", b, null, 7, null); }, (a, n) => a["X" + n]?.snapshotItem(0), (a, n) => delete a["X" + n]],
  lst: [(a, n, b) => { const l = a["q" + n] = b.parentNode.querySelectorAll("*"); a["Q" + n] = [...l].indexOf(b); }, (a, n) => a["q" + n]?.[a["Q" + n]], (a, n) => delete a["q" + n]],
};
function junk(n) { let k = null; for (let i = 0; i < n; i++) k = { a: [i, {}], k: i & 7 ? k : null }; return k ? 1 : 0; }
function walk(steps, say) {
  const N = new Map;
  for (const [i, how, a, b, c] of steps) {
    const A = N.get(a); let v;
    if (A === undefined && how !== "R" && how !== "D") continue;
    try { switch (how) {
      case "R": v = R["r" + i]; break; case "E": v = E[b][1](A, c); break; case "W": v = A.get(N.get(b)); break;
      case "D": v = BOX.childNodes[a]; break; case "U": v = A.parentNode; break; case "C": v = A.childNodes[b]; break; case "H": v = A.shadowRoot; break; case "h": v = A.host; break; case "T": v = A.content; break;
    } } catch (e) { bad.push(say + ":" + i + " " + how + (how === "E" ? b : "") + " " + e); continue; }
    if (!named(v, i)) { if (bad.length < 20) bad.push(say + ": " + i + " by " + how + (how === "E" ? b : "") + " from " + a + " is " + (v === undefined || v === null ? v : typeof v)); continue; }
    N.set(i, v);
  }
  return N;
}
function apply(ops, N) {
  for (const o of ops) switch (o[0]) {
    case "new": { const v = make[o[2]](o[1]); N.set(o[1], v); if (o[3]) reg.register(v, o[1]); break; }
    case "root": R["r" + o[1]] = N.get(o[1]); break; case "drop": delete R["r" + o[1]]; break;
    case "tie": E[o[2]][0](N.get(o[1]), o[3], N.get(o[4])); break; case "cut": E[o[2]][2](N.get(o[1]), o[3]); break;
    case "put": N.get(o[1]).set(N.get(o[2]), N.get(o[3])); break; case "add": N.get(o[1]).add(N.get(o[2])); break; case "del": N.get(o[1]).delete(N.get(o[2])); break;
    case "app": N.get(o[1]).appendChild(N.get(o[2])); break; case "rem": N.get(o[1]).remove(); break; case "page": BOX.appendChild(N.get(o[1])); break;
    case "shadow": { const s = N.get(o[1]).attachShadow({ mode: "open" }); s.id_ = text(o[2]); N.set(o[2], s); if (o[3]) reg.register(s, o[2]); break; }
    case "content": { const s = N.get(o[1]).content; s.id_ = text(o[2]); N.set(o[2], s); if (o[3]) reg.register(s, o[2]); break; }
  }
}
const Under = {
  none: (f) => f(), sort: (f) => [2, 1].sort(() => (f(), 0)), each: (f) => [1].forEach(f), map: (f) => new Map([[1, 2]]).forEach(f), rep: (f) => "a".replace("a", () => (f(), "")), json: (f) => JSON.parse("1", () => (f(), 1)), str: (f) => String({ toString() { f(); return ""; } }),
  refl: (f) => Reflect.apply(f, null, []), from: (f) => Array.from([1], f), red: (f) => [1, 2].reduce(f), sort2: (f) => [2, 1].sort(() => { [1, 2].map((q) => q).sort(() => (f(), 0)); return 0; }), evt: (f) => { const t = new EventTarget; t.addEventListener("x", f); t.dispatchEvent(new Event("x")); },
};
function phase(p, before, k) {
  let ran = false;
  const body = () => {
    if (ran) return; ran = true;
    (() => { apply(p.ops, walk(before, "before " + k)); })();
    GC(p.junk);
    (() => { const N = walk(p.steps, "under " + k); for (const [m, q, yes] of p.has) if (N.has(m) && N.has(q) && N.get(m).has(N.get(q)) !== yes) bad.push("under " + k + ": " + m + (yes ? " lacks " : " has ") + q); })();
  };
  Under[p.under](body);
}
async function main() {
  if (typeof document !== "undefined") BOX = document.body.appendChild(document.createElement("div"));
  let before = [];
  for (let k = 0; k < G.length; k++) {
    const p = G[k]; phase(p, before, k); before = p.steps;
    for (let q = 0; q < p.turns; q++) { await turn(); GC(p.after); } await turn();
    const live = new Set(p.steps.map((s) => s[0])); for (const i of gone) if (live.has(i)) bad.push("after " + k + ": " + i + " is gone");
    (() => { const N = walk(p.steps, "after " + k); for (const [m, q, yes] of p.has) if (N.has(m) && N.has(q) && N.get(m).has(N.get(q)) !== yes) bad.push("after " + k + ": " + m + (yes ? " lacks " : " has ") + q); })();
  }
  for (let q = 0; q < 4; q++) { GC(70000); await turn(); }
  const seen = new Set(gone); if (seen.size !== gone.length) bad.push("gone twice");
  return JSON.stringify([bad.slice(0, 12), gone.sort((a, b) => a - b)]);
}
`;

export function graph(seed, dom = false) {
  let state = seed >>> 0;
  const int = n => { state = (state + 0x6d2b79f5) >>> 0; let x = Math.imul(state ^ state >>> 15, state | 1); x ^= x + Math.imul(x ^ x >>> 7, x | 61); return ((x ^ x >>> 14) >>> 0) % n; };
  const chance = (a, b) => int(b) < a, pick = l => l[int(l.length)];
  let next = 1, edge = 1, live = new Set;
  const node = new Map, roots = new Set, page = [];        // node: kind, out (edges), map (entries), up, kids, shadow, content
  const dead = new Set;                                     // never used again
  const isNode = i => ['el', 'tx', 'fr', 'tp', 'sh', 'ct'].includes(node.get(i).kind), holder = i => !['s', 't', 'b'].includes(node.get(i).kind), keyable = i => !['t', 'b'].includes(node.get(i).kind);
  const derive = () => {
    const steps = [], seen = new Set, wait = new Map, todo = [];
    const reach = (i, ...how) => { if (!seen.has(i)) { seen.add(i); steps.push([i, ...how]); todo.push(i); } };
    for (const i of roots) reach(i, 'R');
    page.forEach((i, k) => reach(i, 'D', k));
    while (todo.length) {
      // Any order will do; the newest first makes long ways.
      const i = todo.pop(), n = node.get(i);
      for (const e of n.out) if (e.type !== 'ref') reach(e.to, 'E', i, e.type, e.n);
      for (const [k, v] of n.map) if (v !== undefined) { if (seen.has(k)) reach(v, 'W', i, k); else { if (!wait.has(k)) wait.set(k, []); wait.get(k).push([i, v]); } }
      for (const [m, v] of wait.get(i) ?? []) reach(v, 'W', m, i);
      if (n.up !== undefined) reach(n.up, 'U', i);
      n.kids.forEach((c, k) => reach(c, 'C', i, k));
      if (n.shadow !== undefined) reach(n.shadow, 'H', i); if (n.host !== undefined && n.kind === 'sh') reach(n.host, 'h', i);
      if (n.content !== undefined) reach(n.content, 'T', i);
    }
    // A WeakRef whose target lives.
    for (const i of seen) for (const e of node.get(i).out) if (e.type === 'ref' && seen.has(e.to)) steps.push([e.to, 'E', i, 'ref', e.n]);
    return steps;
  };
  const phases = [], big = chance(1, 25);
  for (let p = 0, last = 1 + int(big ? 3 : 6); p <= last; p++) {
    const ops = [], fresh = [];
    const make = (kind = pick('ooofacsmmwxtb'.split(''))) => { const i = next++; node.set(i, { kind, out: [], map: new Map, kids: [] }); ops.push(['new', i, kind, 'tb'.includes(kind) ? 0 : chance(9, 10) ? 1 : 0]); live.add(i); fresh.push(i); return i; };
    const make1 = () => make(pick(['el', 'el', 'el', 'tx', 'fr', 'tp']));
    const any = f => { const l = [...live].filter(f); return l.length ? pick(chance(1, 2) ? l.slice(-8) : l) : undefined; };
    const root = i => { if (holder(i) || keyable(i)) { roots.add(i); ops.push(['root', i]); } };
    const drop = i => { if (roots.delete(i)) ops.push(['drop', i]); };
    const put = (m, k, v) => { node.get(m).map.set(k, v); ops.push(['put', m, k, v]); };
    const above = i => { let n = node.get(i); return n.up ?? n.host; };
    const inside = (i, t) => { for (let k = i; k !== undefined; k = above(k)) if (k === t) return true; return false; };
    const tie = (a, b, type) => {
      const ka = node.get(a).kind, kb = node.get(b).kind, obj = !['s', 't', 'b'].includes(kb);
      type ??= pick(['prop', 'prop', 'arr', 'clo', 'map', 'set', 'get', 'gen', 'priv', ...(obj ? ['proto', 'bound', 'ref', 'ref'] : []), ...(kb === 's' ? ['key', 'key', 'ref'] : []), ...(isNode(b) ? ['ran', 'ite', 'wal', 'rec', 'eve', 'xpa', ...(kb === 'el' || kb === 'tp' ? ['nnm', 'att'] : []), ...(kb === 'el' && node.get(b).up !== undefined && node.get(node.get(b).up).kind !== 'tx' ? ['lst', 'lst'] : [])] : []), ...(isNode(a) ? ['lis', 'hid', 'hid'] : [])]);
      if (type === 'rec' && (kb === 'fr' || kb === 'sh' || kb === 'ct') || type === 'xpa' && kb !== 'el' && kb !== 'tx') type = 'prop';
      // An event forgets a target inside a shadow tree.
      if (type === 'eve') { let r = b; while (node.get(r).up !== undefined) r = node.get(r).up; if (node.get(r).kind === 'sh') type = 'prop'; }
      if (type === 'proto' && kb === 'x' || ka === 'x' && type === 'priv') type = 'arr';
      if (type === 'priv') { const old = node.get(a).out.findIndex(e => e.type === 'priv'); if (old >= 0) node.get(a).out.splice(old, 1); }
      if (type === 'ran') node.get(b).ranged = true;
      const n = edge++; node.get(a).out.push({ type, n, to: b }); ops.push(['tie', a, type, n, b]);
    };
    const ranged = i => node.get(i).ranged || node.get(i).kids.some(ranged) || node.get(i).shadow !== undefined && ranged(node.get(i).shadow);
    const loose = i => { const n = node.get(i); return n.up === undefined && n.host === undefined && !page.includes(i); };
    const leave = i => { const n = node.get(i); if (n.up !== undefined) { const k = node.get(n.up).kids; k.splice(k.indexOf(i), 1); n.up = undefined; } const at = page.indexOf(i); if (at >= 0) page.splice(at, 1); };
    const under = (q, c) => { const a = node.get(q), b = node.get(c); if (!['el', 'fr', 'sh', 'ct'].includes(a.kind) || !['el', 'tx', 'tp'].includes(b.kind) || inside(q, c) || ranged(c)) return; leave(c); a.kids.push(c); b.up = q; ops.push(['app', q, c]); };
    const acts = {
      // Each value is the key of the next entry, over one or many maps.
      chain() {
        const len = big ? pick([100, 400, 1500]) : 2 + int(pick([4, 9, 30])), maps = Array.from({ length: pick([1, 1, 2, 5, Math.min(len, 12)]) }, () => make('m')), links = Array.from({ length: len + 1 }, () => make(pick(dom ? ['o', 's', 'f', 'm', 'el', 'el', 'tx'] : ['o', 'o', 's', 's', 'f', 'm', 'w', 'x', 'c'])));
        const order = [...Array(len).keys()]; const how = int(3); if (how === 1) order.reverse(); else if (how === 2) for (let k = len - 1; k > 0; k--) { const j = int(k + 1); [order[k], order[j]] = [order[j], order[k]]; }
        for (const k of order) put(pick(maps), links[k], links[k + 1]);
        if (chance(1, 3)) put(pick(maps), links[len], chance(1, 2) ? links[int(len)] : make(pick(['t', 'b', 'o'])));
        const [first, ...rest] = maps; if (chance(7, 8)) root(first);
        // Maps that are themselves found only on the way.
        for (const m of rest) { const w = int(4); if (w === 0) root(m); else if (w === 1) put(pick(maps), links[int(len)], m); else if (w === 2) { const l = links[int(len)]; if (holder(l)) tie(l, m); else root(m); } else if (first !== undefined) tie(first, m); }
        if (chance(3, 4)) root(links[chance(2, 3) ? 0 : int(len)]); else if (holder(first) && chance(1, 2)) tie(first, links[0]);
      },
      late() { const m = any(i => node.get(i).kind === 'm') ?? make('m'), k = any(keyable) ?? make('o'), late = make('m'), v = make('o'), k2 = chance(1, 2) ? k : make(pick(['s', 'o', 'f'])); put(m, k, late); put(late, k2, v); if (k2 !== k) put(m, v, k2), chance(1, 2) && put(late, k2, k); if (chance(1, 2)) put(late, late, make('o')); },
      cycle() { const m = make('m'), a = make(pick(['o', 's', 'f'])), b = make(pick(['o', 's'])); put(m, a, b); put(m, b, a); if (chance(1, 2)) put(m, a, m); if (chance(2, 3)) root(m); if (chance(1, 2)) root(pick([a, b])); },
      make() { const i = make(); if (chance(1, 2)) root(i); else { const a = any(j => holder(j) && j !== i); if (a !== undefined) tie(a, i); } },
      tie() { const a = any(holder), b = any(() => true); if (a !== undefined && b !== undefined) tie(a, b); },
      put() { const m = any(i => node.get(i).kind === 'm'), k = any(keyable), v = any(() => true); if (m !== undefined && k !== undefined && v !== undefined) put(m, k, v); },
      add() { const m = any(i => node.get(i).kind === 'w'), k = any(keyable); if (m !== undefined && k !== undefined) { node.get(m).map.set(k, undefined); ops.push(['add', m, k]); } },
      del() { const m = any(i => node.get(i).map.size > 0); if (m === undefined) return; const k = pick([...node.get(m).map.keys()]); if (live.has(k)) { node.get(m).map.delete(k); ops.push(['del', m, k]); } },
      cut() { const a = any(i => node.get(i).out.some(e => e.type !== 'hid')); if (a === undefined) return; const o = node.get(a).out, k = o.findIndex(e => e.type !== 'hid'), [e] = o.splice(k, 1); ops.push(['cut', a, e.type, e.n]); },
      drop() { if (roots.size) drop(pick([...roots])); },
      root() { const i = any(holder); if (i !== undefined) root(i); },
      tree() {
        const all = [make(pick(['el', 'el', 'fr']))]; for (let k = 1 + int(big ? 60 : 9); k > 0; k--) { const q = pick(all.slice(-4)), c = make(pick(['el', 'el', 'tx', 'tp'])); under(q, c); all.push(c); if (node.get(c).kind === 'el' && c % 5 && chance(1, 5)) { const s = next++; node.set(s, { kind: 'sh', out: [], map: new Map, kids: [], host: c }); node.get(c).shadow = s; ops.push(['shadow', c, s, 1]); live.add(s); all.push(s); } if (node.get(c).kind === 'tp') { const s = next++; node.set(s, { kind: 'ct', out: [], map: new Map, kids: [], host: c }); node.get(c).content = s; ops.push(['content', c, s, 1]); live.add(s); all.push(s); } }
        const one = pick(all), m = any(i => node.get(i).kind === 'm'), k = any(i => keyable(i) && !all.includes(i)), how = int(5);
        if (how === 0) root(one); else if (how === 1 && m !== undefined && k !== undefined) put(m, k, one); else if (how === 2 && m !== undefined && node.get(one).kind === 'el') { put(m, one, make('o')); const a = any(i => holder(i) && !all.includes(i)); if (a !== undefined) tie(a, one, pick(['ran', 'ite', 'wal', 'rec', 'att'])); } else if (how === 3) { const r = all[0]; if (node.get(r).kind === 'el') { page.push(r); ops.push(['page', r]); } } else { const a = any(i => holder(i) && !all.includes(i)); if (a !== undefined) tie(a, one); }
        if (chance(1, 2)) tie(pick(all), pick([make('o'), make('m'), pick(all)]), pick(['hid', 'lis', 'prop']));
      },
      move() { const q = any(i => isNode(i)), c = any(i => isNode(i)); if (q !== undefined && c !== undefined && q !== c) under(q, c); },
      take() { const c = any(i => ['el', 'tx', 'tp'].includes(node.get(i).kind) && !loose(i) && !ranged(i)); if (c !== undefined && node.get(c).host === undefined) { leave(c); ops.push(['rem', c]); } },
    };
    const list = ['make', 'tie', 'tie', 'put', 'put', 'put', 'add', 'late', 'late', 'cycle', 'chain', 'del', 'cut', 'cut', 'drop', 'drop', 'drop', 'root', ...(dom ? ['tree', 'tree', 'tree', 'move', 'take', 'take'] : [])];
    if (p === 0) { acts.chain(); if (dom) acts.tree(); } else if (p === last) { acts.drop(); acts.drop(); acts.cut(); }
    for (let k = int(p === 0 ? 8 : 12); k > 0; k--) acts[pick(list)]();
    const steps = derive(); live = new Set(steps.map(s => s[0]));
    // Entries and edges of what is unreachable don't matter any more, nor do keys that are gone.
    for (const i of [...node.keys()]) if (!live.has(i)) node.delete(i);
    for (const n of node.values()) { for (const k of [...n.map.keys()]) if (!live.has(k)) n.map.delete(k); n.out = n.out.filter(e => live.has(e.to)); if (n.host !== undefined && !live.has(n.host)) n.host = undefined; }
    const has = []; const maps = [...live].filter(i => 'mw'.includes(node.get(i).kind)), keys = [...live].filter(keyable);
    for (let k = Math.min(20, maps.length * 4); k > 0 && keys.length; k--) { const m = pick(maps), q = chance(1, 2) && node.get(m).map.size ? pick([...node.get(m).map.keys()]) : pick(keys); has.push([m, q, node.get(m).map.has(q)]); }
    const load = [0, 2000, 60000, 60000, 130000];
    phases.push({ ops, steps, has, under: pick(['none', 'none', 'sort', 'sort', 'each', 'map', 'rep', 'json', 'str', 'refl', 'from', 'red', 'sort2', ...(dom ? ['evt', 'evt'] : [])]), junk: pick(load), after: pick(load), turns: 1 + int(2) });
  }
  return phases;
}
export const source = (phases, probe) => probe
  ? `(() => { const G = ${JSON.stringify(phases)}; const GC = () => { $262.gc(); }, turn = () => null; ${RUNTIME}; let Out = "pending"; main().then((v) => { Out = v; }, (e) => { Out = "throw: " + (e && e.stack || e); }); return { toString() { return Out; } }; })()`
  : `(() => { const G = ${JSON.stringify(phases)}; const GC = (n) => { junk(n); }, turn = () => new Promise((r) => setTimeout(r)); ${RUNTIME}; return main(); })()`;

const plans = (process.env.TIERS || 'off;off;heat=1 exit=0;heat=2;heat=1 exit=100000 saves=0 window=6 trials=1000000 cooldown=1;off;heat=1 exit=0 poison=1').split(';');
const env = t => ({ PATH: process.env.PATH, HOME: process.env.HOME, BLOOD_JS_JIT: t === 'off' ? '0' : 'baseline', BLOOD_JS_TIER: t === 'off' ? '' : t });
function browse(bin, file, tier, html = '') {
  const r = spawnSync(bin, ['eval', '--html', html, '--script', '@' + file, '--settle-ms', '3000'], { encoding: 'utf8', timeout: 30000, killSignal: 'SIGKILL', env: env(tier), maxBuffer: 1 << 28 });
  if (r.signal || r.status) return `crash: ${r.signal || r.status} ${/blood trap[^\n]*/.exec(r.stderr)?.[0] ?? r.stderr.slice(-300)}`;
  return r.stdout.trim();
}
const parse = t => { try { let v = JSON.parse(t); if (typeof v === 'string') v = JSON.parse(v); return Array.isArray(v) && v.length === 2 ? v : undefined; } catch { } };
/// What is wrong with the answer `t`, if `base` is that of the reference.
export function judge(t, base) {
  const v = parse(t); if (!v) return { kind: /heap limit|memory limit/.test(t) ? 'memory' : /^crash: SIGKILL/.test(t) ? 'timeout' : /^crash/.test(t) ? 'crash' : 'broken', text: t.slice(0, 300) };
  if (v[0].length) return { kind: 'bad', text: v[0].slice(0, 4).join(' | ') };
  const b = base && parse(base); if (b) { const has = new Set(v[1]), kept = b[1].filter(i => !has.has(i)); if (kept.length) return { kind: 'kept', text: kept.slice(0, 12).join() }; }
  return { kind: 'ok' };
}
function probeRun(bin, dir, files, tier) {
  const out = [];
  while (out.length < files.length) {
    const from = out.length; fs.writeFileSync(dir + '/list', files.slice(from).map(f => [f, 'eval', '', '', ''].join('\t')).join('\n') + '\n');
    const r = spawnSync(bin, [dir + '/list'], { encoding: 'utf8', timeout: 100000, killSignal: 'SIGKILL', env: env(tier), maxBuffer: 1 << 28 });
    for (const l of r.stdout.split('\n').slice(0, -1)) out.push(JSON.parse(l.slice(l.indexOf('\t') + 1)).replace(/^result: /, ''));
    if (out.length < files.length) { if (r.status === 0) throw Error('short output'); out.push(`crash: ${r.signal || r.status} ${/blood trap[^\n]*/.exec(r.stderr)?.[0] ?? r.stderr.slice(-300)}`); }
  }
  return out;
}
/// Leave out whole phases, then operations, as long as `still` says it shows. The model is not asked again:
/// steps to nodes that are missing now are left out with them.
export async function smaller(phases, still) {
  const fix = ps => { const made = new Set, out = []; for (const p of ps) { const ops = p.ops.filter(o => { if (o[0] === 'new') { made.add(o[1]); return true; } if (o[0] === 'shadow' || o[0] === 'content') { if (!made.has(o[1])) return false; made.add(o[2]); return true; } return o.slice(1).every((x, k) => typeof x !== 'number' || (o[0] === 'tie' || o[0] === 'cut') && k === 2 || (o[0] === 'page' ? made.has(x) : made.has(x))); }); out.push({ ...p, ops }); } return remodel(out); };
  for (let changed = true; changed;) {
    changed = false;
    for (let k = phases.length - 1; k >= 0; k--) { const t = fix(phases.filter((_, i) => i !== k)); if (t.length && await still(t)) { phases = t; changed = true; } }
    for (let size = 64; size >= 1; size >>= 1) for (let k = 0; k < phases.length; k++) for (let i = phases[k].ops.length - size; i >= 0; i -= size) { const t = fix(phases.map((p, q) => q === k ? { ...p, ops: [...p.ops.slice(0, i), ...p.ops.slice(i + size)] } : p)); if (await still(t)) { phases = t; changed = true; } }
    for (let k = 0; k < phases.length; k++) for (const c of [{ under: 'none' }, { junk: 0 }, { after: 0 }, { turns: 1 }, { has: [] }]) { if (JSON.stringify({ ...phases[k], ...c }) === JSON.stringify(phases[k])) continue; const t = phases.map((p, q) => q === k ? { ...p, ...c } : p); if (await still(t)) { phases = t; changed = true; } }
  }
  return phases;
}
/// The ways to every object that lives after each phase, worked out from the operations alone.
export function remodel(phases) {
  const node = new Map, roots = new Set, page = [], none = () => ({ out: [], map: new Map, kids: [] });
  const leave = i => { const n = node.get(i); if (n.up !== undefined) { const k = node.get(n.up).kids; k.splice(k.indexOf(i), 1); n.up = undefined; } const at = page.indexOf(i); if (at >= 0) page.splice(at, 1); };
  return phases.map(p => {
    const ops = p.ops.filter(o => {
      if (o[0] === 'new') { node.set(o[1], { ...none(), kind: o[2] }); return true; }
      const ids = o[0] === 'tie' ? [o[1], o[4]] : o[0] === 'cut' ? [o[1]] : ['shadow', 'content'].includes(o[0]) ? [o[1]] : o[0] === 'drop' ? [] : o.slice(1);
      if (!ids.every(i => node.has(i))) return false;
      const a = node.get(o[1]);
      switch (o[0]) {
        case 'root': roots.add(o[1]); break; case 'drop': roots.delete(o[1]); break;
        case 'tie': if (o[2] === 'priv') a.out = a.out.filter(e => e.type !== 'priv'); if (o[2] === 'lst' && node.get(o[4]).up === undefined) return false; a.out.push({ type: o[2], n: o[3], to: o[4] }); break;
        case 'cut': { const k = a.out.findIndex(e => e.n === o[3]); if (k < 0) return false; a.out.splice(k, 1); break; }
        case 'put': a.map.set(o[2], o[3]); break; case 'add': a.map.set(o[2], undefined); break; case 'del': a.map.delete(o[2]); break;
        case 'app': leave(o[2]); a.kids.push(o[2]); node.get(o[2]).up = o[1]; break; case 'rem': leave(o[1]); break; case 'page': leave(o[1]); page.push(o[1]); break;
        case 'shadow': case 'content': node.set(o[2], { ...none(), kind: o[0], host: o[0] === 'shadow' ? o[1] : undefined }); a[o[0]] = o[2]; break;
      }
      return true;
    });
    const steps = [], seen = new Set, wait = new Map, todo = [], reach = (i, ...how) => { if (!seen.has(i)) { seen.add(i); steps.push([i, ...how]); todo.push(i); } };
    for (const i of roots) reach(i, 'R'); page.forEach((i, k) => reach(i, 'D', k));
    while (todo.length) {
      const i = todo.pop(), n = node.get(i);
      for (const e of n.out) if (e.type !== 'ref') reach(e.to, 'E', i, e.type, e.n);
      for (const [k, v] of n.map) if (v !== undefined) { if (seen.has(k)) reach(v, 'W', i, k); else { if (!wait.has(k)) wait.set(k, []); wait.get(k).push([i, v]); } }
      for (const [m, v] of wait.get(i) ?? []) reach(v, 'W', m, i);
      if (n.up !== undefined) reach(n.up, 'U', i); n.kids.forEach((c, k) => reach(c, 'C', i, k));
      if (n.shadow !== undefined) reach(n.shadow, 'H', i); if (n.host !== undefined) reach(n.host, 'h', i); if (n.content !== undefined) reach(n.content, 'T', i);
    }
    for (const i of seen) for (const e of node.get(i).out) if (e.type === 'ref' && seen.has(e.to)) steps.push([e.to, 'E', i, 'ref', e.n]);
    for (const i of [...node.keys()]) if (!seen.has(i)) node.delete(i);
    for (const n of node.values()) { for (const k of [...n.map.keys()]) if (!seen.has(k)) n.map.delete(k); n.out = n.out.filter(e => seen.has(e.to)); if (n.host !== undefined && !seen.has(n.host)) n.host = undefined; }
    return { ...p, ops, steps, has: p.has.filter(([m, q]) => seen.has(m) && seen.has(q)).map(([m, q]) => [m, q, node.get(m).map.has(q)]) };
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [cmd, first = '0', count = '1', out = 'jsfuzz-weak', jobs = '4', id] = process.argv.slice(2), { BROWSER, BASE, PROBE, BASEPROBE } = process.env;
  const scratch = () => { const d = fs.mkdtempSync('/dev/shm/weak-'); process.on('exit', () => fs.rmSync(d, { recursive: true, force: true })); return d; };
  if (cmd === 'show') console.log(source(graph(+first, count === 'dom'), !!PROBE));
  else if (cmd === 'reduce') {
    // reduce SEED [dom|js] TIER [KIND]
    const d = scratch(), tier = out === 'jsfuzz-weak' ? 'off' : out, run = ps => { fs.writeFileSync(d + '/p.js', source(ps, !!PROBE)); return judge(PROBE ? probeRun(PROBE, d, [d + '/p.js'], tier)[0] : browse(BROWSER, d + '/p.js', tier), BASEPROBE ? probeRun(BASEPROBE, d, [d + '/p.js'], 'off')[0] : BASE ? browse(BASE, d + '/p.js', 'off') : undefined); };
    let ps = graph(+first, count === 'dom'); const want = run(ps); console.error(want); if (want.kind === 'ok') process.exit(1);
    const until = Date.now() + 1000 * (process.env.SECONDS || 90); ps = await smaller(ps, t => Date.now() < until && run(t).kind === want.kind);
    console.error(run(ps)); for (const p of ps) console.log(JSON.stringify(p)); fs.writeFileSync(process.env.SAVE || '/tmp/weak-min.js', source(ps, !!PROBE));
  } else if (id === undefined) {
    fs.mkdirSync(out, { recursive: true }); let crashes = 0;
    const start = j => fork(fileURLToPath(import.meta.url), [cmd, first, count, out, jobs, j]).on('exit', c => { if (c && crashes++ < 100) start(j); });
    for (let j = 0; j < +jobs; j++) start(j);
  } else {
    const d = scratch(), state = `${out}/stats-${id}.json`, stats = fs.existsSync(state) ? JSON.parse(fs.readFileSync(state)) : { next: +id, done: 0, results: {}, base: {}, plans: {} };
    const save = () => fs.writeFileSync(state, JSON.stringify(stats)), note = (r, x) => { stats.results[r.kind] = (stats.results[r.kind] || 0) + 1; if (r.kind !== 'ok') fs.appendFileSync(`${out}/failures-${id}.jsonl`, JSON.stringify({ ...x, ...r }) + '\n'); };
    const size = cmd === 'probe' ? 40 : 1;
    while (stats.next * size < +count && !fs.existsSync(out + '/STOP')) {
      const n = stats.next; stats.next += +jobs; const tier = plans[n % plans.length];
      if (cmd === 'probe') {
        const seeds = Array.from({ length: 40 }, (_, k) => +first + n * 40 + k), files = seeds.map((s, k) => { const f = `${d}/${k}.js`; fs.writeFileSync(f, source(graph(s), true)); return f; });
        const a = probeRun(PROBE, d, files, tier), b = BASEPROBE ? probeRun(BASEPROBE, d, files, 'off') : [];
        seeds.forEach((seed, k) => { stats.done++; note(judge(a[k], b[k]), { seed, tier }); if (b[k]) { const j = judge(b[k]).kind; stats.base[j] = (stats.base[j] || 0) + 1; } });
      } else {
        const seed = +first + n, dom = n % 3 !== 0, f = d + '/p.js'; fs.writeFileSync(f, source(graph(seed, dom)));
        const a = browse(BROWSER, f, tier), b = BASE ? browse(BASE, f, 'off') : undefined; stats.done++; note(judge(a, b), { seed, dom, tier, base: b && judge(b).kind });
        if (b) { const j = judge(b).kind; stats.base[j] = (stats.base[j] || 0) + 1; }
      }
      stats.plans[tier] = (stats.plans[tier] || 0) + size; save();
    }
  }
}
