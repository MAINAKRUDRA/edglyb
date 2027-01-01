// See accept.sh.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {program} from './programs.mjs';
import {generate} from './generate.mjs';
import {ast, edits} from './reduce.mjs';
import {graph, source, judge, smaller} from './weak.mjs';
import {ways, wayProgram, wayShort} from './ways.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), [CAND, BASE, minutes = '5'] = process.argv.slice(2), JOBS = +(process.env.JOBS || os.availableParallelism()), SEED = +(process.env.SEED || 0);
const fail = t => { console.error(t); process.exit(2); };
if (!CAND || !BASE || !(+minutes > 0)) fail('usage: accept.sh CANDIDATE BASE [MINUTES]');
for (const b of [CAND, BASE]) try { fs.accessSync(b, fs.constants.X_OK); } catch { fail('not a program: ' + b); }
const only = process.env.ONLY?.split(','), wanted = g => !only || only.includes(g), worlds = wanted('worlds') && process.env.WORLDS !== '0';
if (worlds) try { createRequire(path.join(here, '../cdp/package.json'))('playwright-core'); } catch { fail('playwright-core is missing: npm ci in tests/cdp, or WORLDS=0'); }
const home = fs.mkdtempSync(path.join(fs.existsSync('/dev/shm') ? '/dev/shm' : os.tmpdir(), 'jsfuzz-accept-'));
let out = process.env.OUT;
process.on('exit', () => fs.rmSync(home, { recursive: true, force: true })); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(2));
const known = fs.readFileSync(path.join(here, 'accept-known.txt'), 'utf8').split('\n').filter(l => l.trim() && !l.startsWith('#')).map(l => { const [group, name, ...why] = l.trim().split(/\s+/); return { group, name, why: why.join(' ') }; });
// A known text, as /PATTERN/: the same answers once it is taken out of both.
const bare = (group, t) => known.filter(k => k.group === group && /^\/.*\/$/.test(k.name)).reduce((t, k) => t.replace(new RegExp(k.name.slice(1, -1), 'g'), ''), t);
const isKnown = (group, name) => known.some(k => k.group === group && k.name === String(name).replaceAll(' ', '_'));

/// One program in one binary: what it answers, or how it ended.
let files = 0;
async function run(bin, mode, src, limit = 9000, more = []) {
  const file = path.join(home, files++ + '.js'); fs.writeFileSync(file, src);
  const r = await new Promise(done => {
    const c = spawn(bin, ['eval', '--html', '', '--script', '@' + file, ...more], { env: { PATH: process.env.PATH, HOME: home, TZ: 'UTC', BLOOD_JS_JIT: mode, BLOOD_JS_TIER: '' }, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
    let text = '', err = '', late = false; const begun = performance.now(), timer = setTimeout(() => { late = true; try { process.kill(-c.pid, 'SIGKILL'); } catch { } }, limit);
    c.stdout.setEncoding('utf8').on('data', d => text += d); c.stderr.setEncoding('utf8').on('data', d => err += d);
    c.on('error', e => { clearTimeout(timer); fail(String(e)); });
    c.on('close', (code, signal) => {
      clearTimeout(timer); const ms = performance.now() - begun; err = err.replace(/^blood-browser: page 1: /, '').trim();
      done({ ms, text: late || /execution timed out/.test(err) ? 'timeout' : code === 0 ? text.trim() : err.startsWith('script_error:') ? 'throw:' + err.slice(14) : 'crash:' + (signal || code) + ': ' + (/blood trap[^\n]*/.exec(err)?.[0] ?? err.slice(0, 200)) });
    });
  });
  fs.rmSync(file, { force: true }); return r;
}
const full = t => /memory limit|heap limit exceeded/.test(t), DEPTH = /(Maximum call stack size exceeded:)(\d+)/g;
/// How two answers differ: undefined when they don't, else the form of it, which reducing has to keep.
function differ(a, b) {
  if (a.text === b.text) return b.ms > 1500 && b.ms > 8 * a.ms ? 'slow' : undefined;
  if (full(a.text)) return;
  if (a.text === 'timeout') return;                                  // says nothing, as the other may be quick
  if (b.text === 'timeout' || b.text.startsWith('crash:') || full(b.text)) return full(b.text) ? 'memory' : b.text.split(':')[0];
  const depths = t => [...t.matchAll(DEPTH)].map(m => +m[2]), x = depths(a.text), y = depths(b.text);
  if (x.length && a.text.replace(DEPTH, '$1') === b.text.replace(DEPTH, '$1')) return y.some((d, i) => d < x[i] * 0.95 - 8) ? 'less deep' : 'deeper';
  const form = t => t.startsWith('throw:') ? t.split(':').slice(0, 2).join(':') : 'value'; return `${form(a.text)}, ${form(b.text)}`;
}
const pairs = { interpreter: src => limit => [run(BASE, '0', src, limit), run(CAND, '0', src, limit)], tier: src => limit => [run(CAND, '0', src, limit), run(CAND, 'baseline', src, limit)] };
const compare = async (group, src, limit) => { const [a, b] = await Promise.all(pairs[group](src)(limit)); return { a, b, form: differ(a, b) }; };
const weigh = { calls: 30, methods: 25, closures: 25, args: 25, numeric: 30, unwind: 20, shapes: 20, wide: 25, long: 0, lookup: 30, ropes: 30, sets: 40, instance: 20, convert: 40, forms: 30, handlers: 25, chain: 20, later: 20, getters: 20, adds: 25, callbacks: 40, sorts: 30, walks: 20, promises: 25, asyncgen: 18, delegate: 25, privates: 25, proxies: 30, through: 30, apps: 40, syntax: 40, bytes: 15, matches: 15, shorts: 40, ends: 30, lengths: 40, dying: 10, reenter: 5, arena: 3, turns: 4, making: 45, tails: 35, literals: 40, keys: 40, mixed: 30 };
const make = (group, seed) => seed % 6 === 5 ? generate(seed, {}, 96).src + '()' : program(seed, { ...weigh, depth: group === 'interpreter' ? 25 : 4 }).src;

const todo = [], groups = {}, count = { interpreter: 2900, tier: 1900, collector: 280, worlds: 32 }; // a minute on 8 cores
const open = (name, n) => groups[name] = { n, done: 0, void: 0, known: 0, found: [], flaky: [] };
/// A difference has to show twice, the second time by itself as far as possible.
const report = (g, x) => { groups[g].found.push(x); };
for (const g of ['interpreter', 'tier']) if (wanted(g)) {
  const n = Math.round(count[g] * minutes), first = SEED + (g === 'tier' ? 3200000000 : 3100000000); open(g, n);
  for (let i = 0; i < n; i++) todo.push(async () => {
    const src = make(g, first + i), r = await compare(g, src); groups[g].done++;
    if (r.a.text === 'timeout' || full(r.a.text)) groups[g].void++; if (!r.form) return;
    const again = await compare(g, src, 15000); if (again.form !== r.form) { groups[g].flaky.push(`${first + i} ${r.form}`); return; }
    report(g, { name: first + i, src, form: r.form, ...again });
  });
}
if (wanted('depth')) { open('depth', Object.keys(ways).length);
  for (const name of Object.keys(ways)) todo.push(async () => {
    const src = wayProgram(name), r = await Promise.all([run(BASE, '0', src, 20000), run(CAND, '0', src, 20000), run(BASE, 'baseline', src, 20000), run(CAND, 'baseline', src, 20000)]), v = r.map(x => { try { return JSON.parse(x.text); } catch { return [x.text.split('\n')[0]]; } }); groups.depth.done++;
    const at = ['the first time', 'warm', 'in a listener', 'answer'], less = (a, b) => typeof a === 'number' && typeof b === 'number' ? b < a * 0.95 - 8 : a !== b && typeof a !== 'number', said = [];
    for (const [k, mode] of [[0, 'tier off'], [2, 'defaults']]) for (let i = 0; i < Math.max(v[k].length, v[k + 1].length); i++) if (less(v[k][i], v[k + 1][i])) said.push(`${mode}, ${at[i]}: ${v[k + 1][i]} for ${v[k][i]}`);
    // A way the tier doesn't get as far as the interpreter does, and did in BASE.
    for (let i = 0; i < 3; i++) if (less(v[1][i], v[3][i]) && !less(v[0][i], v[2][i]) && !less(v[0][i], v[1][i]) && !said.length) said.push(`${at[i]}: ${v[3][i]} at defaults for ${v[1][i]} with the tier off`);
    if (said.length) report('depth', { name, short: wayShort(name), form: said.join('; ') });
  }); }
const keep = { off: '0', defaults: 'baseline' };
async function weak(ps, mode) { const src = source(ps), [b, a] = await Promise.all([run(CAND, keep[mode], src, 30000, ['--settle-ms', '5000']), run(BASE, '0', src, 30000, ['--settle-ms', '5000'])]); return { ...judge(b.text === 'timeout' ? 'crash: SIGKILL' : b.text, a.text), base: judge(a.text === 'timeout' ? 'crash: SIGKILL' : a.text).kind }; }
if (wanted('collector')) { const n = Math.round(count.collector * minutes); open('collector', n);
  for (let i = 0; i < n; i++) todo.push(async () => {
    const seed = SEED + 3300000000 + i, mode = i & 1 ? 'defaults' : 'off', ps = graph(seed, i % 3 !== 0), r = await weak(ps, mode); groups.collector.done++;
    if (r.kind === 'ok') return; if (r.kind === 'memory' && r.base === 'memory' || r.kind === 'timeout' && r.base === 'timeout') { groups.collector.void++; return; }
    const again = await weak(ps, mode); if (again.kind === r.kind) report('collector', { name: seed, ps, mode, form: `${r.kind}: ${r.text ?? ''}${r.base === 'ok' ? '' : ' (BASE too: ' + r.base + ')'}`, kind: r.kind }); else groups.collector.flaky.push(`${seed} ${r.kind}`);
  }); }
// Dear ones first, and the groups mixed, so that no core waits at the end.
if (process.env.HASH) { const h = createHash('sha256'); for (const g of ['interpreter', 'tier']) for (let i = 0; i < (groups[g]?.n ?? 0); i++) h.update(make(g, SEED + (g === 'tier' ? 3200000000 : 3100000000) + i)); for (let i = 0; i < (groups.collector?.n ?? 0); i++) h.update(source(graph(SEED + 3300000000 + i, i % 3 !== 0))); console.log(h.digest('hex')); process.exit(0); }
const begun = Date.now(), mix = k => Math.imul(k + 1, 0x9e3779b1) >>> 0; todo.map((f, i) => [mix(i), f]).sort((a, b) => a[0] - b[0]).forEach(([, f], i) => todo[i] = f);
let side = Promise.resolve();
if (worlds) { const n = Math.round(count.worlds * minutes), dir = path.join(home, 'worlds'), first = SEED + 3400000000; open('worlds', n);
  side = new Promise(done => spawn(process.execPath, [path.join(here, 'worlds.mjs'), first, n, dir, Math.min(2, JOBS)], { stdio: 'ignore', env: { ...process.env, BROWSER: path.resolve(CAND), BASE: path.resolve(BASE), TIERS: 'off;' } }).on('close', () => {
    for (const f of fs.existsSync(dir) ? fs.readdirSync(dir) : []) if (f.startsWith('stats-')) groups.worlds.done += JSON.parse(fs.readFileSync(path.join(dir, f))).done; else for (const l of fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter(Boolean)) { const r = JSON.parse(l); report('worlds', { name: r.seed, tier: r.tier, form: `${r.kind}: ${r.text}` }); }
    done(); })); }
const each = async (n, list, f) => { await Promise.all(Array.from({ length: n }, async () => { for (let x; x = list.shift();) await f(x); })); };
await Promise.all([side, each(Math.max(1, JOBS - (worlds ? 1 : 0)), todo, f => f())]);
const spent = Date.now() - begun;

/// Smaller and smaller, as long as it differs in the same way. Tries `wide` edits at once and takes the first that does.
async function shorten(group, x, until, wide) {
  let src = x.src.trim(); const tried = new Set([src]), limit = x.form === 'timeout' ? 9000 : x.form === 'slow' ? 15000 : 1000 + 4 * Math.max(x.a.ms, x.b.ms);
  const shows = async t => (await compare(group, t, limit)).form === x.form;
  const fits = t => { if (t.length >= src.length || tried.has(t)) return false; tried.add(t); try { ast(t); return true; } catch { return false; } };
  const bare = src.split('\n').filter(l => l.trim()).join('\n'); if (fits(bare) && await shows(bare)) src = bare;
  for (let changed = true; changed && Date.now() < until;) { changed = false;
    for (let from = 0; from >= 0 && Date.now() < until;) {
      let k = 0, hit = -1, batch = [];
      const flush = async () => { const good = await Promise.all(batch.map(b => shows(b.t))), i = good.indexOf(true); if (i >= 0) { src = batch[i].t; hit = batch[i].k; } batch = []; return i >= 0; };
      for (const e of edits(src)) { const at = k++; if (at < from) continue; if (Date.now() > until) break; const t = e.trim(); if (!fits(t)) continue; batch.push({ t, k: at }); if (batch.length === wide && await flush()) break; }
      if (hit < 0 && batch.length) await flush();
      if (hit >= 0) changed = true; from = hit;
    } }
  return src.split('\n').filter(l => l.trim()).join('\n');
}
const text = t => t.replace(/\s+/g, ' ').slice(0, 150), line = []; let bad = 0;
const reducing = [], seconds = +(process.env.SECONDS || 60);
for (const [g, r] of Object.entries(groups)) {
  const fresh = []; for (const x of r.found) { if (isKnown(g, x.name) || x.a && bare(g, x.a.text) === bare(g, x.b.text) || x.form === 'deeper' && isKnown(g, 'recursion')) r.known++; else fresh.push(x); }
  r.fresh = fresh; bad += fresh.length + (r.done < r.n ? 1 : 0);
  // The shortest of each form, a few of them.
  const seen = {}; fresh.sort((a, b) => (a.src?.length ?? 0) - (b.src?.length ?? 0)); for (const x of fresh) if ((seen[x.form] = (seen[x.form] ?? 0) + 1) <= 3 && (g === 'interpreter' || g === 'tier' || g === 'collector')) reducing.push([g, x]);
}
// The same time for everyone: as many at once as there are cores.
const some = reducing.slice(0, JOBS * 2), until = Date.now() + 1000 * seconds;
await Promise.all(some.map(async ([g, x]) => { if (g === 'collector') { x.ps = await smaller(x.ps, async ps => Date.now() < until && (await weak(ps, x.mode)).kind === x.kind); x.short = source(x.ps); } else { x.short = await shorten(g, x, until, Math.max(1, Math.ceil(JOBS / some.length))); const r = await compare(g, x.short); x.a = r.a; x.b = r.b; } }));
if (bad) { out ??= fs.mkdtempSync(path.join(os.tmpdir(), 'accept-')); fs.mkdirSync(out, { recursive: true }); }
const sides = { interpreter: ['BASE, tier off', 'CANDIDATE, tier off'], tier: ['tier off', 'defaults'] };
for (const [g, r] of Object.entries(groups)) {
  const notes = [r.known && `${r.known} known`, r.void && `${r.void} without an answer on either side`, r.flaky.length && `${r.flaky.length} once and not again: ${r.flaky.slice(0, 3).join(', ')}`, r.done < r.n && `ONLY ${r.done} OF ${r.n} RAN`].filter(Boolean);
  console.log(`${g.padEnd(12)} ${String(r.done).padStart(6)} ${g === 'depth' ? 'ways' : 'programs'}, ${r.fresh.length} difference${r.fresh.length === 1 ? '' : 's'}${notes.length ? ' (' + notes.join(', ') + ')' : ''}`);
}
for (const [g, r] of Object.entries(groups)) { const shown = new Set; for (const x of r.fresh) {
  if ((x.src || x.short)) fs.writeFileSync(path.join(out, `${g}-${String(x.name).replace(/\W+/g, '-')}.js`), (x.short ?? x.src) + '\n');
  const like = x.short?.replace(/\b([A-Za-z]+)\d+\b/g, '$1'); if (!x.short && g !== 'worlds' || x.short && shown.has(like)) continue; shown.add(like ?? x);
  console.log(`\n== ${g} ${x.name}: ${text(x.form)}`);
  if (g === 'collector') { for (const p of x.ps) console.log('  ' + JSON.stringify({ ...p, steps: undefined, has: undefined })); console.log(`  tier ${x.mode}; the program: ${path.join(out, `collector-${x.name}.js`)}`); }
  else if (g === 'worlds') console.log(`  node ${path.join(here, 'worlds.mjs')} show ${x.name}   (tier ${x.tier || 'defaults'})`);
  else { console.log(x.short); if (x.a) { let k = 0; while (x.a.text[k] === x.b.text[k] && k < x.a.text.length) k++; k = Math.max(0, k - 40); console.log(`  ${sides[g][0]}: ${text(x.a.text.slice(k))}\n  ${sides[g][1]}: ${text(x.b.text.slice(k))}`); } }
} if (r.fresh.length > shown.size) console.log(`\n== ${g}: ${r.fresh.length - shown.size} more like these: ${r.fresh.filter(x => !x.short).slice(0, 12).map(x => x.name).join(' ')}`); }
if (bad) console.log(`\nthe programs: ${out}`);
console.log(`\n${bad ? 'NOT ACCEPTED' : 'accepted'}: ${Object.values(groups).reduce((n, r) => n + r.fresh.length, 0)} differences not known, ${(spent / 1000).toFixed(0)} s${some.length ? ` and ${((Date.now() - begun - spent) / 1000).toFixed(0)} s to shorten them` : ''}`);
process.exit(bad ? 1 : 0);
