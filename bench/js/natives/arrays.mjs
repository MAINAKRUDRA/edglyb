// Array methods without a callback, by length, and the general cost of species. Same shape as ops.mjs.
const mk = (n) => `const a = Array.from({ length: ${n} }, (_, i) => i)`;
const ops = { empty: ['', ''] };
for (const n of [0, 4, 16, 64, 1000]) {
  const few = n > 64 ? 'if ((i & 31) === 0) ' : '';
  ops[`slice() of ${n}`] = [mk(n), `${few}u = a.slice();`];
  ops[`slice(1) of ${n}`] = [mk(n), `${few}u = a.slice(1);`];
  ops[`indexOf last of ${n}`] = [mk(n), `${few}t += a.indexOf(${n - 1});`];
  ops[`includes no of ${n}`] = [mk(n), `${few}if (a.includes('x')) t++;`];
}
Object.assign(ops, {
  '[...a] of 4': [mk(4), 'u = [...a];'], 'concat 4+4': [mk(4), 'u = a.concat(a);'], 'at(-1)': [mk(4), 't += a.at(-1);'], 'reverse 4': [mk(4), 'a.reverse();'],
  'splice(1,1,x) of 4': [mk(4), 'u = a.splice(1, 1, i);'], 'shift+push of 4': [mk(4), 'a.push(a.shift());'], 'unshift+pop of 4': [mk(4), 'a.unshift(a.pop());'],
  'join of 4': [mk(4), "u = a.join('-');"], 'map of 4': [mk(4) + '; const f = (x) => x', 'u = a.map(f);'], 'loop copy of 4': [mk(4), 'const b = []; for (let j = 0; j < a.length; j++) b.push(a[j]); u = b;'],
  'loop find of 4': [mk(4), 'let r = -1; for (let j = 0; j < a.length; j++) if (a[j] === 3) { r = j; break; } t += r;'],
});
const text = Object.entries(ops).map(([name, [setup, op]]) => `F[${JSON.stringify(name)}] = () => { ${setup}; let u; return () => { let t = 0; for (let i = 0; i < 10000; i++) { ${op} } return Math.floor(t); }; };`).join('\n');
console.log(`const F = {};\n${text}\nglobalThis.__tg = { K: {}, prepare(n) { this.K[n] = F[n](); return true; }, once(n, reps) { let s = 0; for (let i = 0; i < reps; i++) s = (s + this.K[n]()) % 2147483647; return [0, s]; } };`);
