// Records the pages of sites.json once with Playwright's Chromium:
//   PLAYWRIGHT=/dir/with/node_modules node bench/sites/record.mjs --out /outside/the/repository [--only bbc,css]
import fs from 'node:fs';
import path from 'node:path';
import { args, playwright, seeded, sites, sleep, view } from './lib.mjs';

const o = args();
if (!o.out) throw Error('--out DIR, outside the repository');
const only = o.only ? o.only.split(',') : Object.keys(sites);
const browser = await playwright().chromium.launch();

async function record(id) {
  const { url, follow } = sites[id], dir = path.join(path.resolve(o.out), id);
  let at = url;
  if (follow) {
    // The address of a page that changes every day is found first, and isn't part of the recording.
    const c = await browser.newContext(view), p = await c.newPage();
    await p.goto(url, { waitUntil: 'domcontentloaded' });
    at = await p.locator(follow).first().evaluate(a => a.href);
    await c.close();
  }
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const c = await browser.newContext({ ...view, recordHar: { path: path.join(dir, 'page.har'), content: 'attach', mode: 'full' } });
  await c.addInitScript(seeded);
  const p = await c.newPage();
  const r = await p.goto(at, { waitUntil: 'load', timeout: 60000 }).catch(e => ({ status: () => e.message.split('\n')[0] }));
  await p.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  await sleep(2000);
  const seen = await p.evaluate(() => ({ title: document.title, text: document.body.innerText.length, elements: document.querySelectorAll('*').length }));
  await p.screenshot({ path: path.join(dir, 'recorded.png') });
  await c.close();
  const har = JSON.parse(fs.readFileSync(path.join(dir, 'page.har')));
  const meta = { id, url: at, status: r.status(), requests: har.log.entries.length, ...seen };
  fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 1));
  console.log(JSON.stringify(meta));
}
const queue = [...only];
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let id; (id = queue.shift());) await record(id).catch(e => console.log(id, 'not recorded:', e.message.split('\n')[0]));
}));
await browser.close();
