// node tests/cdp/locators.mjs BIN [REFERENCE_BIN]
// Without the optional second browser, the unmodified Playwright client
// and Blood.locate run against the same live document.
import assert from 'node:assert/strict';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { reference, cases } from './locator-cases.mjs';
import { cases as aria, checkAriaReads } from './locator-aria.mjs';
import { cases as texts, invalid, checkRolePatterns, checkTextConditions } from './locator-text.mjs';

const css = value => ({ kind: 'css', value });
const role = (role, options = {}) => ({ kind: 'role', role, ...options });
const browser = await chromium.launch({ executablePath: path.resolve(process.argv[2]) });
let other;
try {
  const page = await browser.newPage();
  const cdp = await page.context().newCDPSession(page);
  const root = await browser.newBrowserCDPSession();
  assert.equal((await root.send('Browser.getVersion')).locatorVersion, 1);
  const send = (steps, operation, arg) => cdp.send('Blood.locate', { steps, operation, arg });
  if (process.argv[3]) other = await chromium.launch({ executablePath: path.resolve(process.argv[3]) });
  const expected = other ? await other.newPage() : page;
  const failures = [];
  let previous, executionContextId;
  let comparisons = 0;
  for (const { label, html, steps } of [...aria, ...texts, ...cases]) {
    if (previous !== html) {
      await page.setContent(html);
      if (other) await expected.setContent(html);
      const { frameTree } = await cdp.send('Page.getFrameTree');
      ({ executionContextId } = await cdp.send('Page.createIsolatedWorld', {
        frameId: frameTree.frame.id, worldName: 'locator-test',
      }));
      previous = html;
    }
    const ids = await reference(expected, steps).evaluateAll(list => list.map(el => el.getAttribute('id')));
    try {
      assert.deepEqual(await send(steps, 'allAttributes', 'id'), { value: ids });
      assert.deepEqual(await send(steps, 'count'), { value: ids.length });
      const reply = await cdp.send('Runtime.callFunctionOn', {
        executionContextId, returnByValue: true, arguments: [{ bloodLocator: { steps } }],
        functionDeclaration: 'nodes => nodes.map(n => n.getAttribute("id"))',
      });
      assert.equal(reply.exceptionDetails, undefined);
      assert.deepEqual(reply.result.value, ids);
      comparisons++;
    } catch (e) { failures.push(label + '\n' + e.message); }
  }
  console.log(comparisons + ' locator queries agree with Playwright, including order and count');
  assert.equal(failures.length, 0, failures.join('\n'));

  // A light query rooted inside a shadow tree stays there, even when
  // :scope expands the scan to include siblings.
  await page.setContent('<div id="host"><span id="outside"></span></div>');
  await page.evaluate(() => {
    const tree = document.querySelector('#host').attachShadow({ mode: 'open' });
    tree.innerHTML = '<section id="inside"><span id="shadow"></span><div id="nested"></div></section><span id="sibling"></span>';
    tree.getElementById('nested').attachShadow({ mode: 'open' }).innerHTML = '<span id="deep"></span>';
  });
  const { frameTree } = await cdp.send('Page.getFrameTree');
  const world = await cdp.send('Page.createIsolatedWorld', { frameId: frameTree.frame.id, worldName: 'light-test' });
  for (const [scope, selector, ids] of [
    ['#inside', ':light(:scope > span)', ['shadow']],
    ['#inside', 'span:light(:scope > span)', ['shadow']],
    ['#inside', ':scope > span:light(span)', ['shadow']],
    ['#inside', ':light(:scope + span)', ['sibling']],
    ['#inside', ':light(:scope span)', ['shadow']],
    ['#inside', ':light(:scope #deep)', []],
    ['#inside', ':scope span', ['shadow', 'deep']],
    ['#host', ':light(:scope > span)', ['outside']],
    ['#nested', ':light(:scope > span)', []],
  ]) {
    const steps = [css(scope), css(selector)];
    assert.deepEqual(await send(steps, 'allAttributes', 'id'), { value: ids }, scope + ' ' + selector);
    const reply = await cdp.send('Runtime.callFunctionOn', {
      executionContextId: world.executionContextId, returnByValue: true, arguments: [{ bloodLocator: { steps } }],
      functionDeclaration: 'nodes => nodes.map(n => n.id)',
    });
    assert.equal(reply.exceptionDetails, undefined);
    assert.deepEqual(reply.result.value, ids, scope + ' ' + selector);
  }

  const button = [role('button')];
  await page.setContent('<button id="a">One</button><button id="b">Two</button>');
  const strict = await send(button, 'textContent');
  assert.equal(strict.count, 2);
  assert.equal(strict.samples.length, 2);
  assert.match(strict.samples[0], /One/);
  const missing = [css('#missing')];
  assert.deepEqual(await send(missing, 'attached'), { missing: true });
  assert.deepEqual(await send(missing, 'allTexts'), { value: [] });
  assert.deepEqual(await send(missing, 'count'), { value: 0 });
  assert.deepEqual(await send([css('#b')], 'getAttribute', 'data-missing'), { value: null });
  assert.deepEqual(await send([css('#a')], 'attached'), { value: true });
  assert.deepEqual(await send([css('#a')], 'innerHTML'), { value: 'One' });
  assert.deepEqual(await send(button, 'allInnerTexts'), { value: ['One', 'Two'] });
  assert.deepEqual(await send(button, 'allTextContents'), { value: ['One', 'Two'] });
  assert.deepEqual(await send([...button, { kind: 'filter', hasText: 'o' }], 'allTexts'), { value: ['One', 'Two'] });
  await page.setContent(`<button id="html" data-CUSTOM="x">One</button>
    <svg id="svg" viewBox="0 0 1 1"><use id="link" xlink:href="#html"></use></svg>`);
  for (const [attribute, value, ids] of [
    ['data-custom', 'x', ['html']], ['DATA-CUSTOM', 'x', ['html']],
    ['viewBox', '0 0 1 1', ['svg']], ['viewbox', '0 0 1 1', []],
    ['xlink:href', '#html', ['link']], ['href', '#html', []],
  ]) {
    const steps = [{ kind: 'attr', attribute, value, exact: true }];
    assert.deepEqual(await send(steps, 'allAttributes', 'id'), { value: ids }, attribute);
  }

  await page.setContent(`<label for="field" id="label">Title</label><input id="field" value="old">
    <button id="action">Save</button><input id="box" type="checkbox" checked>
    <div id="host">Light<script type="text/plain">Ignored</script></div>`);
  await page.evaluate(() => {
    document.getElementById('host').attachShadow({ mode: 'open' }).innerHTML = '<b>Shadow</b>';
    document.getElementById('field').value = 'current';
    document.getElementById('box').indeterminate = true;
  });
  for (const [id, op, value] of [
    ['host', 'text', 'LightShadow'], ['host', 'allTexts', ['LightShadow']],
    ['host', 'textContent', 'LightIgnored'], ['field', 'inputValue', 'current'],
    ['label', 'inputValue', 'current'], ['label', 'isEditable', true], ['box', 'checkedState', 'mixed'],
    ['box', 'isChecked', true], ['action', 'isVisible', true], ['action', 'isEnabled', true],
    ['action', 'innerText', 'Save'], ['action', 'role', 'button'], ['action', 'accessibleName', 'Save'],
  ]) assert.deepEqual(await send([css('#' + id)], op), { value }, id + ' ' + op);
  await checkAriaReads(page, send);
  await checkRolePatterns(page, send);
  await checkTextConditions(page, send);

  // The matcher must observe edits without invoking a replaced DOM API.
  await page.setContent('<button>Save</button>');
  const named = [role('button', { name: 'Save', exact: true })];
  assert.deepEqual(await send(named, 'count'), { value: 1 });
  await page.evaluate(() => {
    document.querySelector('button').replaceWith(Object.assign(document.createElement('button'), { textContent: 'New' }));
    document.querySelectorAll = () => { throw Error('called page code'); };
    Element.prototype.getAttribute = () => { throw Error('called page code'); };
  });
  assert.deepEqual(await send(named, 'count'), { value: 0 });
  assert.deepEqual(await send([role('button', { name: 'New' })], 'textContent'), { value: 'New' });

  // Even an empty intermediate result must not hide a later invalid or
  // unsupported step. Never turn a typo into an unfiltered query.
  const bad = [
    [css('b:near()')], [css('b:above(10)')], [css('b:left-of(#missing, )')],
    [], [css('[')], [css('button:is(:nth-match(button, 0), #other)')], [css(':nth-match(button, -1)')],
    [{ kind: 'xpath', value: '//[' }],
    [role('button', { checked: true })], [role('button', { includeHidden: 1 })],
    [role('checkbox', { checked: 'false' })], [css('a'), { kind: 'nth', index: 1.5 }],
    [css('li'), { kind: 'filter', visible: null }], [css('*'), { kind: 'or', steps: [] }],
    ...invalid.map(test => test.steps),
  ];
  let deep = button;
  for (let i = 0; i < 20; i++) deep = [css('body'), { kind: 'filter', has: deep }];
  bad.push(deep, Array(129).fill(css('*')));
  for (const steps of bad) await assert.rejects(send(steps, 'count'), /Protocol error/, JSON.stringify(steps));
  await page.setContent('<button id="a" style="position:absolute;left:100px;top:10px">A</button><button id="b" style="position:absolute;left:10px;top:10px">B</button>');
  const leftOf = [css('button:left-of(#a)')];
  assert.deepEqual(await send(leftOf, 'allAttributes', 'id'), { value: ['b'] });
  await page.evaluate(() => { document.getElementById('b').style.left = '200px'; });
  assert.deepEqual(await send(leftOf, 'allAttributes', 'id'), { value: [] });
  for (const id of [-1, 0, 0.5, 4294967297, '1']) {
    await assert.rejects(cdp.send('Blood.locate', { steps: button, operation: 'count', executionContextId: id }), /executionContextId/);
  }
  await assert.rejects(send(button, 'getAttribute'), /arg/);
  assert.deepEqual(await send(button, 'unknown'), { unsupported: true });
  assert.deepEqual(await send([role('button', { futureFilter: true })], 'count'), { unsupported: true });
  assert.deepEqual(await send([...missing, { kind: 'engine', engine: 'custom' }], 'count'), { unsupported: true });
  assert.deepEqual(await send([...button, { kind: 'filter', hasNot: [{ kind: 'other' }] }], 'count'), { unsupported: true });
  console.log('Locator reads, mutations, strictness and validation passed');
} finally {
  await other?.close();
  await browser.close();
}
