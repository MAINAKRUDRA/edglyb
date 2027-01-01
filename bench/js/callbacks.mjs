// Nanoseconds per callback of the built-ins that call back, against a hand-written loop calling the
// same function.
//
//   node bench/js/callbacks.mjs label=/path/to/jsbench [label=/path ...] [--repeats N] [--only RE] [--json FILE]
//
// Each jsbench runs every case with the baseline tier off and on (`jsbench baseline`); node runs the same
// text with and without its compilers. Repeats rotate through the engines; the table has medians.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const option = (name, or) => { const i = args.indexOf(name); return i < 0 ? or : args.splice(i, 2)[1]; };
const repeats = +option('--repeats', 5);
const only = new RegExp(option('--only', '.'));
const json = option('--json', '');
const binaries = args.map((x) => x.split('='));

const N = 1000, TURNS = 20;
const data = {
  ints: { make: `Array.from({ length: ${N} }, (_, i) => i)`, get: 'x' },
  objects: { make: `Array.from({ length: ${N} }, (_, i) => ({ id: i, name: 'n' + i }))`, get: 'x.id' },
};
// The callback, how the method is called, and the loop that does the same.
const methods = {
  forEach: [(x) => `(x) => { last = ${x}; }`, 'a.forEach(f)', 'for (let i = 0; i < a.length; i++) f(a[i], i, a)'],
  map: [(x) => `(x) => ${x} + 1`, 'a.map(f).length', 'const o = []; for (let i = 0; i < a.length; i++) o.push(f(a[i], i, a)); return o.length'],
  filter: [(x) => `(x) => (${x} & 1) === 0`, 'a.filter(f).length', 'const o = []; for (let i = 0; i < a.length; i++) if (f(a[i], i, a)) o.push(a[i]); return o.length'],
  some: [(x) => `(x) => ${x} < 0`, '+a.some(f)', 'let r = 0; for (let i = 0; i < a.length; i++) if (f(a[i], i, a)) { r = 1; break; } return r'],
  every: [(x) => `(x) => ${x} >= 0`, '+a.every(f)', 'let r = 1; for (let i = 0; i < a.length; i++) if (!f(a[i], i, a)) { r = 0; break; } return r'],
  find: [(x) => `(x) => ${x} < 0`, 'a.find(f) === undefined ? 1 : 0', 'let r = 1; for (let i = 0; i < a.length; i++) { const x = a[i]; if (f(x, i, a)) { r = x; break; } } return r'],
  findIndex: [(x) => `(x) => ${x} < 0`, 'a.findIndex(f)', 'let r = -1; for (let i = 0; i < a.length; i++) if (f(a[i], i, a)) { r = i; break; } return r'],
  findLast: [(x) => `(x) => ${x} < 0`, 'a.findLast(f) === undefined ? 1 : 0', 'let r = 1; for (let i = a.length - 1; i >= 0; i--) { const x = a[i]; if (f(x, i, a)) { r = x; break; } } return r'],
  findLastIndex: [(x) => `(x) => ${x} < 0`, 'a.findLastIndex(f)', 'let r = -1; for (let i = a.length - 1; i >= 0; i--) if (f(a[i], i, a)) { r = i; break; } return r'],
  reduce: [(x) => `(t, x) => (t + ${x}) | 0`, 'a.reduce(f, 0)', 'let t = 0; for (let i = 0; i < a.length; i++) t = f(t, a[i], i, a); return t'],
  reduceRight: [(x) => `(t, x) => (t + ${x}) | 0`, 'a.reduceRight(f, 0)', 'let t = 0; for (let i = a.length - 1; i >= 0; i--) t = f(t, a[i], i, a); return t'],
  flatMap: [(x) => `(x) => ${x} + 1`, 'a.flatMap(f).length', 'const o = []; for (let i = 0; i < a.length; i++) o.push(f(a[i], i, a)); return o.length'],
  sort: [() => '(x, y) => (x.id ?? x) - (y.id ?? y)', 'a.toSorted(f).length', ''],
};
const more = {
  'Array.from ints': ['', '(x) => x + 1', `Array.from({ length: ${N} }, (_, i) => i)`, 'Array.from(a, f).length', 'const o = []; for (let i = 0; i < a.length; i++) o.push(f(a[i], i)); return o.length'],
  'typed.forEach': ['', '(x) => { last = x; }', `new Float64Array(${N}).fill(3)`, 'a.forEach(f)', 'for (let i = 0; i < a.length; i++) f(a[i], i, a)'],
  'typed.map': ['', '(x) => x + 1', `new Float64Array(${N}).fill(3)`, 'a.map(f).length', 'const o = new Float64Array(a.length); for (let i = 0; i < a.length; i++) o[i] = f(a[i], i, a); return o.length'],
  'Map.forEach': ['', '(x) => { last = x; }', `new Map(Array.from({ length: ${N} }, (_, i) => [i, i]))`, 'a.forEach(f)', 'for (const [k, v] of a) f(v, k, a)'],
  'Set.forEach': ['', '(x) => { last = x; }', `new Set(Array.from({ length: ${N} }, (_, i) => i))`, 'a.forEach(f)', 'for (const v of a) f(v, v, a)'],
  // Frameworks mostly walk short lists: a call of the method itself, with three callbacks. ns per element.
  'forEach of 3': ['', '(x) => { last = x; }', '[1, 2, 3]', 'for (let k = 0; k < 333; k++) a.forEach(f)', 'for (let k = 0; k < 333; k++) for (let i = 0; i < a.length; i++) f(a[i], i, a)'],
  'map of 3': ['', '(x) => x + 1', '[1, 2, 3]', 'for (let k = 0; k < 333; k++) last = a.map(f)', 'for (let k = 0; k < 333; k++) { const o = []; for (let i = 0; i < a.length; i++) o.push(f(a[i], i, a)); last = o; }'],
  'replace': ['', '(x) => x', `'ab '.repeat(${N})`, 'a.replace(/a/g, f).length', ''],
  'JSON reviver': ['', '(k, v) => v', `JSON.stringify(Array.from({ length: ${N} }, (_, i) => i))`, 'JSON.parse(a, f).length', ''],
};
const cases = [];
const add = (name, make, f, body, loop) => {
  if (!only.test(name)) return;
  // A case is an expression, or statements that return.
  const program = (text) => `'use strict';(() => { let last = 0; const a = ${make}; const f = ${f};
    return () => { let s = 0; for (let turn = 0; turn < ${TURNS}; turn++) s = (s + (turnOf(a, f) | 0)) | 0; return s; };
    function turnOf(a, f) { ${/^(for|let|const)\b/.test(text) ? text : 'return ' + text}; } })()`;
  cases.push({ name, method: program(body), loop: loop ? program(loop) : '' });
};
for (const [name, [f, body, loop]] of Object.entries(methods)) {
  for (const [kind, d] of Object.entries(data)) add(`${name} ${kind}`, d.make, f(d.get), body, loop);
}
for (const [name, [, f, make, body, loop]] of Object.entries(more)) add(name, make, f, body, loop);

const dir = mkdtempSync(join(tmpdir(), 'callbacks-'));
const node = `const f = (0, eval)(require('fs').readFileSync(process.argv[1], 'utf8')); let r;
  for (let i = 0; i < 40; i++) r = f(); const t = process.hrtime.bigint(); for (let i = 0; i < 60; i++) r = f();
  console.log(r + '\\t' + Number(process.hrtime.bigint() - t) / 60);`;
const engines = [];
for (const [label, path] of binaries) {
  engines.push({ columns: [`${label} plain`, `${label} tier`], run(file) {
    const f = execFileSync(path, ['baseline', file, '12'], { encoding: 'utf8' }).trim().split('\t');
    return [f[0], [+f[1], +f[2]]];
  } });
}
for (const [label, flags] of [['node --jitless', ['--jitless']], ['node', []]]) {
  engines.push({ columns: [label], run(file) {
    const f = execFileSync('node', [...flags, '-e', node, file], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split('\t');
    return [f[0], [+f[1]]];
  } });
}
const columns = engines.flatMap((e) => e.columns);
const samples = {};
try {
  for (const c of cases) for (const part of ['method', 'loop']) if (c[part]) {
    const file = join(dir, `${cases.indexOf(c)}-${part}.js`);
    writeFileSync(file, c[part]);
    c[part + 'File'] = file;
  }
  for (let r = 0; r < repeats; r++) for (const c of cases) for (const part of ['method', 'loop']) {
    if (!c[part]) continue;
    let answer;
    for (let k = 0; k < engines.length; k++) {
      const e = engines[(k + r) % engines.length];
      const [value, ns] = e.run(c[part + 'File']);
      if (answer !== undefined && answer !== value) throw new Error(`${c.name} ${part}: ${answer} and ${value}`);
      answer = value;
      ns.forEach((x, i) => ((samples[`${c.name}|${part}|${e.columns[i]}`] ??= []).push(x / TURNS / N)));
    }
  }
} finally { rmSync(dir, { recursive: true }); }
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
console.log(`ns per callback: the method / the loop. Medians of ${repeats}.\n`);
console.log(`| case | ${columns.join(' | ')} |\n|---|${columns.map(() => '---:').join('|')}|`);
for (const c of cases) {
  console.log(`| ${c.name} | ${columns.map((e) => {
    const m = median(samples[`${c.name}|method|${e}`]).toFixed(1);
    return c.loop ? `${m} / ${median(samples[`${c.name}|loop|${e}`]).toFixed(1)}` : m;
  }).join(' | ')} |`);
}
if (json) writeFileSync(json, JSON.stringify(samples, null, 1));
