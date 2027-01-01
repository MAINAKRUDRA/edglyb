// How long a compiled endless loop takes to stop. node stop.mjs BROWSER [LIMIT ms]
import { open, put, sleep, base, srv } from './dev.mjs';
const limit = +(process.argv[3] ?? 60000); const late = ms => sleep(ms).then(() => 'still running after ' + ms / 1000 + ' s');
const loops = { empty: 'for(;;){}', call: 'const f=x=>x+1;let t=0;for(;;){t=f(t)|0}' };
const how = { terminate: async (t, b) => { await t.s('Runtime.terminateExecution') }, navigate: async t => { await t.s('Page.navigate', { url: put('/after.html', '<p>after') }) }, 'close tab': async (t, b) => { await b.c.send('Target.closeTarget', { targetId: t.targetId }) } };
await Promise.all(Object.entries(loops).flatMap(([n, src]) => Object.entries(how).map(async ([h, go]) => { for (const mode of ['0', 'baseline']) { const b = await open(mode); const t = await b.tab(); const run = t.s('Runtime.evaluate', { expression: `(()=>{${src}})()` }).then(r => (r.exceptionDetails?.exception?.description ?? 'returned').split('\n')[0], e => e.message); await sleep(300); const at = Date.now(); const said = await Promise.race([go(t, b).then(() => 'answered', e => e.message), late(limit)]); const a = Date.now() - at; const ended = await Promise.race([run, late(Math.max(1000, limit - a))]); console.log(`${n} / ${h} / ${mode}: ${said} ${a} ms; the loop: ${ended} ${Date.now() - at} ms`); b.stop() } })));
srv.close(); process.exit(0);
