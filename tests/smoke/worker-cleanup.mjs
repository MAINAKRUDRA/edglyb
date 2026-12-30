// usage: node tests/smoke/worker-cleanup.mjs path/to/blood-browser
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

// Works on both Linux and macOS. A zombie has already exited, even if the
// system hasn't yet reaped it after an uncatchable parent signal.
function processes() {
  const rows = execFileSync('ps', ['-A', '-o', 'pid=,ppid=,state='], { encoding: 'utf8', timeout: 2000 });
  return rows.trim().split('\n').map(row => {
    const [pid, ppid, state] = row.trim().split(/\s+/);
    return { pid: Number(pid), ppid: Number(ppid), zombie: state.startsWith('Z') };
  });
}

async function interrupt(bin, signal, code) {
  // Leave both responses open so neither job can finish during the check.
  const pending = new Set();
  const server = createServer((req, res) => {
    pending.add(req.url);
    res.on('close', () => pending.delete(req.url));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  let parent;
  const running = () => parent.exitCode === null && parent.signalCode === null;
  try {
    parent = spawn(bin, ['text', '-j', '2', '--timeout-ms', '60000', base + '/one', base + '/two'],
      { stdio: ['ignore', 'ignore', 'inherit'] });
    await once(parent, 'spawn');
    const readyBy = performance.now() + 15000;
    while (!pending.has('/one') || !pending.has('/two')) {
      assert(running(), `batch exited early: ${parent.exitCode ?? parent.signalCode}`);
      assert(performance.now() < readyBy, `waiting for both requests; got ${[...pending]}`);
      await delay(25);
    }

    // Snapshot the direct children first: leaked workers will be reparented.
    const workers = processes().filter(p => p.ppid === parent.pid && !p.zombie).map(p => p.pid);
    assert.equal(workers.length, 2, `expected two active workers, got ${workers}`);
    const deadline = AbortSignal.timeout(5000);
    assert(parent.kill(signal));
    await once(parent, 'exit', { signal: deadline });
    for (;;) {
      const left = processes().filter(p => workers.includes(p.pid) && !(signal === 'SIGKILL' && p.zombie));
      assert(!deadline.aborted, `worker cleanup timed out: ${left.map(p => p.pid)}`);
      if (!left.length) break;
      await delay(25);
    }
    assert.deepEqual([parent.exitCode, parent.signalCode], [code, code === null ? signal : null]);
  } finally {
    if (parent?.pid && running()) parent.kill('SIGKILL');
    server.close();
    server.closeAllConnections();
  }
}

export async function workerCleanup(bin, check) {
  if (process.platform === 'win32') return; // Windows processes URLs sequentially.
  for (const [signal, code] of [['SIGTERM', 143], ['SIGINT', 130], ['SIGHUP', 129], ['SIGKILL', null]]) {
    const name = `multi-URL: ${signal} to parent stops all workers`;
    try {
      await interrupt(bin, signal, code);
      check(name, true);
    } catch (e) { check(name, false, e); }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await workerCleanup(resolve(process.argv[2]), (name, ok, error) => {
    if (ok) console.log('ok  ', name);
    else { console.error('FAIL', name, error); process.exitCode = 1; }
  });
}
