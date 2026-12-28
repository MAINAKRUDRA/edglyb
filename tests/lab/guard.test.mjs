import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

test('guard requires one result per guarded file before declaring success', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-guard-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const file of ['guard.mjs', 'util.mjs', 'report.mjs', 'engine.mjs', 'cdp.mjs']) {
    fs.copyFileSync(new URL(file, import.meta.url), path.join(dir, file));
  }
  fs.writeFileSync(path.join(dir, 'wpt.mjs'), `
    import fs from 'node:fs';
    const out = process.argv[process.argv.indexOf('--out') + 1];
    fs.mkdirSync(out, {recursive:true});
    const results = JSON.parse(process.env.ROWS).map(id => ({id, pass:true}));
    fs.writeFileSync(out + '/results.json', JSON.stringify({results}));
  `);
  function check(ids, rows, expected) {
    fs.writeFileSync(path.join(dir, 'guard.txt'), ids.join('\n'));
    const result = spawnSync(process.execPath, ['guard.mjs', '--bin', process.execPath, '--out', 'out'], {
      cwd: dir, env: {...process.env, ROWS: JSON.stringify(rows)}, encoding: 'utf8',
    });
    assert.equal(result.status, expected, result.stdout + result.stderr);
    if (expected) assert.match(result.stderr, /guard:/);
  }
  const ids = ['a.html', 'b.html'];
  check(ids, [...ids].reverse(), 0);
  check(ids, ['a.html', 'a.html'], 2);
  check(ids, ['a.html', 'c.html'], 2);
  check(ids, ['a.html'], 2);
  check([], [], 2);
  check(['a.html', 'a.html'], ['a.html'], 2);
});
