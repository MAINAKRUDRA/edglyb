// What style and layout cost after one small change, on the trees of recorded pages:
//   PLAYWRIGHT=/dir node bench/sites/edits.mjs --rec DIR --browser main=/path/blood-browser --browser chromium=chromium [--only css] [--n 60]
// Loads the still documents that geometry.mjs leaves beside the recordings. Each step changes one element and reads
// the height of the page; printed are medians in microseconds, and the time of a layout from nothing.
import fs from 'node:fs';
import path from 'node:path';
import { args, playwright, shell, sites, view } from './lib.mjs';

const o = args(), n = +(o.n ?? 60), { chromium } = playwright();
const ids = o.only ? o.only.split(',') : Object.keys(sites).filter(id => fs.existsSync(path.join(o.rec, id, 'still.html')));

function measure(n) {
  const all = [...document.body.querySelectorAll('*')].filter(e => e.offsetParent && e.childElementCount === 0 && e.textContent.trim().length > 2 && !/^(script|style|svg|path|option|select|textarea)$/.test(e.localName));
  const pick = i => all[(i * 7919 + 13) % all.length], read = () => document.documentElement.scrollHeight, out = {};
  const median = xs => xs.sort((a, b) => a - b)[xs.length >> 1];
  const kinds = {
    color: (e, i) => { e.style.color = i % 2 ? 'red' : 'blue'; },
    width: (e, i) => { e.style.width = 40 + i + 'px'; },
    class: (e, i) => { e.classList.toggle('x-' + i % 3); },
    text: (e, i) => { const t = document.createTreeWalker(e, 4).nextNode(); t.data = 'changed ' + i; },
    append: (e, i) => { const x = document.createElement('div'); x.textContent = 'new ' + i; e.parentNode.append(x); },
    attribute: (e, i) => { e.setAttribute('data-x', i); },
  };
  read();
  for (const k in kinds) {
    const t = [];
    for (let i = 0; i < n; i++) { const e = pick(i), a = performance.now(); for (let j = 0; j < 4; j++) { kinds[k](e, i * 4 + j); read(); } t.push((performance.now() - a) / 4); }
    out[k] = median(t) * 1000;
  }
  const t = [];
  for (let i = 0; i < 5; i++) { document.body.style.display = 'none'; read(); document.body.style.display = ''; const a = performance.now(); read(); t.push(performance.now() - a); }
  out.whole = median(t) * 1000;
  out.elements = document.querySelectorAll('*').length;
  return out;
}

for (const id of ids) for (const text of [].concat(o.browser)) {
  const [label, bin] = [text.slice(0, text.indexOf('=')), text.slice(text.indexOf('=') + 1)];
  const browser = await chromium.launch({ executablePath: bin === 'chromium' ? shell(chromium) : path.resolve(bin) });
  try {
    const page = await browser.newPage(view);
    await page.route('**', r => r.request().url() === 'https://still.test/'
      ? r.fulfill({ contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(o.rec, id, 'still.html')) }) : r.abort());
    await page.goto('https://still.test/');
    const r = await page.evaluate(measure, n);
    console.log(id.padEnd(10), label.padEnd(9), Object.entries(r).map(([k, v]) => `${k} ${v.toFixed(0)}`).join('  '));
  } catch (e) { console.log(id, label, e.message.split('\n')[0]); }
  await browser.close();
}
