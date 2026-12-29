import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { encode } from './png.mjs';

test('eye removes obsolete numbered patches when rerun with fewer results', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-lab-'));
  const previous = process.env.BB_LAB;
  process.env.BB_LAB = root;
  t.after(() => {
    if (previous === undefined) delete process.env.BB_LAB;
    else process.env.BB_LAB = previous;
    fs.rmSync(root, { recursive: true, force: true });
  });
  const { corpus } = await import('../corpus/corpus.mjs');
  const { refDir } = await import('./chrome.mjs');
  const { fontHash, sha } = await import('./util.mjs');
  const [page] = corpus({ limit: 1 });
  const results = [{ id: page.id, pass: false, visual: 0.5 }];
  fs.writeFileSync(path.join(root, 'results.json'), JSON.stringify({ chrome: 'test', results }));
  const dir = refDir(page, 'test', fontHash());
  fs.mkdirSync(dir, { recursive: true });
  const data = Buffer.alloc(8 * 8 * 4, 255);
  fs.writeFileSync(path.join(dir, 'ref.png'), encode({ w: 8, h: 8, data }));
  for (let i = 0; i < data.length; i += 4) data[i] = 0;
  fs.writeFileSync(path.join(root, sha(page.id) + '.png'), encode({ w: 8, h: 8, data }));

  const cli = fileURLToPath(new URL('./eye.mjs', import.meta.url));
  const run = (status) => execFileSync(process.execPath, [cli, '--out', root, '--limit', '1', '--status', status]);
  const eye = path.join(root, 'eye');
  run('fail');
  assert.deepEqual(fs.readdirSync(eye), ['000.png']);
  fs.writeFileSync(path.join(eye, 'notes.png'), 'keep');
  run('pass');
  assert.deepEqual(fs.readdirSync(eye), ['notes.png']);
});
