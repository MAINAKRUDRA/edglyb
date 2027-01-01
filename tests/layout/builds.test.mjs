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
        newPage: async () => ({ route() {}, on() {}, goto() { throw Error('navigation failure'); } }),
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
