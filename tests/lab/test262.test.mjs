import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

test('exit 1 requires a report from this invocation', t => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-test262-'));
  t.after(() => fs.rmSync(cwd, {recursive:true, force:true}));
  for (const dir of ['tests/lab', 'tests/test262', 'out']) fs.mkdirSync(path.join(cwd, dir), {recursive:true});
  for (const file of ['test262.mjs', 'util.mjs']) {
    fs.copyFileSync(new URL(file, import.meta.url), path.join(cwd, 'tests/lab', file));
  }
  fs.writeFileSync(path.join(cwd, 'tests/test262/run.py'), `import json, os, sys
if os.getenv('WRITE_REPORT'):
    with open(sys.argv[sys.argv.index('--report') + 1], 'w') as f:
        json.dump(dict(pin='fixture', directories={'.': {'fail': 1}}, failures=[['a.js','strict','fail',0]]), f)
sys.exit(1)
`);
  const git = (...args) => execFileSync('git', args, {cwd, encoding:'utf8'});
  git('init', '-q');
  git('add', 'tests');
  git('-c', 'user.name=Test', '-c', 'user.email=test@example.org', 'commit', '-qm', 'fixture');
  fs.writeFileSync(path.join(cwd, 'out/jsprobe'), '');
  fs.writeFileSync(path.join(cwd, 'out/jsprobe.built'), git('rev-parse', 'HEAD'));
  const run = write => spawnSync(process.execPath, ['tests/lab/test262.mjs', '--out', 'results'], {
    cwd, encoding:'utf8', env:{...process.env, BB_LAB:cwd, WRITE_REPORT:write},
  });
  const first = run('yes');
  assert.equal(first.status, 0, first.stderr);
  assert.equal(JSON.parse(first.stdout).total, 1);
  const second = run('');
  assert.notEqual(second.status, 0);
  assert.match(second.stderr, /run.py ended with 1/);
});
