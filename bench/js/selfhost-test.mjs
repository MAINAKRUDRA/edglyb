// The iteration built-ins from internal text against the natives and node: `node bench/js/selfhost-test.mjs jsbench`.
// jsbench runs each case with the tier off, where the natives answer, and on, and compares the two.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Every run enters over a poisoned stack: see poison_entry in tier_driver.blood.
process.env.BLOOD_JS_TIER = (process.env.BLOOD_JS_TIER ?? '') + ' poison=1';

const methods = ['forEach', 'map', 'filter', 'some', 'every', 'find', 'findIndex', 'findLast', 'findLastIndex', 'reduce', 'reduceRight', 'flatMap'];
// Everything a callback sees and everything that comes out, as text. `make` gives a fresh receiver, `act` is
// what the callback does besides; each runs often enough to be compiled.
const show = `const show = (v) => typeof v === 'string' ? JSON.stringify(v) : Object.is(v, -0) ? '-0' : Array.isArray(v) ? '[' + Array.from({ length: v.length }, (_, i) => i in v ? show(v[i]) : '').join() + ']' : typeof v === 'function' ? 'function' : typeof v === 'object' && v ? Object.prototype.toString.call(v) + JSON.stringify(v) : String(v);`;
const receivers = {
  ints: '[3, 1, 2, 5, 4]', empty: '[]', one: '[7]', holes: '[1, , 3, , 5]', doubles: '[1.5, -0, NaN, 2]', strings: "['a', 'b', '']",
  long: 'Array.from({ length: 300 }, (_, i) => i)', nested: '[[1, 2], 3, [4, [5]], [, 6]]',
  inherited: '(() => { const a = [1, , 3]; Object.setPrototypeOf(a, { __proto__: Array.prototype, 1: 9 }); return a; })()',
  getter: "(() => { const a = [1, 2, 3]; Object.defineProperty(a, 1, { get() { log.push('get'); return 8; } }); return a; })()",
  like: "({ length: 3, 0: 'x', 2: 'z' })", odd: "({ length: '2.9', 0: 1, 1: 2 })", negative: '({ length: -4, 0: 1 })', text: "'hey'", number: '5',
  typed: 'new Uint8Array([4, 0, 9])', sparse: '(() => { const a = [1, 2]; a[5000] = 3; return a; })()', frozen: 'Object.freeze([1, 2, 3])',
  proxy: "new Proxy([1, , 3], { get(t, k, r) { log.push('get ' + String(k)); return Reflect.get(t, k, r); }, has(t, k) { log.push('has ' + String(k)); return k in t; } })",
  species: "(() => { const a = [1, 2, 3]; a.constructor = { [Symbol.species]: function (n) { log.push('new ' + n); this.n = n; } }; return a; })()",
  subclass: '(() => { class A extends Array {} return A.from([1, 2, 3]); })()',
  arguments: '(function () { return arguments; })(1, 2, 3)',
};
const acts = {
  none: '', shrink: 'if (n === 1 && Array.isArray(o)) o.length = 2;', grow: 'if (n < 3 && Array.isArray(o) && !Object.isFrozen(o)) o.push(10 + n);',
  remove: 'if (n === 0 && !Object.isFrozen(o)) try { delete o[1]; } catch (e) { log.push(e.name); }',
  replace: "if (n === 0 && !Object.isFrozen(o) && typeof o === 'object') try { Object.defineProperty(o, 1, { get() { log.push('late'); return 6; }, configurable: true }); } catch (e) { log.push(e.name); }",
  throw: "if (n === 2) throw new RangeError('stop');",
};
const cases = [];
for (const m of methods) for (const [r, make] of Object.entries(receivers)) for (const [k, act] of Object.entries(acts)) {
  const calls = /^reduce/.test(m) ? [['f'], ['f', '100']] : [['f'], ['f', '{ t: 1 }']];
  for (const args of calls) cases.push([`${m} ${r} ${k} ${args.length}`, `
    const f = function (...xs) { const o = xs[xs.length - 1]; log.push(show(xs.slice(0, -1)) + (this === undefined ? '' : show(this))); ${act} n++;
      return ${/^reduce/.test(m) ? 'show(xs[0]).length + n' : m === 'map' ? '-n' : m === 'flatMap' ? '[n, , [n]]' : m === 'forEach' ? 'n' : 'n % 3 === 1 && show(xs[0]) === "q"' }; };
    try { log.push(show(Array.prototype.${m}.call(${make}, ${args.join(', ')}))); } catch (e) { log.push(e.name + (e instanceof RangeError ? e.message : '')); }`]);
}
const extra = {
  collections: `const m = new Map([[1, 'a'], ['k', 2], [NaN, -0], [undefined, null]]), s = new Set([3, 'x', 1.5]); for (let r = 0; r < 4; r++) { m.forEach((v, k, o) => log.push(show(k) + show(v) + (o === m))); s.forEach(function (v, k, o) { log.push(show(v) + show(k) + (o === s) + this.q); }, { q: r }); }
    new Map().forEach(() => log.push('never')); const w = new Map(Array.from({ length: 80 }, (_, i) => [i, i])); let seen = 0; w.forEach((v, k) => { seen++; w.delete(k + 1); if (k === 4) for (let i = 200; i < 420; i++) w.set(i, i); if (k === 210) { w.delete(4); w.set(4, 'again'); } }); log.push(seen, w.size);
    const c = new Set([1, 2, 3]); let n2 = 0; c.forEach((v) => { if (n2++ < 6) { c.delete(v); c.add(v); } }); log.push(n2, [...c].join()); const e = new Map([[1, 1], [2, 2]]); e.forEach((v, k) => { log.push(k); if (k === 1) { e.clear(); e.set(9, 9); } });
    for (const P of [Map, Set]) for (const [t, f] of [[{}, () => 1], [new (P === Map ? Set : Map)(), () => 1], [new P(), 5]]) try { P.prototype.forEach.call(t, f); } catch (x) { log.push(x.name); } log.push(String(Map.prototype.forEach), Set.prototype.forEach.length, Map.prototype.forEach === Set.prototype.forEach);`,
  presence: `const h = [1, , undefined, 4]; for (const k of [0, 1, 2, 3, 4, -1, 1.5, '0', 'length', 'map']) log.push(k in h); const f = Object.freeze([1, 2]); log.push(1 in f, 2 in f); for (let i = 0; i < 30; i++) if (!(i % 4 in h) !== (i % 4 === 1)) log.push('bad' + i);`,
  species2: `class A extends Array { } const plain = [1, 2, 3]; for (let i = 0; i < 9; i++) { log.push(plain.map((x) => x + i).join(), [].map((x) => x).length, plain.filter((x) => x > i).length); } const d = Object.getOwnPropertyDescriptor(Array, Symbol.species); Object.defineProperty(Array, Symbol.species, { get() { return A; }, configurable: true }); for (let i = 0; i < 5; i++) log.push(plain.map((x) => x) instanceof A); Object.defineProperty(Array, Symbol.species, d); for (let i = 0; i < 5; i++) log.push(plain.map((x) => x) instanceof A);
    const k = Array.prototype.constructor; Array.prototype.constructor = { [Symbol.species]: function () { this.own = 1; } }; for (let i = 0; i < 5; i++) log.push(plain.map((x) => x).own); Array.prototype.constructor = k; const own = [1]; own.constructor = undefined; log.push(own.map((x) => x).length);`,
  callable: `for (const m of ${JSON.stringify(methods)}) for (const f of [undefined, null, {}, 1, 'x']) try { [1, 2][m](f); } catch (e) { log.push(m + e.name); }`,
  nullish: `for (const m of ${JSON.stringify(methods)}) for (const v of [undefined, null]) try { Array.prototype[m].call(v, () => 1); } catch (e) { log.push(m + e.name); }`,
  shape: `for (const m of ${JSON.stringify(methods)}) { const f = Array.prototype[m]; const p = Object.getOwnPropertyDescriptor(Array.prototype, m);
    log.push(f.name, f.length, String(f), Object.getOwnPropertyNames(f).join(), 'prototype' in f, p.enumerable, p.writable, p.configurable, JSON.stringify(Object.getOwnPropertyDescriptor(f, 'length')), Object.getPrototypeOf(f) === Function.prototype);
    try { new f(() => 1); } catch (e) { log.push(e.name); } try { log.push(f.caller); } catch (e) { log.push(e.name); } try { class A extends f {} } catch (e) { log.push(e.name); } }`,
  other: `for (const f of [Boolean, String, function () { return this; }.bind(3), async (x) => x, function* () { yield 1; }, new Proxy((x) => x + 1, {}), (x) => (0, eval)('1 + ' + x)])
    log.push([0, 1, 2].map(f).length, [0, 1, 2].filter(f).length, [0, 1, 2].some(f), [0, 1, 2].findIndex(f), [0, 1].reduce(f, 1) === undefined);`,
  patched: `const c = Function.prototype.call, d = Object.defineProperty, h = Reflect.has; Function.prototype.call = () => { throw 1; }; Array.prototype.push = Array.prototype.push;
    const r = [1, 2, 3].map((x) => x * 2).filter((x) => x > 2); Function.prototype.call = c; log.push(r.length, r[0]);`,
  setter: `Object.defineProperty(Array.prototype, 1, { set() { log.push('set'); }, get() { return 'p'; }, configurable: true }); const r = [1, , 3].map((x) => x); const q = [4, 5, 6].filter(() => true); delete Array.prototype[1]; log.push(r.length, r[1], q[1], Object.keys(q).length);`,
  recursion: `const walk = (d) => d === 0 ? 1 : [1, 2].map(() => walk(d - 1)).reduce((a, b) => a + b, 0); log.push(walk(7));
    const deep = (d) => [d].map((x) => x === 0 ? 0 : 1 + deep(x - 1)[0]); log.push(deep(60)[0]); const over = () => [1].forEach(over); try { over(); } catch (e) { log.push(e.name); }`,
  caught: `for (let i = 0; i < 4; i++) try { [1, 2, 3].forEach((x) => { if (x === 2) throw x; log.push(x); }); } catch (e) { log.push('caught ' + e); } finally { log.push('done'); }`,
  big: `const o = { length: 4294967298, 4294967296: 'a' }; Object.defineProperty(o, 4294967297, { value: 'b' }); log.push(Array.prototype.findLast.call(o, (x) => x === 'a'), Array.prototype.findLastIndex.call(o, (x) => x === 'a'));
    try { Array.prototype.map.call(o, (x) => x); } catch (e) { log.push(e.name); }`,
  strict: `function sloppy() { return typeof this; } function tight() { 'use strict'; return typeof this; } log.push([1].map((0, eval)('(' + sloppy + ')')).join(), [1].map(tight).join(), [1].map(tight, 5).join());`,
  frames: `function named() { 'use strict'; return [1].map(function inner() { return new Error('x').stack; }); } const s = named()[0].split('\\n').slice(1).map((l) => l.trim().split(' ')[1]); log.push(s[0].endsWith('inner'), s.length > 1 && s[1].endsWith('named'), /map/.test(s.join()));
    const thrown = (() => { try { [].reduce((a) => a); } catch (e) { return e.stack; } })(); log.push(/reduce \\(/.test(thrown));`,
};
// Sorting: the pairs a comparator is asked about and what comes out, for lengths around every limit, for orders
// that make long runs and gallops, and for comparators that keep no order at all.
const orders = {
  random: '(i) => (i * 7919 + 13) % 1009', rising: '(i) => i', falling: '(i) => -i', equal: '() => 1', saw: '(i) => i % 37', blocks: '(i) => (i >> 5) % 3 * 1000 + i % 32',
  halves: '(i) => i < len / 2 ? i * 2 : (i - (len >> 1)) * 2 + 1', gallop: '(i) => i < len * 0.7 ? i + 500 : i - len',
};
const comparators = {
  plain: '(x, y) => x.k - y.k', greater: '(x, y) => x.k > y.k', constant: '() => 1', minus: '() => -1', nan: '() => NaN', text: '(x, y) => String(x.k - y.k)',
  keyed: '(x, y) => { const f = String.fromCharCode(107); return x[f] - y[f]; }', noise: '(() => { let z = 5; return () => (z = (z * 1103515245 + 12345) & 0x7fffffff) % 3 - 1; })()', coarse: '(x, y) => (x.k >> 4) - (y.k >> 4)', object: '(x, y) => ({ valueOf: () => y.k - x.k })',
};
for (const [o, order] of Object.entries(orders)) for (const [c, compare] of Object.entries(comparators)) for (const m of ['sort', 'toSorted']) {
  cases.push([`${m} ${o} ${c}`, `for (const len of [2, 3, 15, 16, 17, 63, 64, 65, 200, 700]) { const key = ${order}, a = Array.from({ length: len }, (_, i) => ({ k: key(i), i })); let h = 0, calls = 0; const cmp = ${compare};
    const r = a.${m}((x, y) => { calls++; h = (Math.imul(h, 31) + x.i * 1009 + y.i) | 0; return cmp(x, y); }); let g = 0; for (const x of r) g = (Math.imul(g, 33) + x.i) | 0; log.push(len + ':' + calls + ':' + h + ':' + g + (r === a)); }`]);
}
extra.sorting = `const f = (x, y) => x - y; const show2 = (a) => show(a) + a.length; for (const m of ['sort', 'toSorted']) {
    log.push(show2([3, , 1, undefined, 2][m]((x, y) => y - x)), show2([3, 1][m]()), show2([undefined, , undefined][m](() => 1)), show2([1.5, -0, 0, NaN][m]((x, y) => x < y ? -1 : 1)));
    for (const bad of [null, 1, {}, 'x']) try { [1, 2][m](bad); } catch (e) { log.push(e.name); } for (const t of [null, undefined]) try { [][m].call(t, () => 1); } catch (e) { log.push(e.name); }
    log.push(show(Array.prototype[m].call({ length: 3, 0: 3, 1: 1, 2: 2 }, (x, y) => x > y ? 1 : -1)), Array.prototype[m].length, String(Array.prototype[m]));
    try { [3, 2, 1, 5][m]((x, y) => { if (x === 1 || y === 1) throw new RangeError('no'); return x > y ? 1 : -1; }); } catch (e) { log.push(e.message); }
    try { [1, 2][m](() => 1n); } catch (e) { log.push(e.name); } try { [1, 2][m](() => Symbol()); } catch (e) { log.push(e.name); }
    const live = [5, 4, 3, 2, 1]; log.push(show2(live[m]((x, y) => { live.length = 2; live.push(9); return x < y ? -1 : 1; })), show2(live)); const frozen = Object.freeze([2, 1]); try { log.push(show2(frozen[m]((x, y) => x < y ? -1 : 1))); } catch (e) { log.push(e.name); }
    const get = [3, 2, 1]; Object.defineProperty(get, 1, { get() { log.push('get'); return 7; }, set(v) { log.push('set ' + v); }, configurable: true }); log.push(show2(get[m]((x, y) => x < y ? -1 : 1))); }
  const big = Array.from({ length: 3000 }, (_, i) => (i * 7919) % 3001); log.push(big.sort((x, y) => x < y ? -1 : x > y ? 1 : 0).every((x, i) => i === 0 || big[i - 1] < x));`;
for (const [name, text] of Object.entries(extra)) cases.push([name, text]);

const dir = mkdtempSync(join(tmpdir(), 'selfhost-'));
const text = ([, body]) => `(() => { ${show}
  return () => { let out = ''; for (let turn = 0; turn < 6; turn++) { const log = []; let n = 0; ${body}; out = log.join('|'); } return out; }; })()`;
let bad = 0;
// Those node prints otherwise on purpose: Blood's natives do not appear in stacks.
const own = new Set(['frames']);
// This node looks through short arrays in another order than Chrome 151, so these are held against the native only.
let compiled = 0, entered = 0;
const apart = (name) => /^(sort|toSorted) /.test(name);
try {
  // One factory for many cases keeps this to seconds; a mismatch names its case.
  const step = 24, parts = [];
  for (let i = 0; i < cases.length; i += step) parts.push(cases.slice(i, i + step));
  const run = promisify(execFile);
  let next = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (next < parts.length) {
      const number = next++, part = parts[number], file = join(dir, `${number}.js`);
      const script = `'use strict';(() => { const all = [${part.map(text).join(',\n')}]; return () => all.map((f, i) => i + '=' + f()).join('\\n'); })()`;
      writeFileSync(file, script);
      let mine;
      try { mine = (await run(process.argv[2], ['baseline', file, '2', ...process.argv.slice(3)], { maxBuffer: 1 << 28 })).stdout; }
      catch (e) { console.log(`FAILED ${part[0][0]} .. ${part[part.length - 1][0]}: ${String(e.stderr || e).slice(0, 300)}`); bad++; continue; }
      const counts = mine.trim().split('\t').slice(-14).map(Number);
      compiled += counts[3]; entered += counts.slice(6, 11).reduce((x, y) => x + y, 0);
      const a = mine.replace(/^gc[^\n]*\n/gm, '').replace(/(\t\d+){14}\n?$/, '').split('\n'), b = (0, eval)(script)().split('\n');
      part.forEach((c, k) => {
        if (own.has(c[0])) { console.log(c[0], a[k]); return; }
        if (a[k] !== b[k] && !apart(c[0]) && ++bad < 12) console.log(`DIFFERS ${c[0]}\n  blood ${a[k]?.slice(0, 400)}\n  node  ${b[k]?.slice(0, 400)}`);
      });
    }
  }));
} finally { rmSync(dir, { recursive: true }); }
console.log(`${cases.length} cases, ${bad} differ, ${compiled} bytecodes compiled, ${entered} entries`);
// Agreement says nothing about compiled code that never ran.
if (!compiled || !entered) { console.log('FAILED: no compiled code ran'); bad++; }
process.exit(bad ? 1 : 0);
