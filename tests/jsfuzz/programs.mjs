// Whole programs for the compiled tier in the browser: several functions,
// classes and closures called from hot loops, with events in mid-loop that
// invalidate what the compiler assumed. One seed is one program, always.
//
// A program is a script whose value is JSON: [checksum, final values, notes].
// Notes (messages, stacks, depths) are engine specific: they are compared
// between the two Blood modes and never with node.

const edge = ['0','-0','1','-1','2','31','32','33','-32','2147483647','-2147483648',
  '2147483648','-2147483649','4294967295','1073741823','1073741824','46341','65536','9007199254740991',
  '0.5','-1.25','1e-310','1e308','NaN','Infinity','-Infinity'];
const odd = ['null','undefined','true','false','""','"0"','"-1"','"foo"','"1.5"','"length"'];
// Operands no compiled guard accepts: some coerce with effects, some throw.
const rare = ['5n','-1n','Symbol.iterator','OV','OS','[]','{}','[7]','(() => 1)','4294967296n'];
export const defaults = { calls:10, methods:10, classes:9, closures:9, recursion:6, args:9, unwind:10,
  shapes:10, accessors:7, numeric:8, arrays:8, resumable:7, dynamic:4, depth:2, long:2, natives:6, loops:7, strings:4,
  builtin:7, wide:3, globals:4, primitives:3, web:4, turns:6,
  early:4, nested:6, chain:4 };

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
        `undefined`, `{}`, `Object.assign(function(a) { return a; }, { k: 1 })`, `String`, `Number`, `eval`, `function(a) { throw a; }`, `function(a, b, c, d, e, f, g, h) { return arguments.length + (h === undefined ? 1 : 2); }`])};`);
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
for (let t = 0; t < 3; t++) { try { ${f}(0); } catch (e) { mix(e instanceof RangeError ? 1 : 2); M.push(e.name + ":" + e.message + ":" + ${d}); } }`;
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
      case 'loops': variable(pick(edge)); func(); break;
      case 'builtin': {
        const f = fresh('bu'), c = inner(cx, { fuel: 20, funs: [], ctors: [], loop: null }), v = params(c, 2, true).names, e = fresh('e');
        say(`function ${f}(${v}) { ${pick([`return ${builtin(c)};`, `try { return ${builtin(c)}; } catch (${e}) { note(${e}); return ${v[0]}; }`,
          `let q = ${builtin(c)}; try { try { q = ${builtin(c)}; } finally { mix(${v[0]}); } } catch (${e}) { note(${e}); } return q;`, `for (let k = 0; k < 4; k++) mix(${builtin(c)}); return ${builtin(c)};`])} }`);
        cx.funs.push({ name: f, n: 2, cost: 40, plain: true });
        cx.events = [...(cx.events || []), `MP.get = (k) => 5;`, `Map.prototype.get = function(k) { return k; };`, `String.prototype.slice = function() { mix(1); return "sl"; };`, `ST = ${pick(['"\u0130AbC"', '""', '7', '["a", "b"]', 'new String("abc")', '{ slice() { return 3; }, startsWith: 1 }', '"abc".repeat(50)'])};`,
          `RegExp.prototype.exec = function() { mix(2); return null; };`, `RX = ${pick(['/b/g', '/(?:)/y', '{ test() { return 4; } }'])};`, `Object.prototype.toJSON = function() { mix(9); return 1; };`, `delete Set.prototype.has;`, `SE = new Map;`, `MP = new (class extends Map { get(k) { return super.get(k) ?? 8; } });`];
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
        cx.events = [...(cx.events || []), `delete globalThis.${v};`, `Object.defineProperty(globalThis, "${v}", { configurable: true, get() { mix(4); return ${lit()}; }, set(x) { mix(x); } });`, `Object.defineProperty(globalThis, "${g}", { writable: false });`,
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
        say(`${w}.eval(${JSON.stringify(`function far(a) { return ${b}; } function self() { return this === window; } class Far { constructor(a) { this.x = a; this.y = 1; } m(a) { if (a === 9) throw new TypeError("far"); return a + this.x; } } function each(f, n) { let t = 0; for (let i = 0; i < n; i++) t += f(i) | 0; return t; }`)});`);
        say(`const ${w}F = ${w}.eval("Far"), ${w}o = new ${w}F(3); let ${w}n = document.createElement("p"); document.body.append(${w}n);`);
        say(`function ${f}(${v}) { ${pick([`return ${w}.far(${v});`, `return ${w}o.m(${v});`, `return new ${w}F(${v}).m(1);`, `return ${w}.each((q) => ${E(inner(c, { reads: ['q'] }), 1)}, 5);`, `return ${w}.self.call(undefined) + ${w}.self();`, `return [] instanceof ${w}.Array;`,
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
  if (M.length < 10) M.push(e instanceof Error ? String(e.stack).slice(0, 400) : typeof e);
}
function trace() { if (M.length < 10) M.push(String(new Error("at").stack).slice(0, 500)); }
var OV = { valueOf() { mix(1); return 4; } }, OS = { toString() { trace(); return "os"; } };
var ST = "abcAB", MP = new Map([[1, 2], ["k", 3]]), SE = new Set([1, "q"]), RX = /b/;
function show(v) { if (typeof v === "undefined") return "undefined"; return typeof v === "number" ? (Object.is(v, -0) ? "-0" : String(v)) : typeof v === "string" ? v.slice(0, 40) : v === null || typeof v !== "object" ? typeof v + ":" + (typeof v === "function" ? "" : String(v)) : Array.isArray(v) ? "[" + v.length + "]" : "{" + Object.keys(v).slice(0, 8) + "}"; }`;
  const ends = [...new Set([...cx.writes, ...cx.objs, ...cx.arrs])].map(v => `() => show(${v})`);
  const finish = `[s, [${ends.join(', ')}].map(f => { try { return f(); } catch (e) { return "!" + (e && e.name); } }), M]`;
  if (cx.web) kinds.push('host');
  let src;
  const start = cx.early ? `${prelude}\nvar Early = 0;` : prelude;
  const later = cx.later;
  if (cx.turn) src = `${start}\nconst tick = () => new Promise(r => setTimeout(r, 0));\n(async function() {\n${code}\n${cx.turn}\nreturn ${finish};\n})()`;
  else if (later) src = `${start}\n(async function() {\n${code}\nfor (let t = 0; t < 6; t++) { try { mix(await ${later[0]}(t)); } catch (e) { note(e); } }\n${later.length > 1 ? `mix((await Promise.allSettled([1, 2, 3].map(${later[1]}))).map(r => r.status).join());` : ''}\nreturn ${finish};\n})()`;
  else if (!cx.script && chance(1, 2)) src = `${start}\n(function() {\n${code}\nreturn ${finish};\n})()`;
  else src = `${start}\n${code}\n${finish}`;
  if (cx.web) src = '//host only\n' + src;
  return { seed, kinds: clean ? [...kinds, 'clean'] : kinds, src };
}
