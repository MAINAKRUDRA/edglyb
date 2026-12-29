import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';

test('serve rejects a busy port and can start after it is released', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'web-serve-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'out'));
  fs.writeFileSync(path.join(root, 'out/index.html'), 'ready');
  fs.mkdirSync(path.join(root, 'scripts'));
  const script = path.join(root, 'scripts/serve.mjs');
  fs.copyFileSync(new URL('../scripts/serve.mjs', import.meta.url), script);
  const { serve } = await import(pathToFileURL(script));

  const busy = createServer().listen(0, '127.0.0.1');
  t.after(() => { if (busy.listening) busy.close(); });
  await once(busy, 'listening');
  const { port } = busy.address();
  await assert.rejects(serve(port), { code: 'EADDRINUSE' });
  await new Promise((resolve) => busy.close(resolve));

  const server = await serve(port);
  t.after(server.close);
  assert.equal(await (await fetch(server.url)).text(), 'ready');
});
