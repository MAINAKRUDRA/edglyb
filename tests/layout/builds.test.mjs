import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

test('layout comparison fails on missing work and closes partially launched pairs', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'builds-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const stub = path.join(root, 'node_modules/playwright');
  fs.mkdirSync(stub, { recursive: true });
  fs.writeFileSync(path.join(stub, 'index.js'), `
    exports.chromium = { launch: async ({ executablePath }) => {
      if (executablePath.endsWith('broken')) throw Error('launch failure');
      return {
        isConnected: () => true,
        newPage: async () => ({ context: () => ({ route() {}, routeWebSocket() {} }), close() {}, on() {}, goto() { throw Error('navigation failure'); } }),
        close: async () => require('fs').appendFileSync(process.env.PLAYWRIGHT + '/closed', 'x')
      };
    } };
  `);
  const run = (...args) => {
    const result = spawnSync(process.execPath, ['builds.mjs', ...args], {
      cwd: import.meta.dirname, encoding: 'utf8', timeout: 10000, env: { ...process.env, PLAYWRIGHT: root },
    });
    assert.ifError(result.error);
    assert.equal(result.status, 1, result.stdout);
    return result.stderr;
  };
  fs.mkdirSync(path.join(root, 'cases'));
  assert.match(run(), /Expected BEFORE/);
  assert.match(run('a', 'b', root, 'cases'), /No layout documents/);
  fs.writeFileSync(path.join(root, 'cases/test.html'), '<p>text</p>');
  assert.match(run('a', 'b', root, 'cases', '--shard', '2\/2'), /Expected --shard/);
  assert.match(run('a', 'broken', root, 'cases'), /launch failure/);
  const closed = path.join(root, 'closed');
  assert.equal(fs.readFileSync(closed, 'utf8'), 'x');
  assert.match(run('a', 'b', root, 'cases'), /navigation failure/);
  assert.equal(fs.readFileSync(closed, 'utf8'), 'xxx');
});

test('WPT aliases serve checkout CSS; other hosts and ports never compare equal', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aliases-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const stub = path.join(root, 'node_modules/playwright');
  fs.mkdirSync(stub, { recursive: true });
  fs.mkdirSync(path.join(root, 'css/support'), { recursive: true });
  fs.writeFileSync(path.join(root, 'css/support/example.css'), 'p { width: 123px }');
  fs.writeFileSync(path.join(root, 'css/page.html'), '<p>text</p>');
  fs.writeFileSync(path.join(stub, 'index.js'), `
    const assert = require('node:assert/strict');
    exports.chromium = { launch: async () => ({
      close() {},
      async newPage(options) {
        assert.equal(options.offline, true);
        assert.equal(options.serviceWorkers, 'block');
        let handle;
        return {
          context: () => ({ route(pattern, fn) { handle = fn; }, routeWebSocket() {} }),
          on() {}, close() {},
          async goto() {
            for (const origin of JSON.parse(process.env.ORIGINS)) {
              await handle({
                request: () => ({
                  url: () => origin ? origin + '/css/support/example.css?v=1' : 'support/example.css',
                  frame: () => ({ url: () => 'http://wpt.test/css/page.html' }),
                }),
                abort: () => assert.equal(process.env.EXPECT, 'unsupported'),
                fulfill({ body }) { assert.equal(body.toString(), 'p { width: 123px }'); }
              });
            }
            return { ok: () => true };
          },
          evaluate(fn) { return fn.name === 'boxes' ? '[]' : fn.constructor.name === 'AsyncFunction'; },
          async waitForFunction() {
            if (process.env.WAIT === 'stuck') throw Object.assign(Error('stuck'), { name: 'TimeoutError' });
          }
        };
      }
    }) };
  `);
  function check(expect, origins, wait = 'ready') {
    const r = spawnSync(process.execPath, ['builds.mjs', 'a', 'b', root, 'css'], {
      cwd: import.meta.dirname, encoding: 'utf8', timeout: 15000,
      env: { ...process.env, PLAYWRIGHT: root, EXPECT: expect, WAIT: wait, ORIGINS: JSON.stringify(origins) },
    });
    assert.ifError(r.error);
    assert.equal(r.status, expect === 'same' ? 0 : 1, r.stderr);
    const counts = JSON.parse(r.stdout);
    assert.equal(counts[expect], 1, r.stderr);
    if (expect === 'unsupported') assert.equal(counts.same, 0);
  }
  const aliases = [null]; // Also exercise a relative request from the test document.
  for (const domain of ['web-platform.test', 'not-web-platform.test']) {
    for (const prefix of ['', 'www.', 'www1.', 'www2.', 'xn--lve-6lad.', 'xn--n8j6ds53lwwkrqhv28a.', 'www1.élève.']) {
      const host = prefix + domain;
      for (const port of ['', ':8000', ':8001', ':8002', ':8003']) aliases.push('http://' + host + port);
      for (const port of ['', ':8443', ':8444', ':8445', ':8446', ':9000']) aliases.push('https://' + host + port);
    }
  }
  check('same', aliases);
  check('unsupported', [], 'stuck');
  for (const origin of ['https://www.web-platform.test.invalid', 'http://www.web-platform.test:8443',
    'http://nonexistent.web-platform.test', 'https://www.www.www.not-web-platform.test']) {
    check('unsupported', [origin]);
  }
});
