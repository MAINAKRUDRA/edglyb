import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

test('replay uses the media type independently of casing and parameters', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-lab-'));
  const previous = process.env.BB_LAB;
  process.env.BB_LAB = root;
  t.after(() => {
    if (previous === undefined) delete process.env.BB_LAB;
    else process.env.BB_LAB = previous;
    fs.rmSync(root, { recursive: true, force: true });
  });
  const { replay } = await import('./replay.mjs');
  const dir = path.join(root, 'corpus/recorded/demo');
  fs.mkdirSync(dir, { recursive: true });
  const html = 'Text/HTML; charset=UTF-8';
  const resources = [
    { url: 'https://page.example/page', status: 200, type: html, body: 'page' },
    { url: 'https://page.example/plain', status: 200, type: 'text/plain; note=html', body: 'page' },
  ];
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify({ resources }));
  fs.writeFileSync(path.join(dir, 'page'), '<img src="https://cdn.example/logo.png"><script>change()</script>');

  async function read(name) {
    const url = new URL('http://page.example.localhost:8123/' + name);
    let headers, body;
    await replay({ method: 'GET', headers: {} }, {
      writeHead(status, h) { assert.equal(status, 200); headers = h; },
      end(data) { body = data.toString(); },
    }, url, url.hostname);
    assert.equal(headers['content-length'], Buffer.byteLength(body));
    return { headers, body };
  }
  const page = await read('page');
  assert.equal(page.headers['content-type'], html);
  assert.ok(page.body.includes('http://cdn.example.localhost:8123/logo.png'));
  assert.ok(!page.body.includes('change()'));
  assert.ok((await read('plain')).body.includes('<script>change()</script>'));
});
