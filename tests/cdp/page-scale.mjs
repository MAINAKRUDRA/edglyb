// Run with node tests/cdp/page-scale.mjs PATH_TO_BROWSER
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { decode } from '../lab/png.mjs';

const browser = await chromium.launch({ executablePath: resolve(process.argv[2]) });
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  const cdp = await page.context().newCDPSession(page);
  await page.setContent('<body style="margin:0;background:blue"><div style="width:50px;height:50px;background:red"></div>');
  async function pixel(x) {
    const { data } = await cdp.send('Page.captureScreenshot');
    const img = decode(Buffer.from(data, 'base64'));
    assert.equal(img.w, 800);
    const i = (20 * img.w + x) * 4;
    return [...img.data.subarray(i, i + 3)];
  }
  await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 });
  const metrics = await cdp.send('Page.getLayoutMetrics');
  assert.equal(metrics.cssVisualViewport.clientWidth, 400);
  assert.equal(metrics.cssVisualViewport.scale, 2);
  assert.deepEqual(await page.evaluate(() => [
    visualViewport.width, visualViewport.height, innerWidth,
    document.querySelector('div').getBoundingClientRect().width,
  ]), [400, 300, 800, 50]);
  assert.deepEqual(await pixel(70), [255, 0, 0]);
  await cdp.send('Emulation.resetPageScaleFactor');
  assert.equal(await page.evaluate(() => visualViewport.scale), 1);
  assert.deepEqual(await pixel(70), [0, 0, 255]);
} finally {
  await browser.close();
}
