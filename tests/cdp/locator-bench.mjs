// node tests/cdp/locator-bench.mjs BIN [rows] [rounds] [reference executable]
// Compare stock Playwright and native CDP reads on the same live document.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { reference } from './locator-cases.mjs';

const rows = Number(process.argv[3] ?? 500);
const rounds = Number(process.argv[4] ?? 60);
assert.ok(process.argv[2] && Number.isSafeInteger(rows) && rows > 1 && Number.isSafeInteger(rounds) && rounds >= 6,
  'Usage: node tests/cdp/locator-bench.mjs BIN [rows >= 2] [rounds >= 6] [reference executable]');
const warmup = Math.max(6, Math.ceil(rounds / 10));
const digest = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const last = rows - 1;
const buttons = Array.from({ length: rows }, (_, i) => 'Buy ' + i);
const markup = buttons.map((text, i) =>
  `<article id="r${i}"><label for="i${i}">Item ${i}</label>` +
  `<input id="i${i}" placeholder="Find ${i}" value="${i}">` +
  `<button id="b${i}" data-testid="buy-${i}" aria-pressed="${i === last}" title="Order ${i}">${text}</button>` +
  `<img id="p${i}" alt="Photo ${i}"></article>`).join('');
const html = '<!doctype html><style>article{height:40px}label{display:inline-block;width:100px}' +
  'input,button{width:128px}</style><main>' + markup + '</main>';
const css = value => ({ kind: 'css', value });
const attr = (attribute, value) => ({ kind: 'attr', attribute, value, exact: true });
const role = { kind: 'role', role: 'button' };
const named = { ...role, name: buttons[last], exact: true };
const label = { kind: 'label', value: 'Item ' + last, exact: true };
const cases = [];
function probe(name, steps, expected = 1, operation = 'count', arg) {
  cases.push({ name, steps, expected, operation, arg });
}

probe('css-id', [css('#b' + last)]);
probe('css-chain', [css('main > article:last-child > button[aria-pressed="true"]')]);
probe('css-text', [css('button:text-is("' + buttons[last] + '")')]);
probe('right-of', [css('button:right-of(#i' + last + ')'), { kind: 'nth', index: 0 }],
  'b' + last, 'getAttribute', 'id');
probe('xpath', [{ kind: 'xpath', value: '//article[@id="r' + last + '"]/button' }]);
probe('test-id', [attr('data-testid', 'buy-' + last)]);
probe('title', [attr('title', 'Order ' + last)]);
probe('placeholder', [attr('placeholder', 'Find ' + last)]);
probe('alt', [attr('alt', 'Photo ' + last)]);
probe('text', [{ kind: 'text', value: buttons[last], exact: true }]);
probe('label', [label]);
probe('role-all', [role], rows);
probe('role-name', [named]);
probe('role-regex', [{ ...role, name: { regex: '^buy ' + last + '$', flags: 'i' } }]);
probe('role-pressed', [{ ...role, pressed: true }]);
probe('role-miss', [{ ...named, name: 'Unavailable' }], 0);
probe('scope', [css('#r' + last), named]);
probe('nth', [role, { kind: 'nth', index: -1 }]);
probe('has', [css('article'), { kind: 'filter', has: [named] }]);
probe('has-text', [css('article'), { kind: 'filter', hasText: buttons[last] }]);
probe('visible', [css('button'), { kind: 'filter', visible: true }], rows);
probe('union', [css('#b0'), { kind: 'or', steps: [named] }], 2);
probe('shadow', [named]);
probe('role-text', [named], buttons[last], 'textContent');
probe('role-attribute', [named], 'b' + last, 'getAttribute', 'id');
probe('label-value', [label], String(last), 'inputValue');
probe('all-texts', [css('button')], buttons, 'allTextContents');

function stats(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median = (sorted[mid] + sorted[sorted.length - 1 - mid]) / 2;
  return { median, p95: sorted[Math.ceil(sorted.length * .95) - 1], samples };
}

async function setup(browser, name, steps) {
  const page = await browser.newPage();
  await page.setContent(html);
  if (name === 'shadow') {
    await page.evaluate(() => {
      const main = document.querySelector('main');
      const host = document.createElement('section');
      main.replaceWith(host);
      host.attachShadow({ mode: 'open' }).append(main);
    });
  }
  return { page, locator: reference(page, steps) };
}

async function measure(browser, other, { name, steps, expected, operation, arg }) {
  // Start each case with fresh page memory. The two main paths share that
  // page, browser process and Playwright connection throughout a case.
  const { page, locator } = await setup(browser, name, steps);
  const extra = other && await setup(other, name, steps);
  const session = await page.context().newCDPSession(page);
  const ids = query => query.evaluateAll(nodes => nodes.map(n => n.id));
  const baseline = await ids(locator);
  const matches = await session.send('Blood.locate', { steps, operation: 'allAttributes', arg: 'id' });
  assert.deepEqual(matches, { value: baseline }, name + ' ordered IDs');
  if (extra) assert.deepEqual(await ids(extra.locator), baseline, name + ' reference IDs');

  const request = { steps, operation, arg };
  const paths = {
    playwright: () => locator[operation](arg),
    native: () => session.send('Blood.locate', request),
  };
  if (extra) paths.reference = () => extra.locator[operation](arg);
  if (name === 'role-name' || name === 'role-miss') {
    // queryAXTree supports exact role/name and returns complete AX nodes.
    // Check their DOM identities before timing the call and client-side count.
    const { root } = await session.send('DOM.getDocument', { depth: 0 });
    const query = { nodeId: root.nodeId, role: steps[0].role, accessibleName: steps[0].name };
    const ax = () => session.send('Accessibility.queryAXTree', query);
    const axIds = [];
    for (const { backendDOMNodeId } of (await ax()).nodes) {
      const { node } = await session.send('DOM.describeNode', { backendNodeId: backendDOMNodeId });
      const index = node.attributes.findIndex((value, i) => i % 2 === 0 && value === 'id');
      assert.notEqual(index, -1, name + ' missing AX element ID');
      axIds.push(node.attributes[index + 1]);
    }
    assert.deepEqual(axIds, baseline, name + ' AX IDs');
    paths.accessibility = async () => (await ax()).nodes.length;
  }
  const keys = Object.keys(paths);
  const samples = Object.fromEntries(keys.map(k => [k, []]));
  for (let i = 0; i < warmup + rounds; i++) {
    // Rotate the starting path and vary which path precedes each sample.
    const offset = i % keys.length;
    const order = keys.slice(offset).concat(keys.slice(0, offset));
    if (keys.length === 3 && i % 6 >= 3) order.reverse();
    if (keys.length === 4) [order[2], order[3]] = [order[3], order[2]];
    for (const key of order) {
      const start = performance.now();
      const value = await paths[key]();
      const elapsed = performance.now() - start;
      assert.deepEqual(value, key === 'native' ? { value: expected } : expected, name + ' ' + key);
      if (i >= warmup) samples[key].push(elapsed);
    }
  }
  await Promise.all([page.close(), extra?.page.close()]);
  return { operation, steps, arg, matches: baseline.length,
    ...Object.fromEntries(keys.map(k => [k, stats(samples[k])])) };
}

const browser = await chromium.launch({ executablePath: path.resolve(process.argv[2]) });
let other;
try {
  if (process.argv[5]) other = await chromium.launch({ executablePath: path.resolve(process.argv[5]) });
  const root = await browser.newBrowserCDPSession();
  const version = await root.send('Browser.getVersion');
  assert.equal(version.locatorVersion, 1);
  const report = {
    unit: 'ms', rows, warmup, rounds, browser: version.revision, reference: other?.version(),
    playwright: createRequire(import.meta.url)('playwright-core/package.json').version,
    host: [os.cpus()[0].model, process.platform, process.arch, os.release()], node: process.version,
    results: {},
  };
  for (const entry of cases) report.results[entry.name] = await measure(browser, other, entry);
  report.browserSha256 = digest(process.argv[2]);
  if (other) report.referenceSha256 = digest(process.argv[5]);
  console.log(JSON.stringify(report, null, 2));
} finally {
  await Promise.all([browser.close(), other?.close()]);
}
