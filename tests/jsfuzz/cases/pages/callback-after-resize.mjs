// PR 1182 changes it, as it says. The engine makes a frame of its own, for the focus, and DevTools resizes the page in the same
// tick. A callback asked for 1 ms after `resize` runs in that tick with b2afbb1 and in the next one on main and in Chrome.
// That `resize` isn't from a frame: DevTools' own task fires it (user_resized), and the next frame fires it again, which is old.
//   node callback-after-resize.mjs BROWSER...
import http from 'node:http';
import {createRequire} from 'node:module';
const {chromium} = createRequire(new URL('../../../cdp/package.json', import.meta.url))('playwright-core');
const server = http.createServer((q, a) => { a.writeHead(200, { 'content-type': 'text/html' }); a.end('<!doctype html><input id=i><p id=t>x</p>'); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
for (const exe of process.argv.slice(2)) {
  const browser = await chromium.launch({ executablePath: exe }), page = await browser.newPage(); await page.goto('http://127.0.0.1:' + server.address().port);
  const cdp = await page.context().newCDPSession(page), ask = (expression, awaitPromise) => cdp.send('Runtime.evaluate', { expression, awaitPromise, returnByValue: true }); let same = 0, all = 0, twice = 0;
  await ask('var out, n; addEventListener("resize", () => { const at = performance.now(); if (n++) return; setTimeout(() => requestAnimationFrame(stamp => { out = [at, stamp]; }), 1); })');
  for (let k = 0; k < 25; k++) {
    await ask('out = null, n = 0, i.focus(), 1'); await ask('new Promise(r => setTimeout(r, 60))', true); await ask(`t.textContent = "a${k}"; 1`);
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 400 + k % 2 * 50, height: 300, deviceScaleFactor: 1, mobile: false }); await ask('new Promise(r => setTimeout(r, 80))', true);
    const r = (await ask('out && [...out, n]')).result.value; if (!r) continue; all++; if (r[1] <= r[0]) same++; if (r[2] > 1) twice++;
  }
  console.log(exe.split('/').pop().padEnd(28), `callback in the tick of resize: ${same} of ${all}; resize twice: ${twice}`); await browser.close();
}
process.exit();
