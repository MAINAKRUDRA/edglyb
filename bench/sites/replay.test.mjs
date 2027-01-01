import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { keep, open } from './replay.mjs';

test('a failed snapshot closes its browser', async () => {
  let closed = false;
  const chromium = { launch: async () => ({ contexts: () => [], close: async () => { closed = true; } }) };
  await assert.rejects(keep(chromium, import.meta.dirname), { code: 'ENOENT' });
  assert.ok(closed);
});

test('still HTML uses the redirected URL and recorded stylesheet offline', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'replay-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const entry = 'https://example.test/entry', final = 'https://example.test/article/index.html';
  fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ url: entry }));
  fs.writeFileSync(path.join(dir, 'still.html'), 'old snapshot without its URL');
  const html = '<link rel="stylesheet" href="style.css"><p>still</p>';
  const page = {
    async goto(url) { this.address = url; return { ok: () => true }; },
    async waitForLoadState() {},
    async evaluate() { return html; },
    url() { return final; }, // HAR redirects /entry to /article/index.html.
    mainFrame() { return this; },
  };
  const context = {
    async addInitScript() {},
    async routeFromHAR(file, options) {
      assert.equal(file, path.join(dir, 'page.har'));
      assert.equal(options.notFound, 'abort');
    },
    async newPage() { return page; },
    async route(matches, handle) { this.matches = matches; this.handle = handle; },
  };
  const browser = { newContext: async () => context, contexts: () => [], close: async () => {} };
  await keep({ launch: async () => browser }, dir);
  assert.equal(page.address, entry);
  await open(browser, dir, true);
  assert.equal(page.address, final);
  assert.ok(context.matches(new URL(page.address)));
  const response = await context.handle({
    request: () => ({ isNavigationRequest: () => true, frame: () => page }),
    fulfill: data => data.body.toString(),
  });
  assert.equal(response, html);
  const css = new URL('style.css', page.address);
  assert.equal(css.pathname, '/article/style.css');
  assert.equal(context.matches(css), false); // falls through to the HAR
});
