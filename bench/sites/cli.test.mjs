import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import test from 'node:test';

function fails(script, args, expected, env = {}) {
  const result = spawnSync(process.execPath, [script, ...args], {
    cwd: path.resolve(import.meta.dirname, '../..'), encoding: 'utf8', timeout: 15000,
    env: { ...process.env, ...env },
  });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  assert.notEqual(result.status, 0, result.stdout);
  assert.match(result.stderr, expected);
}

test('record CLI requires a destination', () => fails('bench/sites/record.mjs', [], /--out DIR/));
test('split CLI requires a profile', () => fails('bench/sites/split.mjs', [], /profile\.data/));
