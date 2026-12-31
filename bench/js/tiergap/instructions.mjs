// User-mode instructions per kernel call, for comparing builds of Blood where time cannot (Linux, perf).
// node bench/js/tiergap/instructions.mjs LABEL=BIN [LABEL=BIN ...] [--calls 10] [--runs 2] [--only a,b] [--jobs 4]
// Loads a page that only prepares the kernel and one that also calls it, and divides the difference.
// The first label is the reference. List a binary twice for an A/A control.
import fs from 'node:fs';
import http from 'node:http';
import { spawn } from 'node:child_process';

const here = new URL('.', import.meta.url);
const opt = { calls: 10, runs: 2, jobs: 4, only: '' };
const engines = [];
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a.startsWith('--')) opt[a.slice(2)] = process.argv[++i];
  else engines.push([a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)]);
}
const files = ['richards', 'deltablue', 'react', 'react-dom'].map(n => ['/' + n + '.js', new URL('../fixtures/' + n + '.js', here)]);
files.push(['/kernels.js', new URL('kernels.js', here)]);
const bodies = new Map(files.map(([n, u]) => [n, fs.readFileSync(u)]));
// The page of tiergap.mjs.
const html = '<!doctype html><meta charset="utf-8"><body><script>function BenchmarkSuite(){} function Benchmark(){} function alert(msg){throw Error(msg)}</script>'
  + files.map(([n]) => `<script src="${n}"></script>`).join('');
const server = http.createServer((q, r) => {
  const b = bodies.get(q.url);
  r.setHeader('content-type', b ? 'text/javascript' : 'text/html');
  r.end(b || html);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;

function count(bin, script) {
  return new Promise((done, fail) => {
    const p = spawn('perf', ['stat', '-x,', '-e', 'instructions:u', '--', bin, 'eval', url, '--wait-until', 'load', '--script', script, '--json']);
    let out = '', err = '';
    p.stdout.on('data', d => out += d);
    p.stderr.on('data', d => err += d);
    p.on('close', code => {
      const m = /(\d+),,instructions:u/.exec(err);
      if (code || !m) fail(new Error(`${bin} ${script}\n${out}\n${err}`));
      else done([Number(m[1]), out]);
    });
  });
}
const text = fs.readFileSync(new URL('kernels.js', here), 'utf8');
const names = opt.only ? opt.only.split(',') : [...new Set([...text.matchAll(/(?:page|builtin|react|numeric): \[([^\]]*)\]/g)].flatMap(m => [...m[1].matchAll(/'(\w+)'/g)].map(x => x[1])))];
const work = [];
for (let run = 0; run < opt.runs; run++) for (const name of names) for (const [label, bin] of engines) work.push({ run, name, label, bin });
const cell = {}, check = {};
await Promise.all(Array.from({ length: Number(opt.jobs) }, async () => {
  for (let w; (w = work.shift());) {
    const [idle] = await count(w.bin, `__tg.prepare('${w.name}')`);
    const [busy, out] = await count(w.bin, `(__tg.prepare('${w.name}'), __tg.once('${w.name}', ${opt.calls})[1])`);
    ((cell[w.name] ??= {})[w.label] ??= []).push((busy - idle) / opt.calls);
    (check[w.name] ??= new Set()).add(JSON.stringify(JSON.parse(out).value ?? out.replace(/"\w*(ms|time|duration)\w*":[\d.]+/g, '')));
  }
}));
server.close();
const ref = engines[0][0], logs = {};
console.log('instructions:u per call, millions (ratio to ' + ref + '), smallest of ' + opt.runs + ' run(s)');
console.log('| kernel | ' + engines.map(e => e[0]).join(' | ') + ' | spread |\n|---|' + '---:|'.repeat(engines.length + 1));
for (const name of names) {
  const base = Math.min(...cell[name][ref]);
  const spread = Math.max(...Object.values(cell[name]).map(v => Math.max(...v) / Math.min(...v) - 1));
  console.log(`| ${name} | ` + engines.map(([l]) => {
    const v = Math.min(...cell[name][l]);
    (logs[l] ??= []).push(Math.log(v / base));
    return `${(v / 1e6).toFixed(2)} (${(v / base).toFixed(4)})`;
  }).join(' | ') + ` | ${(100 * spread).toFixed(2)}% |` + (check[name].size > 1 ? ' RESULTS DIFFER' : ''));
}
console.log('| geometric mean | ' + engines.map(([l]) => Math.exp(logs[l].reduce((a, b) => a + b) / logs[l].length).toFixed(4)).join(' | ') + ' | |');
