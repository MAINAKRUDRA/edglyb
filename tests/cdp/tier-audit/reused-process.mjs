// The process of a page or job serves the next one, perhaps of another browser context. Nothing that was compiled before may be
// mapped then. node reused-process.mjs BROWSER
import fs from 'node:fs'; import { spawn } from 'node:child_process'; import { createInterface } from 'node:readline';
import { open, put, sleep, base, srv } from './dev.mjs';
const exe = process.argv[2], secret = 24681357;
const kids = pid => { try { return fs.readFileSync(`/proc/${pid}/task/${pid}/children`, 'utf8').trim().split(/\s+/).filter(Boolean).flatMap(p => [+p, ...kids(+p)]) } catch { return [] } };
const needle = Buffer.alloc(4); needle.writeUInt32LE(secret);
/// Mapped code of a process, and how often the number of the first page is in it.
function look(pid) {
  let size = 0, found = 0; const f = fs.openSync(`/proc/${pid}/mem`, 'r');
  for (const l of fs.readFileSync(`/proc/${pid}/maps`, 'utf8').split('\n')) {
    const m = /^(\w+)-(\w+) r-xp 00000000 00:00 0\s*$/.exec(l); if (!m) continue;
    const a = parseInt(m[1], 16), b = Buffer.alloc(parseInt(m[2], 16) - a); fs.readSync(f, b, 0, b.length, a); size += b.length;
    for (let i = b.indexOf(needle); i >= 0; i = b.indexOf(needle, i + 1)) found++;
  }
  fs.closeSync(f); return { pid, size, found };
}
const all = pid => kids(pid).map(look), text = l => l.map(x => `${x.pid}: ${x.size / 1024}K of code, the number in it ${x.found} times`).join(' | ');
const first = `<!doctype html><p id=p></p><script>function f(x){let t=x;for(let i=0;i<50;i++)t=(t^${secret})+i|0;return t} let s=0;for(let i=0;i<500;i++)s+=f(i);p.textContent=s</script>`;
const second = '<!doctype html><p>other</p><script>let q=0;for(let i=0;i<300;i++)q+=i;p=q</script>';
let bad = 0; const check = (what, before, after) => {
  // Without these the rest would prove nothing: there was code, and the same process goes on.
  const sound = before.some(x => x.found) && after.some(x => before.some(y => y.pid === x.pid && y.found)), clean = !after.some(x => x.found);
  if (!sound || !clean) bad++; console.log(`${clean ? sound ? 'ok  ' : 'NOT PROVEN' : 'FAIL'} ${what}\n   ${text(before)}\n   ${text(after)}`);
};
put('/first.html', first); put('/second.html', second);
{ const b = await open('baseline'); const ctx = async u => { const { browserContextId } = await b.c.send('Target.createBrowserContext'); await b.c.send('Target.createTarget', { url: base + u, browserContextId }); await sleep(500); return browserContextId };
  const one = await ctx('/first.html'), before = all(b.child.pid); await b.c.send('Target.disposeBrowserContext', { browserContextId: one }); await sleep(500); await ctx('/second.html'); check('the page of another browser context', before, all(b.child.pid)); b.stop() }
{ const c = spawn(exe, ['serve', '--port', String(20000 + process.pid % 30000), '--workers', '1'], { env: { PATH: process.env.PATH, HOME: '/tmp', BLOOD_JS_JIT: 'baseline' }, stdio: ['ignore', 'pipe', 'pipe'] });
  const port = await new Promise(r => { for (const s of [c.stdout, c.stderr]) createInterface({ input: s }).on('line', l => { const m = /"port":(\d+)/.exec(l); if (m) r(m[1]) }) });
  const job = async html => (await fetch(`http://127.0.0.1:${port}/v1/text`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ html }) })).text();
  const said = await job(first), before = all(c.pid); await job(second); check('the next job of a server\'s worker', before, all(c.pid));
  if (await job(first) !== said) { bad++; console.log('FAIL the first job again gives something else') } c.kill('SIGKILL') }
srv.close(); process.exit(bad ? 1 : 0);
