import assert from 'node:assert/strict';
import test from 'node:test';
import { Scorer } from './scorer.mjs';
import { encode } from './png.mjs';

test('closing the scorer settles active, queued and subsequent requests', {timeout:3000}, async () => {
  const scorer = new Scorer(1);
  const png = encode({w:1, h:1, data:Buffer.alloc(4)});
  const failed = [scorer.visual(png, png), scorer.difference(png, png)]
    .map(request => assert.rejects(request, /scorer closed/));
  const closing = scorer.close();
  assert.strictEqual(scorer.close(), closing);
  await closing;
  let timer;
  try {
    await Promise.race([Promise.all(failed), new Promise((_, reject) => {
      timer = setTimeout(() => reject(Error('pending comparisons after close')), 1000);
    })]);
  } finally {
    clearTimeout(timer);
  }
  await assert.rejects(scorer.visual(png, png), /scorer closed/);
  await scorer.close();
});

test('completed comparisons survive shutdown', async () => {
  const scorer = new Scorer(1);
  try {
    const png = encode({w:1, h:1, data:Buffer.alloc(4)});
    assert.deepEqual(await scorer.difference(png, png), {max:0, pixels:0});
  } finally {
    await scorer.close();
  }
});
