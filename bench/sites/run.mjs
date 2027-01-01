// Page load of recorded sites without the network, for several browsers run by turns.
//   PLAYWRIGHT=/dir node bench/sites/run.mjs --rec DIR --browser main=/path/blood-browser \
//     --browser tier=/path/blood-browser,BLOOD_JS_JIT=baseline --browser chromium=chromium \
//     [--runs 5] [--only bbc,css] [--out result.json] [--profile DIR]
// Every run is a new browser that loads one page out of its recording (routeFromHAR, what is missing fails).
// Counters cover the browser and all its processes, from the navigation to network idle.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { args, median, playwright, seeded, sites, sleep, view } from './lib.mjs';

const o = args(), runs = +(o.runs ?? 5), quiet = +(o.idle ?? 20000);
const { chromium } = playwright();
/// The headless shell lies beside the full browser that `executablePath` names.
function shell() {
  const cache = chromium.executablePath().split(path.sep + 'chromium')[0];
  const found = fs.globSync(path.join(cache, 'chromium_headless_shell-*', '*', '{chrome-headless-shell,headless_shell}'));
  if (!found.length) throw Error('npx playwright install chromium-headless-shell');
  return found.sort().at(-1);
}
const browsers = [].concat(o.browser).map(text => {
  const [label, rest] = [text.slice(0, text.indexOf('=')), text.slice(text.indexOf('=') + 1).split(',')];
  return { label, bin: rest[0] === 'chromium' ? shell() : path.resolve(rest[0]),
    env: Object.fromEntries(rest.slice(1).map(e => e.split('='))) };
});
const ids = o.only ? o.only.split(',') : Object.keys(sites).filter(id => fs.existsSync(path.join(o.rec, id, 'meta.json')));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sites-'));
const COUNTERS = ['instructions:u', 'cycles:u', 'instructions:k', 'cycles:k', 'task-clock'];

/// `perf` around the browser, counting only between `on` and `off`.
function counted(b, tag, record) {
  const at = path.join(tmp, tag), q = s => `'${s}'`;
  for (const f of ['ctl', 'ack']) { fs.rmSync(at + f, { force: true }); }
  os.platform() === 'linux' && execFileSync('mkfifo', [at + 'ctl', at + 'ack']);
  const how = record ? `record -q -F 1999 -e cycles:u -o ${q(record)}` : `stat -x, -e ${COUNTERS} -o ${q(at + 'out')}`;
  fs.writeFileSync(at, `#!/bin/sh\nexec perf ${how} -D -1 --control fifo:${at}ctl,${at}ack -- ${q(b.bin)} "$@"\n`, { mode: 0o755 });
  const ctl = fs.openSync(at + 'ctl', fs.constants.O_RDWR), ack = fs.openSync(at + 'ack', fs.constants.O_RDWR | fs.constants.O_NONBLOCK);
  const say = async word => {
    fs.writeSync(ctl, word + '\n');
    for (let i = 0; i < 2000; i++) {
      try { if (fs.readSync(ack, Buffer.alloc(16)) > 0) return; } catch (e) { if (e.code !== 'EAGAIN') throw e; }
      await sleep(1);
    }
    throw Error('perf does not answer');
  };
  return { bin: at, on: () => say('enable'), off: () => say('disable'), read() {
    fs.closeSync(ctl); fs.closeSync(ack);
    if (record) return {};
    const c = {};
    for (const l of fs.readFileSync(at + 'out', 'utf8').split('\n')) { const f = l.split(','); if (f.length > 3) c[f[2]] = +f[0]; }
    return { instructions: c['instructions:u'], cycles: c['cycles:u'], kernel: c['cycles:k'], cpu: c['task-clock'] };
  } };
}

async function load(id, b, tag, record) {
  const dir = path.join(path.resolve(o.rec), id), { url } = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json')));
  const perf = counted(b, tag, record), row = {};
  const browser = await chromium.launch({ executablePath: perf.bin, env: { ...process.env, ...b.env }, timeout: 30000 });
  try {
    const context = await browser.newContext(view);
    await context.addInitScript(seeded);
    await context.routeFromHAR(path.join(dir, 'page.har'), { notFound: 'abort' });
    const page = await context.newPage(), errors = [], failed = [];
    page.on('pageerror', e => errors.push(String(e.stack ?? e).slice(0, 400)));
    page.on('crash', () => errors.push('the page crashed'));
    page.on('requestfailed', r => failed.push(r.url().slice(0, 160)));
    const cdp = await context.newCDPSession(page);
    await cdp.send('Performance.enable');
    await page.goto('data:text/html,<p>ready');
    await perf.on();
    const start = performance.now();
    const r = await page.goto(url, { waitUntil: 'load', timeout: 60000 }).catch(e => (errors.unshift(e.message.split('\n')[0]), null));
    row.status = r?.status(); row.load = performance.now() - start;
    await page.waitForLoadState('networkidle', { timeout: quiet }).then(() => { row.idle = performance.now() - start; }, () => {});
    await perf.off();
    const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value]));
    for (const k of ['ScriptDuration', 'LayoutDuration', 'RecalcStyleDuration', 'TaskDuration', 'LayoutCount', 'RecalcStyleCount', 'LayoutObjects', 'Nodes']) row[k] = m[k];
    Object.assign(row, await page.evaluate(() => ({ text: document.body?.innerText.length, elements: document.querySelectorAll('*').length })).catch(() => ({})));
    Object.assign(row, { errors, failed });
  } catch (e) { row.broken = e.message.split('\n')[0]; }
  await browser.close().catch(() => {});
  for (let i = 0; i < 100 && !record && !fs.existsSync(path.join(tmp, tag + 'out')); i++) await sleep(20);
  await sleep(50);
  return Object.assign(row, perf.read());
}


const results = {};
for (const id of ids) {
  const all = results[id] = Object.fromEntries(browsers.map(b => [b.label, []]));
  if (o.profile) {
    fs.mkdirSync(o.profile, { recursive: true });
    for (const b of browsers) await load(id, b, `${id}-${b.label}`, path.join(path.resolve(o.profile), `${id}-${b.label}.data`));
    console.log(id, 'profiled');
    continue;
  }
  for (let i = -1; i < runs; i++) {
    for (let k = 0; k < browsers.length; k++) {
      const b = browsers[(k + i + browsers.length) % browsers.length], row = await load(id, b, `${id}-${b.label}-${i}`);
      // The first round fills the caches of the system.
      if (i >= 0) all[b.label].push(row);
    }
  }
  for (const b of browsers) {
    const at = k => median(all[b.label].map(r => r[k])), n = (v, d = 0) => v == null ? '-' : v.toFixed(d), last = all[b.label].at(-1);
    console.log([id.padEnd(10), b.label.padEnd(9), 'load', n(at('load')), 'idle', n(at('idle')), 'cpu', n(at('cpu')), 'Ginstr', n(at('instructions') / 1e9, 2), 'Gcyc', n(at('cycles') / 1e9, 2),
      '| script', n(at('ScriptDuration') * 1e3), 'layout', n(at('LayoutDuration') * 1e3), 'x' + n(at('LayoutCount')), 'style', n(at('RecalcStyleDuration') * 1e3), 'x' + n(at('RecalcStyleCount')), 'task', n(at('TaskDuration') * 1e3),
      '| text', n(at('text')), 'elements', n(at('elements')), 'errors', last.errors?.length ?? '-', last.broken ?? last.errors?.[0]?.split('\n')[0].slice(0, 120) ?? ''].join(' '));
  }
  if (o.out) fs.writeFileSync(o.out, JSON.stringify(results));
}
fs.rmSync(tmp, { recursive: true, force: true });
