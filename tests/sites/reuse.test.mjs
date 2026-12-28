import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

test('rebuilding the candidate at the same path invalidates --reuse', {skip:process.platform !== 'linux'}, t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-sites-'));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  const page = path.join(dir, 'sites/pages/sample');
  fs.mkdirSync(page, {recursive:true});
  fs.writeFileSync(path.join(page, 'index.json'), JSON.stringify({document:true, url:'https://example.org/', resources:[]}));
  const bin = path.join(dir, 'candidate');
  const result = path.join(dir, 'sites/trial/sample/result.json');
  const cli = fileURLToPath(new URL('./compare.mjs', import.meta.url));
  // A failed reference is enough to exercise the cache without launching Chrome.
  const stub = path.join(dir, 'stub.mjs');
  fs.writeFileSync(stub, `import { Browser } from '${new URL('../lab/cdp.mjs', import.meta.url)}';
    Browser.launch = async () => ({close: async () => {}, page: async () => {throw Error('fixture');}});
  `);
  const run = () => {
    execFileSync(process.execPath, ['--import', stub, cli, '--bin', bin, '--out', 'trial', '--reuse'], {
      env:{...process.env, BB_LAB:dir, CHROME:'/bin/true'}, stdio:'pipe', timeout:15000,
    });
    return JSON.parse(fs.readFileSync(result));
  };
  fs.writeFileSync(bin, '#!/bin/sh\nexit 1\n', {mode:0o700});
  const original = run();
  fs.writeFileSync(result, JSON.stringify({...original, marker:true}));
  assert.equal(run().marker, true);
  fs.writeFileSync(bin, '#!/bin/sh\nexit 2\n');
  const rebuilt = run();
  assert.equal(rebuilt.marker, undefined);
  assert.equal(rebuilt.key, original.key);
  assert.notEqual(rebuilt.binary, original.binary);
});
