import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Browser, Connection } from './cdp.mjs';

for (const step of ['Target.createTarget', 'Target.attachToTarget']) {
  test(`dispose the new context when ${step} fails`, async () => {
    const browser = new Browser(), failure = new Error(step), disposed = [];
    browser.conn = {
      async send(method, params) {
        if (method === step) throw failure;
        if (method === 'Target.createBrowserContext') return { browserContextId: 'new' };
        if (method === 'Target.createTarget') return { targetId: 'tab' };
        if (method === 'Target.disposeBrowserContext') {
          disposed.push(params.browserContextId);
          throw new Error('already gone');
        }
      },
    };
    await assert.rejects(browser.page({ width: 800, height: 600 }), (error) => error === failure);
    assert.deepEqual(disposed, ['new']);
  });
}

test('failed sends leave only in-flight commands waiting for a response', async () => {
  const socket = { send() {} };
  const conn = new Connection(socket);
  const first = conn.send('Browser.getVersion');
  const circular = {};
  circular.self = circular;
  await assert.rejects(conn.send('Runtime.evaluate', circular), TypeError);
  socket.send = () => { throw new Error('send failed'); };
  await assert.rejects(conn.send('Page.enable'), /send failed/);
  assert.equal(conn.waiting.size, 1);
  socket.onmessage({ data: JSON.stringify({ id: 1, result: { product: 'test' } }) });
  assert.deepEqual(await first, { product: 'test' });
  assert.equal(conn.waiting.size, 0);
});

test('Chrome can announce the DevTools URL in separate stderr writes', {skip:process.platform === 'win32'}, t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cdp-'));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  const chrome = path.join(dir, 'chrome');
  fs.writeFileSync(chrome, `#!/bin/sh
printf 'DevTools listening on ws://127.0.0.1:9222' >&2
sleep 0.1
printf '/devtools/browser/abc\\n' >&2
sleep 5
`, {mode:0o700});
  const code = `
    import { Browser, Connection } from '${new URL('./cdp.mjs', import.meta.url).href}';
    Connection.open = async url => ({send: async () => ({product:url})});
    const browser = await Browser.launch();
    console.log(browser.version);
    await browser.close();
  `;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', code], {
    env:{...process.env, CHROME:chrome, BB_LAB:dir}, timeout:5000, encoding:'utf8',
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), 'ws://127.0.0.1:9222/devtools/browser/abc');
});
