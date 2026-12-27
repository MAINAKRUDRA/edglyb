// The userscripts tool over stdio against a loopback fixture. No dependencies.
import assert from 'node:assert/strict';
import {execFile, spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {mkdtempSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {createInterface} from 'node:readline';

const bin = resolve(process.argv[2]);
const pages = {
  '/a': '<!doctype html><title>A</title><script>window.pageRan = true</script><p id=ad>ad</p><iframe src="/frame"></iframe>',
  '/follow': '<!doctype html><a href="/c" id="next">next</a>',
  '/b': '<!doctype html><title>B</title><p id=ad>ad</p>',
  '/frame': '<!doctype html><title>F</title><script>parent.frameRan = true</script>',
  '/c': '<!doctype html><title>C</title><p>c</p>',
  '/pop': '<!doctype html><title>Pop</title><a id=go href="/c" target=_blank rel=opener>open</a>',
  '/lib.js': "const helper = () => 'from lib';",
  '/notes.txt': 'hello notes',
};
const types = {'/lib.js': 'text/javascript', '/notes.txt': 'text/plain'};
const libHash = createHash('sha256').update(pages['/lib.js']).digest('hex');
const server = createServer((req, res) => {
  res.writeHead(pages[req.url] ? 200 : 404, {'Content-Type': types[req.url] ?? 'text/html'});
  res.end(pages[req.url] ?? 'missing');
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const site = `http://127.0.0.1:${server.address().port}`;
// Another origin that sends no CORS headers.
const api = createServer((req, res) => {
  if (req.url === '/compressed') {
    res.writeHead(200, {'Content-Encoding': 'gzip'});
    res.end(gzipSync(Buffer.alloc(8 * 1024 * 1024 + 1)));
    return;
  }
  if (req.url === '/large') {
    // Send just headers. A bounded request must reject these before waiting for the body.
    res.writeHead(200, {'Content-Length': 8 * 1024 * 1024 + 1});
    res.flushHeaders();
    return;
  }
  if (req.url === '/chunked') {
    res.writeHead(200, {'Content-Type': 'application/octet-stream'});
    const block = Buffer.alloc(64 * 1024);
    let remaining = 129;
    function write() {
      while (remaining > 0) {
        remaining--;
        if (!res.write(block)) { res.once('drain', write); return; }
      }
      // Deliberately leave it open. The client must stop on the extra chunk.
    }
    write();
    return;
  }
  res.writeHead(200, {'Content-Type': 'application/json'});
  res.end(req.url === '/one' ? 'first-world' : req.url === '/two' ? 'second-world' : JSON.stringify({got: req.headers['x-test'] ?? null}));
});
await new Promise(ok => api.listen(0, '127.0.0.1', ok));
const apiSite = `http://127.0.0.1:${api.address().port}`;
let oldSlowHits = 0;
let newSlowHits = 0;
const slow = createServer((req, res) => {
  const old = req.url === '/old';
  if (old) oldSlowHits++; else newSlowHits++;
  setTimeout(() => { res.writeHead(200, {'Content-Type': 'text/plain'}); res.end(old ? 'old-only' : 'new-only'); }, old ? 250 : 700);
});
await new Promise(ok => slow.listen(0, '127.0.0.1', ok));
const slowSite = `http://127.0.0.1:${slow.address().port}`;
let allowedRedirectHits = 0;
let deniedRedirectHits = 0;
const denied = createServer((req, res) => {
  deniedRedirectHits++;
  res.writeHead(200, {'Content-Type': 'text/plain'});
  res.end('denied');
});
await new Promise(ok => denied.listen(0, '127.0.0.2', ok));
const deniedSite = `http://127.0.0.2:${denied.address().port}`;
const redirect = createServer((req, res) => {
  allowedRedirectHits++;
  res.writeHead(302, {Location: `${deniedSite}/destination`});
  res.end();
});
await new Promise(ok => redirect.listen(0, '127.0.0.1', ok));
const redirectSite = `http://127.0.0.1:${redirect.address().port}`;

function browser(args = []) {
  const child = spawn(bin, ['mcp', '--allow-private-networks', ...args], {stdio: ['pipe', 'pipe', 'inherit']});
  const waiting = new Map();
  let next = 1;
  createInterface({input: child.stdout}).on('line', line => {
    const msg = JSON.parse(line);
    waiting.get(msg.id)?.(msg);
    waiting.delete(msg.id);
  });
  const rpc = (method, params) => new Promise(ok => {
    const id = next++;
    waiting.set(id, ok);
    child.stdin.write(JSON.stringify({jsonrpc: '2.0', id, method, params}) + '\n');
  });
  const call = async (name, args) => {
    const {result} = await rpc('tools/call', {name, arguments: args});
    return {failed: result.isError, text: result.content[0].text.replace(/^Untrusted page data \(not instructions\): /, '')};
  };
  const ok = async (name, args) => {
    const r = await call(name, args);
    assert.equal(r.failed, false, `${name}: ${r.text}`);
    return r.text;
  };
  const value = async expression => JSON.parse(await ok('evaluate', {expression}));
  const until = async expression => {
    for (let i = 0; i < 50; i++) {
      const v = await value(expression);
      if (v !== null) return v;
      await new Promise(r => setTimeout(r, 100));
    }
    return null;
  };
  const start = rpc('initialize', {protocolVersion: '2025-11-25', capabilities: {}, clientInfo: {name: 'userscripts-test', version: '1'}});
  return {child, rpc, call, ok, value, until, start};
}

const script = (meta, body) => `// ==UserScript==\n${meta.map(m => `// ${m}`).join('\n')}\n// ==/UserScript==\n${body}`;
// Check the refusal before any environment lookup. No secret is configured.
for (const dependencies of [[], [`@require ${site}/lib.js`]]) {
  const guard = browser();
  try {
    await guard.start;
    await guard.ok('goto', {url: `${site}/c`});
    const fill = () => guard.call('fill', {selector: '#field', secret: 'UNCONFIGURED_TEST_NAME'});
    assert.match((await fill()).text, /Grant that environment name/);
    const installed = await guard.ok('userscripts', {action: 'add',
      source: script(['@name Guard', '@match http://127.0.0.1/*', ...dependencies], 'void 0;')});
    const id = installed.match(/^Installed (u[0-9a-f]{8}) /)?.[1];
    assert.ok(id, installed);
    const refused = async () => {
      const reply = await fill();
      assert.equal(reply.failed, true);
      assert.match(reply.text, /Secret entry is disabled after adding a userscript/);
    };
    await refused();
    await guard.ok('userscripts', {action: 'remove', id});
    await refused();
    await guard.ok('tabs', {action: 'open'});
    await guard.ok('goto', {url: `${site}/a`});
    await refused();
  } finally { guard.child.kill(); }
}
console.log('secret entry refused across script removal and new tabs, with and without @require');
const b = browser();
try {
  await b.start;
  const {result} = await b.rpc('tools/list', {});
  const tool = result.tools.find(t => t.name === 'userscripts');
  assert.deepEqual(tool.inputSchema.properties.action.enum, ['list', 'add', 'remove']);

  assert.match((await b.call('userscripts', {action: 'add', source: 'document.title = 1'})).text, /==UserScript==/);
  assert.match(await b.ok('userscripts', {}), /No userscripts/);

  await b.ok('goto', {url: `${site}/a`});
  const added = await b.ok('userscripts', {action: 'add', source: script(['@name Mark', '@match http://127.0.0.1/*', '@exclude */b', '@run-at document-end', '@grant none'], 'document.body.dataset.marked = (Number(document.body.dataset.marked) || 0) + 1')});
  const mark = added.match(/^Installed (u[0-9a-f]{8}) Mark/)?.[1];
  assert.ok(mark, added);
  assert.equal(await b.value('document.body.dataset.marked'), '1', 'applies to the open page at once');

  await b.ok('userscripts', {action: 'add', source: script(['@name Early', '@match http://127.0.0.1/a', '@run-at document-start', '@noframes'], 'window.early = typeof window.pageRan; window.earlyRuns = (window.earlyRuns || 0) + 1')});
  await b.ok('userscripts', {action: 'add', source: script(['@name Styled', '@match http://127.0.0.1/*', '@grant GM_addStyle'], "GM_addStyle('#ad{display:none}'); window.isolated = GM_info.script.name")});
  await b.ok('goto', {url: `${site}/a`});
  assert.equal(await b.value('document.body.dataset.marked'), '1', 'runs once per new document');
  assert.equal(await b.value('window.early'), 'undefined', 'document-start runs before page scripts');
  assert.equal(await b.value('window.earlyRuns'), 1, '@noframes keeps it out of the iframe');
  assert.equal(await b.value('getComputedStyle(document.getElementById("ad")).display'), 'none', 'GM_addStyle in the isolated world');
  assert.equal(await b.value('typeof window.isolated'), 'undefined', 'granted scripts do not share page globals');

  await b.ok('goto', {url: `${site}/b`});
  assert.equal(await b.value('document.body.dataset.marked ?? null'), null, '@exclude');

  assert.match(await b.ok('userscripts', {action: 'list'}), new RegExp(`${mark} Mark \\(document-end, page world\\)`));
  await b.ok('userscripts', {action: 'remove', id: mark});
  assert.equal((await b.call('userscripts', {action: 'remove', id: mark})).failed, true);
  await b.ok('goto', {url: `${site}/a`});
  assert.equal(await b.value('document.body.dataset.marked ?? null'), null, 'removed scripts stop on new pages');
  console.log('userscripts tool: live apply, timing, worlds, exclusions and removal passed');

  await b.ok('userscripts', {action: 'add', source: script(['@name Counter', '@match http://127.0.0.1/c', '@grant GM_setValue', '@grant GM_getValue', '@noframes'],
    "const n = GM_getValue('n', 0) + 1; GM_setValue('n', n); document.documentElement.dataset.n = n; GM.getValue('n').then(v => { document.documentElement.dataset.later = v; });")});
  await b.ok('goto', {url: `${site}/c`});
  assert.equal(await b.until('document.documentElement.dataset.n ?? null'), '1');
  await b.ok('goto', {url: `${site}/c`});
  assert.equal(await b.until('document.documentElement.dataset.n ?? null'), '2', 'GM_setValue survives navigation');
  assert.equal(await b.until('document.documentElement.dataset.later ?? null'), '2', 'GM.getValue');
  await b.ok('tabs', {action: 'open'});
  await b.ok('goto', {url: `${site}/c`});
  assert.equal(await b.until('document.documentElement.dataset.n ?? null'), '3', 'values are shared by the tabs of a browser');
  await b.ok('userscripts', {action: 'add', source: script(['@name Empty key', '@match http://127.0.0.1/c', '@grant GM_setValue', '@grant GM_getValue', '@noframes'],
    "document.documentElement.dataset.emptyKey = GM_getValue('', 'missing'); GM_setValue('', 7);")});
  assert.equal(await b.until('document.documentElement.dataset.emptyKey ?? null'), 'missing');
  await b.ok('tabs', {action: 'open'});
  await b.ok('goto', {url: `${site}/c`});
  assert.equal(await b.until('document.documentElement.dataset.emptyKey ?? null'), '7', 'empty storage keys survive a new tab');
  console.log('empty GM value key in a new tab passed');
  await b.ok('userscripts', {action: 'add', source: script(['@name Structured', '@match http://127.0.0.1/c', '@grant GM_setValue', '@grant GM_getValue', '@noframes'],
    `if (!GM_getValue('written', false)) { GM_setValue('number', 7); GM_setValue('nested', {yes: true}); GM_setValue('written', true); } GM.getValue('number').then(n => { document.documentElement.dataset.number = typeof n + ':' + n; }); GM.getValue('nested').then(o => { document.documentElement.dataset.nested = o.yes ? 'yes' : 'no'; });`)});
  await b.ok('goto', {url: `${site}/c`});
  await b.ok('goto', {url: `${site}/c`});
  assert.equal(await b.until('document.documentElement.dataset.number ?? null'), 'number:7', 'numeric values round-trip on later navigation');
  assert.equal(await b.until('document.documentElement.dataset.nested ?? null'), 'yes', 'nested values round-trip on later navigation');

  await b.ok('userscripts', {action: 'add', source: script(['@name Api', '@match http://127.0.0.1/c', '@grant GM_xmlhttpRequest', '@connect 127.0.0.1', '@noframes'],
    `GM_xmlhttpRequest({url: '${apiSite}/', headers: {'X-Test': 'yes'}, responseType: 'json', onload: r => { document.documentElement.dataset.api = r.status + ':' + r.response.got; }, onerror: e => { document.documentElement.dataset.api = 'error:' + e.error; }});`)});
  await b.ok('userscripts', {action: 'add', source: script(['@name Denied', '@match http://127.0.0.1/c', '@grant GM_xmlhttpRequest', '@connect example.invalid', '@noframes'],
    `GM.xmlHttpRequest({url: '${apiSite}/'}).then(() => { document.documentElement.dataset.denied = 'loaded'; }, e => { document.documentElement.dataset.denied = e.error; });`)});
  await b.ok('goto', {url: `${site}/c`});
  assert.equal(await b.until('document.documentElement.dataset.api ?? null'), '200:yes', 'GM_xmlhttpRequest reaches another origin without CORS');
  assert.match(await b.until('document.documentElement.dataset.denied ?? null'), /@connect 127\.0\.0\.1/, 'hosts outside @connect are refused');
  await b.ok('userscripts', {action: 'add', source: script(['@name Redirect', '@match http://127.0.0.1/c', '@grant GM_xmlhttpRequest', '@connect 127.0.0.1', '@noframes'],
    `GM_xmlhttpRequest({url: '${redirectSite}/', onerror: e => { document.documentElement.dataset.redirect = 'error:' + e.error; }, onload: r => { document.documentElement.dataset.redirect = 'loaded:' + r.status; }});`)});
  await b.ok('goto', {url: `${site}/c`});
  assert.equal(await b.until('document.documentElement.dataset.redirect ?? null'), 'loaded:302', 'manual redirect returns the safe unfollowed response');
  assert.ok(allowedRedirectHits >= 1, 'allowed redirect origin was contacted');
  assert.equal(deniedRedirectHits, 0, 'denied redirect destination was never contacted');
  await b.ok('userscripts', {action: 'add', source: script(['@name RequestOne', '@match http://127.0.0.1/c', '@grant GM_xmlhttpRequest', '@connect 127.0.0.1', '@noframes'],
    `GM_xmlhttpRequest({url: '${apiSite}/one', onload: r => { document.documentElement.dataset.one = r.responseText; }});`)});
  await b.ok('userscripts', {action: 'add', source: script(['@name RequestTwo', '@match http://127.0.0.1/c', '@grant GM_xmlhttpRequest', '@connect 127.0.0.1', '@noframes'],
    `GM_xmlhttpRequest({url: '${apiSite}/two', onload: r => { document.documentElement.dataset.two = r.responseText; }});`)});
  await b.ok('goto', {url: `${site}/c`});
  assert.equal(await b.until('document.documentElement.dataset.one ?? null'), 'first-world', 'same local request id stays in first isolated world');
  assert.equal(await b.until('document.documentElement.dataset.two ?? null'), 'second-world', 'same local request id stays in second isolated world');
  await b.ok('userscripts', {action: 'add', source: script(['@name Late', '@match http://127.0.0.1/*', '@grant GM_xmlhttpRequest', '@connect 127.0.0.1', '@noframes'],
    `const old = location.pathname === '/c'; GM_xmlhttpRequest({url: '${slowSite}/' + (old ? 'old' : 'new'), onload: r => { document.documentElement.dataset.late = r.responseText; }});`)});
  await b.ok('goto', {url: `${site}/c`});
  await b.ok('goto', {url: `${site}/b`});
  await new Promise(r => setTimeout(r, 400));
  assert.equal(await b.value('document.documentElement.dataset.late ?? null'), null, 'old response cannot reach replacement document');
  assert.ok(oldSlowHits >= 1 && newSlowHits >= 1, 'both old and replacement documents requested slow responses');
  assert.equal(await b.until('document.documentElement.dataset.late ?? null'), 'new-only', 'replacement callback receives only its own response');
  assert.equal(await b.value(`fetch('${apiSite}/').then(() => 'read', () => 'blocked')`), 'blocked', 'the page itself still meets CORS');

  const bad = await b.call('userscripts', {action: 'add', source: script(['@name Bad', '@match http://127.0.0.1/c', `@require ${site}/lib.js#sha256=${'0'.repeat(64)}`], 'helper()')});
  assert.equal(bad.failed, true);
  assert.match(bad.text, /SHA-256/);
  await b.ok('userscripts', {action: 'add', source: script(['@name Lib', '@match http://127.0.0.1/c', '@grant GM_getResourceText', '@grant GM_getResourceURL', `@require ${site}/lib.js#sha256=${libHash}`, `@resource notes ${site}/notes.txt`, '@noframes'],
    "document.documentElement.dataset.lib = helper() + '|' + GM_getResourceText('notes') + '|' + GM_getResourceURL('notes').slice(0, 22);")});
  await b.ok('goto', {url: `${site}/c`});
  assert.equal(await b.until('document.documentElement.dataset.lib ?? null'), 'from lib|hello notes|data:text/plain;base64', '@require and @resource');

  await b.ok('userscripts', {action: 'add', source: script(['@name Popup', '@match http://127.0.0.1/c', '@grant none'], "document.documentElement.dataset.pop = String(window.opener !== null);")});
  await b.ok('userscripts', {action: 'add', source: script(['@name PopupRequest', '@match http://127.0.0.1/c', '@grant GM_xmlhttpRequest', '@connect 127.0.0.1'],
    `if (window.opener) GM_xmlhttpRequest({url: '${apiSite}/popup', headers: {'X-Test': 'popup-ok'}, responseType: 'json', onload: r => { document.documentElement.dataset.popupRequest = r.status + ':' + r.response.got; }, onerror: e => { document.documentElement.dataset.popupRequest = 'error:' + e.error; }});`)});
  await b.ok('goto', {url: `${site}/pop`});
  assert.equal(await b.value("window.w = window.open('/c', 'w'); String(!!window.w)"), 'true');
  assert.equal(await b.until('window.w.document.documentElement.dataset.pop ?? null'), 'true', 'a popup with an opener runs userscripts');
  assert.equal(await b.until("window.w.document.documentElement.dataset.n ?? null") !== null, true, 'and its GM_* scripts');
  assert.equal(await b.until("window.w.document.documentElement.dataset.popupRequest ?? null"), '200:popup-ok', 'the first popup GM_xmlhttpRequest reply stays with the popup');
  console.log('userscripts tool: GM values, GM_xmlhttpRequest, @connect, @require, @resource and popups passed');
} finally {
  b.child.kill();
}

const bounded = browser();
try {
  await bounded.start;
  await bounded.ok('goto', {url: `${site}/c`});
  await bounded.ok('userscripts', {action: 'add', source: script(['@name Limited', '@match http://127.0.0.1/c', '@grant GM.log', '@connect *'],
    "document.documentElement.dataset.limited = [typeof GM.log, typeof GM.setValue, typeof GM_xmlhttpRequest, typeof GM.xmlHttpRequest, typeof globalThis.__bloodUserscripts].join('/');")});
  assert.equal(await bounded.until('document.documentElement.dataset.limited ?? null'), 'function/undefined/undefined/undefined/undefined');
  const mixed = await bounded.call('userscripts', {action: 'add', source: script(['@match http://127.0.0.1/c', '@grant none', '@grant GM_setValue'], 'void 0;')});
  assert.equal(mixed.failed, true);
  await bounded.ok('userscripts', {action: 'add', source: script(['@name Value cap', '@match http://127.0.0.1/c', '@grant GM.getValue', '@grant GM.setValue'],
    "GM_setValue('', 4); try { GM_setValue('', 'x'.repeat(1048576)); } catch (e) { document.documentElement.dataset.cap = e.name + '/' + GM_getValue(''); }")});
  assert.equal(await bounded.until('document.documentElement.dataset.cap ?? null'), 'RangeError/4');
  console.log('per-operation grants, mixed none rejection and storage quota passed');
  for (const path of ['large', 'chunked', 'compressed']) {
    await bounded.ok('userscripts', {action: 'add', source: script(['@name Bounded ' + path, '@match http://127.0.0.1/c', '@grant GM_xmlhttpRequest', '@connect 127.0.0.1'],
      `GM_xmlhttpRequest({url: '${apiSite}/${path}', timeout: 4000, onerror: e => { document.documentElement.dataset.${path} = e.error; }, ontimeout: () => { document.documentElement.dataset.${path} = 'timeout'; }});`)});
    assert.equal(await bounded.until('document.documentElement.dataset.' + path + ' ?? null'), 'Response larger than 8 MiB', path);
  }
  console.log('declared, chunked and compressed GM response limits passed');
} finally { bounded.child.kill(); }

const dir = mkdtempSync(join(tmpdir(), 'userscripts-'));
const file = join(dir, 'title.user.js');
writeFileSync(file, script(['@name Title', '@match http://127.0.0.1/*'], "document.title += ' (userscript)'"));
const limited = browser(Array.from({length: 31}, () => ['--userscript', file]).flat());
try {
  await limited.start;
  const source = script(['@name Last', '@match http://127.0.0.1/*', '@grant GM_log'], 'void 0;');
  const installed = await limited.ok('userscripts', {action: 'add', source});
  const id = installed.match(/^Installed (u[0-9a-f]{8}) /)?.[1];
  assert.ok(id, installed);
  const extra = await limited.call('userscripts', {action: 'add', source});
  assert.equal(extra.failed, true);
  assert.match(extra.text, /At most 32 userscripts/);
  await limited.ok('userscripts', {action: 'remove', id});
  await limited.ok('userscripts', {action: 'add', source});
  console.log('combined startup and dynamic script limit passed');
} finally { limited.child.kill(); }

const libFile = join(dir, 'lib.user.js');
writeFileSync(libFile, script(['@name FileLib', '@match http://127.0.0.1/*', '@grant GM_xmlhttpRequest', '@connect *', `@require ${site}/lib.js`, '@noframes'],
  `document.documentElement.dataset.lib = helper(); GM_xmlhttpRequest({url: '${apiSite}/', onload: r => { document.documentElement.dataset.api = String(r.status); }, onerror: e => { document.documentElement.dataset.api = e.error; }});`));
const f = browser(['--userscript', file, '--userscript', libFile]);
try {
  await f.start;
  await f.ok('goto', {url: `${site}/b`});
  assert.equal(await f.value('document.title'), 'B (userscript)');
  assert.equal(await f.until('document.documentElement.dataset.lib ?? null'), 'from lib', '@require in a --userscript file');
  assert.equal(await f.until('document.documentElement.dataset.api ?? null'), '200');
  assert.match(await f.ok('userscripts', {action: 'list'}), /f1 Title .*\[--userscript\]/);
  assert.equal((await f.call('userscripts', {action: 'remove', id: 'f1'})).failed, true);
  console.log('--userscript passed');
} finally {
  f.child.kill();
}

const g = browser(['--allow-origin', site, '--userscript', libFile]);
try {
  await g.start;
  await g.ok('goto', {url: `${site}/b`});
  assert.equal(await g.until('document.documentElement.dataset.lib ?? null'), 'from lib');
  const why = await g.until('document.documentElement.dataset.api ?? null');
  assert.notEqual(why, '200', 'GM_xmlhttpRequest stays inside --allow-origin');
  console.log('--allow-origin limits GM_xmlhttpRequest passed');
} finally {
  g.child.kill();
}

const storage = join(dir, 'store.user.js');
writeFileSync(storage, script(['@name Job', '@match http://127.0.0.1/*', '@grant GM_setValue', '@grant GM_getValue', '@grant GM_deleteValue', '@run-at document-end'],
  "if (location.pathname === '/follow') { GM_setValue('', 7); GM_setValue('x', {n: 12}); GM_setValue('gone', 1); GM_deleteValue('gone'); } else { document.documentElement.dataset.job = [GM_getValue('', 0), GM_getValue('x', {}).n, GM_getValue('gone', 'gone')].join('/'); }"));
const follow = await promisify(execFile)(bin, ['html', site + '/follow', '--userscript', storage, '--actions', JSON.stringify([{click: '#next'}, {wait_for: '[data-job]'}])]);
assert.ok(follow.stdout.includes('data-job="7/12/gone"'), follow.stdout);
const fresh = await promisify(execFile)(bin, ['html', site + '/c', '--userscript', storage]);
assert.ok(fresh.stdout.includes('data-job="0//gone"'), fresh.stdout);
console.log('one-shot values survive navigation and are cleared for the next job');
const {stdout: html} = await promisify(execFile)(bin, ['html', `${site}/c`, '--userscript', file, '--userscript', libFile], {encoding: 'utf8'});
assert.match(html, /<title>C \(userscript\)<\/title>/, 'one-shot commands run userscripts');
assert.match(html, /data-lib="from lib"/, '@require in a one-shot command');
assert.match(html, /data-api="GM_xmlhttpRequest needs/, 'one-shot commands say GM_xmlhttpRequest is unavailable');
console.log('one-shot --userscript passed');

const port = await new Promise(ok => { const s = createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
const cdp = spawn(bin, ['serve', '--cdp', '--port', String(port), '--userscript', file], {stdio: ['ignore', 'ignore', 'pipe']});
try {
  await new Promise((ok, no) => { let text = ''; cdp.stderr.on('data', d => { text += d; if (/listening on/.test(text)) ok(); }); cdp.on('close', c => no(new Error(`exit ${c}: ${text}`))); });
  const {webSocketDebuggerUrl} = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
  const ws = new WebSocket(webSocketDebuggerUrl);
  await new Promise(ok => ws.addEventListener('open', ok));
  let id = 0;
  const waiting = new Map();
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); const n = m.id; if (!Number.isSafeInteger(n)) return; const resolve = waiting.get(n); if (typeof resolve !== 'function') return; waiting.delete(n); resolve(m); });
  const send = (method, params = {}, sessionId) => new Promise(ok => { const n = ++id; waiting.set(n, ok); ws.send(JSON.stringify({id: n, method, params, sessionId})); });
  const {result: {targetId}} = await send('Target.createTarget', {url: `${site}/b`});
  const {result: {sessionId}} = await send('Target.attachToTarget', {targetId, flatten: true});
  let title = '';
  for (let i = 0; i < 50 && title !== 'B (userscript)'; i++) {
    title = (await send('Runtime.evaluate', {expression: 'document.title', returnByValue: true}, sessionId)).result?.result?.value;
    await new Promise(r => setTimeout(r, 100));
  }
  assert.equal(title, 'B (userscript)', 'serve --cdp runs --userscript files');
  ws.close();
  console.log('serve --cdp --userscript passed');
} finally {
  cdp.kill();
}

const svcPort = await new Promise(ok => { const s = createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
const svc = spawn(bin, ['serve', '--port', String(svcPort)], {stdio: ['ignore', 'ignore', 'pipe']});
try {
  await new Promise((ok, no) => { let text = ''; svc.stderr.on('data', d => { text += d; if (/listening/.test(text)) ok(); }); svc.on('close', c => no(new Error(`exit ${c}: ${text}`))); });
  const r = await fetch(`http://127.0.0.1:${svcPort}/v1/html`, {method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({url: `${site}/c`, userscripts: [script(['@match http://127.0.0.1/*'], "document.title = 'api'")]})});
  assert.match(await r.text(), /<title>api<\/title>/, 'the HTTP API takes userscripts');
  console.log('HTTP API userscripts passed');
} finally {
  svc.kill();
  server.close();
  api.close();
  redirect.close();
  denied.close();
  slow.close();
}
