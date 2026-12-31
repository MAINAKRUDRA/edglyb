// Run with node tests/cdp/vision.mjs PATH_TO_BROWSER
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
  const set = type => cdp.send('Emulation.setEmulatedVisionDeficiency', { type });
  for (const [type, expected] of Object.entries({
    achromatopsia: [127, 127, 127], protanopia: [109, 95, 0],
    deuteranopia: [163, 144, 0], tritanopia: [255, 0, 16], reducedContrast: [255, 187, 187],
  })) {
    await set(type);
    const actual = await pixel(20);
    assert.ok(actual.every((v, i) => Math.abs(v - expected[i]) <= 2), type);
  }
  await set('blurredVision');
  const [red, , blue] = await pixel(49);
  assert.ok(red > 0 && blue > 0);
  await set('none');
  assert.deepEqual(await pixel(49), [255, 0, 0]);
} finally {
  await browser.close();
}
