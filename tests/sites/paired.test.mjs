import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { encode } from '../lab/png.mjs';

test('a size mismatch in either mode disqualifies the pair from pass and gain counts', t => {
  const lab = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-pairs-'));
  t.after(() => fs.rmSync(lab, {recursive:true, force:true}));
  const root = path.join(lab, 'sites'), run = path.join(root, 'trial');
  const white = w => encode({w, h:1, data:Buffer.alloc(w * 4, 255)});
  const rows = [
    {id:'control', key:'k', visual:1},
    {id:'base', key:'k', visual:100/101, size:[[100,1],[101,1]]},
    {id:'alternate', key:'k', visual:0.98},
  ];
  for (const {id} of rows) {
    const ref = path.join(root, 'refs', id + '-k');
    fs.mkdirSync(ref, {recursive:true});
    fs.mkdirSync(path.join(run, id), {recursive:true});
    fs.writeFileSync(path.join(ref, 'ref.png'), white(100));
    fs.writeFileSync(path.join(run, id, 'got.png.lcd.png'), white(id === 'alternate' ? 101 : 100));
  }
  fs.writeFileSync(path.join(run, 'results.json'), JSON.stringify(rows));
  const cli = fileURLToPath(new URL('./paired.mjs', import.meta.url));
  const out = execFileSync(process.execPath, [cli, 'trial'], {env:{...process.env, BB_LAB:lab}, encoding:'utf8'});
  const pairs = JSON.parse(fs.readFileSync(path.join(run, 'pairs.json')));
  assert.deepEqual(pairs.map(p => p.eligible), [true, false, false]);
  assert.match(out, /lcdPass: 1,/);
  assert.doesNotMatch(out, /gained: [1-9]/);
});
