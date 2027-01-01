// Whole programs for the compiled tier in the browser: several functions,
// classes and closures called from hot loops, with events in mid-loop that
// invalidate what the compiler assumed. One seed is one program, always.
//
// A program is a script whose value is JSON: [checksum, final values, notes].
// Notes (messages, stacks, depths) are engine specific: they are compared
// between the two Blood modes and never with node.

import {callKinds} from './kinds-calls.mjs';

const edge = ['0','-0','1','-1','2','31','32','33','-32','2147483647','-2147483648',
  '2147483648','-2147483649','4294967295','1073741823','1073741824','46341','65536','9007199254740991',
  '0.5','-1.25','1e-310','1e308','NaN','Infinity','-Infinity'];
const odd = ['null','undefined','true','false','""','"0"','"-1"','"foo"','"1.5"','"length"'];
// Operands no compiled guard accepts: some coerce with effects, some throw.
const rare = ['5n','-1n','Symbol.iterator','OV','OS','[]','{}','[7]','(() => 1)','4294967296n'];
export const defaults = { calls:10, methods:10, classes:9, closures:9, recursion:6, args:9, unwind:10,
  shapes:10, accessors:7, numeric:8, arrays:8, resumable:7, dynamic:4, depth:2, long:2, natives:6, loops:7, strings:4,
  builtin:7, wide:3, globals:4, primitives:3, web:4, turns:6,
  early:4, nested:6, chain:4,
  later:9, realms:9, arena:7, frames:5, shadow:7,
  lookup:16, ropes:9, sets:9, instance:8, convert:9, cases:8, forms:9, handlers:7, getters:9, adds:9,
  callbacks:26, sorts:14, walks:6,
  promises:12, asyncgen:9, delegate:9, privates:12, proxies:12, through:12, apps:16, syntax:10, bytes:7, matches:6, shorts:14,
  reenter:10, ends:10, dying:7, lengths:9, making:0, tails:0, literals:0, keys:0, mixed:0, built:0 };

// What every realm of a `realms` program has a copy of, under its own tag.
// Each answer depends on the realm the function belongs to.
export const library = (tag, extra) => `var tag = ${tag}; function lit(i) { return { v: i, t: tag }; } function arr(i) { return [i, i + 1, tag]; }
function chk(o) { return (Object.getPrototypeOf(o) === Object.prototype ? 1 : 0) + (o instanceof Array ? 2 : 0) + (o instanceof Object ? 4 : 0) + (Object.getPrototypeOf(o) === Array.prototype ? 8 : 0); }
function me() { return this === globalThis ? tag : typeof this; } function K(a) { this.a = a; this.r = tag; } K.prototype.get = function() { return this.a + tag; };
var D = class extends K { constructor(a) { super(a); this.d = [a]; } get() { return super.get() + this.d.length; } };
function each(f, n) { let t = 0; for (let i = 0; i < n; i++) t = (t * 3 + (f(i) | 0)) | 0; return t; }
function bounce(f, g, n) { const o = { n }; return n > 0 ? ((f(g, f, n - 1) | 0) + tag + chk(o)) | 0 : tag; }
function boom(i) { if (i % 7 === 3) null.x; if (i % 11 === 5) throw [i]; return i; } function safe(f, i) { try { return f(i); } catch (e) { return e instanceof TypeError ? "T" : e instanceof Array ? "A" : e && e.name || "?"; } }
function glob() { tag = (tag * 3 + 1) | 0; return tag; } function clos(i) { const a = () => [i++, tag]; return a; } function iter(a) { let t = 0; for (const x of a) t = (t + x) | 0; return t; }
function rest(...r) { return chk(r) + r.length; } function args() { return chk(arguments) + arguments.length; } ${extra}`;

export function program(seed, weights = {}) {
  let state = seed >>> 0;
  const int = n => {
    state = (state + 0x6d2b79f5) >>> 0;
    let x = Math.imul(state ^ state >>> 15, state | 1);
    x ^= x + Math.imul(x ^ x >>> 7, x | 61);
    return ((x ^ x >>> 14) >>> 0) % n;
  };
  const pick = a => a[int(a.length)];
  const chance = (a, b) => int(b) < a;
  const table = Object.entries({ ...defaults, ...weights });
  const total = table.reduce((n, [, w]) => n + w, 0);
  const kindOf = () => { let v = int(total); return table.find(([, w]) => (v -= w) < 0)[0]; };

  // Half of the programs keep to what compiled code can do by itself, so it
  // stays in use and the rare event hits running machine code. The others
  // leave compiled code all the time, which exercises exits and retirement.
  const clean = chance(1, 2);
  let serial = 0;
  const fresh = p => p + serial++;
  const strange = () => chance(1, 3) ? pick(rare) : pick(odd);
  const small = () => String(int(12) - 3);
  const lit = () => clean && chance(9, 10) ? pick([small(), small(), small(), '0.5', '2.25', '1073741823', '65536', '100']) : chance(1, 6) ? pick(odd) : chance(1, 2) ? small() : pick(edge);

  // Every scope says what may be read, assigned and called in it. `fuel` caps
  // the work of one evaluation, so nesting loops and calls stays bounded.
  const root = { reads: [], writes: [], funs: [], objs: [], arrs: [], ctors: [], gens: [], fuel: 400,
    args: false, self: false, loop: null, ret: false, strict: false, yields: '', supers: false };
  const inner = (c, more) => ({ ...c, reads: [...c.reads], writes: [...c.writes], funs: [...c.funs], objs: [...c.objs],
    arrs: [...c.arrs], ctors: [...c.ctors], gens: [...c.gens], ...more });

  const bin = clean ? ['+','+','+','-','-','*','&','|','^','<<','>>'] : ['+','+','+','-','-','*','*','/','%','%','|','&','^','<<','>>','>>>'];
  const cmp = ['<','>','<=','>=','==','!=','===','!=='];
  const props = ['x','y','z','w'];

  function args(c, d, want) {
    // Exact mostly; else too few or too many.
    const n = chance(3, 5) ? want : int(want + 3);
    const a = Array.from({ length: n }, () => E(c, d - 1));
    if (chance(1, 14) && c.arrs.length) a.push('...' + pick(c.arrs));
    return a.join(', ');
  }
  function invoke(c, d) {
    const usable = c.funs.filter(f => f.cost < c.fuel);
    if (!usable.length) return E(c, d - 1);
    const f = pick(usable);
    const a = args(c, d, f.n);
    if (f.guard) return `${f.name}(${[String(int(9)), a].filter(Boolean).join(', ')})`;
    if (f.on) return f.on(pick, a, c);
    switch (clean && !chance(1, 12) ? 9 : int(16)) {
      case 0: return `${f.name}.call(${pick(['undefined','null','7','"q"', ...c.objs])}${a ? ', ' + a : ''})`;
      case 1: return `${f.name}.apply(${pick(['undefined', ...c.objs])}, [${a}])`;
      case 2: return `Reflect.apply(${f.name}, ${pick(['undefined', ...c.objs])}, [${a}])`;
      case 3: return `(0, ${f.name})(${a})`;
      case 4: return `${f.name}?.(${a})`;
      default: return `${f.name}(${a})`;
    }
  }
  function place(c) { // something assignable
    const o = c.objs.length ? pick(c.objs) : null, a = c.arrs.length ? pick(c.arrs) : null, k = int(10);
    if (o && k < 3) return `${o}.${pick(props)}`;
    if (a && k < 5) return `${a}[${pick(['i & 3', '0', '1', '2', 'i % 5', ...c.reads.slice(0, 1).map(r => `${r} & 3`)]).replace(/\bi\b/g, c.loop || '1')}]`;
    if (c.args && k === 5) return `arguments[${int(3)}]`;
    if (o && k === 6) return `${o}[${pick(props.map(p => `"${p}"`))}]`;
    return c.writes.length ? pick(c.writes) : o ? `${o}.x` : null;
  }
  function E(c, d) {
    const leaf = () => c.reads.length && chance(4, 5) ? pick(c.reads) : lit();
    if (d <= 0) return leaf();
    const k = int(28);
    if (clean && !chance(1, 12)) {
      if (k < 7) return `(${E(c, d-1)} ${pick(bin)} ${E(c, d-1)})`;
      if (k < 9) return `(${E(c, d-1)} ${pick(cmp)} ${E(c, d-1)} ? ${E(c, d-1)} : ${E(c, d-1)})`;
      if (k < 11) return leaf();
      if (k < 16) return invoke(c, d);
      if (k < 19 && c.objs.length) return `${pick(c.objs)}.${pick(props)}`;
      if (k < 21 && c.arrs.length) return pick([`${pick(c.arrs)}[${c.loop ? c.loop + ' & 3' : int(4)}]`, `${pick(c.arrs)}.length`]);
      if (k < 23 && c.writes.length) return pick([`${pick(c.writes)}++`, `(${pick(c.writes)} = ${E(c, d-1)})`]);
      if (k < 25 && c.ctors.length) { const K = pick(c.ctors); return `new ${K.name}(${args(c, d, K.n)}).x`; }
      if (k < 27 && c.self) return 'this.x';
      return leaf();
    }
    switch (k) {
      case 0: case 1: case 2: case 3: case 4: case 5: return `(${E(c, d-1)} ${pick(bin)} ${E(c, d-1)})`;
      case 6: return `(${E(c, d-1)} ${pick(cmp)} ${E(c, d-1)})`;
      case 7: return `(${E(c, d-1)} ${pick(cmp)} ${E(c, d-1)} ? ${E(c, d-1)} : ${E(c, d-1)})`;
      case 8: return `(${E(c, d-1)} ${pick(['&&','||'])} ${E(c, d-1)})`;
      case 9: return `(${E(c, d-1)} | 0)`;
      case 10: return `(${pick(['- ','~','!','+ '])}${leaf()})`;
      case 11: case 12: case 13: case 14: return invoke(c, d);
      case 15: case 16: if (c.objs.length) return `${pick(c.objs)}.${pick(props)}`; return leaf();
      case 17: if (c.arrs.length) return pick([`${pick(c.arrs)}[${E(c, 0)} & 3]`, `${pick(c.arrs)}.length`, `${pick(c.arrs)}[${c.loop || int(5)}]`]); return leaf();
      case 18: { const p = place(c); return p ? `(${p}${pick(['++','--'])})` : leaf(); }
      case 19: { const p = place(c); return p ? `(${p} ${pick(['=','+=','-=','*=','^=','|='])} ${E(c, d-1)})` : leaf(); }
      case 20: if (c.args) return pick(['arguments.length', `arguments[${int(4)}]`, 'arguments[arguments.length - 1]']); return leaf();
      case 21: if (c.self) return pick(['this.x', 'this.y', '(this.y = ' + E(c, d-1) + ')', 'typeof this']); return leaf();
      case 22: {
        const x = fresh('q'), k = inner(c, { args: false, fuel: c.fuel - 5 });
        k.reads.push(x);
        return pick([`((${x}) => ${E(k, d-1)})(${E(c, d-1)})`, `((${x} = ${E(c, 0)}) => ${E(k, d-1)})()`]);
      }
      case 23: if (c.ctors.length) { const K = pick(c.ctors); return `new ${K.name}(${args(c, d, K.n)}).${pick(['x','y','x'])}`; } return leaf();
      case 24: return `(typeof ${leaf()} === "${pick(['number','string','undefined','object','function','boolean'])}" ? ${E(c, d-1)} : ${leaf()})`;
      case 25: if (c.objs.length) return pick([`("${pick(props)}" in ${pick(c.objs)})`, `${pick(c.objs)}?.${pick(props)}`]); return leaf();
      case 26: if (c.ctors.length && c.objs.length) return `(${pick(c.objs)} instanceof ${pick(c.ctors).name})`; return leaf();
      default: return `(${leaf()} ?? ${leaf()})`;
    }
  }
  // Built-ins the driver runs itself at an exit, and some that throw there.
  function builtin(c) {
    const a = E(c, 1), b = c.reads.length ? pick(c.reads) : '1';
    return pick([`ST.slice(${a}, ${b})`, `ST.slice(${b} & 3)`, `ST.toLowerCase()`, `("A" + ${b}).toLowerCase()`, `ST.startsWith(${pick(['"a"', `"" + ${b}`, '/a/'])})`,
      `MP.get(${b})`, `MP.has(${a})`, `MP.set(${b}, ${a}).size`, `SE.add(${b}).size`, `SE.has(${b})`, `SE.delete(${b})`, `JSON.parse('[1,{"a":' + ${b} + '}]')[1].a`,
      `JSON.stringify({ q: ${b} })`, `JSON.stringify({ toJSON() { mix(3); return ${b}; } })`, `/[0-5]+/.test(${b})`, `RX.exec("a1b2" + ${b})?.index`, `RX.test("a1" + ${b})`,
      `[1, ${b}, 3].join("-")`, `[{ toString() { mix(2); return "t"; } }].join()`, `ST.replace("a", ${b})`, `ST.replace(/[a-c]/g, (e) => { mix(e); ${chance(1, 3) ? 'if (e === "b") throw new Error("rp");' : ''} return "z"; })`,
      `ST.includes("" + ${b})`, `ST.indexOf(${b})`, `ST.repeat(${b} > 9 ? -1 : 1)`, `JSON.parse(${b} === 7 ? "{" : "1")`, `Math.max(${a}, ${b})`, `Math.imul(${a}, ${b})`, `Math.floor(${b})`, `Math.abs(${a})`,
      `String(${b})`, `Number(${b})`, `parseInt(${b})`, `Array.isArray(${b})`, `Object.keys(${c.objs.length ? pick(c.objs) : 'MP'}).length`, `ST.charCodeAt(${b})`, `ST[${b} & 7]`, `ST.at(${b})`, `isNaN(${b})`]);
  }
  const mix = (c, d = 2) => `mix(${E(c, d)});`;

  // An event: something a compiled site took for granted stops being true.
  function event(c) {
    const o = c.objs.length ? pick(c.objs) : null, a = c.arrs.length ? pick(c.arrs) : null, p = pick(props);
    const ways = [];
    if (c.writes.length) { const w = pick(c.writes); ways.push(`${w} = ${lit()};`, `${w} = ${pick(edge)};`, `${w} = ${strange()};`, `${w} = ${pick(rare)};`); }
    if (o) ways.push(
      `Object.defineProperty(${o}, "${p}", { configurable: true, enumerable: true, get() { mix(5); return ${lit()}; }, set(v) { mix(v); } });`,
      `Object.defineProperty(${o}, "${p}", { configurable: true, get() { throw new EvalError("g"); } });`,
      `Object.defineProperty(${o}, "${p}", { configurable: true, writable: false, value: ${lit()} });`,
      `delete ${o}.${p};`, `${o}.${fresh('n')} = ${lit()};`, `delete ${o}.${p}; ${o}.${p} = ${lit()};`,
      `${pick(['Object.freeze','Object.seal','Object.preventExtensions'])}(${o});`,
      `Object.setPrototypeOf(${o}, { ${p}: ${lit()}, m(a) { return a; } });`,
      `${o}.${p} = ${lit()};`, `${o}.${p} = ${strange()};`, `${o}.${p} = ${pick(rare)};`,
      `for (let k = 0; k < 20; k++) ${o}["e" + k] = k;`,
      `Object.prototype.${p} = ${lit()};`,
      `Object.defineProperty(Object.getPrototypeOf(${o}) ?? {}, "${p}", { configurable: true, get() { return ${lit()}; }, set(v) { mix(v); } });`);
    if (a) ways.push(`${a}.push(${lit()});`, `delete ${a}[1];`, `${a}.length = ${int(4)};`, `${a}[${int(20)}] = ${lit()};`,
      `if (!ArrayBuffer.isView(${a})) Object.freeze(${a});`, `${a}[1] = ${pick(edge)};`, `Object.defineProperty(${a}, "2", { configurable: true, get() { return ${lit()}; } });`,
      `${a}.unshift(${lit()});`, `${a}.x = 1;`, `${a}[1] = ${pick(rare)};`, `${a}.length = 4294967295; ${a}.length = 5;`, `${a}[70000] = 1; ${a}.length = 6;`,
      `Object.setPrototypeOf(${a}, { __proto__: Array.prototype, 1: 9, get 2() { mix(5); return 4; } });`, `Array.prototype[1] = ${lit()};`,
      `Array.prototype[Symbol.iterator] = function*() { yield 1; yield 2; };`,
      `{ const ap = Object.getPrototypeOf([][Symbol.iterator]()), old = ap.next; let left = 40; ap.next = function() { if (left > 0) { left--; mix(6); } return old.call(this); }; }`);
    for (const f of c.funs) {
      if (f.swap) ways.push(f.swap(), f.swap());
      else if (f.plain) ways.push(`${f.name} = ${pick([`function(a, b) { return a; }`, `(...r) => r.length`, `Math.max`, `function(a) { "use strict"; return this === undefined ? a : 1; }`,
        `class { constructor(a) { this.x = a; } }`, `function*(a) { yield a; }`, `async (a) => a`, `new Proxy(function(a) { return a; }, {})`, `(function(a, b) { return this.x + (b | 0); }).bind({ x: 3 }, 1)`,
        `undefined`, `{}`, `Object.assign(function(a) { return a; }, { k: 1 })`, `String`, `Number`, `function(a) { throw a; }`, `function(a, b, c, d, e, f, g, h) { return arguments.length + (h === undefined ? 1 : 2); }`])};`);
    }
    for (const K of c.ctors) ways.push(`${K.name}.prototype.${p} = ${lit()};`,
      `Object.defineProperty(${K.name}.prototype, "${p}", { configurable: true, get() { return 9; }, set(v) { mix(v); } });`,
      ...(K.plain ? [`${K.name}.prototype = { x: ${lit()}, y: 2, m(a) { return a; } };`] : []));
    if (cx.events && (!ways.length || chance(1, 3))) return pick(cx.events);
    return ways.length ? pick(ways) : ';';
  }

  function S(c, d) {
    const k = int(24);
    if (k === 22) return chance(1, 2) ? 'trace();' : `mix(${builtin(c)});`;
    if (k === 23) return `mix(${builtin(c)});`;
    if (k < 5) return mix(c, 1 + int(3));
    if (k < 9) { const p = place(c); return p ? `${p} ${pick(['=','=','+=','-=','*=','^=','%='])} ${E(c, 2)};` : mix(c); }
    if (d <= 0) return mix(c, 1);
    switch (k) {
      case 9: case 10: return `if (${E(c, 2)}) { ${S(c, d-1)} } else { ${S(c, d-1)} }`;
      case 11: { const p = place(c); return p ? `${p}${pick(['++','--'])};` : mix(c); }
      case 12: case 13: return attempt(c, d);
      case 14: {
        const e = E(c, 1), keys = [0, 1, 2, 3].slice(int(2));
        const text = chance(1, 4);
        return `switch (${text ? `"k" + (${e} & 3)` : pick([`${e} & 3`, e])}) {\n${keys.map(v => `case ${text ? `"k${v}"` : v}: ${S(c, d-1)}${chance(2, 3) ? ' break;' : ''}`).join('\n')}\n${chance(2, 3) ? `default: ${S(c, d-1)}` : ''}\n}`;
      }
      case 15: case 16: {
        if (c.fuel < 30) return mix(c);
        const n = 2 + int(6), j = fresh('j'), b = inner(c, { fuel: c.fuel / n | 0 });
        b.reads.push(j);
        const body = `${S(b, d-1)}`;
        return pick([`for (let ${j} = 0; ${j} < ${n}; ${j}++) { ${body} }`,
          `for (let ${j} = ${n}; ${j} > 0; ${j}--) { ${body} }`,
          `for (let ${j} = 0; ${j} < ${n}; ${j}++) { ${body} if (${E(b, 1)}) ${pick(['break', 'continue'])}; ${mix(b, 1)} }`]);
      }
      case 17: {
        const v = fresh('v'), b = inner(c, {});
        b.reads.push(v); b.writes.push(v);
        const cap = fresh('h');
        return `{ let ${v} = ${E(c, 1)}; const ${cap} = () => ${pick([`${v}++`, `(${v} += ${E(c, 1)})`, v])}; ${S(b, d-1)} mix(${cap}()); mix(${v}); }`;
      }
      case 18: if (c.ret && chance(1, 2)) return `if (${E(c, 1)}) return ${E(c, 1)};`; return mix(c);
      case 19: if (c.yields) return `mix(${c.yields} ${E(c, 1)});`; return mix(c);
      case 20: if (c.arrs.length && c.fuel > 60) { const v = fresh('v'), b = inner(c, { fuel: c.fuel / 12 | 0, arrs: [] }); b.reads.push(v); return `for (const ${v} of ${pick(c.arrs)}.slice(0, 6)) { ${S(b, d-1)} }`; } return mix(c);
      default: {
        const x = fresh('d'), y = fresh('d');
        return `{ const { ${pick(props)}: ${x} = ${lit()} } = ${c.objs.length ? pick(c.objs) : '{}'}, [${y} = ${lit()}] = [${E(c, 1)}]; mix(${x}); mix(${y}); }`;
      }
    }
  }
  function attempt(c, d) {
    const thrown = pick(['new TypeError("t")', '7', '-0', '"text"', 'null', E(c, 1)]);
    const e = fresh('e'), b = inner(c, {});
    const body = chance(1, 2) ? `if (${E(c, 1)}) throw ${thrown}; ${S(c, d-1)}` : `${S(c, d-1)} ${mix(c, 2)}`;
    const jump = c.jumps && chance(1, 5) ? pick(['break;', 'continue;']) : '';
    const last = pick([`${S(b, d-1)}`, 'mix(3);', jump || 'mix(4);']);
    return pick([`try { ${body} ${jump} } catch (${e}) { note(${e}); ${S(b, d-1)} }`,
      `try { ${body} } catch (${e}) { note(${e}); ${jump} } finally { ${last} }`,
      `try { try { ${body} } finally { ${last} } } catch (${e}) { note(${e}); }`,
      `try { ${body} } catch { ${S(b, d-1)} }`]);
  }

  // ---- declarations ----
  const top = [], cx = root;
  const say = s => top.push(s);
  function variable(value = lit()) { const v = fresh('g'); say(`let ${v} = ${value};`); cx.reads.push(v); cx.writes.push(v); return v; }
  function object() {
    const o = fresh('o'), f = props.slice(0, 1 + int(4));
    if (chance(1, 4)) f.reverse();
    const own = f.map(p => `${p}: ${lit()}`).join(', ');
    say(`let ${o} = ${pick([`{ ${own} }`, `{ ${own} }`, `Object.create({ ${own} })`, `Object.assign(Object.create({ z: 4 }), { ${own} })`])};`);
    cx.objs.push(o); return o;
  }
  function array() {
    const a = fresh('a');
    say(`let ${a} = ${pick(['[1, 2, 3, 4]', '[5, , 7, 8]', `[${lit()}, ${lit()}, ${lit()}]`, '[0.5, 1.5, -0]', 'Array.from({ length: 9 }, (_, n) => n * 3)', 'new Array(4)', '[]', 'new Int32Array(4)', 'new Float64Array([1, 2.5, -0, NaN])', 'new Uint8Array(5)'])};`);
    cx.arrs.push(a); return a;
  }
  // Parameters with defaults and rest now and then; the body sees them all.
  function params(c, n, plain) {
    const names = Array.from({ length: n }, () => fresh('p'));
    const fancy = !plain && chance(1, 3);
    c.reads.push(...names, ...names); c.writes.push(...names);
    const text = names.map((p, k) => fancy && k && chance(1, 2) ? `${p} = ${pick([lit(), names[k-1], 'mix(2)'])}` : p);
    let rest = '';
    if (!plain && chance(1, 5)) { rest = fresh('r'); text.push('...' + rest); c.arrs.push(rest); }
    return { text: text.join(', '), names, simple: !fancy && !rest };
  }
  function body(c, n = 1 + int(3)) {
    return Array.from({ length: n }, () => S(c, 2)).join('\n  ');
  }
  function func(extra = {}) {
    const name = fresh('f'), n = int(4), strict = chance(1, 2);
    const c = inner(cx, { args: true, self: false, ret: true, strict, loop: null, fuel: 90, ...extra });
    c.funs = c.funs.filter(f => f.cost < 60);
    const p = params(c, n);
    const direct = strict && p.simple ? '"use strict"; ' : '';
    if (!direct && chance(1, 4)) c.self = true, c.guardThis = true;
    const tail = c.funs.filter(f => f.plain && f.cost < 60);
    const end = tail.length && chance(1, 3) ? `return ${pick(tail).name}(${args(c, 1, 2)});`
      : chance(1, 10) ? '' : `return ${E(c, 2)};`;
    const text = chance(1, 5) ? null : `function ${name}(${p.text}) {\n  ${direct}${chance(1, 3) ? '' : body(c)}\n  ${end}\n}`;
    if (text) say(text);
    else {
      const k = inner(cx, { fuel: 60, ret: false }), q = params(k, n);
      say(`let ${name} = (${q.text}) => ${E(k, 3)};`);
    }
    const f = { name, n, cost: 40, plain: true };
    cx.funs.push(f);
    return f;
  }
  function klass(parent) {
    const name = fresh('C'), n = 1 + int(3);
    const mk = (self = true, more = {}) => inner(cx, { args: true, self, ret: false, strict: true, loop: null, fuel: 60, funs: cx.funs.filter(f => f.cost < 45), ...more });
    if (!parent && chance(2, 5)) {
      const c = mk(true, { ctors: [] }), p = params(c, n, true);
      const back = pick(['', '', '', `if (${E(c, 1)}) return { x: 1, y: 2 };`, 'return 5;', 'return null;', `mix(new.target === ${name});`]);
      say(`function ${name}(${p.text}) { this.x = ${E(c, 1)}; ${chance(1, 2) ? `this.y = ${E(c, 1)};` : ''} ${back} }`);
      const m = mk(true, { ret: true }), q = params(m, 1);
      say(`${name}.prototype.m = function(${q.text}) { ${S(m, 1)} return ${E(m, 2)}; };`);
      if (chance(1, 3)) say(`${name}.prototype.y = ${lit()};`);
      const K = { name, n, plain: true, base: true }; cx.ctors.push(K); return K;
    }
    const c = mk(true, { ctors: [] }), p = params(c, n);
    const m = mk(true, { ret: true }), q = params(m, 1 + int(2));
    const up = parent ? `super(${args({ ...c, self: false }, 1, parent.n)});` : '';
    const parts = [];
    if (chance(1, 2)) parts.push(`y = ${E(mk(false, { args: false }), 1)};`);
    if (chance(1, 5)) parts.push(`#q = ${lit()}; q() { return this.#q++; }`);
    if (!parent || chance(3, 4)) parts.push(`constructor(${p.text}) { ${up} this.x = ${E(c, 2)}; ${chance(1, 6) ? 'mix(new.target === ' + name + ');' : ''}${chance(1, 8) ? ` if (${E(c, 1)}) return { x: 3 };` : ''} }`);
    parts.push(`m(${q.text}) { ${S(m, 1)} return ${parent ? `super.m(${args(m, 1, 1)}) + ` : ''}${E(m, 1)}; }`);
    if (chance(1, 3)) parts.push(`get z() { return ${E(mk(true, { args: false, ctors: [] }), 1)}; } set z(v) { mix(v); }`);
    if (chance(1, 4)) parts.push(`static s(v) { return ${E(mk(false), 1)}; }`);
    say(`class ${name}${parent ? ` extends ${parent.name}` : ''} {\n  ${parts.join('\n  ')}\n}`);
    const K = { name, n }; cx.ctors.push(K); return K;
  }
  function methodOn(o) {
    const c = inner(cx, { args: true, self: true, ret: true, loop: null, fuel: 60, funs: cx.funs.filter(f => f.cost < 45) }), p = params(c, 1 + int(2));
    const name = pick(['m', 'k']);
    say(`${pick([o, `Object.getPrototypeOf(${o})`])}.${name} = function(${p.text}) { ${S(c, 1)} return ${E(c, 2)}; };`);
    const others = ['function(a) { return this.x; }', '(a, b) => a', 'Math.abs', 'function() { throw new Error("m"); }', 'undefined', '3', 'class {}', 'String.prototype.slice', 'Array.prototype.join', 'Object', 'function() { "use strict"; return this; }', 'new Proxy(function(a) { return a; }, {})', '(function(a) { return a; }).bind(1)'];
    cx.funs.push({ name: `${o}.${name}`, n: p.names.length, cost: 45, on: (pk, a) => `${o}.${name}(${a})`, swap: () => `${o}.${name} = ${pick(others)};` });
  }
  function instance(K) {
    const o = fresh('i'), a = Array.from({ length: K.n }, lit).join(', ');
    say(`let ${o} = new ${K.name}(${a});`);
    cx.objs.push(o);
    cx.funs.push({ name: `${o}.m`, n: 1, cost: 50, on: (pk, x) => `${o}.m(${x})`,
      swap: () => pick([`${K.name}.prototype.m = function(a) { return a; };`, `${o}.m = (a) => 4;`, `${o} = new ${pick(cx.ctors).name}(1, 2);`, `delete ${K.name}.prototype.m;`]) });
    return o;
  }

  // ---- hot loops, one per kind ----
  function hot(kind) {
    const i = fresh('i'), n = kind === 'long' ? 70000 + int(9000) : 24 + int(chance(1, clean ? 2 : 5) ? 900 : 160);
    const c = inner(cx, { loop: i, fuel: kind === 'long' ? 30 : 400, jumps: true });
    c.reads.push(i, i);
    if (kind === 'long') c.funs = c.funs.filter(f => !f.on && f.leaf);
    const lines = [];
    const at = () => `if (${i} === ${pick([3, 5, 8, 17, 33, n >> 1, n - 2])}) { ${event(c)} }`;
    if (chance(3, 4)) lines.push(at());
    const count = kind === 'long' ? 1 : 1 + int(3);
    for (let k = 0; k < count; k++) lines.push(kind === 'long' ? pick([`mix(${E(c, 1)});`, `${cx.writes[0]} = (${E(c, 1)} + ${i}) | 0;`]) : S(c, 2));
    if (kind !== 'long' && c.funs.length) lines.push(`mix(${invoke(c, 2)});`);
    if (chance(1, 4)) lines.push(at());
    const text = lines.join('\n  ');
    const heads = [`for (let ${i} = 0; ${i} < ${n}; ${i}++) {`, `for (let ${i} = ${n}; ${i} > 0; ${i}--) {`,
      `for (let ${i} = 0, end = ${n}; ${i} < end; ++${i}) {`, `for (let ${i} = -${n >> 1}; ${i} <= ${n >> 1}; ${i} += 1) {`,
      `for (let ${i} = 2147483647 - ${n}; ${i} < 2147483647; ${i}++) {`, `for (let ${i} = 0; ${i} < ${n}; ${i} += ${pick(['2', '1.5'])}) {`];
    const loop = `${pick(kind === 'loops' ? heads : heads.slice(0, 3))}\n  ${text}\n}`;
    // On its own, in a function that is itself called again, or guarded per turn.
    switch (kind === 'long' ? 0 : int(4)) {
      case 0: return `try { ${loop} } catch (e) { note(e); }`;
      case 1: { const h = fresh('hot'), times = 2 + int(4); return `function ${h}(t) {\n${loop}\nreturn t;\n}\nfor (let t = 0; t < ${times}; t++) { try { mix(${h}(t)); } catch (e) { note(e); } }`; }
      default: return loop.replace(`\n  ${text}\n`, () => `\n  try { ${text} } catch (e) { note(e); } ${chance(1, 3) ? 'finally { mix(1); }' : ''}\n`);
    }
  }

  function scene(kind) {
    switch (kind) {
      case 'making': case 'tails': case 'literals': case 'keys': case 'mixed': case 'built': callKinds[kind]({ int, pick, chance, fresh, say, cx }); break;
      case 'calls': func(); func(); if (chance(1, 2)) func(); break;
      case 'methods': { const o = object(); methodOn(o); if (chance(1, 2)) methodOn(pick(cx.objs)); func(); break; }
      case 'classes': { const A = klass(); instance(A); const B = klass(A); instance(B); if (chance(1, 3)) instance(klass(B)); break; }
      case 'closures': {
        const f = fresh('mk'), a = fresh('c'), v = fresh('v'), c = inner(cx, { fuel: 40 });
        c.reads.push(v, v, 'p'); c.writes.push(v, v);
        say(`function ${f}(p) { let ${v} = p; ${chance(1, 3) ? `var late = ${lit()};` : ''}
  return [p => ${pick([`${v}++`, `(${v} = ${E(c, 1)})`, `(${v} += p)`])}, function(p) { ${v} = ${E(c, 1)}; return ${v}; }, () => ${v}, () => () => ${v}--]; }`);
        say(`let ${a} = ${f}(${lit()}), ${a}x = ${a}[0], ${a}y = ${a}[1], ${a}z = ${a}[2];`);
        for (const s of ['x', 'y', 'z']) cx.funs.push({ name: a + s, n: 1, cost: 20, plain: true, swap: () => `[${a}x, ${a}y, ${a}z] = ${f}(${lit()});` });
        break;
      }
      case 'recursion': {
        const f = fresh('rec'), c = inner(cx, { args: chance(1, 2), ret: false, fuel: 25, funs: cx.funs.filter(q => q.cost < 25) }), p = params(c, 1);
        const strict = chance(1, 2) ? '"use strict"; ' : '';
        const step = pick([`return ${f}(n - 1, ${E(c, 1)});`, `return ${f}(n - 1, ${E(c, 1)}) + ${E(c, 1)};`,
          `let v = ${E(c, 1)}; ${f}(n - 2, v); return ${f}(n - 1, v);`,
          `try { return ${f}(n - 1, ${E(c, 1)}) } finally { mix(n); }`, `if (n === 2) throw n; try { return ${f}(n - 1, ${E(c, 1)}); } catch (e) { if (n < 5) throw e; return n; }`]);
        say(`function ${f}(n, ${p.text.includes('...') ? p.names[0] : p.text}) { ${strict && p.simple ? strict : ''}if (n <= 0) return ${p.names[0]}; ${step} }`);
        cx.funs.push({ name: f, n: 1, cost: 60, guard: true });
        break;
      }
      case 'args': {
        const f = fresh('f'), strict = chance(1, 3), n = 1 + int(3), c = inner(cx, { args: true, fuel: 60, ret: true, funs: cx.funs.filter(q => q.cost < 45) }), p = params(c, n, strict || chance(1, 2));
        const w = p.names[0];
        say(`function ${f}(${p.text}) { ${strict ? '"use strict";' : ''} ${pick([`${w} = ${E(c, 1)}; mix(arguments[0]);`, `arguments[0] = ${E(c, 1)}; mix(${w});`, `mix(arguments.length); arguments.length = 1;`, `const own = arguments; mix((() => own[1])());`, `mix([...arguments].length);`, `mix(((a) => arguments[0])(9));`])} return ${E(c, 2)}; }`);
        cx.funs.push({ name: f, n, cost: 45, plain: true });
        if (chance(1, 2)) { const g = fresh('f'); say(`function ${g}() { return ${f}.apply(this, arguments); }`); cx.funs.push({ name: g, n, cost: 50, plain: true }); }
        break;
      }
      case 'unwind': {
        const f = fresh('th'), g = fresh('th'), k = 2 + int(6), c = inner(cx, { fuel: 40, funs: cx.funs.filter(q => q.cost < 40) }), v = params(c, 1, true).names[0];
        say(`function ${f}(${v}) { if (${v} % ${k} === 0) throw ${pick([v, 'new Error("u")', '{ x: 1 }', 'undefined'])}; ${mix(c)} return ${E(c, 1)}; }`);
        const e = fresh('e');
        say(`function ${g}(${v}) { ${pick([`return ${f}(${v}) + 1;`, `try { return ${f}(${v}); } finally { mix(${v}); }`,
          `try { ${f}(${v}); } catch (${e}) { note(${e}); ${pick(['', `throw ${e};`, `return ${f}(${v} + 1);`])} } return ${E(c, 1)};`,
          `for (let k = 0; k < 3; k++) { try { ${f}(${v} + k); continue; } catch (${e}) { if (k) break; } finally { mix(k); } } return 1;`,
          `try { try { return ${f}(${v}); } finally { ${pick(['throw 2;', 'return 3;', 'mix(1);'])} } } catch (${e}) { return ${e} === 2; }`])} }`);
        cx.funs.push({ name: f, n: 1, cost: 40, plain: true }, { name: g, n: 1, cost: 50, plain: true });
        break;
      }
      case 'shapes': {
        object(); object();
        const f = fresh('sh'), c = inner(cx, { fuel: 30 }), q = pick(props), r = pick(props);
        say(`function ${f}(o, v) { ${pick([`o.${q} = v; return o.${r};`, `return o.${q} + o.${r};`, `o.${q} += v; o.${r}++; return o.${q};`, `return "${q}" in o ? o.${q} : o[v];`])} }`);
        const shapes = Array.from({ length: 2 + int(5) }, (_, k) => pick([`{ ${q}: ${lit()} }`, `{ a${k}: 1, ${q}: ${lit()}, ${r}: ${lit()} }`, `Object.create({ ${q}: ${lit()} })`, `{ get ${q}() { return ${lit()}; }, set ${q}(v) { mix(v); } }`, `[1, 2]`, '"str"', '7', 'Object.freeze({ x: 1, y: 2 })', `new Proxy({ ${q}: 3 }, {})`]));
        const l = fresh('l'); say(`let ${l} = [${shapes.join(', ')}];`);
        cx.funs.push({ name: f, n: 2, cost: 30, on: (pk, a, k) => `${f}(${l}[${k.loop ? `(${k.loop} >>> 0) % ${shapes.length}` : 0}], ${E({ ...k, fuel: 10 }, 1)})` });
        break;
      }
      case 'accessors': {
        const o = fresh('o'), c = inner(cx, { self: true, ret: false, fuel: 40, funs: cx.funs.filter(q => q.cost < 40) }), p = pick(props);
        say(`let ${o} = { x: ${lit()}, y: ${lit()}, get ${p}() { ${chance(1, 4) ? `if (this.n > 20) throw "ga";` : ''} this.n = (this.n | 0) + 1; return ${E(c, 1)}; }, set ${p}(v) { ${mix(c, 1)} ${chance(1, 2) ? 'this.w2 = v;' : ''} } };`);
        cx.objs.push(o, o); methodOn(o); break;
      }
      case 'numeric': {
        const f = fresh('nu'), c = inner(cx, { fuel: 20, funs: [], ctors: [], objs: [], arrs: [] }), p = params(c, 2, true), k = fresh('k');
        say(`function ${f}(${p.text}) { let ${k} = ${pick(edge)}; for (let z = 0; z < ${3 + int(9)}; z++) { ${k} = ${E(inner(c, { reads: [...c.reads, k, k, 'z'] }), 3)}; } return ${k}; }`);
        cx.funs.push({ name: f, n: 2, cost: 50, plain: true }); variable(pick(edge)); break;
      }
      case 'arrays': {
        const a = array(), f = fresh('ar'), c = inner(cx, { fuel: 30 });
        say(`function ${f}(l, k, v) { ${pick(['l[k] = v; return l[k];', 'return l[k] + l.length;', 'l[l.length] = v; if (l.length > 40) l.length = 3; return l[k];', 'let t = 0; for (let j = 0; j < l.length && j < 50; j++) t += l[j]; return t;', 'let t = 0; for (const v of l) { if (t++ > 50) break; mix(v); } return t;', 'const [a, , b = 5, ...r] = l; return r.length + (a | 0) + (b | 0);', 'let t = 0; for (const j in l) { if (t++ > 50) break; mix(j); } return t;'])} }`);
        cx.funs.push({ name: f, n: 3, cost: 60, on: (pk, x, k) => `${f}(${pick(k.arrs.length ? k.arrs : [a])}, ${k.loop ? `${k.loop} & ${pick([1, 3, 7])}` : pick(['0', '1', '-1', '"1"', '1.5'])}, ${E({ ...k, fuel: 10 }, 1)})` });
        break;
      }
      case 'resumable': {
        const f = fresh('gen'), c = inner(cx, { yields: 'yield', ret: false, fuel: 60, args: true, loop: null }), p = params(c, 1);
        say(`function* ${f}(${p.text}) { ${pick(['', 'try {'])}`);
        const open = top.pop(), closes = open.endsWith('try {');
        say(`${open}\n  for (let t = 0; t < ${3 + int(6)}; t++) { ${S(c, 1)} mix(yield ${E(c, 2)}); }\n ${closes ? '} finally { mix(8); }' : ''} return ${E(c, 1)}; }`);
        const g = fresh('drain');
        say(`function ${g}(v) { let t = 0; ${pick([`for (const x of ${f}(v)) { mix(x); if (t++ > 4) break; }`, `const it = ${f}(v); let r; while (!(r = it.next(t)).done) { t++; mix(r.value); ${pick(['', 'if (t === 3) mix(it.return(5).value);', 'if (t === 3) try { it.throw(new Error("z")); } catch (e) { note(e); }'])} }`, `t = [...${f}(v)].length;`])} return t; }`);
        cx.funs.push({ name: g, n: 1, cost: 120, plain: true });
        if (chance(1, 2)) {
          const h = fresh('as'), k = inner(cx, { yields: 'await', ret: false, fuel: 60, loop: null }), q = params(k, 1);
          say(`async function ${h}(${q.text}) { ${chance(1, 2) ? S(k, 2) : ''} for (let t = 0; t < 4; t++) { mix(await ${E(k, 2)}); ${S(k, 1)} } return ${E(k, 1)}; }`);
          cx.later = [...(cx.later || []), h];
        }
        break;
      }
      case 'dynamic': {
        const f = fresh('dy'), c = inner(cx, { fuel: 40, args: true, funs: cx.funs.filter(q => q.cost < 40) }), v = params(c, 1, true).names[0];
        say(`function ${f}(${v}) { ${pick([
          `eval("${v} = ${v} + 1; var ev = ${small()};"); return ev + ${v};`, `var loc = ${E(c, 1)}; return eval("loc") + 1;`,
          `with ({ x: ${v}, get y() { mix(6); return 2; } }) { x = y + 1; return x; }`,
          `with (${cx.objs.length ? pick(cx.objs) : '{ x: 1 }'}) { ${v} = typeof x === "undefined" ? 1 : x; } return ${v};`,
          `return (0, eval)("typeof ${v}") + ${v};`, `let q = 0; for (let z = 0; z < 5; z++) q += eval("z * 2"); return q;`,
          `return new Function("a", "return a + 1")(${v});`])} }`);
        cx.funs.push({ name: f, n: 1, cost: 70, plain: true }); break;
      }
      case 'depth': {
        const f = fresh('deep'), d = fresh('dep'), pad = pick(['', 'let a = n, b = 1, c = a;', 'const [q, w] = [n, 1];']);
        const strict = chance(1, 3) ? '"use strict";' : '';
        cx.tail = `let ${d} = 0;\nfunction ${f}(n${pick(['', ', b1', ', ...r'])}) { ${strict && pad ? '' : ''}${pad} ${d}++; ${pick([`return ${f}(n + 1) + 1;`, `try { return ${f}(n + 1) + 1; } finally { ${d} += 0; }`, `const v = ${f}(n + 1); return v;`, `return new.target ? 0 : ${f}(n + 1, 1, 2) - 1;`, `return [1].map(() => ${f}(n + 1))[0] + 1;`, `return ${f}.call(this, n + 1) + 1;`])} }
for (let t = 0; t < 3; t++) { try { ${f}(0); } catch (e) { mix(e instanceof RangeError ? 1 : 2); put(e.name + ":" + e.message + ":" + ${d}); } }`;
        func(); break;
      }
      case 'long': {
        const f = fresh('lf'), c = inner(cx, { fuel: 5, funs: [], ctors: [], objs: [] }), p = params(c, 2, true);
        say(`function ${f}(${p.text}) { return ${E(c, 1)}; }`);
        cx.funs.push({ name: f, n: 2, cost: 5, plain: true, leaf: true }); break;
      }
      case 'natives': {
        const f = fresh('na'), c = inner(cx, { fuel: 30, funs: cx.funs.filter(q => q.cost < 40) }), v = params(c, 1, true).names[0], cb = inner(c, { fuel: 10 });
        cb.reads.push('e');
        say(`function ${f}(${v}) { ${pick([
          `return [3, 1, 2].map(e => ${E(cb, 1)}).length;`, `let t = 0; [1, , 3].forEach(function(e, k) { t += e + k; mix(${E(cb, 1)}); }); return t;`,
          `return [5, 2, 9, 1].sort((a, e) => a - e)[${int(4)}];`, `return [1, 2, 3].reduce((a, e) => ${pick(['a + e', E(cb, 1)])}, ${v});`,
          `const m = new Map([[1, ${v}], ["k", 2]]); m.set(${v}, 5); let t = m.size; for (const [k, e] of m) mix(e); return t + (m.get(1) ? 1 : 0);`,
          `return "a-b-c".replace(/[abc]/g, e => { mix(${E(cb, 1)}); return "z"; });`,
          `return JSON.stringify({ a: ${v}, b: [${v}] });`, `return Math.max(${v}, 3) + Math.floor(${v}) + Math.min();`,
          `return Array.from({ length: 3 }, (_, e) => ${E(cb, 1)})[2];`, `return [1, 2, 3].find(e => { if (e === 2 && ${v} === 5) throw new Error("cb"); return e > 1; });`,
          `const o = { valueOf() { mix(4); return ${lit()}; } }; return o ${pick(['+', '*', '<', '=='])} ${v};`,
          `return String(${v}).split("").length;`, `const b = (function(a, e) { return this.x + a; }).bind({ x: 2 }, ${v}); return b(1);`])} }`);
        cx.funs.push({ name: f, n: 1, cost: 60, plain: true }); break;
      }
      case 'turns': {
        // Code is released when a turn ends; heat and descriptors carry over.
        func(); if (chance(1, 2)) methodOn(object()); else instance(klass());
        const t = fresh('turn'), i = fresh('i'), c = inner(cx, { fuel: 200, loop: i }); c.reads.push(i, 'u');
        const wait = pick(['await tick();', 'await tick();', 'await null;', `await new Promise(r => { mix(${invoke(c, 1)}); setTimeout(() => { try { mix(${invoke(c, 1)}); } catch (e) { note(e); } r(); }, 0); });`]);
        cx.turn = `async function ${t}() {\nfor (let u = 0; u < ${3 + int(5)}; u++) {\n for (let ${i} = 0; ${i} < ${pick([4, 20, 90, 400])}; ${i}++) {\n  try { ${S(c, 2)}\n  mix(${invoke(c, 2)}); } catch (e) { note(e); }\n }\n ${wait}\n if (u === ${1 + int(3)}) { ${event(c)} }\n}\n}\ntry { await ${t}(); } catch (e) { note(e); }`;
        break;
      }
      case 'early': {
        // A closure over a binding that is not initialized yet on some call.
        const f = fresh('ea'), v = fresh('v'), e = fresh('e'), at = pick([0, 5, 9, 20, 40]), c = inner(cx, { fuel: 15, funs: [], ctors: [] }), p = params(c, 1, true).names[0];
        say(`function ${f}(${p}) { const g = () => ${v}, h = (q) => { ${v} = q; return q; };
  ${pick([`if (Early++ % 41 === ${at}) try { mix(${pick(['g()', 'h(4)'])}); } catch (${e}) { note(${e}); }`, `if (Early++ % 41 === ${at}) mix(${pick(['g()', 'h(4)'])});`, `for (let k = 0; k < 3; k++) if (Early++ % 97 === ${at}) mix(g());`])}
  ${pick(['let', 'let', 'const', 'class'])} ${v} ${''}= ${E(c, 1)}; for (let k = 0; k < 3; k++) mix(g()); ${pick(['', `try { mix(h(${E(c, 1)})); } catch (${e}) { note(${e}); }`])} return g(); }`.replace(/class (\S+) +=[^;]*;/, 'class $1 { static x = 1; }'));
        cx.early = true;
        cx.funs.push({ name: f, n: 1, cost: 40, plain: true }); break;
      }
      case 'nested': {
        // Handlers inside handlers, with work before, between and after them, no call site shielding the function.
        const f = fresh('ne'), t = fresh('th'), k = 3 + int(9), c = inner(cx, { fuel: 12, funs: [], ctors: [] }), p = params(c, 1, true).names[0];
        say(`function ${t}(a) { if ((a | 0) % ${k} === ${int(3)}) throw a; return a; }`);
        const step = () => pick([`t += ${t}(${p});`, `t += ${t}(${p} + ${int(5)});`, `t = (t + ${E(c, 1)}) | 0;`, 't++;', `if ((${p} & 7) === ${int(8)}) return t;`]);
        const nest = d => { const e = fresh('e'); if (!d) return step(); return `${chance(1, 2) ? step() : ''} ` + pick([`try { ${nest(d - 1)} } catch (${e}) { t += 100; ${chance(1, 4) ? `throw ${e};` : ''} }`, `try { ${nest(d - 1)} } finally { t = (t * 3) | 0; }`, `try { ${nest(d - 1)} } catch (${e}) { ${step()} } finally { t ^= 5; }`]) + ` ${step()} ${chance(1, 3) ? nest(d - 1) : ''}`; };
        const deep = 1 + int(3), e = fresh('e');
        say(`function ${f}(${p}) { let t = 0; try { ${nest(deep)} } catch (${e}) { t += 1000; } return t; }`);
        cx.funs.push({ name: f, n: 1, cost: 40, plain: true });
        const g = fresh('nl'); say(`function ${g}(n) { let r = 0; for (let k = 0; k < 60; k++) r = (r * 3 + ${f}(k + n)) | 0; return r; }\nfor (let k = 0; k < 4; k++) { let r; try { r = ${g}(k); } catch (e) { r = "L"; note(e); } mix(r); }`);
        break;
      }
      case 'chain': {
        // Properties found on, added to and removed from every level of a prototype chain.
        const n = 2 + int(3), o = Array.from({ length: n }, () => fresh('o')), f = fresh('ch'), g = fresh('ch'), q = pick(props), c = inner(cx, { fuel: 20 });
        o.forEach((x, k) => say(`let ${x} = ${k ? `Object.create(${o[k - 1]})` : `{ ${q}: ${lit()} }`};`));
        cx.objs.push(...o);
        const last = o[n - 1], level = () => pick(o);
        say(`function ${f}(o) { return o.${q}; } function ${g}(o, v) { o.${q} = v; return o.${q}; }`);
        cx.funs.push({ name: f, n: 1, cost: 5, on: () => `${f}(${chance(3, 4) ? last : level()})` }, { name: g, n: 2, cost: 5, on: (pk, a, k) => `${g}(${chance(3, 4) ? `Object.create(${o[0]})` : level()}, ${E({ ...k, fuel: 4 }, 1)})` });
        cx.events = [...(cx.events || []), `${g}(${level()}, ${lit()});`, `${g}(${level()}, ${lit()});`, `delete ${level()}.${q};`, `delete ${level()}.${q};`, `Object.setPrototypeOf(${last}, { ${q}: ${lit()} });`, `${level()}.${q} = ${lit()};`];
        break;
      }
      case 'later': {
        // Compiled in one turn, called again in others with collections and changes in between.
        const host = chance(1, 2); if (host) cx.web = true;
        const calls = [() => { func(); func(); }, () => methodOn(object()), () => instance(klass(klass())), () => scene('closures'), () => scene('chain'), () => scene('shapes'), () => scene('globals'), () => scene('early')];
        pick(calls)(); if (chance(1, 2)) pick(calls)();
        const i = fresh('i'), t = fresh('turn'), c = inner(cx, { fuel: 150, loop: i }); c.reads.push(i, 'u');
        const guard = x => `try { ${x} } catch (e) { note(e); }`;
        const one = () => guard(`mix(${invoke(c, 1)});`), burst = () => `for (let ${i} = 0; ${i} < ${pick([1, 2, 4, 30])}; ${i}++) ${guard(`mix(${invoke(c, 2)});`)}`;
        const ways = [`await sleep();`, `await null; ${burst().replace(/^/, '')}`, `await new Promise(r => setTimeout(() => { const ${i} = 1; ${one()} r(); }));`,
          `await Promise.all([1, 2].map(async (u) => { const ${i} = 2; ${one()} await null; ${one()} }));`, `await Promise.resolve().then(() => { const ${i} = 3; ${one()} }).finally(() => { const ${i} = 3; ${one()} });`,
          ...(host ? [`await new Promise(r => { const b = document.createElement("b"); b.addEventListener("click", (e) => { const ${i} = 1; ${one()} r(); }); b.click(); });`,
            `await new Promise(r => requestAnimationFrame(() => { const ${i} = 5; ${one()} r(); }));`, `await new Promise(r => { const m = new MessageChannel(); m.port1.onmessage = (e) => { const ${i} = e.data; ${one()} m.port1.close(); r(); }; m.port2.postMessage(4); });`,
            `await new Promise(r => { const b = document.createElement("b"); new MutationObserver((l, o) => { const ${i} = l.length; ${one()} o.disconnect(); r(); }).observe(b, { attributes: true }); b.id = "q"; });`,
            `dispatchEvent(new CustomEvent("zz")); await sleep();`] : [])];
        const steps = Array.from({ length: 4 + int(6) }, () => `{ const u = ${int(9)}; ${burst()}\n${chance(1, 2) ? `junk(${pick([500, 9000, 60000, 120000])});` : ''} ${pick(ways)}\n${chance(2, 3) ? guard(event(c)) : ''} ${chance(1, 4) ? guard(event(c)) : ''} ${burst()} }`);
        cx.helpers = true;
        cx.turn = `${host && chance(1, 2) ? `addEventListener("zz", () => { const ${i} = 7, u = 1; ${one()} });\n` : ''}${steps.join('\n')}`;
        break;
      }
      case 'realms': {
        cx.helpers = true; cx.realms = true;
        const n = 1 + int(3), w = ['globalThis'], extra = () => { const c = inner(root, { reads: ['a', 'b', 'tag'], writes: ['a'], objs: [], arrs: [], ctors: [], funs: [], fuel: 20 }); return `function calc(a, b) { ${pick(['', '"use strict"; '])}const o = { a, b }, l = [a, b]; for (let k = 0; k < 3; k++) { o.a = ${E(c, 2)}; l[k] = o.a; } return o.a + l.length + chk(l); }`; };
        const libs = Array.from({ length: n + 1 }, (_, k) => library(1000 * k + 7, extra()));
        say(`(0, eval)(${JSON.stringify(libs[0])});`);
        for (let k = 1; k <= n; k++) {
          const v = fresh('w'); w.push(v);
          say(`let ${v}f = document.createElement("iframe"); document.body.append(${v}f); let ${v} = ${v}f.contentWindow; ${v}.eval(${JSON.stringify(libs[k])}); let ${v}h = { ...hold(${v}) };`);
        }
        const shadow = chance(1, 6) ? fresh('sr') : null;
        if (shadow) say(`const ${shadow} = new ShadowRealm(); ${shadow}.evaluate(${JSON.stringify(libs[1])}); const ${shadow}e = ${shadow}.evaluate("(f, n) => each(f, n)"), ${shadow}c = ${shadow}.evaluate("(a, b) => chk({ a }) + chk([b]) + (a | 0)"), ${shadow}g = ${shadow}.evaluate("glob");`);
        const i = fresh('i'), at = () => pick(w), h = () => { const x = at(); return x === 'globalThis' || chance(1, 2) ? x : x + 'h'; };
        const E1 = () => pick([i, i, `${i} & 3`, String(int(9)), '1.5', '"s"']);
        const call = () => pick([`${h()}.lit(${E1()}).t`, `${h()}.chk(${h()}.lit(${i}))`, `${h()}.chk(${h()}.arr(${i}))`, `${h()}.arr(${E1()}).length`, `${at()}.me()`, `(0, ${h()}.me)()`, `new (${h()}.K)(${E1()}).get()`, `new (${h()}.D)(${E1()}).get()`,
          `${h()}.K.prototype.get.call(new (${h()}.K)(${i}))`, `${h()}.each(${h()}.${pick(['glob', 'me', 'rest', 'args', 'calc', 'clos', 'boom'])}, ${1 + int(9)})`, `${h()}.each(q => ${h()}.calc(q, ${i}), 6)`, `${h()}.bounce(${h()}.bounce, ${h()}.bounce, ${1 + int(7)})`,
          `${h()}.safe(${h()}.boom, ${i})`, `${h()}.safe(q => ${h()}.boom(q), ${i})`, `${h()}.boom(${i})`, `${h()}.glob()`, `${h()}.clos(${i})()[1]`, `${h()}.chk(${h()}.clos(${i})())`, `${h()}.iter(${h()}.arr(${i}))`, `${h()}.rest(1, ${i})`, `${h()}.args(1, 2, 3)`, `${h()}.calc(${E1()}, ${E1()})`,
          `${h()}.calc.call(${h()}, ${i}, 2)`, `[1, 2, 3].map(${h()}.calc)[2]`, `${h()}.chk([1].map(${h()}.lit)[0])`, ...(shadow ? [`${shadow}e(q => ${h()}.boom(q & 1), 4)`, `${shadow}c(${i}, 2)`, `${shadow}g()`] : [])]);
        const loop = () => `for (let ${i} = 0; ${i} < ${pick([3, 12, 40, 150])}; ${i}++) { try { ${Array.from({ length: 1 + int(3) }, () => `mix(${call()});`).join(' ')} } catch (e) { mix(e instanceof TypeError); mix(e instanceof Array); mix(e && e.length); note(e); } }`;
        const change = () => { const v = pick(w.slice(1)); return pick([`${v}f.remove(); ${v} = ${v}h;`, `${v}.tag = ${int(99)};`, `Object.defineProperty(${v}, "tag", { configurable: true, get() { return 5; }, set(x) { mix(x); } });`, `${v}.K.prototype.get = function() { return this.r; };`,
          `${v}.Array.prototype[Symbol.iterator] = function*() { yield 40; };`, `${v}.Object.prototype.zz = 1;`, `${v}.lit = ${h()}.lit;`, `${v}.eval(${JSON.stringify(library(int(500), extra()))});`, `${v}h = { ...hold(${v}) };`,
          `${v}f.remove(); ${v}f = document.createElement("iframe"); document.body.append(${v}f); ${v} = ${v}f.contentWindow; ${v}.eval(${JSON.stringify(library(int(500), extra()))});`,
          `await loaded(${v}f, ${JSON.stringify('(0, eval)(' + JSON.stringify(library(int(500), extra())) + ')')}); ${v} = ${v}f.contentWindow;`, `await loaded(${v}f, ${JSON.stringify('(0, eval)(' + JSON.stringify(library(int(500), extra())) + ')')}); ${v} = ${v}f.contentWindow;`]); };
        cx.turn = Array.from({ length: 3 + int(5) }, () => `${loop()}\n${chance(1, 2) ? `junk(${pick([500, 60000])});` : ''} ${pick(['', 'await sleep();', 'await null;', 'await sleep();'])} ${chance(3, 4) ? `try { ${change()} } catch (e) { note(e); }` : ''}`).join('\n');
        break;
      }
      case 'arena': {
        // Many distinct functions run at the bottom of suspended compiled callers.
        const F = fresh('F'), mk = fresh('mk'), d = fresh('dp'), n = pick([12, 30, 80, 200]), depth = 1 + int(12), c = inner(cx, { fuel: 10 });
        cx.helpers = true;
        const text = pick(['let a = { v: x, w: K }, b = [x, K, 3]; for (let j = 0; j < 3; j++) { a.v = a.v + b[1] - j; b[0] = b[0] + a.w; } if (K % 5 === 1 && f) a.v += f(x) | 0; return (a.v + b[0] + a.w) | 0;',
          'let t = K; try { for (let j = 0; j < 4; j++) { t = (t * 3 + x) | 0; if (j === 2 && K % 3 === 0) throw t; } } catch (e) { t = e ^ 1; } finally { t++; } return f && K % 7 === 2 ? t + (f(x) | 0) : t;',
          'const c = () => x++ + K; c(); return (c() + (f && K % 4 === 3 ? f(1) | 0 : 0)) | 0;']);
        say(`const ${mk} = (k) => new Function("x", "f", ${JSON.stringify(text)}.replaceAll("K", k));\nconst ${F} = Array.from({ length: ${n} }, (_, k) => ${mk}(k));`);
        const all = `for (let j = 0; j < ${F}.length; j++) t = (t + ${F}[j](i + j, ${pick(['null', `q => ${F}[(q >>> 0) % ${n}](q)`, `${F}[1]`])})) | 0;`;
        const hop = pick([`${d}(n - 1, i)`, `[n - 1].map(q => ${d}(q, i))[0]`, `(() => { try { return ${d}(n - 1, i); } finally { s ^= n; } })()`, `new (function() { this.r = ${d}(n - 1, i); }).r`.replace('new (function() { this.r', 'new (function Q() { this.r').replace('}).r', '})().r'), `[...(function*() { yield ${d}(n - 1, i); })()][0]`, `JSON.parse("[1]", (k, v) => k === "0" ? ${d}(n - 1, i) : v)[0]`, `"a".replace("a", () => ${d}(n - 1, i)) | 0`]);
        say(`function ${d}(n, i) { ${pick(['', '"use strict"; '])}if (n === 0) { let t = 0; ${all} ${chance(1, 5) ? 'if (i === 6) throw new Error("bottom");' : ''} return t; } const own = [n, { n }], x = i * 0.5; let r = 0; for (let k = 0; k < ${pick([1, 1, 2])} && (k === 0 || n < 3); k++) r = (r + ${hop}) | 0; return (r + own[0] + own[1].n + x) | 0; }`);
        cx.funs.push({ name: d, n: 0, cost: 300, on: (pk, a, k) => `${d}(${int(3)}, ${k.loop || 2})` });
        say(`for (let i = 0; i < ${pick([3, 6, 14])}; i++) { try { mix(${d}(${depth}, i)); } catch (e) { note(e); } ${chance(1, 2) ? `${F}[i] = ${mk}(${n} + i);` : ''} }`);
        break;
      }
      case 'reenter': {
        // Another window compiles many functions while compiled code of this one waits in a step
        // that the driver runs itself and goes on from: a getter on that window, a callback of a
        // native, a conversion. With arena= the addresses that this window goes on with are old.
        cx.helpers = true; cx.realms = true;
        const w = fresh('w'), f = fresh('re'), i = fresh('i'), n = pick([4, 12, 40]), c = inner(cx, { fuel: 20, funs: [], ctors: [], loop: i }); c.reads.push(i);
        say(`let ${w}f = document.createElement("iframe"); document.body.append(${w}f); let ${w} = ${w}f.contentWindow;`);
        say(`${w}.eval(${JSON.stringify(`var made = 0, kept = []; function grow(x) { let t = 0; const g = []; for (let k = 0; k < ${n}; k++) g.push(new Function("x", "const o = { v: x, w: " + (made++ % 97) + " }; let t = 0; for (let j = 0; j < 4; j++) { t = (t * 3 + o.v + o.w + j) | 0; o.v = t & 255; } return t;")); for (let r = 0; r < 3; r++) for (const q of g) t = (t + q(x + r)) | 0; kept = g; return t; }
function old(x) { let t = x | 0; for (const q of kept) t = (t ^ q(t & 31)) | 0; return t; } Object.defineProperty(globalThis, "grown", { configurable: true, get() { return grow(2); }, set(v) { made += grow(v) & 1; } }); var box = { valueOf() { return grow(3) & 255; }, toString() { return "k" + (grow(1) & 3); } };`)});`);
        const near = fresh('re'), step = () => pick([`${w}.grown`, `(${w}.grown = ${i})`, `[${i}, 1].map(q => ${w}.grow(q))[1]`, `+${w}.box`, `(${w}.box * 2)`, `(${w}.box < ${i})`, `("" + ${w}.box).length`, `({ k1: 4, k2: 5 })[${w}.box]`, `[2, 1].sort((a, b) => (${w}.grow(a) & 0) + a - b)[0]`, `JSON.stringify({ toJSON() { return ${w}.grow(${i}) & 7; } }).length`, `"ab".replace("a", () => ${w}.grow(1) & 7).length`, `${near}g.v`, `[3].reduce((a, b) => a + (${w}.grow(b) & 15), 1)`, `${w}.old(${i})`]);
        say(`function ${near}(a) { const l = [a, 2]; l[0] = l[0] * 3 + l[1]; return l[0] | 0; } const ${near}g = { get v() { return ${w}.grow(4) & 1023; } };`);
        say(`function ${f}(n) { const own = { s: 1 }; let t = 0; for (let ${i} = 0; ${i} < n; ${i}++) { ${chance(1, 2) ? `if (${i} % ${pick([2, 5])} === 0) ` : ''}t = (t + (${step()} | 0)) | 0; own.s = (own.s * 3 + ${near}(${i}) + (${E(c, 2)} | 0)) | 0; ${chance(1, 3) ? `t ^= ${step()} | 0; t = (t + ${near}(t & 7)) | 0;` : ''} } return (t + own.s) | 0; }`);
        cx.funs.push({ name: f, n: 0, cost: 400, on: (pk, a, k) => `${f}(${int(4)})` });
        cx.turn = Array.from({ length: 2 + int(4) }, () => `for (let r = 0; r < ${pick([2, 5, 12])}; r++) { try { mix(${f}(${pick([3, 20, 40])})); mix(${w}.old(r)); } catch (e) { note(e); } } ${pick(['', 'await sleep();', 'junk(60000);'])}`).join('\n');
        break;
      }
      case 'ends': {
        // push and pop on arrays of every state: holes that prototypes fill, and arrays that may not grow, shrink or change.
        const f = fresh('en'), A = fresh('L'), i = fresh('i'), mk = k => pick([`[1, 2.5, "s", ${k}]`, '[1, , 3, , ]', '[, , ]', '[]', '[[1], { v: 2 }, null, undefined]', 'Array(5)', 'Array.from({ length: 20 }, (_, q) => q)', '[0.5, -0, NaN]', 'Object.freeze([1, 2, 3])', 'Object.seal([1, 2, 3])', 'Object.preventExtensions([1, 2, 3])', 'Object.defineProperty([1, 2, 3], "length", { writable: false })', 'Object.defineProperty([1, 2, 3], 2, { value: 7, configurable: false, writable: true })', 'Object.defineProperty([1, 2, 3], 2, { configurable: true, get() { mix(4); return 8; } })', 'Object.setPrototypeOf([1, , 3, , ], { 1: "p", 3: "q", pop: Array.prototype.pop, push: Array.prototype.push })', 'Object.setPrototypeOf([4, 5], null)', '(() => { const a = [1]; a[40] = 2; return a; })()', '(() => { const a = [1, 2, 3, 4]; a.length = 2; return a; })()', '{ length: 2, 0: "a", 1: "b", pop: Array.prototype.pop, push: Array.prototype.push }', 'new (class extends Array { pop() { return super.pop() ?? "none"; } })(1, 2, 3)', 'new (class extends Array {})(3)']);
        say(`const ${A} = [${Array.from({ length: 3 + int(8) }, (_, k) => mk(k)).join(', ')}];`);
        const ops = pick([['let v = a.pop(); return v;', 'return a.push(x);'], ['const v = a.pop(); return v === undefined ? a.length : v;', 'a.push(x, 1); return a[a.length - 1];'], ['a.pop(); a.pop(); return a.length;', 'a[a.length] = x; return a.length;'], ['let t = 0; while (a.length > 1 && t < 9) { a.pop(); t++; } return t + a.length;', 'return a.push() + a.push(x);']]);
        ['p', 'u'].forEach((q, k) => { say(`function ${f}${q}(a, x) { ${pick(['', '"use strict"; '])}${ops[k]} }`); cx.funs.push({ name: f + q, n: 2, cost: 20, on: (pk, a, k) => `${f}${q}(${A}[${k.loop ? `(${k.loop} >>> 0) % ${A}.length` : int(3)}] || [], ${k.loop || 3})` }); });
        cx.events = [...(cx.events || []), `Array.prototype[${int(4)}] = "P";`, `Object.defineProperty(Array.prototype, ${int(4)}, { configurable: true, get() { mix(2); return "G"; }, set(v) { mix(v); } });`, `delete Array.prototype[1];`, `Object.prototype[3] = "O";`, `Array.prototype.pop = function() { return this.length; };`, /* V8 lets pop() on an empty frozen array pass */ `if (${A}[1].length) ${pick(['Object.freeze', 'Object.seal', 'Object.preventExtensions'])}(${A}[1]);`, `${A}[${int(3)}] = ${mk(9)};`, `try { ${A}[${int(3)}].length = ${int(5)}; } catch (e) { note(e); }`, `delete ${A}[${int(3)}][1];`];
        say(`for (let r = 0; r < ${pick([3, 8, 30])}; r++) { for (let ${i} = 0; ${i} < ${pick([30, 90])}; ${i}++) { const a = ${A}[${i} % ${A}.length]; try { mix(${f}p(a, ${i})); } catch (e) { note(e); } try { ${chance(1, 2) ? `if (${i} & 1) ` : ''}mix(${f}u(a, ${i})); } catch (e) { note(e); } mix(a.length); } ${cx.events.slice(-9).filter(() => chance(1, 3)).map((e, k) => `if (r === ${1 + k}) { ${e} }`).join(' ')} }`);
        say(`for (const a of ${A}) mix(Array.prototype.join.call(a));`);
        break;
      }
      case 'dying': {
        // Constructors that die and whose cells come back as others, while the sites that asked about them stay.
        const f = fresh('dy'), i = fresh('i'), o = fresh('o');
        cx.helpers = true;
        say(`function ${f}(o, c) { ${pick(['return o instanceof c ? 1 : 0;', 'if (o instanceof c) return 2; return 3;', 'return (o instanceof c) + (o instanceof Object) * 2;'])} } const ${o} = [{}, [], new (class {}), () => 1, Object.create({})];`);
        const ctor = pick(['class { constructor(q) { this.q = q; } }', 'function(q) { this.q = q; }', 'class extends Object {}', '[class {}, function() {}, class extends Array {}][k % 3]']);
        cx.turn = Array.from({ length: 2 + int(4) }, () => `for (let r = 0; r < ${pick([4, 20])}; r++) { for (let k = 0; k < ${pick([8, 40])}; k++) { const C = ${ctor}, x = new C(k); ${pick(['', 'class S extends C {} mix(' + f + '(new S, C));', `C.prototype = ${pick(['{}', `Object.getPrototypeOf(${o}[k % 5])`])}; mix(${f}(x, C));`])} for (let ${i} = 0; ${i} < ${pick([2, 6])}; ${i}++) { mix(${f}(x, C)); mix(${f}(${o}[(${i} + k) % 5], C)); } } ${pick(['junk(3000);', 'junk(60000);', ''])} } ${pick(['await sleep();', 'junk(60000);', 'await null;'])}`).join('\n');
        break;
      }
      case 'lengths': {
        // Strings on both sides of the lengths at which an engine copies, makes a rope or flattens one.
        const f = fresh('le'), v = fresh('s'), i = fresh('i'), L = pick([[11, 12, 13, 15, 16, 17], [254, 255, 256, 257], [1022, 1023, 1024, 1025], [500, 512, 524, 1024, 2048], [1, 1023, 1, 1024, 5000]]), ch = () => pick(['"a"', '"\\u00e9"', '"\\u4e2d"', '"\\ud83d\\ude00"']);
        say(`const ${v} = [${L.map(n => `${ch()}.repeat(${n})`).join(', ')}, "", "b", "0123456789"]; ${v}.push(${v}[0] + ${v}[1], ${v}[1] + ${v}[1] + ${v}[2], "p" + ${v}[2]);`);
        const see = pick(['t.charCodeAt(t.length >> 1)', 't.length + t.charCodeAt(0)', '(t === b + a) + t.length', 't.indexOf("b") + t.length', 't.slice(-3) + t.length', '(t < a + "b") + t.length', '({ [t]: 1 })[a + b] + t.length', 't.split("b").length', '(t + t).length + (t + t).charCodeAt(t.length)', 't.at(-1) + t[1]']);
        say(`function ${f}(a, b) { ${pick([`const t = a + b; return ${see};`, `let t = a; for (let j = 0; j < ${pick([3, 9])}; j++) t += b; return ${see};`, `let t = a; for (let j = 0; j < 5; j++) t = b + t; return ${see};`, `const t = \`\${a}\${b}\${a}\`; return ${see};`, `let t = a + b; ${see}; t += "b"; t = "b" + t + b; return ${see};`, `const u = b + a; const t = u + u; u.charCodeAt(1); return ${see} + "" + (u + "b").length;`])} }`);
        cx.funs.push({ name: f, n: 2, cost: 60, on: (pk, a, k) => `${f}(${v}[${k.loop ? `(${k.loop} >>> 0) % ${v}.length` : int(6)}], ${v}[${int(6)}])` });
        say(`for (let ${i} = 0; ${i} < ${pick([60, 200])}; ${i}++) try { mix(${f}(${v}[${i} % ${v}.length], ${v}[(${i} * 7 + 3) % ${v}.length])); } catch (e) { note(e); }`);
        break;
      }
      case 'shadow': {
        // Several realms inside one runtime, which is where code is shared between them.
        cx.realms = true; cx.helpers = true;
        const n = 1 + int(3), z = [], extra = k => { const c = inner(root, { reads: ['a', 'b', 'tag'], writes: ['a'], fuel: 20 }); return `function calc(a, b) { const o = { a, b }, l = [a, b]; for (let k = 0; k < 3; k++) { o.a = ${E(c, 2)}; l[k] = o.a; } return (o.a | 0) + l.length + chk(l) + chk(o); }
function up(f, n) { const o = { n }; let t = chk(o); for (let i = 0; i < n; i++) { const l = [i, tag]; t = (t * 3 + (f(i) | 0) + chk(l) + l[1]) | 0; } return t; }
function down(f, n) { const l = [n]; if (n <= 0) return tag; return ((f(n - 1) | 0) + chk(l) + tag + l[0]) | 0; } function err(f, i) { try { return f(i); } catch (e) { return e instanceof TypeError ? tag : -1; } }`; };
        say(`(0, eval)(${JSON.stringify(library(7, extra()))});`);
        const names = ['up', 'down', 'calc', 'glob', 'boom', 'err'];
        for (let k = 0; k < n; k++) {
          const v = fresh('z'); z.push(v);
          say(`const ${v} = new ShadowRealm(); ${v}.evaluate(${JSON.stringify(library(1000 * (k + 1) + 7, extra()))}); ${chance(1, 2) ? `${v}.evaluate("let hidden = ${int(50)}; 0");` : ''} const ${v}h = { ${names.map(q => `${q}: ${v}.evaluate("${q}")`).join(', ')}, box: ${v}.evaluate("(a, b) => chk({ a }) + chk([b]) * 16 + (new K(3).get() | 0)"), twice: ${v}.evaluate("(f) => (i) => f(f(i) | 0)") };`);
        }
        const sides = ['globalThis', ...z.map(v => v + 'h')], i = fresh('i'), any = () => pick(sides), far = () => pick(z) + 'h';
        const call = () => pick([`${any()}.up(${any()}.glob, ${2 + int(6)})`, `${any()}.up(q => ${any()}.calc(q, ${i}), ${2 + int(5)})`, `${any()}.up((q) => ${any()}.up(${any()}.boom, 2), 3)`, `${any()}.down((q) => ${any()}.down((p) => ${any()}.down(${any()}.glob, p), q), ${3 + int(4)})`,
          `${any()}.err(${any()}.boom, ${i})`, `${any()}.err((q) => ${any()}.boom(q), ${i})`, `${any()}.calc(${i}, 2)`, `${far()}.box(${i}, 1)`, `${far()}.twice(${any()}.glob)(${i})`, `${any()}.glob()`, `${any()}.boom(${i})`, `[3, 1, 2].map(${any()}.${pick(['glob', 'boom'])})[1]`, `${pick(z)}.evaluate("glob() + ${int(9)}")`, `chk([1]) + chk({ ${i} })`]);
        const loop = () => `for (let ${i} = 0; ${i} < ${pick([4, 15, 60, 200])}; ${i}++) { try { ${Array.from({ length: 1 + int(3) }, () => `mix(${call()});`).join(' ')} } catch (e) { mix(e instanceof TypeError ? 1 : 2); note(e); } }`;
        const change = () => pick([`${pick(z)}.evaluate("tag = ${int(90)}; 0");`, `${pick(z)}.evaluate("K.prototype.get = function() { return 1; }; 0");`, `${pick(z)}.evaluate("Array.prototype[Symbol.iterator] = function*() { yield 4; }; 0");`, `${pick(z)}.evaluate("Object.defineProperty(globalThis, 'tag', { get() { return 3; }, set(v) {}, configurable: true }); 0");`, `Object.prototype.zz = 1;`, `${pick(z)}.evaluate(${JSON.stringify(extra() + ';0')});`, `tag = ${int(50)};`]);
        cx.turn = Array.from({ length: 2 + int(5) }, () => `${loop()}\n${pick(['', 'await sleep();', 'junk(60000);', 'await null;'])} ${chance(2, 3) ? `try { ${change()} } catch (e) { note(e); }` : ''}`).join('\n');
        break;
      }
      case 'frames': {
        // Documents replaced while their timers are pending. What those do is
        // not compared; what the parent gets from the new one is.
        cx.web = true; cx.helpers = true; func();
        const v = fresh('w'), i = fresh('i'), c = inner(cx, { fuel: 60, loop: i }); c.reads.push(i);
        const doc = k => `var tag = ${k}, scratch = 0; let secret = ${k + 1}; function work(n) { const o = { v: 0 }; for (let i = 0; i < n; i++) { o.v = (o.v * 3 + i + secret) | 0; } scratch = o.v; return o.v; } class Q { constructor(a) { this.a = a; } m() { return this.a + secret; } } function make(a) { return new Q(a).m(); }
work(${pick([4, 40, 400])}); ${pick(['', `setTimeout(() => work(200), 0); setTimeout(() => work(50), 1);`, `setInterval(() => work(90), 1);`, `(async () => { for (;;) { work(20); await new Promise(r => setTimeout(r)); } })();`, `parent.poke = () => work(30);`, `addEventListener("unload", () => work(60)); addEventListener("pagehide", () => make(3));`])}`;
        say(`const ${v}f = document.createElement("iframe"); document.body.append(${v}f); let ${v}, ${v}old = [];`);
        cx.turn = Array.from({ length: 2 + int(5) }, (_, k) => `await loaded(${v}f, ${JSON.stringify(doc(int(90)))}); ${v} = ${v}f.contentWindow;
for (let ${i} = 0; ${i} < ${pick([3, 9, 60])}; ${i}++) { try { mix(${v}.work(${i} & 7)); mix(${v}.make(${i})); mix(${v}.tag); mix(${invoke(c, 1)}); ${chance(1, 2) ? `for (const q of ${v}old) mix(q(${i} & 3));` : ''} } catch (e) { note(e); } }
${pick([`${v}old.push(${v}.work);`, `${v}old.push(${v}.make, ${v}.work);`, 'await sleep(2);', 'await sleep();', 'junk(60000);', `try { mix(typeof poke === "function" ? poke() : 0); } catch (e) { note(e); }`, `${v}.location.reload(); await sleep(3);`])}`).join('\n') + `\n${chance(1, 2) ? `${v}f.remove(); await sleep(2); for (const q of ${v}old) try { mix(q(3)); } catch (e) { note(e); }` : ''}`;
        break;
      }
      case 'lookup': {
        // Any number of shapes and keys through one site, so facts come from the shared table, and then stop being true.
        const n = pick([6, 14, 40]), L = fresh('L'), B = fresh('B'), i = fresh('i'), keys = pick([['x', 'y', 'z', 'w'], ['x', 'length', 'name', 'toString', 'constructor'], ['0', '1', 'x', '-1', '1.5'], Array.from({ length: 24 }, (_, k) => 'k' + k)]);
        const K = fresh('K'), f = n => `${n}${L}`, val = () => pick([lit(), small(), small(), '"v"']);
        say(`const ${K} = ${JSON.stringify(keys)}${chance(1, 4) ? '.concat([Symbol.toStringTag, Symbol("own")])' : ''}, ${B} = { ${pick(props)}: ${val()} }, ${L} = [];`);
        say(`for (let n = 0; n < ${n}; n++) { const o = ${pick([`n & 1 ? Object.create(${B}) : {}`, `n % 3 === 0 ? Object.create(${B}) : n % 3 === 1 ? { x: n, y: 1 } : [n]`, `n % 4 === 0 ? function(a, b) {} : n % 4 === 1 ? Object.create(null) : n % 4 === 2 ? Object.create(Object.create(${B})) : new (class Z { z = n; })`])}; for (let k = 0; k < n % 7; k++) try { o[${K}[(n * 5 + k) % ${K}.length]] = k; } catch {} ${L}.push(o); }`);
        if (chance(1, 3)) say(`for (let k = 0; k < 70; k++) ${L}[0]["d" + k] = k; delete ${L}[0].d5;`);
        if (chance(1, 3)) say(`${L}.push("str", 5, ${pick(['new Proxy({ x: 1 }, {})', 'new String("ab")', 'new Uint8Array(3)', '(function() { return arguments; })(1, 2)', 'Object.freeze({ x: 1 })', 'Object.preventExtensions({ y: 2 })'])});`);
        const ops = { get: 'return o[k];', in: 'return k in o;', own: pick(['return Object.prototype.hasOwnProperty.call(o, k);', 'return Object.hasOwn(o, k);', 'return o.hasOwnProperty(k);']), set: `${chance(1, 3) ? '"use strict"; ' : ''}o[k] = v; return o[k];`, del: 'return delete o[k];', dot: `return o.${pick(props)};`, put: `o.${pick(props)} = v; return o.${pick(props)};`, walk: `let t = ""; for (const q in o) { t += q; ${pick(['', '', 'if (t.length === 3) delete o[k];', 'if (t.length === 2) o[k] = v;', 'if (t.length > 40) break;'])} } return t;` };
        const use = Object.keys(ops).filter(() => chance(3, 5)); if (!use.length) use.push('get', 'in');
        for (const q of use) say(`function ${f(q)}(o, k, v) { ${ops[q]} }`);
        const some = c => `${L}[${pick([`(${c} >>> 0) % ${L}.length`, `(${c} * 7 >>> 0) % ${L}.length`, '0', '1'])}]`, key = c => pick([`${K}[(${c} >>> 0) % ${K}.length]`, `${K}[(${c} * 3 >>> 0) % ${K}.length]`, `"" + ${K}[1]`, `("k" + (${c} & 7))`, '"x"']);
        for (const q of use) cx.funs.push({ name: f(q), n: 3, cost: 20, on: (pk, a, k) => `${f(q)}(${some(k.loop || '3')}, ${key(k.loop || '2')}, ${E({ ...k, fuel: 5 }, 1)})` });
        const cap = c => `Object.${pick(['defineProperty', 'defineProperty'])}(${pick([B, B, `${L}[${int(6)}]`, 'Object.prototype'])}, ${K}[${int(4)}], { configurable: true, ${pick(['get() { return 5; }, set(v) { mix(v); }', 'get() { return 6; }', `value: ${val()}, writable: false`, `value: ${val()}, writable: true, enumerable: true`])} });`;
        cx.events = [...(cx.events || []), ...Array.from({ length: 3 }, cap), `${B}[${K}[${int(4)}]] = ${val()};`, `delete ${B}[${K}[${int(4)}]];`, `Object.prototype[${K}[${int(4)}]] = ${val()};`, `delete Object.prototype[${K}[${int(4)}]];`, `Object.setPrototypeOf(${L}[${int(6)}], ${pick([B, 'null', '{ x: 7 }', '[]'])});`, `Object.setPrototypeOf(${B}, ${pick(['null', '{ y: 8 }'])});`, `${pick(['Object.freeze', 'Object.preventExtensions', 'Object.seal'])}(${L}[${int(6)}]);`, `Array.prototype[${K}[${int(3)}]] = ${val()};`, `Function.prototype.zz = 1;`, `${L}[${int(6)}] = { ${pick(props)}: 1, 2: ${val()} };`, `String.prototype[${K}[${int(4)}]] = 3;`];
        // The table sees most of the facts here, before and after each change.
        say(`for (let r = 0; r < ${4 + int(5)}; r++) { for (let ${i} = 0; ${i} < ${pick([30, 90, 250])}; ${i}++) { try { ${use.map(q => `mix(${f(q)}(${some(i)}, ${key(i)}, ${i}));`).join(' ')} } catch (e) { note(e); } } try { ${cx.events.slice(-14).filter(() => chance(1, 2)).map((e, k) => `if (r === ${k % 6}) { ${e} }`).join(' ')} } catch (e) { note(e); } }`);
        break;
      }
      case 'getters': {
        // Accessors found on prototypes by a hot read, then shadowed, replaced or removed at any level.
        const K = [fresh('G'), fresh('G'), fresh('G')], f = fresh('gt'), o = fresh('i'), q = pick(['v', 'w', 'v']), c = inner(cx, { self: true, fuel: 15, funs: [], ctors: [] });
        say(`class ${K[0]} { constructor() { this.x = 1; this.y = 2; } get ${q}() { ${pick(['return this.y;', `return ${E(c, 1)};`, 'mix(1); return this.x | 0;', 'throw 5;'])} } set ${q}(v) { ${pick(['this.y = v;', 'mix(v);'])} } } class ${K[1]} extends ${K[0]} {} class ${K[2]} extends ${K[1]} {}`.replace('this.x = 1; ', q === 'x' ? '' : 'this.x = 1; '));
        say(`let ${o} = new ${pick(K)}, ${o}b = new ${K[2]}; function ${f}(o) { return o.${q}; } function ${f}s(o, v) { o.${q} = v; return o.y; } function ${f}m(o) { return o.${q} + o.y; }`);
        for (const n of [f, f + 's', f + 'm']) cx.funs.push({ name: n, n: 1, cost: 20, on: (pk, a, k) => `${n}(${chance(3, 4) ? o : o + 'b'}, ${k.loop || 1})` });
        const lvl = () => pick([...K.map(k => k + '.prototype'), `${o}`]);
        cx.events = [...(cx.events || []), ...Array.from({ length: 5 }, () => `Object.defineProperty(${lvl()}, "${q}", { configurable: true, ${pick(['get() { return 50; }', 'get() { return 51; }, set(v) { mix(v); }', 'value: 9, writable: true', `value: ${lit()}`])} });`), `delete ${lvl()}.${q};`, `delete ${K[0]}.prototype.${q};`, `Object.setPrototypeOf(${K[1]}.prototype, { get ${q}() { return 3; } });`, `${o} = new ${pick(K)};`];
        for (const [k, e] of cx.events.slice(-9).entries()) if (chance(1, 3)) say(`for (let r = 0; r < ${pick([5, 20, 90])}; r++) { try { mix(${f}(${o})); mix(${f}m(${o}b)); ${k & 1 ? `mix(${f}s(${o}, r));` : ''} } catch (e) { note(e); } } try { ${e} } catch (e) { note(e); }`);
        say(`for (let r = 0; r < 9; r++) try { mix(${f}(${o})); mix(${f}m(${o}b)); } catch (e) { note(e); }`);
        break;
      }
      case 'adds': {
        // A site that adds a property, then a prototype that has something to say about it,
        // or an object that is itself a prototype others have been read through.
        for (let r = 0, n = 2 + int(4); r < n; r++) {
          const T = fresh('ad'), q = pick(['n', 'x', 'k']) + r, base = chance(1, 2), mk = base ? `Object.create(${T}B)` : pick(['{}', '{ a: 1 }', 'new (class { b = 2; })', '[]']), on = base ? `${T}B` : 'Object.prototype', sure = pick([3, 9, 30]);
          say(`const ${T}B = { b: 1 }; function ${T}(o, v) { ${chance(1, 3) ? '"use strict"; ' : ''}${pick([`o.${q} = v;`, `o.${q} = v;`, `o["${q}"] = v;`, `o[${T}K] = v;`, `o.a2 = 1; o.${q} = v;`])} return o; } const ${T}K = "${q}"; function ${T}g(o) { return o.${q}; } function ${T}i(o) { return "${q}" in o; }`);
          say(`{ const m = ${mk}, c = Object.create(m); for (let i = 0; i < ${sure}; i++) { ${T}(${mk}, i); mix(${T}g(c)); mix(${T}i(c)); }
  try { ${pick([`Object.defineProperty(${on}, "${q}", { configurable: true, set(v) { mix(v); }, get() { return 6; } });`, `Object.defineProperty(${on}, "${q}", { configurable: true, value: ${lit()}, writable: false });`, `${T}(m, ${lit()});`, `${T}(m, 5); mix(${T}g(c)); delete m.${q};`, `Object.defineProperty(${on}, "${q}", { configurable: true, get() { return 4; } });`, `${on}.${q} = 3;`, `Object.preventExtensions(m); ${T}(m, 1);`, `Object.setPrototypeOf(${base ? on : 'm'}, { set ${q}(v) { mix(8); } });`])} } catch (e) { note(e); }
  for (let i = 0; i < 4; i++) try { mix(${T}g(c)); mix(${T}i(c)); const o = ${T}(${mk}, i); mix(Object.keys(o).join()); mix(${T}g(o)); } catch (e) { note(e); } delete ${on}.${q}; mix(Object.keys(${T}(${mk}, 2)).length); }`);
        }
        func(); break;
      }
      case 'shorts': {
        // slice, concat, spread, at and the searches on short arrays, which copy or search in place as long as
        // nothing a script could have changed has been changed.
        const A = fresh('sh'), f = fresh('sf'), n = pick([0, 1, 3, 7, 31, 32, 33, 47, 48, 49, 64, ...(chance(1, 5) ? [4095, 4096, 4097] : [])]), el = pick(['i', 'i', 'i % 5', '"k" + i % 7', 'i * 0.5', 'i % 4 ? i : undefined', 'i % 6 ? i : NaN', 'i % 3 ? i : -0', '[i]', 'i % 9 === 8 ? null : i', 'i > 2 ? 3n : i']);
        const mk = pick(['a', 'a', 'a', '(() => { delete a[1]; delete a[a.length - 1]; return a; })()', '(() => { a.length += 2; return a; })()', '(() => { a.extra = 1; return a; })()', 'Object.freeze(a)', '(() => { class S extends Array {} return S.from(a); })()', '(() => { a.constructor = { [Symbol.species]: function(n) { mix(n); return []; } }; return a; })()', '(() => { a[Symbol.isConcatSpreadable] = false; return a; })()', '(() => { Object.defineProperty(a, 2, { configurable: true, enumerable: true, get() { mix("g"); a.length = 3; return 7; } }); return a; })()', '({ length: a.length, 0: 1, 2: 3, [Symbol.isConcatSpreadable]: true })', '(function() { return arguments; })(...a.slice(0, 50))', 'new Proxy(a, {})', 'Object.setPrototypeOf(a, { __proto__: Array.prototype, 1: "pr" })', '"abcabc"']);
        const k = () => pick(['i', '-i', '0', '1', '-1', '-2', '2', '32', '48', 'undefined', '1.5', '"1"', 'NaN', '-0', '2147483648', '-Infinity', 'null', '{ valueOf() { mix("vo"); return 1; } }', '(a.length = 1, 0)']), w = () => pick(['i', '3', '"k3"', 'undefined', 'NaN', '-0', '0', 'null', '1.5', '3n', 'a[1]', '[1]', '""']);
        const P = m => pick([`a.${m}`, `a.${m}`, `a.${m}`, `Array.prototype.${m}.call`]), call = (m, x) => { const q = P(m); return q.endsWith('call') ? `${q}(a${x ? ', ' + x : ''})` : `${q}(${x})`; };
        const op = () => pick([call('slice', ''), call('slice', k()), call('slice', k() + ', ' + k()), call('slice', k() + ', ' + k()), call('concat', ''), call('concat', 'a'), call('concat', '[1, , 3], ' + w() + ', a'), `[].concat(a, ${w()})`, call('indexOf', w()), call('indexOf', w()), call('includes', w()), call('includes', w()), call('includes', w() + ', ' + k()), call('indexOf', w() + ', ' + k()), call('lastIndexOf', w()), call('at', k()), call('at', k()), '[...a]', '[1, ...a, 2]', '[...a, ...a]', '[...a, ...[i, , 5], ...new Set(a)]', '((...r) => r)(...a)', 'Math.max(...a)', '[...a.slice(1, 3), i]', '((x, ...r) => r.length)(...a, i)', `a.slice().indexOf(${w()})`]);
        say(`function ${A}(i0) { const a = Array.from({ length: ${n} }, (_, i) => ${el}); return ${mk}; } const ${A}t = v => { mix(v); if (v && typeof v === "object") { mix(v.length); mix(v.constructor === Array); for (let q = 0; q < v.length && q < 60; q++) { mix(q in v); mix(v[q]); } } };`);
        say(`function ${f}(a, i) { ${Array.from({ length: 2 + int(3) }, () => `try { ${A}t(${op()}); } catch (e) { note(e); }`).join(' ')} return 1; }`);
        const big = n > 100; say(`for (let r = 0; r < ${big ? 12 : pick([8, 90, 200])}; r++) ${f}(${A}(r), r % 9);`);
        if (!big) cx.funs.push({ name: f, n: 2, cost: 300, on: (pk, a, q) => `${f}(${chance(1, 2) ? A + '(1)' : '[1, 2, 3]'}, ${q.loop || 2} & 7)` });
        cx.events = [...(cx.events || []), `Array.prototype[1] = "P";`, `Object.defineProperty(Array.prototype, 3, { configurable: true, get() { mix("pg"); return 4; }, set(v) { mix("ps"); } });`, `Array.prototype[Symbol.isConcatSpreadable] = false;`, `Object.prototype[Symbol.isConcatSpreadable] = true;`, `Object.defineProperty(Array, Symbol.species, { configurable: true, get() { mix("sp"); return Array; } });`, `Object.defineProperty(Array, Symbol.species, { configurable: true, value: undefined });`, `Array.prototype.constructor = Object;`, `delete Array.prototype.constructor;`, `Array.prototype[Symbol.iterator] = function*() { yield 1; yield 2; };`, `{ const ip = Object.getPrototypeOf([][Symbol.iterator]()), old = ip.next; let left = 30; ip.next = function() { if (left-- > 0) mix("n"); return old.call(this); }; }`, `Array.prototype.slice = function() { return "S"; };`, `delete Array.prototype.includes;`, `Object.setPrototypeOf(Array.prototype, { 2: "deep" });`];
        // The same work again after each of a few of these, so the facts are in use when they stop being true.
        for (const e of cx.events.slice(-13).filter(() => chance(1, 4)).slice(0, 2)) say(`try { ${e} } catch (e) { note(e); } for (let r = 0; r < ${big ? 3 : 20}; r++) ${f}(${A}(r), r % 9);`);
        break;
      }
      case 'promises': {
        // Promise reactions are callbacks that enter compiled code from the job queue. The order they run in is compared.
        const P = fresh('pr'), i = fresh('i'), c = inner(cx, { fuel: 20, funs: [], ctors: [] }); c.reads.push('v', 'v', 'i');
        const cb = () => pick([`v => { mix(v); return ${E(c, 1)}; }`, `function(v) { mix(typeof this); mix(v); return ${E(c, 1)}; }`, `v => { if ((v | 0) % 3 === 1) throw new TypeError("r" + v); return v + 1; }`, `v => Promise.resolve(v).then(w => w * 2)`, `v => ({ then(ok, no) { mix("then"); ${pick(['ok(v)', 'no(v)', 'ok(v); ok(9); no(8)', 'throw v', 'ok({ then(o) { o(4); } })'])}; } })`, `${P}cb`, 'null', '5', `v => { mix(v); return new Promise(r => setTimeout(() => r(v), 0)); }`, `v => { throw v; }`, `v => [1, 2, 3].map(q => q + (v | 0)).length`]);
        const start = () => pick(['Promise.resolve(i)', 'Promise.reject(i)', 'new Promise(r => r(i))', 'new Promise((r, no) => { mix(1); if (i & 1) no(i); else r(i); r(9); })', 'new Promise(() => { throw i; })', 'Promise.resolve({ then(r) { r(i); } })', '(async () => i)()', 'Promise.try?.(() => i) ?? Promise.resolve(i)']);
        const chain = () => start() + Array.from({ length: 1 + int(4) }, () => pick([`.then(${cb()})`, `.then(${cb()})`, `.then(${cb()}, ${cb()})`, `.catch(${cb()})`, `.finally(${pick(['() => { mix("f"); }', '() => { throw "ff"; }', '() => 5', 'function() { mix(arguments.length); }'])})`])).join('');
        say(`function ${P}cb(v) { mix(v); return (v | 0) + 1; } function ${P}(i) { return ${chain()}; } function ${P}b(i) { return ${chain()}; }`);
        const many = pick(['all', 'allSettled', 'any', 'race']), settle = x => `await ${x}.then(v => { mix(v && v.length); mix(typeof v === "object" ? JSON.stringify(v) : v); }, e => { mix(e && e.name); mix(e && e.errors && e.errors.length); })`;
        cx.turn = `for (let ${i} = 0; ${i} < ${pick([3, 12, 70])}; ${i}++) { ${settle(`${P}(${i})`)}; ${chance(1, 2) ? `${P}b(${i}).catch(() => {});` : ''} }\n${settle(`Promise.${many}([${P}(1), ${P}b(2), 3, ${P}(4)])`)};\n${chance(1, 2) ? `{ const S = class extends Promise { constructor(f) { super(f); mix("S"); } }; ${settle(`S.resolve(4).then(${P}cb)`)}; }` : ''}${chance(1, 3) ? `{ const old = Promise.prototype.then; Promise.prototype.then = function(a, b) { mix("T"); return old.call(this, a, b); }; try { mix(await ${P}(6)); } catch (e) { mix(e && e.name); } Promise.prototype.then = old; }` : ''}${chance(1, 3) ? `{ const w = Promise.withResolvers?.() ?? { promise: Promise.resolve(1), resolve() {} }; queueMicrotask(() => { mix("q"); w.resolve(8); }); mix(await w.promise); }` : ''}`;
        break;
      }
      case 'asyncgen': {
        const G = fresh('ag'), K = fresh('AC'), c = inner(cx, { fuel: 20, funs: cx.funs.filter(q => q.cost < 15), ctors: [] }); c.reads.push('i', 'n');
        const step = () => pick([`mix(await ${E(c, 1)});`, `mix(await Promise.resolve(i));`, `if (i === ${int(5)}) throw new RangeError("ag");`, `try { await Promise.reject(i); } catch (e) { mix(e); }`, `yield ${E(c, 1)};`, `mix(yield i);`, 'await null;', `[1, 2].forEach(q => mix(q + i));`, `yield* [i, i + 1];`, `if (i === 3) return "end";`]);
        const held = chance(1, 2);
        say(`async function* ${G}(n) { ${held ? 'try { ' : ''}for (let i = 0; i < n; i++) { ${step()} yield i; ${step()} }${held ? ` } catch (e) { mix(e && e.name); ${pick(['', 'yield "rescued";', 'throw e;'])} } finally { mix("fin"); }` : ''} }`);
        say(`class ${K} { #n = ${int(5)}; async go(i) { this.#n += i; await null; if (this.#n % 7 === 3) throw this.#n; return this.#n; } async *walk(i) { yield this.#n; yield await this.go(i); } static async make(i) { const k = new ${K}; await k.go(i); return k; } arrow = async i => (await this.go(i)) + 1; get later() { return Promise.resolve(this.#n); } }`);
        const use = () => pick([`for await (const v of ${G}(${1 + int(5)})) { mix(v); ${pick(['', 'if (v === 2) break;', 'if (v === 3) continue;'])} }`, `{ const it = ${G}(4); mix((await it.next()).value); mix(JSON.stringify(await it.${pick(['return(7)', 'throw(new Error("t"))', 'next(5)'])})); mix((await it.next()).done); }`, `{ const it = ${G}(3); mix(JSON.stringify(await Promise.all([it.next(), it.next(), it.return(4), it.next()]))); }`, `for await (const v of [1, Promise.resolve(2), 3]) mix(v);`, `{ const k = await ${K}.make(2); mix(await k.go(1)); mix(await k.arrow(2)); mix(await k.later); for await (const v of k.walk(3)) mix(v); }`, `mix(await (async function deep(n) { return n ? (await deep(n - 1)) + 1 : 0; })(${pick([3, 40])}));`, `for await (const v of { [Symbol.asyncIterator]() { let k = 0; return { next() { return k++ < 3 ? { value: k } : { done: true }; }, return() { mix("ret"); return {}; } }; } }) { mix(v); if (v === 2) break; }`]);
        cx.turn = `for (let t = 0; t < ${pick([2, 9, 40])}; t++) { try { ${use()} ${use()} } catch (e) { mix(e && e.name || e); } }`;
        break;
      }
      case 'delegate': {
        const G = fresh('dg'), H = fresh('dh'), I = fresh('it'), c = inner(cx, { fuel: 15, funs: cx.funs.filter(q => q.cost < 15), ctors: [] }); c.reads.push('n', 'k');
        say(`function* ${G}(n) { let k = 0; try { while (k < n) { const got = yield ${E(c, 1)}; mix(got); k++; if (got === 5) return "five"; } } finally { mix("in"); ${pick(['', 'yield "late";', 'if (n === 3) return 33;'])} } return k; }`);
        say(`function* ${H}(n) { try { const v = yield* ${pick([`${G}(n)`, `[n, 2, 3]`, `"ab"`, `${I}(n)`, `new Set([1, n])`, `${G}(n)`])}; mix(v); yield* ${G}(2); } catch (e) { mix(e && e.name || e); yield "caught"; } finally { mix("out"); } }`);
        say(`function ${I}(n) { let k = 0; return { [Symbol.iterator]() { mix("open"); return this; }, next(v) { mix(v); return { value: k, done: k++ >= n }; }, ${pick(['return(v) { mix("close"); return { value: v, done: true }; },', 'return() { mix("close"); return 5; },', ''])} ${pick(['throw(e) { mix("thrown"); return { value: 1, done: true }; }', ''])} }; }`);
        const D = fresh('dd'), src = () => pick([`${G}(n)`, `${H}(n)`, `${I}(n)`]);
        say(`class ${D}C { constructor(n) { this.n = n; } *[Symbol.iterator]() { for (let i = 0; i < this.n; i++) yield i * 2; } *pairs() { for (const v of this) yield [v, v + 1]; } } function ${D}(n) { let t = 0; ${Array.from({ length: 3 }, () => pick([`t += [...${src()}].length;`, `{ const [a, , b = 4, ...r] = ${src()}; mix(a); mix(b); mix(r.length); }`, `{ const [a] = ${src()}; mix(a); }`, `mix(new Map(new ${D}C(n).pairs()).size);`, `mix(Array.from(${src()}, (v, i) => i).join());`, `mix(Math.max(...new ${D}C(n)));`, `for (const v of ${src()}) { mix(v); if (t++ > 3) break; }`, `{ const it = ${H}(n); mix(it.next().value); mix(it.next(${pick([5, 1])}).value); mix(JSON.stringify(it.${pick(['return(8)', 'throw(6)', 'next()'])})); mix(JSON.stringify(it.next())); }`, `for (const [k, v] of new Map(new ${D}C(3).pairs())) mix(k + v);`, `mix(Object.fromEntries(new ${D}C(n).pairs())[2]);`, `for (const v of new ${D}C(2)) for (const w of ${G}(2)) { mix(v + w); if (w) continue; }`, `mix([...new ${D}C(n)].reduce((a, b) => a + b, 0));`, ...(chance(1, 2) ? [`mix(${G}(n).map?.(x => x + 1).take?.(2).toArray?.().length);`] : [])])).join(' ')} return t; }`);
        cx.funs.push({ name: D, n: 1, cost: 150, on: (pk, a, k) => `${D}(${k.loop || 3} & 3)` });
        cx.events = [...(cx.events || []), `${I} = (n) => [n, n];`, `Array.prototype[Symbol.iterator] = function*() { yield 6; };`, `Object.getPrototypeOf(${G}.prototype).next = Object.getPrototypeOf(${G}).prototype.next;`, `${D}C.prototype[Symbol.iterator] = function*() { yield 1; yield 2; };`];
        break;
      }
      case 'privates': {
        const A = fresh('PA'), B = fresh('PB'), o = fresh('i'), f = fresh('pv'), c = inner(cx, { self: true, fuel: 15, funs: [], ctors: [] }); c.reads.push('v');
        const init = () => pick(['0', small(), 'this.x', '[1, 2]', '"p"', '{ n: 1 }']);
        say(`class ${A} { x = 1; y = ${small()}; #a = ${init()}; #b = 0; static #count = 0; static made = 0; static { mix("static"); this.made = ${int(9)}; ${A}.#count = 2; }
  constructor(v) { this.#b = v; ${A}.#count++; this.bound = this.up.bind(this); this.arrow = (v) => { this.#b = this.#b + (v | 0) | 0; return this.#b; }; ${pick(['', 'this.#init(v);', 'if (new.target === ' + A + ') this.x = 5;'])} }
  #init(v) { this.y = v; return this.#a; } get #sum() { return (this.#b | 0) + (this.x | 0); } set #sum(v) { this.#b = v; } get total() { return this.#sum; } set total(v) { this.#sum = v | 0; } up(v) { this.#b += 1; ${pick(['this.#sum = this.#sum + 1;', 'this.#init(v);', 'this.#b++;', 'this.#b ||= 3; this.#b &&= this.#b + 1;'])} return this.#b; }
  static has(o) { return o !== null && typeof o === "object" && #b in o; } static read(o) { return o.#b; } static get count() { return ${A}.#count; } same(o) { return o.#b === this.#b; } get x2() { return this.x * 2; } m(v) { return ${E(c, 1)}; } ["k" + ${int(3)}]() { return 7; } }`);
        say(`const ${B}M = (S) => class extends S { #m = 3; mixed(v) { return this.#m + super.m(v); } get total() { return super.total + 1; } set total(v) { super.total = v; } }; class ${B} extends ${B}M(${A}) { #b = "own"; z = this.x2; static z = super.made; constructor(v) { ${pick(['super(v);', 'super(...arguments);', 'const t = () => super(v); t();'])} this.w = this.total; } get x2() { return super.x2 + 1; } m(v) { return super.m(v) + this.#b.length; } }`);
        say(`let ${o} = new ${A}(1), ${o}b = new ${B}(2); function ${f}(o, v) { ${pick(['return o.total;', 'o.total = v; return o.total;', 'return o.up(v);', 'return o.bound(v) + o.arrow(v);', `return ${A}.read(o);`, `return ${A}.has(o) ? o.same(${o}) : -1;`, 'return o.m(v) + o.x2;', 'return o.mixed ? o.mixed(v) : 0;', 'o.total += v; o.x++; return o.x2;', `return new ${B}(v).w;`])} }`);
        for (let k = 0; k < 2; k++) cx.funs.push({ name: f, n: 2, cost: 30, on: (pk, a, k) => `${f}(${chance(1, 12) ? pick(['{ total: 1, up() {}, m() {} }', 'null', `Object.create(${o})`, `new Proxy(${o}, {})`]) : pick([o, o + 'b'])}, ${k.loop || 2})` });
        cx.objs.push(o); cx.events = [...(cx.events || []), `${o} = new ${B}(4);`, `Object.defineProperty(${A}.prototype, "total", { configurable: true, get() { return 77; } });`, `${A}.prototype.m = function(v) { return this.x + v; };`, `Object.freeze(${o});`, `Object.setPrototypeOf(${B}.prototype, { get total() { return 5; } });`, `mix(${A}.count);`, `${o}.x = "s";`];
        break;
      }
      case 'proxies': {
        // Reactive state as frameworks keep it: traps, targets and readers all hot.
        const R = fresh('rx'), T = fresh('tr'), f = fresh('rd'), g = fresh('rw'), trap = pick(['', 'has(t, k) { mix("has"); return Reflect.has(t, k); },', 'ownKeys(t) { return Reflect.ownKeys(t).slice(0, 5); },', 'deleteProperty(t, k) { mix("del"); return Reflect.deleteProperty(t, k); },', 'getOwnPropertyDescriptor(t, k) { return Reflect.getOwnPropertyDescriptor(t, k); },', 'defineProperty(t, k, d) { mix("def"); return Reflect.defineProperty(t, k, d); },', 'getPrototypeOf(t) { mix("proto"); return Reflect.getPrototypeOf(t); },']);
        say(`const ${R}w = new WeakMap, ${R}d = new WeakMap; let ${R}a = null, ${T}n = 0; function ${R}track(t, k) { if (!${R}a) return; let m = ${R}d.get(t); if (!m) ${R}d.set(t, m = new Map); let e = m.get(k); if (!e) m.set(k, e = new Set); e.add(${R}a); } function ${R}fire(t, k) { const e = ${R}d.get(t)?.get(k); if (e) for (const q of [...e]) if (${T}n++ < 400) q(); }`);
        say(`function ${R}(o) { if (o === null || typeof o !== "object") return o; let p = ${R}w.get(o); if (p) return p; p = new Proxy(o, { get(t, k, r) { ${pick([`const v = Reflect.get(t, k, r);`, `const v = t[k];`, `const v = Reflect.get(...arguments);`])} ${R}track(t, k); return typeof v === "object" && v !== null ? ${R}(v) : v; }, set(t, k, v, r) { const had = t[k]; const ok = ${pick(['Reflect.set(t, k, v, r)', 'Reflect.set(t, k, v)', '((t[k] = v), true)'])}; if (had !== v) ${R}fire(t, k); return ok; }, ${trap} }); ${R}w.set(o, p); return p; }`);
        say(`const ${T} = ${R}({ x: 1, y: 2, list: [3, 1, 2], in: { z: 4 }, get twice() { return this.x * 2; }, bump() { return ++this.x; } }); function ${R}eff(fn) { const e = () => { const old = ${R}a; ${R}a = e; try { return fn(); } finally { ${R}a = old; } }; e(); return e; }`);
        const e = () => pick([`${T}.x + ${T}.y`, `${T}.twice`, `${T}.list.length`, `${T}.list.map(v => v + ${T}.x).join()`, `${T}.in.z`, `Object.keys(${T}).length`, `${T}.list.reduce((a, v) => a + v, 0)`, `"x" in ${T}`, `JSON.stringify(${T})`, `[...${T}.list].length`, `${T}.list.includes(2)`, `Reflect.get(${T}, "twice", { x: 9 })`, `Reflect.ownKeys(${T}).join()`]);
        say(`${R}eff(() => mix(${e()})); ${R}eff(() => mix(${e()})); function ${f}(i) { return ${e()}; } function ${g}(i) { ${T}n = 0; ${pick([`${T}.x = i;`, `${T}.y += i;`, `if (${T}.list.length < 30) ${T}.list.push(i); else ${T}.list.length = 3;`, `${T}.list[i & 3] = i;`, `${T}.in = { z: i };`, `delete ${T}.y;`, `${T}.list.sort((a, b) => b - a);`, `return ${T}.bump();`, `Object.assign(${T}, { x: i, q: i });`, `${T}.list = ${T}.list.filter(v => v !== i).slice(0, 9);`])} return i; }`);
        const F = fresh('pf'); say(`const ${F} = new Proxy(function(a, b) { return (this === undefined ? 1 : 2) + (a | 0) + arguments.length; }, { apply(t, self, args) { mix(args.length); return Reflect.apply(t, ${pick(['self', 'undefined', 'args'])}, args) + 1; }, construct(t, args, nt) { mix(nt === ${F}); return ${pick(['Reflect.construct(t, args, nt)', '{ x: args[0], y: 1 }', 'Reflect.construct(Array, args, nt)'])}; } }), ${F}r = Proxy.revocable({ x: 1 }, {});`);
        cx.funs.push({ name: f, n: 1, cost: 60 }, { name: g, n: 1, cost: 130 }, { name: F, n: 2, cost: 10, on: (pk, a, k) => pick([`${F}(${k.loop || 1})`, `${F}.call(3, 1, 2)`, `(new ${F}(${k.loop || 1})).x`, `[1, 2].map(${F})[1]`]) }, { name: F + 'r', n: 0, cost: 5, on: () => `${F}r.proxy.x` });
        for (const q of cx.funs.slice(-4, -2)) q.on = (pk, a, k) => `${q.name}(${k.loop || 2})`;
        cx.events = [...(cx.events || []), `${F}r.revoke();`, `Object.freeze(${T});`, `Reflect.set = (t, k, v) => { t[k] = v; return ${pick(['true', 'false'])}; };`, `Object.setPrototypeOf(${T}, { y: 8 });`, `Object.defineProperty(${T}, "x", { get() { return 5; }, configurable: true });`];
        break;
      }
      case 'through': {
        // Exceptions that cross built-in texts, natives and compiled frames in one flight, with cleanup on the way.
        const X = fresh('Er'), f = fresh('fl'), c = inner(cx, { fuel: 10, funs: [], ctors: [] }); c.reads.push('v', 'k');
        say(`class ${X} extends ${pick(['Error', 'TypeError', 'Error'])} { constructor(m, k) { super(m, { cause: k }); this.k = k; } get name() { return "${X}"; } }`);
        const boom = pick([`if (v === k) throw new ${X}("b" + v, k);`, `if (v === k) throw k;`, `if (v === k) null.x;`, `if (v === k) throw Object.freeze({ k });`, `if (v % 7 === k) throw new ${X}("m", v);`]);
        const call = (body, d) => d <= 0 ? body : call(pick([`L.forEach(v => { ${body} });`, `L.map(v => { ${body} return v; });`, `t += L.reduce((a, v) => { ${body} return a + 1; }, 0);`, `L.some(v => { ${body} return false; });`, `L.find(function(v) { ${body} });`, `new Map(L.map(q => [q, q])).forEach(v => { ${body} });`, `"abc".replace(/./g, (v) => { v = v.charCodeAt(0) - 96; ${body} return ""; });`, `JSON.stringify({ a: 1, b: 2 }, (q, v) => { ${body} return v; });`, `for (const v of L) { ${body} }`, `Array.from(L, v => { ${body} });`, `Reflect.apply((v) => { ${body} }, null, [k - 1]);`, `L.flatMap(v => { ${body} return [v]; });`, `({ get p() { const v = k; ${body} return 1; } }).p;`, `\`\${{ toString() { const v = k; ${body} return ""; } }}\`;`, `new (class { constructor(v) { ${body} } })(k);`, `try { ${body} } finally { mix("f"); }`.replace('try { ', 'try { const v = k; '), `try { const v = k + 1; ${body} } catch (e) { mix(e && e.name || 1); ${pick(['throw e;', '', `throw new ${X}("again", e);`])} }`]), d - 1);
        const nest = 1 + int(3);
        say(`function ${f}(k, n) { const L = Array.from({ length: n }, (_, q) => q); let t = 0; try { ${call(boom, nest)} t += 1; ${chance(1, 2) ? call(boom, 1) : ''} } catch (e) { mix(e instanceof ${X}); mix(e instanceof ${X} ? e.message : typeof e); mix(e && e.cause === undefined); mix(e && e.k); ${chance(1, 2) ? 'if (M.length < 10) put(String(e && e.stack).slice(0, 500));' : ''} t += 50; } finally { t += 7; } return t; }`);
        say(`for (let r = 0; r < ${pick([6, 90])}; r++) { mix(${f}(r % ${pick([5, 9])}, ${pick([4, 7, 66])})); ${chance(1, 4) ? `try { L; } catch (e) { mix(e.name); }` : ''} }`);
        cx.funs.push({ name: f, n: 2, cost: 200, on: (pk, a, k) => `${f}(${k.loop || 1} & 7, 6)` }); break;
      }
      case 'apps': {
        // Small pieces of what application code is made of, put together at random.
        const Z = fresh('ap'), parts = [], use = [], add = (d, u) => { parts.push(d); use.push(u); };
        const all = [
          () => add(`function ${Z}red(st, a) { switch (a.type) { case "add": return { ...st, items: [...st.items, { id: st.next, n: a.n, done: false }], next: st.next + 1 }; case "flip": return { ...st, items: st.items.map(q => q.id === a.id ? { ...q, done: !q.done } : q) }; case "drop": { const { [a.key]: gone, ...rest } = st; return { items: st.items.filter(q => !q.done), next: st.next, ...rest }; } default: return st; } } let ${Z}st = { items: [], next: 1, extra: 0 };`, `${Z}st = ${Z}red(${Z}st, [{ type: "add", n: i }, { type: "flip", id: i % 9 }, { type: "drop", key: "extra" }, { type: "?" }, { type: "add", n: -i }][i % 5]); if (${Z}st.items.length > 40) ${Z}st.items = []; mix(${Z}st.items.length); mix(${Z}st.items.reduce((a, q) => a + q.n * (q.done ? 2 : 1), 0));`),
          () => add(`const ${Z}em = { on: new Map, sub(k, f) { (this.on.get(k) ?? this.on.set(k, new Set).get(k)).add(f); return () => this.on.get(k).delete(f); }, emit(k, ...a) { let n = 0; for (const f of this.on.get(k) ?? []) { f(...a); n++; } return n; } }; let ${Z}off = [];`, `if (${Z}off.length < 6) ${Z}off.push(${Z}em.sub("e" + (i & 1), (a, b = 2) => mix(a + b))); else ${Z}off.shift()(); mix(${Z}em.emit("e" + (i & 1), i)); mix(${Z}em.emit("none"));`),
          () => add(`function ${Z}h(t, p, ...c) { return { t, p: p || {}, c: c.flat(), key: p?.key }; } function ${Z}diff(a, b, out) { if (!a || !b) { out.push(a ? "-" : "+"); return out; } if (typeof a !== typeof b || a.t !== b.t) { out.push("R"); return out; } if (typeof a === "string") { if (a !== b) out.push("T"); return out; } for (const k in { ...a.p, ...b.p }) if (a.p[k] !== b.p[k]) out.push(k); const n = Math.max(a.c.length, b.c.length); for (let j = 0; j < n; j++) ${Z}diff(a.c[j], b.c[j], out); return out; } const ${Z}view = (n) => ${Z}h("ul", { id: "l" + (n & 1), n }, Array.from({ length: n % 6 }, (_, j) => ${Z}h("li", { key: j, cls: j === n ? "on" : "" }, "t" + (j * n & 3)))); let ${Z}old = null;`, `{ const v = ${Z}view(i); mix(${Z}diff(${Z}old, v, []).join("")); ${Z}old = v; }`),
          () => add(`const ${Z}memo = (f, c = new Map) => (...a) => { const k = a.join("|"); if (c.has(k)) return c.get(k); const v = f(...a); c.set(k, v); if (c.size > 50) c.clear(); return v; }; const ${Z}fib = ${Z}memo(n => n < 2 ? n : ${Z}fib(n - 1) + ${Z}fib(n - 2)), ${Z}comp = (...f) => x => f.reduceRight((v, g) => g(v), x), ${Z}cur = (f, ...a) => a.length >= f.length ? f(...a) : (...b) => ${Z}cur(f, ...a, ...b);`, `mix(${Z}fib(i % 24)); mix(${Z}comp(v => v + 1, v => v * 2, Math.abs)(-i)); mix(${Z}cur((a, b, c) => a + b * c)(i)(2)(3));`),
          () => add(`function ${Z}lex(t) { const out = []; let k = 0; while (k < t.length) { const q = t[k]; if (q === " ") { k++; continue; } if (q >= "0" && q <= "9") { let n = 0; while (k < t.length && t.charCodeAt(k) >= 48 && t.charCodeAt(k) <= 57) n = n * 10 + t.charCodeAt(k++) - 48; out.push(n); continue; } out.push(q); k++; } return out; } function ${Z}ev(t) { const l = ${Z}lex(t); let k = 0; const at = () => { const v = l[k++]; if (v === "(") { const r = sum(); if (l[k++] !== ")") throw new SyntaxError("paren"); return r; } if (v === "-") return -at(); if (typeof v !== "number") throw new SyntaxError("tok " + v); return v; }, mul = () => { let v = at(); while (l[k] === "*" || l[k] === "/") v = l[k++] === "*" ? v * at() : v / at(); return v; }, sum = () => { let v = mul(); while (l[k] === "+" || l[k] === "-") v = l[k++] === "+" ? v + mul() : v - mul(); return v; }; const r = sum(); if (k < l.length) throw new SyntaxError("end"); return r; }`, `try { mix(${Z}ev(["1 + 2 * " + i, "(" + i + " - 4) * -3", "2 * (3 + " + i, i + " / 0", "7 $ 2"][i % 5])); } catch (e) { mix(e instanceof SyntaxError ? e.message : e.name); }`),
          () => add(`const ${Z}rows = Array.from({ length: 60 }, (_, k) => ({ id: k, name: "n" + (k * 7) % 13, amt: (k * 31) % 17 - 5, tag: ["a", "b", "c"][k % 3], on: k % 4 !== 0 }));`, `{ const q = "n" + (i % 13), l = ${Z}rows.filter(r => r.on && (r.name.includes(q) || r.amt > i % 9)).map(({ id, name, ...o }) => ({ id, k: name + o.tag, ...o })).sort((a, b) => a.k < b.k ? -1 : a.k > b.k ? 1 : a.id - b.id).slice(i % 4, 9); mix(l.map(r => r.id).join()); const g = l.reduce((m, r) => ((m[r.tag] ??= []).push(r.amt), m), {}); for (const [k, v] of Object.entries(g)) mix(k + v.length + Math.max(...v)); }`),
          () => add(`!function(m, n) { n.exports = { __esModule: !0, get val() { return m; }, set: v => { m = v; }, default: function(t) { return void 0 === t ? m : t + m; } }; }(1, globalThis.${Z}mod = {}); const ${Z}x = ${Z}mod.exports, ${Z}i = t => (0, ${Z}x.default)(t);`, `mix(${Z}i()); mix(${Z}i(i)); i % 7 === 0 && (${Z}x.set(i), mix(${Z}x.val)); mix(((a, b) => (a = a || 3, b = null == b ? a : b, a ^ b))(i & 1, i & 2 ? void 0 : i));`),
          () => add(`class ${Z}Q { constructor(c) { this.c = c; this.h = []; } push(v) { const h = this.h; h.push(v); let k = h.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (this.c(h[k], h[p]) >= 0) break; [h[k], h[p]] = [h[p], h[k]]; k = p; } } pop() { const h = this.h, r = h[0], l = h.pop(); if (h.length) { h[0] = l; let k = 0; for (;;) { let m = k; const a = 2 * k + 1; if (a < h.length && this.c(h[a], h[m]) < 0) m = a; if (a + 1 < h.length && this.c(h[a + 1], h[m]) < 0) m = a + 1; if (m === k) break; [h[k], h[m]] = [h[m], h[k]]; k = m; } } return r; } } const ${Z}q = new ${Z}Q((a, b) => a.p - b.p);`, `${Z}q.push({ p: (i * 37) % 23, i }); if (i % 3 === 2) { const v = ${Z}q.pop(); mix(v.p); mix(v.i); }`),
          () => add(`const ${Z}deep = (o, seen = new Map) => { if (o === null || typeof o !== "object") return o; if (seen.has(o)) return seen.get(o); if (o instanceof Date) return new Date(+o); if (Array.isArray(o)) { const r = []; seen.set(o, r); o.forEach((v, k) => { r[k] = ${Z}deep(v, seen); }); return r; } const r = Object.create(Object.getPrototypeOf(o)); seen.set(o, r); for (const k of Object.keys(o)) r[k] = ${Z}deep(o[k], seen); return r; }, ${Z}eq = (a, b) => Object.is(a, b) || (typeof a === "object" && typeof b === "object" && !!a && !!b && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(k => ${Z}eq(a[k], b[k])));`, `{ const a = { i, l: [1, { i }], d: new Date(i), n: null, u: undefined }; if (i % 4 === 0) a.self = i; const b = ${Z}deep(a); mix(${Z}eq(a, b)); b.l[1].i++; mix(${Z}eq(a, b)); mix(+b.d); }`),
        ];
        const n = 1 + int(3); for (let k = 0; k < n && all.length; k++) all.splice(int(all.length), 1)[0]();
        parts.forEach(say); say(`function ${Z}run(i) { ${use.join(' ')} return i; } for (let r = 0; r < ${pick([5, 80, 300])}; r++) ${Z}run(r);`);
        cx.funs.push({ name: Z + 'run', n: 1, cost: 300, on: (pk, a, k) => `${Z}run((${k.loop || 4} >>> 0) % 50)` });
        cx.events = [...(cx.events || []), `Array.prototype.flat = function() { return this; };`, `Map.prototype.has = function() { return false; };`, `Object.prototype.key = 4;`]; break;
      }
      case 'syntax': {
        const f = fresh('sx'), O = fresh('o'), c = inner(cx, { fuel: 15, funs: [], ctors: [] }), T = fresh('tag'); c.reads.push('a', 'b');
        const one = () => pick([`const { x: p = 1, ["y"]: q, ...rest } = ${O}[a % 4] ?? {}; mix(p); mix(q); mix(Object.keys(rest).length);`, `let [p, [q = a] = [], ...r] = [a, [b], 3, 4]; [p, q] = [q, p]; mix(p); mix(q); mix(r.length);`, `const n = { ...${O}[a % 4], z: a, ...(a & 1 && { odd: 1 }), get g() { return this.z; }, ["c" + (a & 1)]: 2, m() { return super.toString === Object.prototype.toString; } }; mix(n.g); mix(n.m()); mix(Object.keys(n).join());`, `mix(${O}[a % 5]?.in?.z?.[0]); mix(${O}[a % 5]?.f?.(a)); mix(delete ${O}[9]?.x);`, `let v = ${O}[a % 4]; v.lz ??= a; v.la ||= 0; v.lz &&= v.lz + 1; mix(v.lz); mix(v.la);`, `mix(${T}\`p\${a}q\${b}r\`); mix(${T}\`\\u00e9\${a}\`);`, `mix(((x, { y = 2, z: [w] = [a] } = {}, ...r) => x + y + w + r.length)(a, a & 1 ? { y: b } : undefined, 1, 2));`, `lbl: for (let i = 0; i < 4; i++) { for (let j = 0; ; j++) { if (j === a % 3) continue lbl; if (i === 3) break lbl; mix(i * j); } }`, `for (const { x, y } of ${O}.filter(Boolean)) mix(x + (y ?? 0));`, `mix(a ** 2 % 7); mix(2 ** -(a & 3)); { let e = a; e **= 2; mix(e); }`, `const g = { *[Symbol.iterator]() { yield a; yield b; } }; mix(Math.max(...g, 1)); const { length } = [...g]; mix(length);`, `switch (true) { case a > 40: mix("big"); break; case a > 10: mix("mid"); default: mix("low"); }`, `mix([a, b].at(-1)); mix(Object.entries({ a, b }).map(([k, v]) => k + v).join()); mix(1_000n + BigInt(a)); mix(typeof (() => {}).name);`, `do { a--; if (a % 5 === 0) break; } while (a > 3); mix(a);`, `var h = function self(n) { return n ? self(n - 1) + 1 : 0; }; mix(h(a & 7)); mix((function() { return typeof this; }).call(a)); mix(void 0 === undefined);`, `try { ${pick(['a.b.c.d;', 'undefinedName;', 'const k = 1; k = 2;', '(void 0)();', 'new (class { constructor() { this.#q; } #q = 1; get w() { return this.#q; } })().w.x.y;', 'JSON.parse("{");', 'BigInt(1.5);', '[].reduce((x) => x);', 'Symbol() + "";', 'null[Symbol.iterator];', 'let [z] = null;', 'decodeURIComponent("%");', 'new Array(-1);', '"x".repeat(-1);', '(1).toFixed(200);'])} } catch (e) { mix(e.name); put(e.message); }`]);
        say(`const ${O} = [{ x: 1, y: 2 }, { x: "s", in: { z: [5] } }, { y: 3, f(v) { return v + 1; } }, { x: null }]; function ${T}(s, ...v) { return s.raw.join("-") + v.length + (s === ${T}.last ? "same" : (${T}.last = s, "new")); } function ${f}(a, b = a + 1) { ${one()} ${one().replace(/\b(const|let) (\{|\[)/g, '$1 $2').replace(/^/, '{ ')} } return a; }`);
        cx.funs.push({ name: f, n: 2, cost: 60, on: (pk, a, k) => `${f}(${k.loop || 3}${chance(1, 2) ? ', 5' : ''})` }); break;
      }
      case 'bytes': {
        const f = fresh('by'), g = fresh('by'), B = fresh('buf'), c = inner(cx, { fuel: 12, funs: [], ctors: [] }); c.reads.push('i', 'v'); const K = () => pick(['Uint8Array', 'Int8Array', 'Uint8ClampedArray', 'Int16Array', 'Uint16Array', 'Int32Array', 'Uint32Array', 'Float32Array', 'Float64Array', 'BigInt64Array']);
        const k1 = K(), big = k1.startsWith('Big');
        say(`const ${B} = new ArrayBuffer(${pick([64, 256])}${chance(1, 4) ? ', { maxByteLength: 512 }' : ''}), ${B}a = new ${k1}(${B}), ${B}b = new Uint8Array(${B}, 8, 16), ${B}v = new DataView(${B}, ${pick([0, 1, 4])}); function ${f}(i, v) { ${pick([`${B}a[i % 9] = ${big ? 'BigInt(i)' : 'v'}; return ${B}a[i % 9];`, `${B}b[i & 31] = v; return ${B}b[i & 15] + ${B}b.length;`, `${B}v.set${pick(['Int16', 'Uint32', 'Float32', 'Float64', 'Int8'])}(i & 7, v${chance(1, 2) ? ', true' : ''}); return ${B}b[0] ^ ${B}b[3];`, `let h = 0; for (let k = 0; k < ${B}b.length; k++) h = (h * 31 + ${B}b[k]) | 0; return h;`, `${B}b.set([i, v | 0], i & 7); return ${B}b.subarray(2, 9).reduce((a, q) => a + q, 0);`, `return ${B}b.map(q => q + i).indexOf(v & 255);`, `${B}b.copyWithin(i & 7, 3, 9); ${B}b.fill(i, 14); return Array.from(${B}b).join("").length;`, `return ${B}b.slice(i & 3).sort()[2];`, `return ${B}v.get${pick(['Int32', 'Uint16', 'Float64', 'BigInt64'])}(i % 9) + ${pick(['0', '""'])};`])} }`);
        say(`function ${g}(t) { let c = -1; for (let k = 0; k < t.length; k++) { c ^= t.charCodeAt(k) & 255; for (let j = 0; j < 8; j++) c = c & 1 ? (c >>> 1) ^ 0xEDB88320 : c >>> 1; } return (c ^ -1) >>> 0; }`);
        cx.funs.push({ name: f, n: 2, cost: 40, on: (pk, a, k) => `${f}(${k.loop || 1} >>> 0, ${E({ ...k, fuel: 5 }, 1)})` }, { name: g, n: 1, cost: 60, on: (pk, a, k) => `${g}("t" + ${k.loop || 1})` });
        cx.events = [...(cx.events || []), `structuredCloneX;`.replace('structuredCloneX;', `${B}.resize?.(128);`), `Object.defineProperty(${B}b, "length", { value: 3 });`, `${B}.transfer?.();`]; break;
      }
      case 'matches': {
        const f = fresh('re'), X = fresh('rx'), re = pick(['/(\\d+)-(\\w)/g', '/(?<y>\\d)(?<l>[a-z])?/', '/[aeiou]/gi', '/^\\s*(\\S+)\\s*$/', '/(a|ab)(c|bcd)?/', '/\\b\\w/g', '/x*/g', '/(?<=\\d)[a-z]/y', '/\\p{Lu}/u', '/(.)\\1/']), txt = 'T[(i >>> 0) % T.length]';
        say(`const ${X} = ${re}, ${X}T = ["12-a 7-b", "3x", "Hello World", "  pad ", "abcd", "xxaxx", "\\u00c9t\\u00e9", "", "aab" + "bcc"]; function ${f}(i) { const T = ${X}T, t = ${txt}; ${Array.from({ length: 2 }, () => pick([`{ const m = ${X}.exec(t); mix(m && m[0]); mix(m && m.index); mix(m && m[1]); mix(m?.groups?.y); mix(${X}.lastIndex); }`, `mix(t.replace(${X}, (m, a, ...r) => { mix(r.length); return "<" + (a ?? m) + ">"; }));`, `mix(t.replace(${X}, "[$&$1]"));`, `mix((t.match(${X}) || []).join("|"));`, ...(re.endsWith('g') || re.endsWith('gi') ? [`for (const m of t.matchAll(${X})) mix(m.index + m[0]);`, `mix(t.replaceAll(${X}, "."));`] : []), `mix(t.split(${X}).length);`, `mix(t.search(${X}));`, `mix(${X}.test(t) ? 1 : 2); mix(${X}.lastIndex);`])).join(' ')} return t.length; }`);
        cx.funs.push({ name: f, n: 1, cost: 60, on: (pk, a, k) => `${f}(${k.loop || 1})` });
        cx.events = [...(cx.events || []), `${X}.lastIndex = 2;`, `${X}.exec = () => null;`, `RegExp.prototype[Symbol.replace] = () => "R";`]; break;
      }
      case 'callbacks': {
        // The array methods that become bytecode on their third call, or the first with 64 elements. Everything a
        // text could do otherwise than its native: what it reads and when, what it calls, what it makes.
        const F = fresh('cb'), A = fresh('ar'), R = fresh('run'), D = fresh('deep'), n = pick([0, 1, 2, 5, 31, 63, 64, 65, 90, 150]), times = pick([1, 2, 3, 4, 7]);
        const M = pick(['forEach', 'map', 'filter', 'some', 'every', 'find', 'findIndex', 'findLast', 'findLastIndex', 'reduce', 'reduceRight', 'flatMap', 'map', 'filter', 'forEach']), red = M.startsWith('reduce');
        const at = pick([0, 1, n >> 1, Math.max(0, n - 2), Math.max(0, n - 1)]), el = () => pick(['i', 'i', 'i * 0.5', 'i % 7', '"s" + i', '{ v: i }', 'i & 1 ? i : undefined', '[i, [i]]', 'i > 40 ? null : i', '-0']);
        const make = pick([`Array.from({ length: ${n} }, (_, i) => ${el()})`, `Array.from({ length: ${n} }, (_, i) => ${el()})`, `Array.from({ length: ${n} }, (_, i) => i)`,
          `(() => { const a = Array.from({ length: ${n} }, (_, i) => ${el()}); for (let k = 1; k < a.length; k += ${pick([2, 3, 17])}) delete a[k]; return a; })()`,
          `(() => { const a = Array.from({ length: ${n} }, (_, i) => i); Object.defineProperty(a, ${Math.min(at + 1, 80)}, { configurable: true, enumerable: true, get() { mix("get"); return ${lit()}; }, set(v) { mix(v); } }); return a; })()`,
          `(() => { const a = { length: ${pick([n, '"' + n + '"', n + '.7', '-1', '{ valueOf() { mix("len"); return ' + n + '; } }'])} }; for (let i = 0; i < ${n}; i += ${pick([1, 1, 3])}) a[i] = ${el()}; return a; })()`,
          `Object.${pick(['freeze', 'seal', 'preventExtensions'])}(Array.from({ length: ${n} }, (_, i) => i))`, `"x".repeat(${n})`, `new Proxy(Array.from({ length: ${n} }, (_, i) => i), { get(t, k, r) { if (k === "3") mix("trap"); return Reflect.get(t, k, r); }, has(t, k) { if (k === "2") mix("has"); return k in t; } })`,
          `(function() { return arguments; })(...Array.from({ length: ${Math.min(n, 90)} }, (_, i) => i))`, `new ${pick(['Int8', 'Float64', 'Uint16'])}Array(${n}).fill(3)`,
          `(() => { class S extends Array { ${pick(['', 'static get [Symbol.species]() { mix("sp"); return Array; }', 'static get [Symbol.species]() { return undefined; }', 'static get [Symbol.species]() { return function(n) { mix(n); return Object.preventExtensions([]); }; }', 'static get [Symbol.species]() { return function(n) { return { length: 9, n }; }; }', 'constructor(...a) { super(...a); mix("new"); }'])} } const a = new S; for (let i = 0; i < ${n}; i++) a.push(${el()}); return a; })()`,
          `(() => { const a = Array.from({ length: ${n} }, (_, i) => i); a.constructor = ${pick(['undefined', '{ [Symbol.species]: function(n) { return new Array(n); } }', '{ [Symbol.species]: null }', '7', 'Object', '{ get [Symbol.species]() { throw new TypeError("species"); } }'])}; return a; })()`]);
        // What the callback does to the array, or to the world, at one element.
        const deed = pick(['', '', '', 'o.push(1, 2);', `o.length = ${Math.max(0, at)};`, 'o.length = 0;', 'o.pop();', 'o.shift();', 'o.unshift(5);', 'delete o[i + 1];', 'o[i + 1] = "new";', 'o[i + 3] = { late: 1 };', 'Object.defineProperty(o, i + 1, { configurable: true, get() { mix("late"); return 11; } });', 'Object.freeze(o);', 'o.splice(i, 2);', 'Array.prototype[i + 1] = "proto";', `Array.prototype.${M} = function() { return "changed"; };`, 'Object.setPrototypeOf(o, null);', 'o.constructor = undefined;', `${F} = (x) => 4;`, 'throw new TypeError("deed");', 'throw i;', `return ${F}z(v);`, 'Object.defineProperty(Object.prototype, String(i + 1), { configurable: true, get() { mix("op"); return 1; } });', 'trace();', `if (dz++ < 4) mix(${R}(1, true));`, 'eval("i++");', 'Function.prototype.call = Function.prototype.apply = null;', 'mix(arguments.length);'].filter(x => x !== undefined));
        const c = inner(cx, { fuel: 15, funs: [], ctors: [], args: true }), V = red ? 'v' : 'v'; c.reads.push('i', 'i', 'st');
        const ret = red ? pick(['return a;', 'return (a | 0) + (v | 0);', 'return v;', `return ${E(c, 1)};`, 'return "" + (a === undefined);']) : pick(['return v;', `return ${E(c, 1)};`, 'return i % 3 === 0;', `return i === ${at};`, 'return [v, i];', 'return [[v], i, , 2];', '', 'return v > 3;', 'return { length: 2, 0: 1 };', 'return typeof v === "number" ? v * 2 : v;', 'return this === undefined ? 1 : typeof this;', 'return st++;', 'return i > 60;']);
        const deedAt = deed ? `if (i === ${at}) { ${/arguments|eval/.test(deed) ? deed : deed} }` : '', par = red ? pick(['a, v, i, o', 'a, v, i, o', 'a, v, i, o, z = 3']) : pick(['v, i, o', 'v, i, o', 'v, i, o', 'v, i = 0, o', 'v, i, o, ...rest']);
        say(`var st = 0, dz = 0; let ${F}z = (x) => x; let ${F} = ${pick([`function(${par}) { ${chance(1, 3) && !/[=.]/.test(par) ? '"use strict"; ' : ''}st++; mix(v); ${deedAt} ${ret} }`, `function(${par}) { ${deedAt} ${ret} }`, `function(${par}) { ${deedAt} ${ret} }`, `(${par}) => { ${deedAt.replace(/mix\(arguments.length\);/, '')} ${ret.replace(/this/g, 'st')} }`, `(${red ? 'a, v' : 'v'}) => ${red ? 'a + v' : pick(['v', 'v * 2', '[v]', '!v', 'mix(v)'])}`, `(function(${par}) { ${ret} }).bind({ q: 1 })`, `async function(${par}) { ${ret} }`, `function*(${par}) { yield v; }`, pick(['Number', 'String', 'Boolean', 'Math.max', 'Array.isArray', 'parseInt', 'Object']), `new Proxy(function(${par}) { ${ret} }, {})`, pick(['undefined', 'null', '{}', 'class { }', '"f"', '5']), `(() => { class Z { m(${par}) { ${deedAt} ${ret} } } return new Z().m; })()`, `function(${par}) { try { ${deedAt} ${ret} } finally { mix(i); } }`]).replace(/return this === undefined/, 'return this === undefined')};`);
        const T = pick(['', '', ', { t: 1 }', ', undefined', ', null', ', 5', ', "s"', ', []']), init = red ? pick(['', '', ', 0', ', undefined', ', "i"', ', []']) : T;
        const form = pick([`a.${M}(${F}${init})`, `a.${M}(${F}${init})`, `Array.prototype.${M}.call(a, ${F}${init})`, `Array.prototype.${M}.call(a, ${F}${init})`, `Array.prototype.${M}.apply(a, [${F}${init}])`, `Reflect.apply(${A}m, a, [${F}${init}])`, `${A}m.call(a, ${F}${init})`, `${A}m.bind(a)(${F}${init})`, `a.${M}?.(${F}${init})`, chance(1, 3) ? `(0, a.${M})(${F})` : `a.${M}(${F}${init})`, `a["${M}"](...[${F}${init}])`, `${A}m.call(${pick(['null', 'undefined', '5', 'true'])}, ${F})`, `a.${M}()`]);
        const tell = `const said = v => { mix(v); if (v && typeof v === "object") { mix(v.length); mix(Array.isArray(v)); mix(Object.getPrototypeOf(v) === Array.prototype); let k = 0; for (const q of Object.keys(v)) { if (k++ > 70) break; mix(q); mix(v[q]); } } };`;
        say(`const ${A}m = Array.prototype.${M}; ${tell.replace('const said', `const ${A}s`)} function ${R}(times, small) { for (let t = 0; t < times; t++) { const a = small ? [1, 2] : ${make}; try { ${A}s(${form}); } catch (e) { note(e); } ${A}s(a); } return times; }`);
        say(`function ${D}(n) { return n ? (() => ${D}(n - 1))() : ${R}(${times}, false); }`);
        const about = `{ const m = ${A}m; mix(m.name); mix(m.length); mix(Object.getOwnPropertyNames(m).join()); mix("prototype" in m); mix(String(m).includes("[native code]")); mix(Object.keys(m).length); try { new m(); } catch (e) { mix(e.name); } put(String(m)); }`;
        say(`${chance(1, 2) ? about : ''} ${pick([`${R}(${times}, false);`, `${R}(${times}, true); ${R}(${times}, false);`, `${R}(2, false); ${R}(3, true); ${R}(2, false);`, `${D}(${pick([1, 9])});`, `for (let t = 0; t < 9; t++) ${R}(1, t % 3 === 1);`])} Array.prototype.${M} = ${A}m; ${about}`);
        // Hot afterwards too, when the closure has been compiled and perhaps given up.
        cx.funs.push({ name: R, n: 0, cost: n > 12 ? 999 : 250, on: (pk, a, k) => `${R}(1, ${chance(3, 4)})` });
        break;
      }
      case 'sorts': {
        const S = fresh('so'), C = fresh('cmp'), n = pick([0, 1, 2, 7, 15, 16, 31, 32, 33, 63, 64, 65, 130, 300, 700]), M = pick(['sort', 'sort', 'toSorted']), kf = pick(['i * 7 % 13', '(i * 31) % 101', 'i', '-i', 'i & 3', 'i < 50 ? i : 100 - i', '(i * i) % 57 * 0.5', '"k" + (i * 5) % 9', '(i >> 4) * 3 - (i & 15)', '0']);
        // Comparators that keep to the rules give one answer; what the others give is the engine's own.
        const good = [`(x, y) => x.k < y.k ? -1 : x.k > y.k ? 1 : 0`, `(x, y) => y.k > x.k ? 1 : y.k < x.k ? -1 : 0`, `function(x, y) { cc++; return x.k < y.k ? -1 : x.k > y.k ? 1 : -0; }`, `(x, y) => x.k === y.k ? NaN : x.k < y.k ? "-1" : "2"`, `(x, y) => x.k === y.k ? undefined : x.k < y.k ? -Infinity : 0.5`, `(x, y) => ({ valueOf() { return x.k < y.k ? -1 : x.k > y.k ? 1 : 0; } })`, `(x, y) => { if (cc++ === 40) trace(); return String(x.k).localeCompare(String(y.k)); }`, `(function(x, y) { return x.k < y.k ? -1 : +(x.k > y.k); }).bind(null)`, ...(/"/.test(kf) ? [] : ['(x, y) => x.k - y.k', '(x, y) => y.k - x.k', '(x, y) => { const d = x.k - y.k; return d; }', '(x, y) => (x.k - y.k) * 1.5'])];
        const wild = [`(x, y) => 1`, `(x, y) => -1`, `(x, y) => cc++ % 3 - 1`, `(x, y) => x.k > y.k`, `(x, y) => Math.imul(cc++, 7919) % 5 - 2`, `(x, y) => { if (cc++ === ${pick([0, 1, 20, 90])}) a.length = ${int(9)}; return x.k < y.k ? -1 : 1; }`, `(x, y) => { if (cc++ === ${pick([0, 5, 60])}) a.push({ k: 3, i: 999 }); return x.k < y.k ? -1 : 1; }`, `(x, y) => { if (cc++ < 9) a[cc] = { k: cc, i: -cc }; return x.k < y.k ? -1 : 1; }`];
        const bad = [`(x, y) => { if (cc++ === ${pick([0, 1, 33, 200])}) throw new RangeError("cmp"); return x.k < y.k ? -1 : 1; }`, `(x, y) => 1n`, `(x, y) => Symbol.iterator`, `async (x, y) => 0`, '{}', 'null', '5', 'undefined'];
        const sort = pick(['good', 'good', 'good', 'wild', 'bad']), cmp = pick({ good, wild, bad }[sort]), set = sort === 'wild' ? 'put' : 'mix';
        const mk = pick(['', '', '', `for (let q = 1; q < a.length; q += 5) delete a[q];`, `for (let q = 2; q < a.length; q += 9) a[q] = undefined;`, `Object.freeze(a);`, `Object.defineProperty(a, 1, { configurable: true, enumerable: true, get() { return { k: 2, i: 1 }; }, set(v) { mix("set"); } });`, `Array.prototype[3] = { k: ${/"/.test(kf) ? '"k1"' : 1}, i: 77 }; delete a[3];`, `a = Object.assign({ length: a.length }, a);`, `a = new (class S extends Array {})(...a);`]);
        say(`var cc = 0; function ${S}(r) { let a = Array.from({ length: ${n} }, (_, i) => ({ k: ${kf}, i })); ${mk} cc = 0; const ${C} = ${cmp}; let h = 7; try { const b = ${pick([`a.${M}(${C})`, `a.${M}(${C})`, `Array.prototype.${M}.call(a, ${C})`, `Reflect.apply(Array.prototype.${M}, a, [${C}])`])}; for (let q = 0; q < b.length; q++) h = (h * 31 + (q in b ? b[q] ? b[q].i : 5 : 6)) | 0; ${set}(h); mix(b === a); } catch (e) { note(e); } h = 1; for (let q = 0; q < a.length; q++) h = (h * 31 + (q in a ? a[q] ? a[q].i : 5 : 6)) | 0; ${sort === 'good' ? 'mix' : 'put'}(h); put(cc); delete Array.prototype[3]; return 1; }`);
        say(`for (let r = 0; r < ${pick([1, 3, 6])}; r++) ${S}(r);`);
        cx.funs.push({ name: S, n: 1, cost: n > 12 ? 999 : 250 }); break;
      }
      case 'walks': {
        const W = fresh('wk'), K = pick(['Map', 'Set']), n = pick([0, 1, 3, 20, 70]), deed = pick(['', 'm.delete(k);', 'm.clear();', `if (g++ < 9) ${K === 'Map' ? 'm.set("n" + g, g)' : 'm.add("n" + g)'};`, `if (g++ < 5) { m.delete(k); ${K === 'Map' ? 'm.set(k, 1)' : 'm.add(k)'}; }`, 'throw k;', `${K}.prototype.forEach = null;`, 'mix(typeof this);', 'trace();', 'm.delete(1);', 'if (g++ < 3) m.forEach((x) => mix(x));']);
        say(`function ${W}(r) { let g = 0; const m = new ${K}(Array.from({ length: ${n} }, (_, i) => ${K === 'Map' ? '[i % 40, i]' : 'i % 50'})); try { mix(${pick(['m.forEach', `${K}.prototype.forEach.call(m,`, 'm.forEach'])}${''}(function(v, k, o) { mix(v); mix(k === v); if (g > 500) throw "loop"; ${deed} mix(o === m); }${pick(['', ', 7', ', null'])})); } catch (e) { note(e); } mix(m.size); return m.size; }`.replace('.call(m,(', '.call(m, '));
        say(`for (let r = 0; r < ${pick([1, 4, 8])}; r++) ${W}(r); try { ${K}.prototype.forEach.call(${pick(['{}', 'new Map', 'new Set', 'null'])}, () => 1); } catch (e) { note(e); }`);
        cx.funs.push({ name: W, n: 1, cost: n > 9 ? 999 : 250 }); break;
      }
      case 'ropes': {
        const f = fresh('ro'), g = fresh('ro'), o = fresh('o'), v = fresh('s'), piece = () => pick(['"ab"', '"x".repeat(9)', 'a', '"\u00e9"', '"\u4e2d"', '1.5', '-0', 'null', '""', '"k"', 'i', '"a rather long literal piece of text, "']);
        say(`let ${v} = ${pick(['""', '"start"', '"\\ud83d"'])}; const ${o} = { k1: 1, xab: 2 };`);
        say(`function ${f}(a, i) { let t = ${piece()} + ""; for (let j = 0; j < ${pick([1, 3, 12])}; j++) t ${pick(['= t + ' + piece(), '+= ' + piece(), '= ' + piece() + ' + t', `= \`\${t}\${${piece()}}\``])}; ${pick(['return t;', 'return t.length;', 'return t.charCodeAt(j2(t));', `return t === ${piece()} + a;`, `${o}[t] = i; return ${o}[t];`, `return t in ${o};`, 'return t[2] + t.length;', 'switch (t) { case "k1": return 1; case "ab" + a: return 2; case "": return 3; default: return t.length; }', 'return t < "b";', 'return t == a;', 'return t ? 1 : 2;', 'return typeof t + t.slice(1, 4);', `${v} = ${v}.length > 60 ? "" : ${v} + t; return ${v}.length;`, 'return new Map([[t, 5]]).get("" + t);'])} }\nfunction j2(t) { return t.length >> 1; }`);
        cx.reads.push(v); cx.funs.push({ name: f, n: 2, cost: 40, plain: true }); break;
      }
      case 'sets': {
        const M1 = fresh('m'), S1 = fresh('m'), f = fresh('mf'), key = () => pick(['k', 'k', '"q" + (k & 7)', 'k * 0.5', '-0', '0', 'NaN', 'k % 5', `${pick(cx.objs.length ? cx.objs : ['null'])}`, '"" + k', 'k > 3', 'undefined', '3n', '1e10 + k']);
        say(`let ${M1} = new Map, ${S1} = new Set([1, "q1", NaN]);`);
        const op = () => pick([`mix(${M1}.get(${key()}));`, `mix(${M1}.has(${key()}));`, `${M1}.set(${key()}, k);`, `${S1}.add(${key()});`, `mix(${S1}.has(${key()}));`, `mix(${M1}.delete(${key()}));`, `mix(${S1}.delete(${key()}));`, `mix(${M1}.size + ${S1}.size);`, `for (const [a, b] of ${M1}) { mix(a); if (++t > 9) break; ${pick(['', `${M1}.delete(a);`, `${M1}.set(k + t, 1);`])} }`, `${S1}.forEach((a) => { if (t++ < 9) { mix(a); ${pick(['', `${S1}.delete(a);`, `${S1}.add(t);`])} } });`, `if (${M1}.size > 40) ${M1}.clear();`, `${M1}.set(${key()}, (${M1}.get(${key()}) || 0) + 1);`]);
        say(`function ${f}(k) { let t = 0; ${op()} ${op()} ${op()} ${op()} return t; }`);
        cx.funs.push({ name: f, n: 1, cost: 60, plain: true }, { name: f, n: 0, cost: 60, on: (pk, a, k) => `${f}(${k.loop || 4})` });
        cx.events = [...(cx.events || []), `${M1}.get = () => 7;`, `Map.prototype.get = function(k) { return 8; };`, `Set.prototype.has = () => "h";`, `${M1} = new (class extends Map { has(k) { return super.has(k) ? 2 : 3; } })(${M1});`, `${S1} = new WeakSet;`, `${M1} = new Map(Array.from({ length: 300 }, (_, k) => [k, k]));`, `${S1} = null;`, `${M1} = { get(k) { return k; }, has: 1, set() {}, size: 3 };`];
        break;
      }
      case 'instance': {
        const K = Array.from({ length: 3 }, () => fresh('Q')), f = fresh('is'), O = fresh('O');
        say(`class ${K[0]} {} class ${K[1]} extends ${K[0]} {} function ${K[2]}() {} let ${O} = [new ${K[0]}, new ${K[1]}, new ${K[2]}, {}, [], null, 5, () => 1, Object.create(null), new Proxy(new ${K[1]}, {}), Object.create(${K[0]}.prototype), new Map];`);
        say(`let ${f}R = [${K}, Object, Array, Function, Map]; function ${f}(o, c) { ${pick(['return o instanceof c;', 'if (o instanceof c) return 1; return 2;', `return (o instanceof ${K[0]}) + (o instanceof c) * 2;`, `return !(o instanceof ${pick(K)}) || o instanceof c;`])} }`);
        cx.funs.push({ name: f, n: 2, cost: 10, on: (pk, a, k) => `${f}(${O}[(${k.loop || 1} >>> 0) % ${O}.length], ${f}R[(${k.loop || 1} * ${pick([3, 5, 1])} >>> 0) % ${f}R.length])` }, { name: f, n: 2, cost: 10, on: (pk, a, k) => `${f}(${O}[(${k.loop || 1} >>> 0) % ${O}.length], ${pick(K)})` });
        cx.events = [...(cx.events || []), `Object.defineProperty(${pick(K)}, Symbol.hasInstance, { configurable: true, value: (o) => { mix(3); return ${pick(['true', 'false', '"y"', '0'])}; } });`, `${K[2]}.prototype = ${pick([`${K[0]}.prototype`, '{}', 'null', 'Array.prototype'])};`, `Object.setPrototypeOf(${K[1]}.prototype, ${pick(['null', 'Array.prototype', `${K[2]}.prototype`])});`, `Object.setPrototypeOf(${O}[${int(5)}], ${pick([`${K[0]}.prototype`, `${K[1]}.prototype`, 'null'])});`, `delete ${K[0]}[Symbol.hasInstance];`, `Object.setPrototypeOf(${K[0]}, { [Symbol.hasInstance]() { return 1; } });`, `${f}R[${int(7)}] = ${pick(['{}', '5', '(() => 1)', 'class {}', 'Date', '{ [Symbol.hasInstance]: () => 1 }'])};`, `${O}[${int(11)}] = ${pick([`new ${K[1]}`, '7', '{}', '"s"'])};`];
        break;
      }
      case 'convert': {
        // Doubles that are whole numbers but not int32 values, and every way an operand is converted.
        const F = fresh('F'), f = fresh('co'), vals = pick(['[0, -0, 1, 2, 3, 2.5, -1, 100]', '[2147483647, 2147483648, -2147483648, -2147483649, 4294967295, 4294967296, 4294967301]', '[1e20, -1e20, 9007199254740993, 1.8446744073709556e19, 3e25, 5e-324, NaN, Infinity]']);
        const op = () => pick([`a ${pick(bin.concat(['%', '/', '>>>', '|', '^']))} b`, `a ${pick(cmp)} b`, `(a ${pick(['|', '&', '^', '>>', '<<', '>>>'])} ${pick(['0', '1', '31', '32', '-1', '255'])})`, `Math.${pick(['floor', 'ceil', 'abs', 'round', 'trunc', 'sqrt', 'sign'])}(a)`, `Math.${pick(['max', 'min', 'imul'])}(a, b)`, `Object.is(a, b)`, '-a', '~a', '+a', 'a++', '--b', '[7, 8, 9][a]', `({ 1: "o", 2.5: "h" })[a]`, 'a ? 1 : 2', '!b', `${F}[a & 3]`, 'typeof a', '"" + a']);
        say(`const ${F} = new Float64Array(${vals}), ${F}m = [1, 2.5, -0, null, undefined, true, "3", "x", ${pick(rare)}];`);
        say(`function ${f}(a, b) { let t = ${op()}; mix(${op()}); mix(${op()}); return ${pick(['t', `t ${pick(bin)} (${op()})`])}; }`);
        const v = c => pick([`${F}[(${c} >>> 0) % 7]`, `${F}[(${c} * 3 >>> 0) % 7]`, `${F}m[(${c} >>> 0) % ${chance(1, 4) ? 9 : 6}]`, c, `${c} * 0.5`, `${c} * 65536`, `${c} * 1e9`]);
        cx.funs.push({ name: f, n: 2, cost: 15, on: (pk, a, k) => `${f}(${v(k.loop || '2')}, ${v(k.loop || '2')})` }); break;
      }
      case 'cases': {
        const f = fresh('sw'), pool = pick([['0', '1', '2', '3', '4', '5', '6', '7', '8'], ['-1', '0', '100', '1000000', '2147483647', '-2147483648', '7'], ['"a"', '"b"', '"ab"', '"0"', '""', '"length"'], ['0', '"0"', 'null', 'undefined', 'true', 'false', '1.5', '-0', 'NaN', '"x"', '1'], ['0', '1', 'q', '2', 'mix(1)', '1'], ['2.5', '1', '3', '1e10', '4294967296']]);
        const used = pool.filter(() => chance(4, 5)), at = int(used.length + 1), c = inner(cx, { fuel: 15, funs: [], ctors: [] });
        const arm = () => `${S(c, 0)} ${pick(['break;', 'break;', 'return 1;', '', 'continue;'])}`, list = used.map(v => `case ${v}: ${arm()}`); if (chance(3, 4)) list.splice(at, 0, `default: ${arm()}`);
        say(`let ${f}F = new Float64Array([0, -0, 1, 2, 2.5, NaN, 7, 100]); function ${f}(v, q) { let t = 0; for (let j = 0; j < 3; j++) { t++; switch (${pick(['v', 'v', 'v', 'v + j', '"" + v', 'v * 1'])}) {\n${list.join('\n')}\n} t += 10; } return t; }`);
        cx.funs.push({ name: f, n: 2, cost: 45, on: (pk, a, k) => `${f}(${pick([`${k.loop || 1} % 9`, `${f}F[(${k.loop || 1} >>> 0) % 8]`, pick(pool).replace(/^q$|^mix.*/, '1'), pick(pool).replace(/^q$|^mix.*/, '1'), `["a", "a" + "b", "", null, 0, "0", true, 1.5][(${k.loop || 1} >>> 0) % 8]`])}, ${small()})` }); break;
      }
      case 'forms': {
        // call, apply, bind and arguments objects in all their forms.
        const f = fresh('fo'), g = fresh('fo'), strict = chance(1, 2), n = int(4), p = Array.from({ length: n }, () => fresh('p')), P = p[0] || '5';
        const a = pick(['arguments', '(() => arguments)()', 'arguments']);
        say(`function ${f}(${p.join(', ')}) { ${strict ? '"use strict"; ' : ''}${pick(['', `arguments[${int(3)}] = 9;`, p.length ? `${P} = 8;` : '', 'arguments.length = 2;', 'arguments[7] = 1;', 'delete arguments[0];', 'arguments.x = 1;', 'const q = arguments; q[1] = q[0];'])} ${pick([`let t = 0; for (let i = 0; i < ${a}.length; i++) t = (t * 3 + (${a}[i] | 0)) | 0; return t;`, `return ${a}.length + (${P} | 0);`, `return [...${a}].length * 10 + (${a}[1] | 0);`, 'let t = 0; for (const v of arguments) t += v | 0; return t;', 'return Array.prototype.slice.call(arguments, 1).length;', 'return Math.max.apply(null, arguments);', `return (typeof this) + ${a}[0];`, 'return arguments[arguments.length - 1];', 'return arguments;', 'try { return arguments.callee === ' + f + '; } catch (e) { return e.name; }', 'return JSON.stringify(arguments);', 'return arguments[1.5] + arguments["0"] + arguments[-1];'])} }`);
        const how = pick([`return ${f}.call(this, a, b);`, `return ${f}.apply(b, [a, b, 3]);`, `return ${f}.apply(this, arguments);`, `return ${f}.call();`, `return ${f}(...arguments, 4);`, `return ${f}.bind(a, 1)(b);`, `return Function.prototype.call.call(${f}, null, a, b);`, `return Reflect.apply(${f}, a, [b]);`, `return ${f}.call(a, b, 1, 2, 3, 4, 5, 6, 7, 8);`, `const h = ${f}; return h(a) + "" + h(a, b, a);`, `return new ${f}(a, b) instanceof ${f};`]);
        say(`function ${g}(a, b) { ${chance(1, 3) ? '"use strict"; ' : ''}${how} }`);
        cx.funs.push({ name: f, n: Math.max(n, 1), cost: 25, plain: true }, { name: g, n: 2, cost: 30, plain: true }, { name: g, n: 2, cost: 30, on: (pk, x, k) => `${g}(${k.loop || 3}, ${pick(['1', '"s"', 'null', '{ length: 2 }', 'undefined', '[1]'])})` });
        cx.events = [...(cx.events || []), `${f}.call = () => 11;`, `Function.prototype.call = function() { mix(2); return 12; };`, `Function.prototype.apply = () => 13;`, `Array.prototype[Symbol.iterator] = function*() { yield 5; };`];
        break;
      }
      case 'handlers': {
        // Handlers pushed by one engine and dropped by the other, at depth.
        const f = fresh('hd'), g = fresh('hd'), D = pick([5, 40, 1022, 1025, 2500]), e = fresh('e'), wrap = pick([b => `try { ${b} } finally { hn++; }`, b => `try { ${b} } catch (${e}) { hn += 3; if (n & 1) throw ${e}; return n; }`, b => `try { try { ${b} } finally { hn++; } } catch (${e}) { hn ^= 1; throw ${e}; }`, b => `for (const q of [1, 2]) { try { ${b} } finally { hn++; if (n % 5 === 4) continue; } }`]);
        const call = pick([`${f}(n - 1, x)`, `[n - 1].map(m => ${f}(m, x))[0]`, `${f}(n - 1, x) + 1`]), big = /map/.test(call) ? Math.min(D, 40) : /for/.test(wrap('')) ? Math.min(D, 9) : D;
        say(`var hn = 0; function ${f}(n, x) { ${wrap(`if (n <= 0) { if (x & 1) throw x; return x; } ${pick(['', `if (n === 3 && x & 2) throw "m";`])} return ${call};`)} return -n; }`);
        say(`function ${g}(x) { let t = 0; ${pick(['', 'try {'])} for (let k = 0; k < 3; k++) { try { t += ${f}(${pick(['k', '2', String(big), '6'])}, x + k) | 0; } catch (${e}) { t ^= 9; ${pick(['', 'continue;', 'break;'])} } finally { t++; } }`);
        const open = top.pop(); say(open + (open.includes('0; try {') ? ' } finally { hn += 7; }' : '') + ' return t + hn; }');
        cx.funs.push({ name: g, n: 1, cost: big > 50 ? 350 : 90, on: (pk, x, k) => `${g}(${k.loop || 1})` });
        say(`for (let k = 0; k < 5; k++) { try { mix(${f}(${big}, k)); } catch (${e}) { note(${e}); } mix(hn); }`);
        break;
      }
      case 'loops': variable(pick(edge)); func(); break;
      case 'builtin': {
        const f = fresh('bu'), c = inner(cx, { fuel: 20, funs: [], ctors: [], loop: null }), v = params(c, 2, true).names, e = fresh('e');
        say(`function ${f}(${v}) { ${pick([`return ${builtin(c)};`, `try { return ${builtin(c)}; } catch (${e}) { note(${e}); return ${v[0]}; }`,
          `let q = ${builtin(c)}; try { try { q = ${builtin(c)}; } finally { mix(${v[0]}); } } catch (${e}) { note(${e}); } return q;`, `for (let k = 0; k < 4; k++) mix(${builtin(c)}); return ${builtin(c)};`])} }`);
        cx.funs.push({ name: f, n: 2, cost: 40, plain: true });
        cx.events = [...(cx.events || []), `MP.get = (k) => 5;`, `Map.prototype.get = function(k) { return k; };`, `String.prototype.slice = function() { mix(1); return "sl"; };`, `ST = ${pick(['"\u0130AbC"', '""', '7', '["a", "b"]', 'new String("abc")', '{ slice() { return 3; }, startsWith: 1 }', '"abc".repeat(50)'])};`,
          `RegExp.prototype.exec = function() { mix(2); return null; };`, `RX = ${pick(['/b/g', '/(?:)/y', '{ test() { return 4; } }'])};`, `delete Set.prototype.has;`, `SE = new Map;`, `MP = new (class extends Map { get(k) { return super.get(k) ?? 8; } });`];
        break;
      }
      case 'wide': {
        const f = fresh('wi'), n = pick([120, 130, 140, 250, 256, 260, 300]), c = inner(cx, { fuel: 20, funs: cx.funs.filter(q => q.cost < 15), args: false }), p = params(c, 2, true), v = Array.from({ length: n }, (_, k) => `l${k}`);
        c.reads.push(...v.slice(-8), v[0], v[127] ?? v[3]); c.writes.push(...v.slice(-4), v[1]);
        const captured = chance(1, 2);
        say(`function ${f}(${p.text}) { let ${v.map((x, k) => `${x} = ${k ? k % 7 : p.names[0]}`).join(', ')}; ${captured ? `const cl = () => l${n - 1}++ + l0 + l${n >> 1};` : ''}
  for (let j = 0; j < 4; j++) { l${n - 1} = ${E(c, 2)}; l1 = ${E(c, 2)}; ${captured ? 'mix(cl());' : ''} ${S(c, 1)} } return l0 + l1 + ${E(c, 2)} + ${captured ? 'cl()' : `l${n - 2}`}; }`);
        cx.funs.push({ name: f, n: 2, cost: 60, plain: true }); break;
      }
      case 'globals': {
        const v = fresh('gv'), l = fresh('gl'), f = fresh('gf'), g = fresh('gx');
        say(`globalThis.${v} = ${lit()}; (0, eval)("var ${g} = ${small()};");\nlet ${l} = ${lit()}; const ${l}c = 4;`); cx.script = true;
        say(`function ${f}(a) { ${pick([`${v} = a; return ${l} + ${v};`, `${l} = (${l} + ${v}) | 0; return ${l}c + ${l};`, `${g}++; return ${g} + ${v};`, `return typeof ${v} + ${l};`, `if (a === 40) ${l}c = 1; return ${v} * ${l}c;`, `return globalThis.${v} + this.${g};`])} }`);
        cx.reads.push(v, l, g); cx.writes.push(v, l, g); cx.funs.push({ name: f, n: 1, cost: 15, plain: true });
        cx.events = [...(cx.events || []), `delete globalThis.${v};`, `Object.defineProperty(globalThis, "${v}", { configurable: true, get() { mix(4); return ${lit()}; }, set(x) { mix(x); } });`, `Object.defineProperty(globalThis, "${g}", { writable: false, value: 2 });`,
          `for (let k = 0; k < 30; k++) globalThis["zz" + k] = k;`, `(0, eval)("let ${fresh('gn')} = 1;");`, `Object.defineProperty(globalThis, "${v}", { writable: false, value: 3 });`, `(0, eval)("let ${v} = 9;");`];
        break;
      }
      case 'primitives': {
        const f = fresh('pr'), c = inner(cx, { fuel: 20, self: false, args: true, funs: [] }), strict = chance(1, 2);
        say(`function ${f}(a) { ${strict ? '"use strict";' : ''} ${pick(['return typeof this;', 'return this === a;', 'this.zz = 1; return this.zz;', 'return this.length;', 'return this + 1;', `return ${E(c, 1)} + (this == a);`])} }
Number.prototype.pm = String.prototype.pm = Boolean.prototype.pm = Object.prototype.pm = ${f};`);
        const l = fresh('l'); say(`let ${l} = [1, 2.5, "ab", true, {}, [1], "ab", 3];`);
        cx.funs.push({ name: f, n: 1, cost: 20, on: (pk, a, k) => `${l}[${k.loop ? `${k.loop} & 7` : 2}].pm(${a})` }); break;
      }
      case 'web': {
        // Another realm in the same runtime, and callbacks from the host. Node has neither.
        cx.web = true;
        const w = fresh('w'), f = fresh('fr'), c = inner(cx, { fuel: 20, funs: [], ctors: [] }), v = params(c, 1, true).names[0], b = E(inner(c, { reads: ['a'], writes: [], objs: [], arrs: [], ctors: [], funs: [] }), 2);
        say(`const ${w}f = document.createElement("iframe"); document.body.append(${w}f); const ${w} = ${w}f.contentWindow;`);
        say(`${w}.eval(${JSON.stringify(`function far(a) { return ${b}; } function me() { return this === window; } var Far = class { constructor(a) { this.x = a; this.y = 1; } m(a) { if (a === 9) throw new TypeError("far"); return a + this.x; } }; function each(f, n) { let t = 0; for (let i = 0; i < n; i++) t += f(i) | 0; return t; }`)});`);
        say(`const ${w}F = ${w}.eval("Far"), ${w}o = new ${w}F(3); let ${w}n = document.createElement("p"); document.body.append(${w}n);`);
        say(`function ${f}(${v}) { ${pick([`return ${w}.far(${v});`, `return ${w}o.m(${v});`, `return new ${w}F(${v}).m(1);`, `return ${w}.each((q) => ${E(inner(c, { reads: ['q'] }), 1)}, 5);`, `return ${w}.me.call(undefined) + ${w}.me();`, `return [] instanceof ${w}.Array;`,
          `${w}n.id = "k" + (${v} & 3); return ${w}n.id.length;`, `${w}n.textContent = ${v}; return ${w}n.firstChild ? ${w}n.firstChild.data : 0;`, `let t = 0; ${w}n.onclick = (e) => { t = ${E(c, 1)}; }; ${w}n.click(); return t;`, `return document.all ? 1 : typeof document.all;`, `return (document.all == null) + (document.all === undefined);`,
          `${w}n.ex = ${v}; return ${w}n.ex;`, `return document.getElementsByTagName("p").length + ${w}n.children.length;`, `try { return ${w}o.m(9); } catch (e) { mix(e instanceof TypeError); mix(e instanceof ${w}.TypeError); note(e); return ${v}; }`, `let t = 0; document.querySelectorAll("p").forEach((q, k) => { t += k + ${v}; }); return t;`])} }`);
        cx.funs.push({ name: f, n: 1, cost: 50, plain: true });
        cx.events = [...(cx.events || []), `${w}.far = (a) => a;`, `${w}F.prototype.m = function() { return 2; };`, `${w}f.remove();`, `${w}n = ${w}.document.createElement("b");`, `${w}.Array.prototype.x = 3;`, `${w}n = document.all;`];
        break;
      }
      case 'strings': {
        const f = fresh('st'), v = fresh('s'); say(`let ${v} = ${pick(['"abc"', '"\\u00df"', '"\\ud83d\\ude00x"', '""', '"0123456789"'])};`);
        cx.reads.push(v);
        say(`function ${f}(a, b) { ${pick([`return ("" + a).charCodeAt(b & 7);`, `return (a + "${pick(['', 'x'])}") === (b + "x");`, `${v} = ${v}.length > 30 ? "" : ${v} + a; return ${v}.length;`, `return ("k" + a)[b & 1];`, `return \`\${a}|\${b}\`;`, `return ("" + a) < ("" + b);`, `return ("" + a).slice(1).toUpperCase();`, `return ("" + a).indexOf("1") + ("" + b).length;`])} }`);
        cx.funs.push({ name: f, n: 2, cost: 30, plain: true }); break;
      }
    }
  }

  variable(small()); if (chance(1, 2)) variable();
  if (chance(1, 2)) object();
  if (chance(1, 3)) array();
  const kinds = [kindOf()];
  while (kinds.length < 3 && chance(3, 5)) kinds.push(kindOf());
  // At most one of the kinds that provide the asynchronous part.
  { let one = 0; for (let k = kinds.length - 1; k >= 0; k--) if (['later', 'realms', 'frames', 'turns', 'shadow', 'promises', 'asyncgen', 'reenter', 'dying'].includes(kinds[k]) && one++) kinds.splice(k, 1); }
  if (kinds.includes('long')) kinds.length = 1;
  const parts = [];
  for (const k of kinds) { scene(k); top.push(hot(k)); }
  if (chance(1, 3) && !kinds.includes('long')) top.push(hot(pick(kinds)));
  if (cx.tail) top.push(cx.tail);

  const code = top.join('\n');
  const cheap = `function mix(v) {
  if (v !== v) v = 11;
  else if (v === 0) { if (1 / v < 0) v = 7; }
  s = (s << 5) ^ (s >>> 3) ^ v;
  if (v !== (v | 0)) full(v);
  return s;
}
function full(v) {`;
  const prelude = `var s = ${int(99)}, M = [], Z = 0;
${clean ? cheap : 'function mix(v) {'}
  let h;
  switch (typeof v) {
    case "number": h = v !== v ? 11 : v === 0 ? (1 / v < 0 ? 7 : 3) : (v | 0) ^ ((v % 1) * 65536 | 0) ^ (v > 4294967295 ? 5 : v < -4294967295 ? 6 : 0); break;
    case "string": h = v.length * 31 + 1; for (let k = 0; k < v.length && k < 12; k++) h = (h * 7 + v.charCodeAt(k)) | 0; break;
    case "boolean": h = v ? 17 : 19; break;
    case "undefined": h = 23; break;
    case "function": h = 29; break;
    default: h = v === null ? 37 : 41;
  }
  s = (Math.imul(s, 33) + h) | 0;
  return s;
}
function note(e) {
  mix(e instanceof Error ? e.name : e);
  if (M.length < 10) put(e instanceof Error ? String(e.stack).slice(0, 400) : typeof e);
}
function put(v) { if (M.length < 60) Object.defineProperty(M, M.length, { value: v, writable: true, enumerable: true, configurable: true }); }
function trace() { if (M.length < 10) put(String(new Error("at").stack).slice(0, 500)); }
var OV = { valueOf() { mix(1); return 4; } }, OS = { toString() { trace(); return "os"; } };
var ST = "abcAB", MP = new Map([[1, 2], ["k", 3]]), SE = new Set([1, "q"]), RX = /b/;
function show(v) { if (typeof v === "undefined") return "undefined"; return typeof v === "number" ? (Object.is(v, -0) ? "-0" : String(v)) : typeof v === "string" ? v.slice(0, 40) : v === null || typeof v !== "object" ? typeof v + ":" + (typeof v === "function" ? "" : String(v)) : Array.isArray(v) ? "[" + v.length + "]" : "{" + Object.keys(v).slice(0, 8) + "}"; }`;
  const ends = [...new Set([...cx.writes, ...cx.objs, ...cx.arrs])].map(v => `() => show(${v})`);
  const finish = `[s, [${ends.join(', ')}].map(f => { try { return f(); } catch (e) { return "!" + (e && e.name); } }), M]`;
  if (cx.web) kinds.push('host');
  let src;
  const start = prelude + (cx.early ? '\nvar Early = 0;' : '') + (cx.helpers ? `
const sleep = (n = 0) => new Promise(r => setTimeout(r, n));
function junk(n) { let k = null; for (let i = 0; i < n; i++) k = { a: [i, {}], k: i & 7 ? k : null }; return k ? 1 : 0; }
const hold = w => ({ lit: w.lit, arr: w.arr, chk: w.chk, me: w.me, K: w.K, D: w.D, each: w.each, bounce: w.bounce, boom: w.boom, safe: w.safe, glob: w.glob, clos: w.clos, iter: w.iter, rest: w.rest, args: w.args, calc: w.calc });
const loaded = (f, code) => new Promise(r => { f.onload = () => { f.onload = null; r(); }; f.srcdoc = "<script>" + code + "<\\/script>"; if (!f.isConnected) document.body.append(f); });` : '');
  const later = cx.later;
  if (cx.turn) src = `${start}\nconst tick = () => new Promise(r => setTimeout(r, 0));\n(async function() {\n${code}\n${cx.turn}\nreturn ${finish};\n})()`;
  else if (later) src = `${start}\n(async function() {\n${code}\nfor (let t = 0; t < 6; t++) { try { mix(await ${later[0]}(t)); } catch (e) { note(e); } }\n${later.length > 1 ? `mix((await Promise.allSettled([1, 2, 3].map(${later[1]}))).map(r => r.status).join());` : ''}\nreturn ${finish};\n})()`;
  else if (!cx.script && chance(1, 2)) src = `${start}\n(function() {\n${code}\nreturn ${finish};\n})()`;
  else src = `${start}\n${code}\n${finish}`;
  if (cx.web) src = '//host only\n' + src; else if (cx.realms) src = '//realms\n' + src;
  return { seed, kinds: clean ? [...kinds, 'clean'] : kinds, src };
}
