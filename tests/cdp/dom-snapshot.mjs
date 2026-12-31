// node tests/cdp/dom-snapshot.mjs PATH_TO_BROWSER
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ executablePath: resolve(process.argv[2]) });
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  const cdp = await page.context().newCDPSession(page);
  await page.setContent(`<!doctype html><title>Layers</title>
    <style>body{margin:0;height:1500px}div{position:absolute;top:120px;left:20px;width:90px;height:40px;color:red}</style>
    <div id="front" style="z-index:5">Top</div>
    <div id="back" style="z-index:1"></div><p id="absent" hidden>Hidden</p>`);
  await page.evaluate(() => scrollTo(0, 80));
  const { documents: [doc], strings } = await cdp.send('DOMSnapshot.captureSnapshot', {
    computedStyles: ['display', 'color'], includePaintOrder: true, includeDOMRects: true,
  });
  const { nodes, layout } = doc;
  const index = id => nodes.attributes.findIndex(attrs =>
    attrs.some((a, i) => i % 2 === 0 && strings[a] === 'id' && strings[attrs[i + 1]] === id));
  const front = index('front'), back = index('back'), absent = index('absent');
  assert.ok(front >= 0 && back >= 0 && absent >= 0);
  assert.equal(strings[doc.title], 'Layers');
  assert.equal(doc.scrollOffsetY, 80);
  assert.equal(strings[nodes.nodeName[nodes.parentIndex[front]]], 'BODY');
  assert.equal(layout.nodeIndex.includes(absent), false);
  const row = layout.nodeIndex.indexOf(front);
  assert.deepEqual(layout.bounds[row], [20, 120, 90, 40]);
  assert.deepEqual(layout.styles[row].map(i => strings[i]), ['block', 'rgb(255, 0, 0)']);
  assert.ok(layout.paintOrders[row] > layout.paintOrders[layout.nodeIndex.indexOf(back)]);
  assert.deepEqual(layout.clientRects[row], [0, 0, 90, 40]);
  const { node } = await cdp.send('DOM.describeNode', { backendNodeId: nodes.backendNodeId[front] });
  assert.equal(node.nodeName, 'DIV');
} finally {
  await browser.close();
}
