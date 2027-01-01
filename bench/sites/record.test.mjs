// PLAYWRIGHT=/dir/with/node_modules node --test bench/sites/record.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { playwright } from './lib.mjs';
import { record } from './record.mjs';
import { open } from './replay.mjs';

test('only a completed recording replaces the previous one', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'record-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, 'site');
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 'meta.json'), 'previous');
  const server = http.createServer((req, res) => {
    if (req.url === '/style.css') {
      res.writeHead(200, { 'Content-Type': 'text/css' });
      return res.end('p { width: 123px }');
    }
    res.writeHead(req.url === '/fail' ? 503 : 200, { 'Content-Type': 'text/html' });
    res.end('<title>new</title><link rel="stylesheet" href="style.css"><p>replacement</p>');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { if (server.listening) server.close(); });
  const url = 'http://127.0.0.1:' + server.address().port;
  const browser = await playwright().chromium.launch();
  t.after(() => browser.close());

  await assert.rejects(record(browser, dir, 'site', { url: url + '/fail' }), /503/);
  assert.equal(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'), 'previous');
  assert.deepEqual(fs.readdirSync(root), ['site']);
  assert.equal(browser.contexts().length, 0);

  await record(browser, dir, 'site', { url });
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'))).title, 'new');
  assert.ok(JSON.parse(fs.readFileSync(path.join(dir, 'page.har'))).log.entries.length);
  assert.deepEqual(fs.readdirSync(root), ['site']);

  await t.test('still HTML uses the recorded URL and external stylesheet offline', async () => {
    await new Promise(resolve => server.close(resolve));
    fs.writeFileSync(path.join(dir, 'still.html'), '<link rel="stylesheet" href="style.css"><p>still</p>');
    const page = await open(browser, dir, true);
    assert.equal(page.url(), url + '/');
    assert.equal(await page.textContent('p'), 'still');
    assert.equal(await page.evaluate(() => document.querySelector('p').offsetWidth), 123);
  });
});
