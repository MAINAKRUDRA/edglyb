// node tests/cdp/locator-argument.mjs BIN
import assert from 'node:assert/strict';
import path from 'node:path';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ executablePath: path.resolve(process.argv[2]) });
try {
  const page = await browser.newPage();
  const cdp = await page.context().newCDPSession(page);
  const root = await browser.newBrowserCDPSession();
  assert.equal((await root.send('Browser.getVersion')).locatorActions, 1);
  const contexts = new Map();
  cdp.on('Runtime.executionContextCreated', ({ context }) => {
    if (context.auxData.isDefault) contexts.set(context.auxData.frameId, context.id);
  });
  await cdp.send('Runtime.enable');
  await page.setContent('<button id="outside">Load</button><iframe srcdoc="<button id=inside>Load</button>"></iframe>');
  const { frameTree } = await cdp.send('Page.getFrameTree');
  const top = frameTree.frame.id, child = frameTree.childFrames[0].frame.id;
  const query = [{ kind: 'role', role: 'button', name: 'Load', exact: true }];
  const select = (where, steps = query) => cdp.send('Blood.locate', { ...where, steps, operation: 'allAttributes', arg: 'id' });
  const call = (executionContextId, steps, functionDeclaration = `function(nodes, suffix) {
    return nodes === undefined ? 'unsupported' : nodes.map(el => {
      if (!(el instanceof HTMLElement) || el.ownerDocument !== document) throw Error('Wrong receiver');
      return el.id + suffix;
    });
  }`, options = {}) => cdp.send('Runtime.callFunctionOn', {
    executionContextId, functionDeclaration, returnByValue: true,
    arguments: [{ bloodLocator: { steps, ...options } }, { value: '!' }],
  });
  for (const [frameId, name] of [[top, 'outside'], [child, 'inside']]) {
    const executionContextId = contexts.get(frameId);
    assert.ok(executionContextId);
    assert.deepEqual(await select({ frameId }), { value: [name] });
    assert.deepEqual(await select({ executionContextId }), { value: [name] });
    const direct = await call(executionContextId, query);
    assert.equal(direct.exceptionDetails, undefined);
    assert.deepEqual(direct.result.value, [name + '!']);
    const isolated = await cdp.send('Page.createIsolatedWorld', { frameId, worldName: 'query' });
    assert.deepEqual((await call(isolated.executionContextId, query)).result.value, [name + '!']);
  }
  const main = contexts.get(top);
  await assert.rejects(select({ executionContextId: main, frameId: top }), /both/);
  const wrong = await call(main, [{ kind: 'engine', engine: 'custom' }]);
  assert.equal(wrong.result.value, 'unsupported');
  const bad = await call(main, [{ kind: 'css', value: '[' }], 'function() { window.ran = true; }');
  assert.ok(bad.exceptionDetails);
  assert.equal(await page.evaluate(() => window.ran), undefined);
  const inner = contexts.get(child);
  await page.evaluate(() => {
    document.querySelector('iframe').remove();
    document.querySelector('button').remove();
  });
  assert.deepEqual((await call(main, query)).result.value, []);
  await assert.rejects(select({ frameId: child }), /frame/);
  await assert.rejects(select({ executionContextId: inner }), /context/);
  await page.evaluate(() => {
    const button = document.createElement('button');
    button.id = 'new';
    button.textContent = 'Load';
    button.onclick = () => { document.title = button.id; };
    document.body.append(button);
  });
  assert.deepEqual((await call(main, query)).result.value, ['new!']);
  await call(main, query, 'function(nodes) { nodes[0].click(); }');
  assert.equal(await page.title(), 'new');
  const literal = await cdp.send('Runtime.callFunctionOn', {
    executionContextId: main, functionDeclaration: 'function(x) { return x; }', returnByValue: true,
    arguments: [{ value: { bloodLocator: { steps: query } } }],
  });
  assert.deepEqual(literal.result.value, { bloodLocator: { steps: query } });
  await page.setContent(`<button id="save" aria-disabled="TRUE">Save</button>
    <input id="toggle" type="checkbox" checked hidden>
    <label id="label" for="toggle">Keep</label><input id="f" readonly>
    <div role="checkbox" id="custom" aria-checked="mixed">Maybe</div>`);
  await page.evaluate(() => { document.getElementById('toggle').indeterminate = true; });
  const states = (selector, withState = true) => call(main, [{ kind: 'css', value: selector }], `function({ elements, states }) {
    return elements.map((el, i) => [el.id, states[i]]);
  }`, { withState });
  assert.deepEqual((await states('[id]')).result.value, [
    ['save', { visible: true, enabled: false, editable: false, checked: null }],
    ['toggle', { visible: false, enabled: true, editable: true, checked: true }],
    ['label', { visible: true, enabled: true, editable: true, checked: true }],
    ['f', { visible: true, enabled: true, editable: false, checked: null }],
    ['custom', { visible: true, enabled: true, editable: true, checked: false }],
  ]);
  assert.deepEqual((await states('.absent')).result.value, []);
  assert.ok((await states('button', 'true')).exceptionDetails);
  await page.evaluate(() => {
    document.getElementById('save').removeAttribute('aria-disabled');
    document.getElementById('toggle').disabled = true;
  });
  assert.deepEqual((await states('button, label')).result.value, [
    ['save', { visible: true, enabled: true, editable: false, checked: null }],
    ['label', { visible: true, enabled: false, editable: false, checked: true }],
  ]);
  await page.setContent(`<label for="menu"><span id="name">Pick</span></label>
    <select id="menu"><option>A</option><option disabled>B</option>
      <optgroup disabled><option>C</option></optgroup><option aria-disabled="TRUE">D</option></select>
    <label for="field"><b id="user">User</b></label><input id="field">
    <label for="upload"><i id="file">File</i></label><input type="file" id="upload">`);
  const controls = () => call(main, [{ kind: 'css', value: 'label > *' }], `function({ elements, controls, states }) {
    return elements.map((el, i) => [el.id, controls[i].id, states[i].disabledOptions || []]);
  }`, { withState: true });
  assert.deepEqual((await controls()).result.value, [
    ['name', 'menu', [1, 2, 3]], ['user', 'field', []], ['file', 'upload', []],
  ]);
  await page.evaluate(() => {
    document.querySelector('optgroup').disabled = false;
    document.querySelector('#user').parentElement.htmlFor = 'upload';
  });
  assert.deepEqual((await controls()).result.value, [
    ['name', 'menu', [1, 3]], ['user', 'upload', []], ['file', 'upload', []],
  ]);
  await page.setContent(`<label><select><optgroup id="group" disabled label="Group">
    <option id="off" disabled>Off</option></optgroup></select></label>
    <label><input disabled><a id="link" href="#">Link</a><span role="link" id="custom">Other</span></label>`);
  const targets = ['group', 'off', 'link', 'custom'];
  const checks = await call(main, [{ kind: 'css', value: '[id]' }], `function({ controls, states }) {
    return controls.map((control, i) => [control.id, states[i].enabled]);
  }`, { withState: true });
  const expected = [];
  for (const id of targets) {
    const enabled = await page.locator('#' + id).isEnabled();
    expected.push([id, enabled]);
    assert.deepEqual(await cdp.send('Blood.locate', {
      steps: [{ kind: 'css', value: '#' + id }], operation: 'isEnabled',
    }), { value: enabled });
  }
  assert.deepEqual(checks.result.value, expected);
  await checkCustom(page, cdp, main, call);
  await page.goto('data:text/html,<button>New page</button>');
  await assert.rejects(select({ executionContextId: main }), /context/);
  console.log('Locator arguments, frames, worlds, mutations and navigation passed');
} finally { await browser.close(); }

async function checkCustom(page, cdp, main, call) {
  await page.setContent(`<section><button id="one">Save</button></section>
    <section><button id="two"><span id="text">Save</span></button></section>
    <label for="f">Old</label><input id="f"><iframe srcdoc="<button>Child</button>"></iframe>`);
  await page.evaluate(() => {
    globalThis.calls = 0;
    globalThis.pick = (name, root, value) => {
      globalThis.calls++;
      if (name === 'fail') throw Error('engine error');
      if (name === 'bad') return root.querySelectorAll(value);
      if (name === 'text') return [root.querySelector(value).firstChild];
      if (name === 'removed') return [document.createElement('button')];
      if (name === 'foreign') return [document.querySelector('iframe').contentDocument.body];
      if (name === 'repeat') return [root.querySelector(value), root.querySelector(value)];
      if (name === 'change') {
        root.querySelector('label').textContent = 'New';
        root.querySelector('input').setAttribute('data-added', 'ok');
        return [root];
      }
      if (name !== 'css') throw Error(name);
      return [...root.querySelectorAll(value)];
    };
  });
  const pick = (value, engine = 'css') => ({ kind: 'engine', engine, value });
  const css = value => ({ kind: 'css', value });
  const request = (steps, extra = {}) => call(main, steps, 'x => x', { queryAll: 'pick', ...extra });
  const read = async (steps, operation = 'allAttributes', arg = operation === 'allAttributes' ? 'id' : undefined) => {
    const r = await request(steps, { operation, arg });
    assert.equal(r.exceptionDetails, undefined, JSON.stringify(r.exceptionDetails));
    return r.result.value;
  };
  const buttons = [pick('button')];
  assert.deepEqual(await cdp.send('Blood.locate', {
    steps: buttons, operation: 'count', queryAll: 'pick',
  }), { unsupported: true });
  assert.deepEqual(await cdp.send('Blood.locate', { steps: buttons, operation: 'count' }), { unsupported: true });
  assert.equal((await call(main, buttons)).result.value, 'unsupported');
  assert.ok((await request([...buttons, css('[')])).exceptionDetails);
  assert.equal(await page.evaluate(() => calls), 0);
  const mixed = [...buttons, { kind: 'text', value: 'Save', exact: true }];
  assert.deepEqual(await read(mixed), { value: ['one', 'text'] });
  assert.equal(await page.evaluate(() => calls), 1);
  assert.equal((await read(mixed, 'textContent')).count, 2);
  assert.deepEqual(await read([css('section'), pick('button')]), { value: ['one', 'two'] });
  assert.deepEqual(await read([css('section'), { kind: 'filter', has: [pick('#two')] }], 'count'), { value: 1 });
  assert.deepEqual(await read([pick('button', 'repeat')]), { value: ['one'] });
  assert.deepEqual(await read([pick('#one')], 'accessibleName'), { value: 'Save' });
  assert.deepEqual(await read([pick('button')], 'allTexts'), { value: ['Save', 'Save'] });
  assert.deepEqual(await read([pick('button'), { kind: 'nth', index: 5 }], 'role'), { missing: true });
  const changed = [css('body'), { kind: 'filter', hasText: 'Old' }, pick('', 'change'),
    { kind: 'filter', hasText: 'New' }, { kind: 'label', value: 'New' }];
  assert.deepEqual(await read(changed), { value: ['f'] });
  await page.evaluate(() => document.getElementById('f').removeAttribute('data-added'));
  assert.deepEqual(await read([css('body'), pick('', 'change'),
    { kind: 'attr', attribute: 'data-added', value: 'ok' }]), { value: ['f'] });
  for (const kind of ['bad', 'text', 'removed', 'foreign', 'fail']) {
    const reply = await request([pick('button', kind)]);
    assert.ok(reply.exceptionDetails, kind);
    if (kind === 'fail') assert.match(reply.exceptionDetails.exception.description, /engine error/);
  }
  assert.ok((await request(buttons, { operation: 'count', withState: true })).exceptionDetails);
  assert.deepEqual((await call(main, buttons, 'x => x.elements.map((n, i) => [n.id, x.states[i].enabled])',
    { queryAll: 'pick', withState: true })).result.value, [['one', true], ['two', true]]);
  // A later candidate can change an earlier one. Each condition in the
  // filter must finish across all scopes before the next condition starts.
  await page.setContent(`<section id="a" hidden><button id="first">Save</button></section>
    <section id="b"><button id="second">Save</button></section>`);
  await page.evaluate(() => {
    globalThis.trace = [];
    globalThis.pick = (name, root) => {
      trace.push(name + root.id);
      if (name === 'include') {
        if (root.id === 'a') document.querySelector('#second').textContent = 'Other';
        return [root];
      }
      if (root.id === 'b') document.querySelector('#a').hidden = false;
      return [];
    };
  });
  const stages = { kind: 'filter', visible: true, hasNot: [pick('', 'exclude')],
    has: [pick('', 'include')], hasText: 'Save' };
  assert.deepEqual(await read([css('section'), stages, { kind: 'nth', index: 0 },
    { kind: 'role', role: 'button' }]), { value: ['first'] });
  assert.deepEqual(await page.evaluate(() => trace), ['includea', 'includeb', 'excludea', 'excludeb']);
}
