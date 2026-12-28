import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { invoke, probe, extractText, Service } from './engine.mjs';
import { encode } from './png.mjs';

test('adapter reads CLI envelopes and distinguishes timeout, crash and usage failures',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bb-adapter-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const bin=path.join(dir,'stub'), p={width:10,height:20};
  const png=encode({w:1,h:1,data:Buffer.alloc(4)});
  const message=JSON.stringify({base64:png.toString('base64'),notes:['Uncaught TypeError: x','image failed']});
  fs.writeFileSync(bin,`#!/bin/bash
case "$1" in
  text) echo '{"title":"t","content":"x"}' ;;
  screenshot) [[ "$*" == *--json* ]] || exit 2; echo '${message}' ;;
  eval) [[ "$*" == *--script* ]] || exit 2; echo '{"data":"{\\"ok\\":true}","notes":["n"]}' ;;
  *) exit 2 ;;
esac
`,{mode:0o700});
  const result=await invoke({bin},p,'http://localhost/');
  assert.deepEqual(result.png,png);
  assert.deepEqual(result.errors,['Uncaught TypeError: x']);
  assert.deepEqual(await invoke({bin},p,'http://localhost/',probe),{value:{ok:true},notes:['n']});
  assert.deepEqual(await invoke({bin},p,'http://localhost/',extractText),{title:'t',text:'x'});
  for(const [code,kind] of [[5,'timeout'],[101,'crash'],[2,'error']]) {
    fs.writeFileSync(bin,'#!/bin/sh\nexit '+code+'\n');
    await assert.rejects(invoke({bin},p,'http://localhost/'),{kind});
  }
});

test('missing binary is a configuration error, not a suite of failing cases',async()=>{
  const {checkBinary}=await import('./engine.mjs');
  assert.throws(()=>checkBinary({bin:'/no-such-directory/browser'}),/Missing executable/);
  const a={bin:'sh'};
  checkBinary(a);
  assert.ok(path.isAbsolute(a.bin));
});

test('service startup failures release the parent exit handler', { skip: process.platform !== 'linux' }, async () => {
  const before = process.listenerCount('exit');
  await assert.rejects(Service.start('/no-such-directory/browser', 4), { code: 'ENOENT' });
  assert.equal(process.listenerCount('exit'), before);
  await assert.rejects(Service.start('/bin/false', 4), /service stopped/);
  assert.equal(process.listenerCount('exit'), before);
});

test('service startup deadline kills a silent group but leaves a ready service alone',
  { skip: process.platform !== 'linux', timeout: 10000 }, async t => {
    const { setTimeout: sleep } = await import('node:timers/promises');
    const { once } = await import('node:events');
    const before = process.listenerCount('exit');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'service-start-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const silent = path.join(dir, 'silent');
    const ready = path.join(dir, 'ready');
    fs.writeFileSync(silent, '#!/bin/sh\necho $$ > "$0.pid"\nexec sleep 30\n', {mode: 0o755});
    fs.writeFileSync(ready, '#!/bin/sh\necho \'{"event":"listening","port":1234}\' >&2\nexec sleep 30\n', {mode: 0o755});
    const rejected = assert.rejects(Service.start(silent, 4), /said nothing/);
    const pidFile = silent + '.pid';
    let pid;
    for (let i = 0; i < 200 && !pid; i++) {
      await sleep(10);
      if (fs.existsSync(pidFile)) pid = Number(fs.readFileSync(pidFile, 'utf8'));
    }
    assert.ok(pid > 0);
    try {
      t.mock.timers.tick(20001);
      await rejected;
      for (let i=0; i<100 && process.listenerCount('exit') !== before; i++) await sleep(10);
      assert.equal(process.listenerCount('exit'), before);
      assert.throws(() => process.kill(-pid, 0), {code: 'ESRCH'});
    } finally {
      try { process.kill(-pid, 'SIGKILL'); } catch {}
    }
    const service = await Service.start(ready, 4);
    try {
      t.mock.timers.tick(20001);
      await sleep(30);
      assert.equal(service.child.signalCode, null);
      assert.equal(process.kill(-service.child.pid, 0), true);
    } finally {
      if (service.child.exitCode === null && service.child.signalCode === null) {
        const exited = once(service.child, 'exit');
        service.stop();
        await exited;
      }
    }
    assert.equal(process.listenerCount('exit'), before);
  });
