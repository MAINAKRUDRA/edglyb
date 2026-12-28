import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

test('filter Test262 totals, failures and baseline by directory boundary', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-report-'));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  const input = path.join(dir, 'run.json'), saved = path.join(dir, 'filtered.json');
  const categories = {language:{total:3, passed:2}, 'language-extra':{total:1, passed:0}};
  const failures = Object.keys(categories).map(d => ({id:d+'/a.js', mode:'strict', message:'failed'}));
  fs.writeFileSync(input, JSON.stringify({suite:'test262', total:4, passed:2, categories, failures}));
  const cli = fileURLToPath(new URL('./report.mjs', import.meta.url));
  const out = execFileSync(process.execPath, [cli, input, '--baseline', input, '--category', 'language', '--save', saved], {encoding:'utf8'});
  assert.match(out, /0 failures are gone, 0 are new/);
  const result = JSON.parse(fs.readFileSync(saved));
  assert.equal(result.total, 3);
  assert.equal(result.passed, 2);
  assert.deepEqual(result.failures, [failures[0]]);
  assert.deepEqual(Object.keys(result.categories), ['language']);
});
