// IndexedDB in a profile: written, then read by a new process after a normal end, SIGTERM and SIGKILL.
//   node tests/cdp/idb-profile.mjs BIN [--filter TEXT] [-- FLAGS FOR THE BROWSER]
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const own = process.argv.slice(2), dash = own.indexOf('--');
const flags = dash < 0 ? [] : own.splice(dash).slice(1);
const bin = path.resolve(own[0]), at = own.indexOf('--filter'), filter = at < 0 ? '' : own[at + 1];
const posix = process.platform !== 'win32';

const site = http.createServer((q, r) => {
  if (q.url === '/worker.js') { r.setHeader('content-type', 'text/javascript'); return r.end(`${LIB};onmessage=async e=>postMessage(await eval(e.data))`); }
  r.setHeader('content-type', 'text/html');
  r.end(q.url === '/frame' ? '<iframe src="/"></iframe>' : '<title>t</title>');
});
await new Promise(ok => site.listen(0, '127.0.0.1', ok));
const port = site.address().port, A = `http://127.0.0.1:${port}`, B = `http://localhost:${port}`;

// In every page: requests and transactions as promises.
const LIB = `
var popup = globalThis.open;
var ask = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
var open = (name, version, up) => { const r = indexedDB.open(name, version); r.onupgradeneeded = e => up?.(r.result, r.transaction, e.oldVersion); return ask(r); };
var tx = (db, names, work, mode = 'readwrite') => new Promise((ok, no) => { const t = db.transaction(names, mode); const out = work(...[].concat(names).map(n => t.objectStore(n)));
  t.oncomplete = () => ok(out?.result); t.onabort = () => no(t.error); });
var one = (db, store, key) => tx(db, store, s => s.get(key), 'readonly');
var all = (db, store) => tx(db, store, s => s.getAll(), 'readonly');`;

async function start(dir, extra = []) {
  const child = spawn(bin, ['serve', '--cdp', '--shared', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-startup-window', ...flags, ...extra], { stdio: ['ignore', 'ignore', 'pipe'] });
  const gone = new Promise(ok => child.once('exit', (code, signal) => ok(signal || code)));
  let log = '';
  const url = await new Promise((ok, no) => {
    child.stderr.on('data', d => { log += d; const m = log.match(/DevTools listening on (ws:\/\/\S+)/); if (m) ok(m[1]); });
    gone.then(how => no(Error(`the browser ended with ${how}: ${log}`)));
  });
  const ws = new WebSocket(url), waits = new Map(), heard = [];
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  ws.onclose = () => { for (const w of waits.values()) w.no(Error('closed')); };
  ws.onmessage = m => {
    const d = JSON.parse(m.data), w = waits.get(d.id);
    if (!w) return heard.push(d);
    waits.delete(d.id);
    d.error ? w.no(Error(d.error.message)) : w.ok(d.result);
  };
  let n = 0;
  const call = (method, params = {}, sessionId) => new Promise((ok, no) => { waits.set(++n, { ok, no }); ws.send(JSON.stringify({ id: n, method, params, sessionId })); });
  const page = async (url, browserContextId) => {
    const { targetId } = await call('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true });
    const send = (method, params) => call(method, params, sessionId);
    await send('Page.enable');
    await send('Page.addScriptToEvaluateOnNewDocument', { source: LIB });
    const loaded = heard.length;
    await send('Page.navigate', { url });
    while (!heard.slice(loaded).some(e => e.sessionId === sessionId && e.method === 'Page.loadEventFired')) await delay(5);
    return { send, targetId, async run(work, ...args) {
      const r = await send('Runtime.evaluate', { expression: typeof work === 'string' ? work : `(${work})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.exception?.value || r.exceptionDetails.text);
      return r.result.value;
    } };
  };
  const end = async how => {
    if (how === 'close') call('Browser.close').catch(() => {}); else child.kill(how);
    const r = await Promise.race([gone, delay(10000, 'nothing', { ref: false })]);
    if (r === 'nothing') child.kill('SIGKILL');
    assert.notEqual(r, 'nothing', `the browser didn't end by ${how}`);
  };
  return { call, page, end, heard, log: () => log, child };
}

const files = dir => fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true }).map(f => path.join(dir, f)).filter(f => fs.lstatSync(f).isFile()) : [];
const stored = dir => files(path.join(dir, 'blood-idb'));
const cases = [];
const test = (name, fn) => cases.push({ name, fn });
/** Write in one process, end it in `how`, and look in the next. */
async function twice(dir, how, write, read, url = A) {
  let b = await start(dir);
  try { await (await b.page(url)).run(write); await b.end(how); } finally { b.child.kill('SIGKILL'); }
  b = await start(dir);
  try { return await (await b.page(url)).run(read); } finally { await b.end('close'); }
}

for (const how of posix ? ['close', 'SIGTERM', 'SIGKILL'] : ['close', 'SIGKILL']) {
  test(`a completed transaction is there after ${how}`, async dir => {
    const write = async () => {
      const db = await open('d', 1, db => db.createObjectStore('s'));
      await tx(db, 's', s => s.put('first', 1));
      await tx(db, 's', s => { s.put({ b: new Uint8Array([1, 2]) }, 2); s.delete(1); });
    };
    assert.deepEqual(await twice(dir, how, write, async () => { const db = await open('d'); return [db.version, await all(db, 's').then(l => l.map(v => [...v.b]))]; }), [1, [[1, 2]]]);
    if (posix) for (const f of stored(dir)) assert.equal(fs.statSync(f).mode & 0o777, 0o600);
  });
}

test('every kind of value', async dir => {
  const make = `async () => {
    const o = { text: 'ä\\0\\ud800x', n: [-0, NaN, Infinity, 1e-300], none: undefined, nil: null, yes: true, date: new Date(5), bad: new Date(NaN), big: [-(2n ** 200n), 0n], re: /a\\/b/gi,
      map: new Map([[{ k: 1 }, new Set(['x', 2])]]), boxed: [new Number(1), new String('s'), new Boolean(false), Object(3n)], sparse: Object.assign([1, , 3], { extra: 1 }),
      error: new RangeError('bad', { cause: 'why' }), file: new File(['def'], 'n.txt', { type: 'text/x', lastModified: 7 }), blob: new Blob(['abc'], { type: 'a/b' }),
      dom: new DOMException('m', 'AbortError'), rect: new DOMRect(1, 2, 3, 4), pixels: new ImageData(new Uint8ClampedArray([1, 2, 3, 4]), 1, 1), ['\\udc00']: 1 };
    o.self = o; o.map.set('o', o);
    const b = new ArrayBuffer(16); o.views = [new Float64Array(b, 8), new DataView(b, 1, 3), new BigInt64Array(b), b]; o.views[0][0] = 1.5;
    const g = (a, e, u) => crypto.subtle.generateKey(a, e, u);
    o.aes = await g({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    o.mac = await g({ name: 'HMAC', hash: 'SHA-256' }, true, ['sign', 'verify']);
    o.ec = await g({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
    o.dh = await g({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
    o.rsa = await g({ name: 'RSA-PSS', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, false, ['sign', 'verify']);
    o.kdf = await crypto.subtle.importKey('raw', new Uint8Array(8), 'HKDF', false, ['deriveBits']);
    const d = new Uint8Array(3), iv = new Uint8Array(12);
    o.made = { aes: await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, o.aes, d), mac: await crypto.subtle.sign('HMAC', o.mac, d), raw: await crypto.subtle.exportKey('raw', o.mac),
      ec: await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, o.ec.privateKey, d), bits: await crypto.subtle.deriveBits({ name: 'ECDH', public: o.dh.publicKey }, o.dh.privateKey, 256),
      kdf: await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: d, info: d }, o.kdf, 128) };
    const db = await open('d', 1, db => db.createObjectStore('s'));
    await tx(db, 's', s => { s.put(o, 'o'); s.put(1, [new Date(1), 'k', new Uint8Array([9]), -1.5]); });
  }`;
  const read = async () => {
    const db = await open('d'), o = await one(db, 's', 'o'), d = new Uint8Array(3), iv = new Uint8Array(12), hex = b => [...new Uint8Array(b)].join();
    const is = (name, v) => { if (!v) throw Error('wrong: ' + name); };
    is('text', o.text === 'ä\0\ud800x' && o['\udc00'] === 1);
    is('numbers', Object.is(o.n[0], -0) && o.n[1] !== o.n[1] && o.n[2] === Infinity && o.n[3] === 1e-300);
    is('simple', 'none' in o && o.none === undefined && o.nil === null && o.yes === true && o.date.getTime() === 5 && isNaN(o.bad));
    is('bigint', o.big[0] === -(2n ** 200n) && o.big[1] === 0n);
    is('regexp', o.re.source === 'a\\/b' && o.re.flags === 'gi');
    const [[k, v]] = o.map; is('map and set', k.k === 1 && v.has('x') && v.has(2) && o.map.get('o') === o && o.self === o);
    is('boxed', o.boxed.map(x => typeof x + typeof x.valueOf()).join() === 'objectnumber,objectstring,objectboolean,objectbigint');
    is('sparse', !(1 in o.sparse) && o.sparse.length === 3 && o.sparse.extra === 1);
    is('error', o.error instanceof RangeError && o.error.message === 'bad' && o.error.cause === 'why' && o.dom instanceof DOMException && o.dom.name === 'AbortError');
    is('file', o.file instanceof File && o.file.name === 'n.txt' && o.file.lastModified === 7 && o.file.type === 'text/x' && await o.file.text() === 'def');
    is('blob', !(o.blob instanceof File) && o.blob.type === 'a/b' && await o.blob.text() === 'abc');
    is('geometry and pixels', o.rect instanceof DOMRect && o.rect.right === 4 && o.pixels.data[3] === 4);
    is('views', o.views.every(x => (x.buffer || x) === o.views[3]) && o.views[0][0] === 1.5 && o.views[1].byteOffset === 1 && o.views[1].byteLength === 3 && o.views[2].length === 2);
    is('aes', hex(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, o.aes, o.made.aes)) === '0,0,0' && o.aes.usages.join() === 'encrypt,decrypt' && o.aes.algorithm.length === 256);
    is('hmac', hex(await crypto.subtle.sign('HMAC', o.mac, d)) === hex(o.made.mac) && hex(await crypto.subtle.exportKey('raw', o.mac)) === hex(o.made.raw));
    is('ecdsa', await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, o.ec.publicKey, o.made.ec, d) && (await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, o.ec.privateKey, d)).byteLength === 64);
    is('ecdh', hex(await crypto.subtle.deriveBits({ name: 'ECDH', public: o.dh.publicKey }, o.dh.privateKey, 256)) === hex(o.made.bits));
    const rsa = { name: 'RSA-PSS', saltLength: 32 }; is('rsa', await crypto.subtle.verify(rsa, o.rsa.publicKey, await crypto.subtle.sign(rsa, o.rsa.privateKey, d), d));
    is('hkdf', hex(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: d, info: d }, o.kdf, 128)) === hex(o.made.kdf));
    is('derivation key', !o.kdf.extractable);
    for (const key of [o.aes, o.ec.privateKey, o.dh.privateKey, o.rsa.privateKey]) is('not extractable', !key.extractable && await crypto.subtle.exportKey(key.type === 'private' ? 'pkcs8' : 'raw', key).then(() => false, e => e.name === 'InvalidAccessError'));
    const keys = await tx(db, 's', s => s.getAllKeys(), 'readonly'); is('key', keys[1][0].getTime() === 1 && keys[1][1] === 'k' && new Uint8Array(keys[1][2])[0] === 9 && keys[1][3] === -1.5);
    return 'all';
  };
  assert.equal(await twice(dir, 'SIGKILL', `(${make})()`, read), 'all');
});

test('schema, generators, upgrades and deletions', async dir => {
  const write = async () => {
    let db = await open('d', 3, db => {
      const a = db.createObjectStore('a', { keyPath: 'x.id', autoIncrement: true }); a.createIndex('u', 'mail', { unique: true }); a.createIndex('tags', ['t', 'n']); a.createIndex('many', 'list', { multiEntry: true });
      db.createObjectStore('pair', { keyPath: ['p', 'q'] }); db.createObjectStore('old').put(1, 1);
    });
    await tx(db, 'a', s => { for (let i = 0; i < 5; i++) s.add({ mail: 'm' + i, t: 1, n: i, list: [i, 'all'] }); });
    await tx(db, 'a', s => { s.delete(5); });
    await tx(db, 'pair', s => { s.put({ p: 1, q: 'a' }); });
    db.close();
    db = await open('d', 7, (db, t) => { db.deleteObjectStore('old'); t.objectStore('a').deleteIndex('tags'); db.createObjectStore('new'); });
    await tx(db, 'new', s => { s.put('kept', 1); s.put('x', 2); }); await tx(db, 'new', s => { s.clear(); s.put('again', 3); });
    await open('gone', 1, db => db.createObjectStore('s').put(1, 1)).then(db => db.close());
    await ask(indexedDB.deleteDatabase('gone'));
    const stop = open('half', 2, (db, t) => { db.createObjectStore('s'); t.abort(); }); await stop.catch(() => {});
  };
  const read = async () => {
    const list = await indexedDB.databases(), db = await open('d'), s = db.transaction('a').objectStore('a');
    const index = [...s.indexNames].map(n => s.index(n)).map(i => [i.name, i.keyPath, i.unique, i.multiEntry]);
    const next = await tx(db, 'a', s => s.add({ mail: 'new', list: [] }));
    const twice = await tx(db, 'a', s => s.add({ mail: 'm1' })).catch(e => e.name);
    const many = await tx(db, 'a', s => s.index('many').count('all'), 'readonly');
    return { list, stores: [...db.objectStoreNames], path: [s.keyPath, s.autoIncrement, db.transaction('pair').objectStore('pair').keyPath], index, next, twice, many, pair: await one(db, 'pair', [1, 'a']), fresh: await all(db, 'new') };
  };
  assert.deepEqual(await twice(dir, 'close', write, read), { list: [{ name: 'd', version: 7 }], stores: ['a', 'new', 'pair'], path: ['x.id', true, ['p', 'q']],
    index: [['many', 'list', false, true], ['u', 'mail', true, false]], next: 6, twice: 'ConstraintError', many: 4, pair: { p: 1, q: 'a' }, fresh: ['again'] });
  assert.equal(stored(dir).length, 1);
});

test('writes of a worker, a frame, a popup and two tabs with open connections', async dir => {
  let b = await start(dir);
  try {
    const setup = "globalThis.db ??= await open('d', 1, db => db.createObjectStore('s'))", put = k => `(async () => { ${setup}; await tx(db, 's', s => s.put('${k}', '${k}')); return (await all(db, 's')).join(); })()`;
    const one = await b.page(`${A}/frame`), two = await b.page(A);
    assert.equal(await one.run(put('a1')), 'a1');
    assert.equal(await two.run(put('b1')), 'a1,b1');
    assert.equal(await one.run(put('a2')), 'a1,a2,b1');
    assert.equal(await one.run(`frames[0].eval(${JSON.stringify(put('frame'))})`), 'a1,a2,b1,frame');
    assert.equal(await one.run(`new Promise(ok => { globalThis.w = new Worker('/worker.js'); w.onmessage = e => ok(e.data); w.postMessage(${JSON.stringify(put('worker'))}); })`), 'a1,a2,b1,frame,worker');
    assert.equal(await one.run(`(async () => { const p = popup('/'); while (p.document?.title !== 't') await new Promise(ok => setTimeout(ok, 5)); return p.eval(${JSON.stringify(`${LIB};${put('popup')}`)}); })()`), 'a1,a2,b1,frame,popup,worker');
    // At the same time, different keys: nobody's rows are lost.
    const many = k => `(async () => { for (let i = 0; i < 60; i++) await tx(db, 's', s => s.put(1, '${k}' + i)); })()`;
    await Promise.all([one.run(many('x')), two.run(many('y')), one.run(`frames[0].eval(${JSON.stringify(many('z'))})`)]);
    await b.end('SIGKILL');
    b = await start(dir);
    const keys = await (await b.page(A)).run(async () => tx(await open('d'), 's', s => s.getAllKeys(), 'readonly'));
    assert.equal(keys.length, 186);
  } finally { await b.end('close').catch(() => {}); }
});

test('the same keys from two tabs at once end the same everywhere', async dir => {
  const b = await start(dir);
  try {
    const tabs = [await b.page(A), await b.page(A), await b.page(A)];
    for (const t of tabs) await t.run(async () => { globalThis.db = await open('d', 1, db => db.createObjectStore('s')); });
    await Promise.all(tabs.map((t, who) => t.run(async who => { for (let i = 0; i < 150; i++) await tx(db, 's', s => { if (i % 7 === who) s.delete(i % 5); else s.put(who + ':' + i, i % 5); if (i % 50 === 49) s.clear(); }); }, who)));
    await delay(200);
    const seen = [];
    for (const t of [...tabs, await b.page(A)]) seen.push(await t.run(async () => { globalThis.db ??= await open('d'); return JSON.stringify([await tx(db, 's', s => s.getAllKeys(), 'readonly'), await all(db, 's')]); }));
    assert.deepEqual(new Set(seen).size, 1, seen.join('\n'));
  } finally { await b.end('close'); }
});

test('SIGKILL in the middle of writing leaves whole transactions and all that were reported', async dir => {
  for (let round = 0; round < 3; round++) {
    let b = await start(dir), last = 0;
    const p = await b.page(A);
    await p.send('Runtime.enable'); await p.send('Runtime.addBinding', { name: 'done' });
    const from = await p.run(async () => { globalThis.db = await open('d', 1, db => { db.createObjectStore('a'); db.createObjectStore('b'); }); return await tx(db, 'a', s => s.count(), 'readonly'); });
    await p.run(from => { (async () => { for (let i = from; ; i++) { await tx(db, ['a', 'b'], (a, b) => { a.put('x'.repeat(i % 9000), i); b.put(i, i); }); done(String(i)); } })(); }, from);
    await delay(400);
    for (const e of b.heard) if (e.method === 'Runtime.bindingCalled') last = Number(e.params.payload);
    b.child.kill('SIGKILL'); await b.end('SIGKILL');
    b = await start(dir);
    const [a, c, ok] = await (await b.page(A)).run(async () => { const db = await open('d'), a = await all(db, 'a'), b = await all(db, 'b'); return [a.length, b.length, a.every((v, i) => v.length === i % 9000) && b.every((v, i) => v === i)]; });
    assert.ok(ok && a === c, `whole transactions: ${a} ${c}`);
    assert.ok(last > from && a > last, `${a} transactions kept, ${last + 1} reported`);
    await b.end('close');
  }
});

test('private contexts, opaque origins and other origins', async dir => {
  let b = await start(dir);
  const put = async () => { const db = await open('d', 1, db => db.createObjectStore('s')); await tx(db, 's', s => s.put('secret', 1)); return (await all(db, 's')).length; };
  const { browserContextId } = await b.call('Target.createBrowserContext');
  assert.equal(await (await b.page(A, browserContextId)).run(put), 1);
  await assert.rejects((await b.page('data:text/html,x')).run(put), /SecurityError|not a function|non-opaque|undefined/);
  assert.deepEqual(stored(dir), []);
  assert.equal(await (await b.page(A)).run(put), 1);
  await b.end('close');
  assert.equal(stored(dir).length, 1);
  b = await start(dir);
  assert.deepEqual(await (await b.page(B)).run(() => indexedDB.databases()), []);
  assert.deepEqual(await (await b.page(A, (await b.call('Target.createBrowserContext')).browserContextId)).run(() => indexedDB.databases()), []);
  assert.deepEqual(await (await b.page(A)).run(() => indexedDB.databases()), [{ name: 'd', version: 1 }]);
  await b.end('close');
});

test('a client clears an origin or deletes a database', async dir => {
  let b = await start(dir);
  const make = async () => { for (const n of ['one', 'two']) await open(n, 1, db => db.createObjectStore('s')); };
  await (await b.page(A)).run(make); await (await b.page(B)).run(make);
  await b.end('close');
  const of = path.join(dir, 'blood-idb', createHash('sha256').update(B).digest('hex')), [first] = fs.readdirSync(of).sort();
  if (posix) { fs.chmodSync(path.join(of, first), 0o644); fs.symlinkSync(path.join(dir, 'blood-storage.json'), path.join(of, '0')); }
  b = await start(dir);
  const p = await b.page(A);
  await p.send('Storage.clearDataForOrigin', { origin: B, storageTypes: 'indexeddb' });
  await p.send('IndexedDB.deleteDatabase', { securityOrigin: A, databaseName: 'one' });
  await b.end('close');
  assert.deepEqual(fs.readdirSync(of), []);
  b = await start(dir);
  assert.deepEqual(await (await b.page(A)).run(() => indexedDB.databases()), [{ name: 'two', version: 1 }]);
  assert.deepEqual(await (await b.page(B)).run(() => indexedDB.databases()), []);
  await b.end('close');
});

test('a database that one tab deletes while another upgrades it stays gone', async dir => {
  let b = await start(dir);
  const one = await b.page(A), two = await b.page(A);
  await one.run(async () => { const db = await open('d', 1, db => db.createObjectStore('s').put('old', 1)); db.close(); });
  const upgrade = one.run(async () => open('d', 2, (db, t) => {
    const s = t.objectStore('s'), end = Date.now() + 400;
    const next = () => { if (Date.now() < end) s.get(1).onsuccess = next; };
    next();
  }).then(() => 'upgraded', e => e.name));
  await delay(100);
  await two.run(() => ask(indexedDB.deleteDatabase('d')));
  assert.notEqual(await upgrade, 'upgraded');
  for (const t of [one, two]) assert.deepEqual(await t.run(() => indexedDB.databases()), []);
  await b.end('close');
  b = await start(dir);
  assert.deepEqual(await (await b.page(A)).run(() => indexedDB.databases()), []);
  await b.end('close');
});

test('a tab that closes, or a browser that ends, right after a large commit', async dir => {
  let b = await start(dir);
  const big = async n => { const db = await open('d', 1, db => db.createObjectStore('s')); await tx(db, 's', s => s.put(new Uint8Array(9_000_000).fill(n), n)); };
  const first = await b.page(A), second = await b.page(A);
  await first.run(big, 1); await b.call('Target.closeTarget', { targetId: first.targetId });
  await second.run(big, 2); await b.end('close');
  b = await start(dir);
  assert.deepEqual(await (await b.page(A)).run(async () => (await all(await open('d'), 's')).map(v => [v.length, v[5]])), [[9_000_000, 1], [9_000_000, 2]]);
  await b.end('close');
});

const write = async () => { const db = await open('d', 1, db => db.createObjectStore('s')); await tx(db, 's', s => s.put('a', 1)); await tx(db, 's', s => s.put('b', 2)); };
const values = async () => { const l = await indexedDB.databases(); return l.length ? (await all(await open('d'), 's')).join() : 'none'; };

test('a damaged file keeps what came before the damage, and never stops the browser', async dir => {
  assert.equal(await twice(dir, 'close', write, values), 'a,b');
  const [file] = stored(dir), good = fs.readFileSync(file);
  const reopen = async () => { const b = await start(dir); try { return await (await b.page(A)).run(values); } finally { await b.end('close'); } };
  fs.writeFileSync(file, good.subarray(0, good.length - 3));
  assert.equal(await reopen(), 'a');
  const flipped = Buffer.from(good); flipped[good.length - 10] ^= 1; fs.writeFileSync(file, flipped);
  assert.equal(await reopen(), 'a');
  fs.writeFileSync(file, 'nonsense');
  assert.equal(await reopen(), 'none');
  assert.equal(await twice(dir, 'close', write, values), 'a,b');
});

if (posix) test('symbolic links in the profile are not followed', async dir => {
  assert.equal(await twice(dir, 'close', write, values), 'a,b');
  const [file] = stored(dir), out = path.join(dir, 'elsewhere');
  fs.renameSync(file, out); fs.symlinkSync(out, file);
  const before = fs.readFileSync(out);
  // The database works, in memory only.
  assert.equal(await twice(dir, 'close', write, values), 'none');
  assert.deepEqual(fs.readFileSync(out), before);
});

test('an older profile keeps its cookies and local storage', async dir => {
  fs.writeFileSync(path.join(dir, 'blood-storage.json'), JSON.stringify({ cookies: [{ name: 'c', value: '1', domain: '127.0.0.1', path: '/', expires: Date.now() / 1000 + 9999, httpOnly: false, secure: false, session: false }], storage: [[A, { k: 'v' }]] }), { mode: 0o600 });
  assert.equal(await twice(dir, 'close', write, `document.cookie + localStorage.k`), 'c=1v');
});

test('many rows and a large one', async dir => {
  const big = async () => {
    const db = await open('d', 1, db => db.createObjectStore('s'));
    for (let i = 0; i < 20; i++) await tx(db, 's', s => { for (let j = 0; j < 1000; j++) s.put({ id: i * 1000 + j, name: 'row ' + j, tags: ['a', 'b'] }, i * 1000 + j); });
    await tx(db, 's', s => { s.put(new Uint8Array(12_000_000).fill(7), 'large'); });
  };
  const read = async () => { const db = await open('d'), l = await one(db, 's', 'large'); return [await tx(db, 's', s => s.count(), 'readonly'), (await one(db, 's', 19999)).id, l.length, l.every(x => x === 7)]; };
  assert.deepEqual(await twice(dir, 'SIGKILL', big, read), [20001, 19999, 12_000_000, true]);
});

let failed = 0;
await Promise.all([0, 1, 2].map(async k => {
  for (const [i, t] of cases.filter(t => t.name.includes(filter)).entries()) {
    if (i % 3 !== k) continue;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'idb-profile-')), began = Date.now();
    try {
      await Promise.race([t.fn(dir), delay(60000, null, { ref: false }).then(() => { throw Error('took over a minute'); })]);
      console.log(`ok   ${t.name} (${Date.now() - began} ms)`);
    } catch (e) { failed++; console.log(`FAIL ${t.name}: ${e.stack}`); }
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
}));
site.close(); site.closeAllConnections();
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
