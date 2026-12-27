// The branches tool over stdio against a loopback fixture. No dependencies.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {resolve} from 'node:path';
import {createInterface} from 'node:readline';

const bin = resolve(process.argv[2]);
const hits = {};
let cart = 0;
let attachmentPosts = 0;
let apiHits = 0;
const shop = `<!doctype html><title>Shop</title>
<button id=add>Add</button><p id=out>0</p>
<script>
localStorage.seen = (Number(localStorage.seen) || 0) + 1;
document.getElementById('add').onclick = () => fetch('/cart?_=' + Math.random(), {method: 'POST', body: 'item=1'})
  .then(r => r.json()).then(j => { document.getElementById('out').textContent = j.count; });
</script>`;
const server = createServer((req, res) => {
  const key = `${req.method} ${req.url.split('?')[0]}`;
  hits[key] = (hits[key] ?? 0) + 1;
  if (key === 'GET /state') {
    res.writeHead(200, {'Content-Type': 'text/html', 'Set-Cookie': 'state=s1; Path=/'});
    res.end(`<!doctype html><title>State</title><script>localStorage.state = (Number(localStorage.state) || 0) + 1;</script>`);
  } else if (key === 'GET /shop') {
    res.writeHead(200, {'Content-Type': 'text/html', 'Set-Cookie': 'session=s1; Path=/'});
    res.end(shop);
  } else if (key === 'POST /gm') {
    res.writeHead(200, {'Content-Type': 'text/plain'});
    res.write('saved-');
    res.end(String(hits[key]));
  } else if (key === 'POST /cart') {
    cart += 1;
    res.writeHead(200, {'Content-Type': 'application/json'});
    res.end(JSON.stringify({count: cart}));
  } else if (key === 'GET /login') {
    res.writeHead(200, {'Content-Type': 'text/html'});
    res.end(`<!doctype html><title>Login</title><button id=login>Login</button><script>login.onclick=()=>fetch('/session',{method:'POST'}).then(()=>{document.body.dataset.logged=document.cookie})</script>`);
  } else if (key === 'POST /session') {
    res.writeHead(200, {'Content-Type': 'text/plain', 'Set-Cookie': 'login=ok; Path=/'});
    res.end('logged');
  } else if (key === 'GET /attachment') {
    res.writeHead(200, {'Content-Type': 'text/html'});
    res.end(`<!doctype html><title>Attachment</title><form method=post action=/attachment><button id=send name=once value=1>Send</button></form>`);
  } else if (key === 'POST /attachment') {
    attachmentPosts += 1;
    res.writeHead(200, {'Content-Type': 'application/octet-stream', 'Content-Disposition': 'attachment; filename=proof.bin'});
    res.write('chunk-one-');
    res.end(`chunk-two-${attachmentPosts}`);
  } else {
    res.writeHead(404);
    res.end('missing');
  }
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const site = `http://127.0.0.1:${server.address().port}`;
const api = createServer((req, res) => {
  apiHits++;
  res.writeHead(200, {'Content-Type': 'text/plain', 'Access-Control-Allow-Origin': site,
    'Access-Control-Allow-Credentials': 'true', 'Access-Control-Expose-Headers': 'x-visible',
    'X-Visible': 'yes', 'X-Secret': 'hidden', 'Set-Cookie': 'api=hidden; Path=/'});
  res.end('cors-body');
});
await new Promise(ok => api.listen(0, '127.0.0.1', ok));
const apiSite = `http://127.0.0.1:${api.address().port}`;

const child = spawn(bin, ['mcp', '--allow-private-networks'], {stdio: ['pipe', 'pipe', 'inherit']});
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
  return {failed: result.isError, text: result.content[0].text.replace(/^(Untrusted page data|Tool error) \([^)]*\): /, '')};
};
const ok = async (name, args) => {
  const r = await call(name, args);
  assert.equal(r.failed, false, `${name}: ${r.text}`);
  return r.text;
};
const value = async expression => JSON.parse(await ok('evaluate', {expression}));
const until = async (expression, want) => {
  for (let i = 0; i < 50; i++) {
    if (await value(expression) === want) return want;
    await new Promise(r => setTimeout(r, 100));
  }
  return value(expression);
};
const switchTo = id => ok('tabs', {action: 'switch', tab: id});

try {
  await rpc('initialize', {protocolVersion: '2025-11-25', capabilities: {}, clientInfo: {name: 'branches-test', version: '1'}});
  const {result} = await rpc('tools/list', {});
  const tool = result.tools.find(t => t.name === 'branches');
  assert.deepEqual(tool.inputSchema.properties.action.enum, ['list', 'fork', 'keep']);
  assert.equal((await call('branches', {action: 'fork', count: 9})).failed, true);
  assert.match((await call('branches', {action: 'fork'})).text, /goto or search/);
  assert.match((await call('branches', {action: 'keep'})).text, /No branches/);

  await ok('goto', {url: `${site}/shop`});
  await ok('click', {selector: '#add'});
  assert.equal(await until('document.getElementById("out").textContent', '1'), '1');
  const tabsText = await ok("tabs", {});
  const origin = tabsText.match(/^\* ([0-9A-F]{32})/m)[1];
  const before = {...hits};
  assert.deepEqual(before, {'GET /shop': 1, 'POST /cart': 1});

  const forked = await ok('branches', {action: 'fork', count: 2});
  const ids = [...forked.matchAll(/^- ([0-9A-F]{32})$/gm)].map(m => m[1]);
  assert.equal(ids.length, 2, forked);

  // A call to a branch waits for its replay.
  await switchTo(ids[0]);
  assert.equal(await value('document.getElementById("out").textContent'), '1', 'the replayed click got the recorded answer');
  assert.equal(await value('document.cookie'), 'session=s1', 'Set-Cookie from the tape');
  assert.equal(await value('localStorage.seen'), '1', 'storage starts from the goto, not after it');
  await switchTo(ids[1]);
  assert.equal(await value('document.getElementById("out").textContent'), '1');
  assert.deepEqual(hits, before, 'replays sent nothing to the server');
  const listed = await ok('branches', {});
  assert.equal(listed.match(/\[branch: Ready: replayed \d+ steps, 0 requests/g)?.length, 2, listed);
  console.log('branches: fork replays from the tape without touching the server passed');

  // Branches diverge from here: live requests, separate cookies.
  await switchTo(ids[0]);
  await switchTo(ids[0]);
  await ok('click', {selector: '#add'});
  assert.equal(await until('document.getElementById("out").textContent', '2'), '2', 'a new action goes to the network');
  await value('document.cookie = "only=b1"');
  await switchTo(ids[1]);
  assert.equal(await value('document.getElementById("out").textContent'), '1', 'siblings are untouched');
  assert.equal(await value('document.cookie'), 'session=s1', 'cookies are per branch');
  await switchTo(origin);
  assert.equal(await value('document.getElementById("out").textContent'), '1');
  assert.equal(await value('document.cookie'), 'session=s1');

  // A branch can fork again: its journal is the replayed steps plus its own.
  await switchTo(ids[0]);
  const again = await ok('branches', {action: 'fork', count: 1});
  const grandchild = again.match(/^- ([0-9A-F]{32})$/m)[1];
  await switchTo(grandchild);
  assert.equal(await value('document.getElementById("out").textContent'), '2', 'nested fork replays the branch');
  assert.equal(hits['POST /cart'], 2, 'nested replay is also served from the tape');
  assert.equal((await call('branches', {action: 'fork', count: 8})).failed, true, 'at most 8 branches');
  console.log('branches: divergence, isolation and nested forks passed');

  await switchTo(ids[0]);
  assert.match(await ok('branches', {action: 'keep'}), /Closed 3 other branches/);
  const left = await ok('tabs', {});
  assert.equal(left.trim().split('\n').length, 1, left);
  assert.ok(left.includes(ids[0]));
  assert.equal(await value('document.getElementById("out").textContent'), '2');
  assert.equal(await value('document.cookie').then(c => c.split('; ').sort().join('; ')), 'only=b1; session=s1', 'the kept branch is the browser now');
  await ok('goto', {url: `${site}/shop`});
  assert.equal(await value('localStorage.seen'), '2');
  console.log('branches: keep passed');


  // Checkpoint userscript values are restored before replay, so load-time increments do not double.
  const counterScript = `// ==UserScript==
// @name Fork counter
// @match ${site}/state
// @grant GM_setValue
// @grant GM_getValue
// @grant GM_xmlhttpRequest
// @connect 127.0.0.1
// ==/UserScript==
const n = (GM_getValue('count', 0) || 0) + 1;
GM_setValue('count', n);
document.documentElement.dataset.count = n;
GM_xmlhttpRequest({method: 'POST', url: '${site}/gm', data: 'update',
  onload: r => { document.documentElement.dataset.saved = r.responseText; }});
`;
  const installed = await ok('userscripts', {action: 'add', source: counterScript});
  const scriptId = installed.match(/Installed (u[0-9a-f]+)/)[1];
  const stale = await call('branches', {action: 'fork', count: 1});
  assert.equal(stale.failed, true, 'adding a script invalidates the previous checkpoint');
  assert.match(stale.text, /goto or search/);
  await ok('goto', {url: `${site}/state`});
  assert.equal(await value('document.title'), 'State');
  const saved = 'document.documentElement.dataset.saved ?? null';
  assert.equal(await until(saved, 'saved-1'), 'saved-1');
  assert.equal(hits['POST /gm'], 1);
  const scriptFork = await ok('branches', {action: 'fork', count: 1});
  const scriptForkId = scriptFork.match(/^- ([0-9A-F]{32})$/m)[1];
  await switchTo(scriptForkId);
  assert.equal(await value('document.documentElement.dataset.count'), '1', 'fork restored userscript values from the checkpoint before replay');
  assert.equal(await until(saved, 'saved-1'), 'saved-1', 'replay returns all GM response bytes');
  assert.equal(hits['POST /gm'], 1, 'a fork must not repeat a GM POST');
  await ok('userscripts', {action: 'remove', id: scriptId});
  const removed = await call('branches', {action: 'fork', count: 1});
  assert.equal(removed.failed, true, 'removing a script invalidates its checkpoint');
  assert.match(removed.text, /goto or search/);
  console.log('branches: script changes invalidate checkpoints and GM POST replays once passed');

  // Tape keeps internal Set-Cookie for the fork jar while answer_with applies
  // the normal CORS/header filter before replayed page code can observe it.
  await ok('goto', {url: `${site}/login`});
  await ok('click', {selector: '#login'});
  const logged = "(document.body.dataset.logged ?? '').split('; ').includes('login=ok')";
  assert.equal(await until(logged, true), true, 'the login POST finished');
  assert.equal(hits['POST /session'], 1);
  const loginFork = await ok('branches', {action: 'fork', count: 1});
  const loginForkId = loginFork.match(/^- ([0-9A-F]{32})$/m)[1];
  await switchTo(loginForkId);
  assert.equal(await until("document.cookie.split('; ').includes('login=ok')", true), true, 'replay applies recorded login cookie');
  assert.equal(hits['POST /session'], 1, 'login POST is not repeated');
  await ok('branches', {action: 'keep'});

  await ok('goto', {url: `${site}/login`});
  await ok('evaluate', {expression: `fetch(${JSON.stringify(apiSite + '/cors')}, {credentials:'include'}).then(async r => { document.body.dataset.cors = r.status + ':' + r.headers.get('x-visible') + ':' + r.headers.get('x-secret') + ':' + r.headers.get('set-cookie') + ':' + await r.text() })`});
  assert.equal(await until('document.body.dataset.cors ?? null', '200:yes:null:null:cors-body'), '200:yes:null:null:cors-body');
  assert.equal(apiHits, 1);
  const corsFork = await ok('branches', {action: 'fork', count: 1});
  const corsForkId = corsFork.match(/^- ([0-9A-F]{32})$/m)[1];
  await switchTo(corsForkId);
  assert.equal(await until('document.body.dataset.cors ?? null', '200:yes:null:null:cors-body'), '200:yes:null:null:cors-body', 'CORS replay filters protected headers');
  assert.equal(apiHits, 1, 'CORS replay must use tape');
  await ok('branches', {action: 'keep'});
  console.log('branches: login cookies and CORS-filtered replay passed');

  // An attachment response is consumed by download handling, but every streamed
  // chunk must still be retained for replay so a form POST is sent exactly once.
  await ok('goto', {url: `${site}/attachment`});
  await ok('click', {selector: '#send'});
  assert.equal(await value('document.title'), 'Attachment');
  assert.equal(attachmentPosts, 1);
  const attachmentFork = await ok('branches', {action: 'fork', count: 1});
  const attachmentForkId = attachmentFork.match(/^- ([0-9A-F]{32})$/m)[1];
  await switchTo(attachmentForkId);
  assert.equal(await value('document.title'), 'Attachment');
  assert.equal(attachmentPosts, 1, 'attachment POST must not be submitted during fork replay');
  await ok('branches', {action: 'keep'});
  console.log('branches: streamed attachment POST replays once passed');

  // A cookie clear cannot be silently omitted by a fork replay.
  await ok('goto', {url: `${site}/shop`});
  await ok('cookies', {action: 'clear'});
  const clearedFork = await call('branches', {action: 'fork', count: 1});
  assert.equal(clearedFork.failed, true, 'cookies clear invalidates the prior fork checkpoint');
  assert.match(clearedFork.text, /goto or search/, clearedFork.text);

  // A failed action which may mutate state invalidates replay rather than losing it.
  await ok('goto', {url: `${site}/shop`});
  const failedMutation = await call('evaluate', {expression: 'document.body.dataset.failed = "yes"; throw new Error("expected")'});
  assert.equal(failedMutation.failed, true);
  const brokenFork = await call('branches', {action: 'fork', count: 1});
  assert.equal(brokenFork.failed, true, 'failed mutation makes the journal non-replayable');
  assert.match(brokenFork.text, /failed evaluate may have changed page state/, brokenFork.text);

  // Closing final branch tabs releases their contexts, so all eight slots can be reused.
  await ok('goto', {url: `${site}/shop`});
  const slots = await ok('branches', {action: 'fork', count: 7});
  const slotIds = [...slots.matchAll(/^- ([0-9A-F]{32})$/gm)].map(m => m[1]);
  assert.equal(slotIds.length, 7, slots);
  for (const id of slotIds) await ok('tabs', {action: 'close', tab: id});
  const reused = await ok('branches', {action: 'fork', count: 7});
  assert.equal([...reused.matchAll(/^- ([0-9A-F]{32})$/gm)].length, 7, reused);
  console.log('branches: clear, failed mutation, and closed-slot reuse passed');
} finally {
  child.kill();
  server.close();
  api.close();
}
