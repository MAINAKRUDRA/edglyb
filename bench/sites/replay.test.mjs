import assert from 'node:assert/strict';
import test from 'node:test';
import { keep } from './replay.mjs';

test('a failed snapshot closes its browser', async () => {
  let closed = false;
  const chromium = { launch: async () => ({ contexts: () => [], close: async () => { closed = true; } }) };
  await assert.rejects(keep(chromium, import.meta.dirname), { code: 'ENOENT' });
  assert.ok(closed);
});
