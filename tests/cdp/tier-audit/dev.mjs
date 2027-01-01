// Scenarios of a DevTools client, each with the tier off and on. node dev.mjs BROWSER [name...]
import { spawn } from 'node:child_process'; import { createInterface } from 'node:readline'; import { createServer } from 'node:http';
import { Connection } from '../../lab/cdp.mjs';
const [exe, ...only] = process.argv.slice(2);
export const sleep = ms => new Promise(r => setTimeout(r, ms));
const pages = new Map(); export const srv = createServer((q, r) => { const p = pages.get(q.url.split('?')[0]); r.setHeader('content-type', q.url.endsWith('.js') ? 'text/javascript' : 'text/html'); r.end(p ?? '<!doctype html><title>x</title>') });
await new Promise(r => srv.listen(0, '127.0.0.1', r)); export const base = `http://127.0.0.1:${srv.address().port}`; export const put = (u, t) => { pages.set(u, t); return base + u };
export async function open(mode, tier = '', args = []) {
  const child = spawn(exe, ['--remote-debugging-port=0', ...args, 'about:blank'], { env: { PATH: process.env.PATH, HOME: '/tmp', BLOOD_JS_JIT: mode, BLOOD_JS_TIER: tier }, stdio: ['ignore', 'ignore', 'pipe'] });
  let c, err = ''; for await (const line of createInterface({ input: child.stderr })) { const m = /DevTools listening on (ws:\S+)/.exec(line); if (m) { c = await Connection.open(m[1]); break } err += line }
  if (!c) throw Error('no endpoint: ' + err); child.stderr.on('data', d => err += d); child.stderr.resume();
  const tab = async (url = 'about:blank') => { const { targetId } = await c.send('Target.createTarget', { url }); const attach = async () => { const { sessionId } = await c.send('Target.attachToTarget', { targetId, flatten: true }); const s = (m, p = {}) => c.send(m, p, sessionId); s.id = sessionId; return s }; const s = await attach(); await s('Runtime.enable'); await s('Page.enable');
    const ev = async (expression, o = {}) => { const r = await s('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, ...o }); return r.exceptionDetails ? 'threw: ' + (r.exceptionDetails.exception?.description ?? r.exceptionDetails.text) : r.result.value ?? r.result.description ?? r.result.type };
    return { s, ev, attach, targetId, go: async u => { await s('Page.navigate', { url: u }); for (let i = 0; i < 200; i++) { await sleep(20); if (await ev('document.readyState+location.href') === 'complete' + u) return } throw Error('navigation') } } };
  return { c, child, tab, err: () => err, stop: () => { child.kill('SIGKILL') } };
}
const wrap = (p, ms) => Promise.race([p, sleep(ms).then(() => 'TIMEOUT ' + ms)]);
export async function compare(scenarios, ways = [['0', ''], ['baseline', ''], ['baseline', 'heat=1 exit=0']], ms = 25000) {
  let bad = 0; const todo = Object.entries(scenarios).filter(([n]) => !only.length || only.some(o => n.includes(o)));
  const one = async ([name, fn]) => { const rs = await Promise.all(ways.map(async ([m, t]) => { let b; const at = Date.now(); try { b = await open(m, t); const r = await wrap(fn(b), ms); return [JSON.stringify(r), Date.now() - at] } catch (e) { return ['ERROR ' + (e?.message ?? JSON.stringify(e)) + ' ' + (b?.err().slice(0, 300) ?? ''), Date.now() - at] } finally { b?.stop() } }));
    const same = rs.every(r => r[0] === rs[0][0]); if (!same) bad++; console.log(`${same ? 'same' : 'DIFF'} ${name}`); rs.forEach((r, i) => { if (!same || i === 0) console.log(`   [${ways[i].join(' ')}] ${r[0]?.slice(0, +(process.env.W ?? 500))}  (${r[1]} ms)`) }) };
  const q = [...todo]; await Promise.all([0, 1, 2].map(async () => { while (q.length) await one(q.shift()) })); srv.close(); srv.closeAllConnections?.(); console.log(`${todo.length} scenarios, ${bad} differ`); process.exit(bad ? 1 : 0);
}
