import assert from 'node:assert/strict';
import test from 'node:test';
import { Service, invoke } from './engine.mjs';

test('service deadline expiry is a timeout before headers and during body reads', async t => {
  const service = new Service();
  service.base = 'http://localhost';
  const request = () => invoke({service}, {width:10, height:10}, 'about:blank');
  let controller, phase;
  t.mock.method(AbortSignal, 'timeout', () => {
    controller = new AbortController();
    return controller.signal;
  });
  t.mock.method(globalThis, 'fetch', async (_, {signal}) => {
    const expire = () => {
      controller.abort(new DOMException('deadline', 'TimeoutError'));
      signal.throwIfAborted();
    };
    if (phase === 'headers') expire();
    if (phase === 'network') throw new TypeError('connection failed');
    return {status:200, json:async () => expire()};
  });
  for (phase of ['headers', 'body']) {
    await assert.rejects(request(), e => e.kind === 'timeout' && e.ms >= 0);
  }
  phase = 'network';
  await assert.rejects(request(), /connection failed/);
});
