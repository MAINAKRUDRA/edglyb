import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { describe, it } from 'node:test';
import { isLoopbackHost, parseArgs, parseViewport } from '../lib/args.mjs';
import { findBinary, probeBinary } from '../lib/binary.mjs';
import { readBrandAsset } from '../lib/brand.mjs';
import { buildCliArgs, formatCliPreview, sanitizeActions, sanitizePageOptions } from '../lib/hitmap.mjs';
import {
  isAllowedHostHeader,
  isAllowedOrigin,
  normalizeTargetUrl,
  tokensMatch,
} from '../lib/security.mjs';
import { createGuiServer } from '../lib/server.mjs';

describe('args & viewport', () => {
  it('parses CLI options cleanly', () => {
    const opts = parseArgs(['--bin', './bb', '--mode=cli', '--port', '4321', '--dark', '--viewport', '1440x900', '--no-open', 'example.com'], {});
    assert.equal(opts.bin, './bb');
    assert.equal(opts.mode, 'cli');
    assert.equal(opts.port, 4321);
    assert.equal(opts.dark, true);
    assert.deepEqual(opts.viewport, { width: 1440, height: 900 });
    assert.equal(opts.open, false);
    assert.equal(opts.url, 'example.com');
  });

  it('rejects out-of-range viewport and invalid mode', () => {
    assert.throws(() => parseViewport('50x50'));
    assert.throws(() => parseArgs(['--mode', 'bogus'], {}));
    assert.throws(() => parseArgs(['--port', '99999'], {}));
  });

  it('identifies loopback hosts accurately', () => {
    assert.equal(isLoopbackHost('127.0.0.1'), true);
    assert.equal(isLoopbackHost('localhost'), true);
    assert.equal(isLoopbackHost('::1'), true);
    assert.equal(isLoopbackHost('0.0.0.0'), false);
    assert.equal(isLoopbackHost('192.168.1.5'), false);
  });
});

describe('security helpers', () => {
  it('normalizes URLs and blocks dangerous schemes', () => {
    assert.deepEqual(normalizeTargetUrl('example.com'), { ok: true, url: 'https://example.com/' });
    assert.deepEqual(normalizeTargetUrl('localhost:3000/test'), { ok: true, url: 'http://localhost:3000/test' });
    assert.equal(normalizeTargetUrl('javascript:alert(1)').ok, false);
    assert.equal(normalizeTargetUrl('data:text/html,<h1>x</h1>').ok, false);
    assert.equal(normalizeTargetUrl('file:///etc/passwd', { allowFile: false }).ok, false);
    assert.equal(normalizeTargetUrl('file:///tmp/a.html', { allowFile: true }).ok, true);
  });

  it('validates Host, Origin, and timing-safe tokens', () => {
    assert.equal(isAllowedHostHeader('127.0.0.1:4000', '127.0.0.1'), true);
    assert.equal(isAllowedHostHeader('evil.example:4000', '127.0.0.1'), false);
    assert.equal(isAllowedOrigin('http://127.0.0.1:4000', '127.0.0.1:4000', '127.0.0.1'), true);
    assert.equal(isAllowedOrigin('https://evil.example', '127.0.0.1:4000', '127.0.0.1'), false);
    assert.equal(tokensMatch('secret123', 'secret123'), true);
    assert.equal(tokensMatch('secret123', 'secret124'), false);
  });
});

describe('hitmap & CLI command builder', () => {
  it('sanitizes page options and actions safely', () => {
    const opts = sanitizePageOptions({ viewport: { width: 99999, height: 10 }, scale: 10, waitUntil: 'nope', block: ['image', 'invalid'] });
    assert.equal(opts.viewport.width, 4096);
    assert.equal(opts.viewport.height, 200);
    assert.equal(opts.scale, 4);
    assert.equal(opts.waitUntil, 'settled');
    assert.deepEqual(opts.block, ['image']);

    const actions = sanitizeActions([
      { click: '#btn', bogus: 123 },
      { scroll: { x: '2', y: '150' } },
      'not-an-object',
    ]);
    assert.deepEqual(actions, [{ click: '#btn' }, { scroll: { x: 2, y: 150 } }]);
  });

  it('builds CLI args and shell-safe preview', () => {
    const args = buildCliArgs({
      command: 'render',
      url: 'https://example.com',
      options: { viewport: { width: 800, height: 600 }, dark: true, block: ['media'] },
      actions: [{ click: '#go' }],
      forPreview: true,
    });
    assert.ok(args.includes('--dark'));
    assert.ok(args.includes('--block'));
    assert.ok(args.includes('--actions'));
    const preview = formatCliPreview({ command: 'render', url: 'https://example.com', options: { viewport: { width: 800, height: 600 } } });
    assert.match(preview, /^blood-browser render /);
  });

  it('serves brand assets from apps/web/public or fallback', () => {
    const mark = readBrandAsset('/brand/logomark-red.svg');
    assert.ok(mark && mark.type === 'image/svg+xml' && mark.body.length > 50);
  });
});

const binPath = findBinary();
const probe = binPath ? probeBinary(binPath) : null;

describe('server end-to-end (CLI mode)', { skip: !probe?.found }, () => {
  it('enforces auth, renders HTML, replays actions, inspects, exports, and persists cookies', async () => {
    const gui = await createGuiServer({ binPath, probe, mode: 'cli', host: '127.0.0.1', port: 0 });
    let fixture;
    try {
      const api = async (path, { method = 'GET', body, headers = {}, token = gui.token } = {}) => {
        const res = await fetch(`${gui.url}${path}`, {
          method,
          headers: {
            ...(token ? { 'X-Blood-GUI-Token': token } : {}),
            ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
            ...headers,
          },
          body: body !== undefined ? JSON.stringify(body) : undefined,
        });
        return res;
      };

      // Rejects unauthenticated API calls and cross-origin calls.
      assert.equal((await api('/api/status', { token: '' })).status, 401);
      assert.equal((await api('/api/status', { headers: { Origin: 'https://evil.example' } })).status, 403);

      // Serves index.html with CSP and injected token.
      const indexRes = await fetch(`${gui.url}/`);
      assert.equal(indexRes.status, 200);
      assert.match(indexRes.headers.get('content-security-policy') || '', /script-src 'self'/);
      const html = await indexRes.text();
      assert.ok(html.includes(gui.token));
      assert.ok(!html.includes('__BB_GUI_TOKEN__'));

      // Status & tab lifecycle.
      const status = await (await api('/api/status')).json();
      assert.equal(status.engine.mode, 'cli');
      assert.ok(status.binary.version.includes('blood-browser'));

      const created = await (await api('/api/tabs', { method: 'POST', body: {} })).json();
      const tabId = created.tab.id;

      // Render offline interactive HTML and verify probe hit-map + screenshot + markdown + timings.
      const sampleHtml = [
        '<!doctype html><title>Test Page</title>',
        '<meta name="description" content="GUI test doc">',
        '<h1>Hello GUI</h1>',
        '<input id="q" type="text" value="">',
        '<select id="mode"><option value="a">Alpha</option><option value="b">Beta</option></select>',
        '<button id="apply" onclick="document.querySelector(\'#out\').textContent = document.querySelector(\'#q\').value + \':\' + document.querySelector(\'#mode\').value">Apply</button>',
        '<p id="out">none</p>',
        '<table><tr><th>K</th><th>V</th></tr><tr><td>mem</td><td>29 MB</td></tr></table>',
        '<a href="https://example.com/doc">Doc</a>',
      ].join('');

      const navRes = await (await api(`/api/tabs/${tabId}/navigate`, {
        method: 'POST',
        body: { html: sampleHtml, url: 'about:blank' },
      })).json();
      assert.equal(navRes.title, 'Test Page');
      assert.equal(navRes.tab.loading, false);
      assert.ok(navRes.screenshot?.base64?.length > 100);
      assert.match(navRes.markdown, /Hello GUI/);
      assert.ok(navRes.timings?.total > 0);
      assert.ok(Array.isArray(navRes.probe?.interactive));
      assert.ok(navRes.probe.interactive.some((x) => x.selector === '#apply'));
      assert.ok(navRes.probe.interactive.some((x) => x.selector === '#mode' && x.options?.length === 2));

      // Interactive actions: fill + select + click replay on the same tab.
      const actRes = await (await api(`/api/tabs/${tabId}/actions`, {
        method: 'POST',
        body: {
          actions: [
            { fill: '#q', value: 'blood' },
            { select: '#mode', value: 'b' },
            { click: '#apply' },
          ],
        },
      })).json();
      assert.match(actRes.text, /blood:b/);
      assert.equal(actRes.tab.loading, false);
      assert.equal(actRes.tab.actionCount, 3);

      // Inspector endpoints: links, metadata, tables (json & csv), extract, eval.
      const links = await (await api(`/api/tabs/${tabId}/inspect/links`, { method: 'POST', body: {} })).json();
      assert.equal(links.data[0].url, 'https://example.com/doc');

      const meta = await (await api(`/api/tabs/${tabId}/inspect/metadata`, { method: 'POST', body: {} })).json();
      assert.equal(meta.data.description, 'GUI test doc');

      const tables = await (await api(`/api/tabs/${tabId}/inspect/tables`, { method: 'POST', body: { format: 'json' } })).json();
      assert.equal(tables.data[0][1][1], '29 MB');

      const csv = await (await api(`/api/tabs/${tabId}/inspect/tables`, { method: 'POST', body: { format: 'csv' } })).json();
      assert.match(csv.data, /mem,29 MB/);

      const extracted = await (await api(`/api/tabs/${tabId}/inspect/extract`, { method: 'POST', body: { spec: { heading: 'h1', out: '#out' } } })).json();
      assert.equal(extracted.data.heading, 'Hello GUI');
      assert.equal(extracted.data.out, 'blood:b');

      const evalRes = await (await api(`/api/tabs/${tabId}/inspect/eval`, { method: 'POST', body: { script: 'document.querySelector("#out").textContent' } })).json();
      assert.equal(evalRes.data.data, 'blood:b');

      // Exports: JPEG screenshot & PDF binary signature.
      const jpgRes = await api(`/api/tabs/${tabId}/export/jpeg`, { method: 'POST', body: { quality: 75 } });
      assert.equal(jpgRes.status, 200);
      const jpgBytes = Buffer.from(await jpgRes.arrayBuffer());
      assert.equal(jpgBytes[0], 0xff);
      assert.equal(jpgBytes[1], 0xd8);

      const pdfRes = await api(`/api/tabs/${tabId}/export/pdf`, { method: 'POST', body: { paper: 'A4', printBackground: true } });
      assert.equal(pdfRes.status, 200);
      const pdfBytes = Buffer.from(await pdfRes.arrayBuffer());
      assert.equal(pdfBytes.subarray(0, 4).toString('ascii'), '%PDF');

      // Cookie persistence across two loads in one tab against local HTTP fixture.
      fixture = createServer((req, res) => {
        if (req.url === '/set') {
          res.writeHead(200, { 'Content-Type': 'text/html', 'Set-Cookie': 'bb_gui=alive; Path=/' });
          res.end('<title>Set</title><p>cookie set</p>');
          return;
        }
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(`<title>Read</title><p id="c">${req.headers.cookie || 'none'}</p>`);
      });
      await new Promise((r) => fixture.listen(0, '127.0.0.1', r));
      const fPort = fixture.address().port;

      await (await api(`/api/tabs/${tabId}/navigate`, { method: 'POST', body: { url: `http://127.0.0.1:${fPort}/set` } })).json();
      const readRes = await (await api(`/api/tabs/${tabId}/navigate`, { method: 'POST', body: { url: `http://127.0.0.1:${fPort}/read` } })).json();
      assert.match(readRes.text, /bb_gui=alive/);

      // Back & forward history navigation.
      const backRes = await (await api(`/api/tabs/${tabId}/back`, { method: 'POST' })).json();
      assert.equal(backRes.title, 'Set');
      const fwdRes = await (await api(`/api/tabs/${tabId}/forward`, { method: 'POST' })).json();
      assert.equal(fwdRes.title, 'Read');

      // Close tab cleanly.
      assert.equal((await api(`/api/tabs/${tabId}`, { method: 'DELETE' })).status, 200);
    } finally {
      fixture?.close();
      await gui.close();
    }
  });
});
