// Replay recorded pages with their scripts, or substitute their still HTML.
import fs from 'node:fs';
import path from 'node:path';
import { seeded, sleep, view } from './lib.mjs';

export async function open(browser, dir, still) {
  const { url } = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json')));
  const context = await browser.newContext(view);
  if (!still) await context.addInitScript(seeded);
  await context.routeFromHAR(path.join(dir, 'page.har'), { notFound: 'abort' });
  const page = await context.newPage(), file = path.join(dir, 'still.html');
  if (still) {
    const main = new URL(url).href.split('#')[0];
    await context.route(u => u.href.split('#')[0] === main, r => {
      if (!r.request().isNavigationRequest() || r.request().frame() !== page.mainFrame()) return r.fallback();
      return r.fulfill({ contentType: 'text/html; charset=utf-8', body: fs.readFileSync(file) });
    });
  }
  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  await sleep(still ? 300 : 2000);
  return page;
}

/// Requests can still be on their way through the recording.
export async function shut(browser) {
  for (const c of browser.contexts()) await c.unrouteAll({ behavior: 'ignoreErrors' }).catch(() => {});
  await browser.close().catch(() => {});
}

export async function keep(chromium, dir) {
  const file = path.join(dir, 'still.html');
  if (fs.existsSync(file)) return;
  const browser = await chromium.launch();
  try {
    const page = await open(browser, dir, false);
    const html = await page.evaluate(() => {
      for (const s of document.querySelectorAll('script')) s.remove();
      // What moves or loads by the clock would be somewhere else each time.
      for (const e of document.querySelectorAll('[loading]')) e.removeAttribute('loading');
      for (const e of document.querySelectorAll('*')) for (const a of e.getAttributeNames()) if (/^on/i.test(a)) e.removeAttribute(a);
      // What scripts put into sheets through the CSSOM isn't in the markup.
      for (const s of document.styleSheets) if (s.ownerNode?.localName === 'style') try { s.ownerNode.textContent = Array.from(s.cssRules, r => r.cssText).join('\n'); } catch {}
      document.head.append(Object.assign(document.createElement('style'), { textContent: '*, ::before, ::after { animation: none !important; transition: none !important }' }));
      return '<!doctype html>\n' + document.documentElement.getHTML({ serializableShadowRoots: true, shadowRoots: [] }).replace(/^/, '<html ' + Array.from(document.documentElement.attributes, a => `${a.name}="${a.value.replaceAll('&', '&amp;').replaceAll('"', '&quot;')}"`).join(' ') + '>');
    });
    fs.writeFileSync(file, html);
  } finally { await shut(browser); }
}
