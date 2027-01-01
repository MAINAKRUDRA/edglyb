// Compiled code names a built-in by its cell. When the built-in dies, nothing else may pass for it.
// node dead-builtin.mjs BROWSER: on 7ebedb88 an empty array at the cell of the deleted Math.imul can be called, and [](6, 7) is 42.
import { open, put, srv, sleep } from './dev.mjs';
let bad = 0;
for (const [mode, tier] of [['0', ''], ['baseline', ''], ['baseline', 'heat=2 exit=0']]) {
  const b = await open(mode, tier), t = await b.tab(); await t.go(put('/d.html', '<!doctype html><p>x'));
  const gc = async () => { await t.s('HeapProfiler.collectGarbage'); await sleep(10) };
  // Each caller is asked about ten arrays only: the tier gives up one that leaves too often. Dropping 20 arrays of every 21
  // leaves ranges of 80 words. With the tier on, each of them that runs out takes one hole of four words, and low ones come last.
  await t.ev(`var calls=[];for(let k=0;k<400;k++)calls.push((0,eval)('(function c'+k+'(f,a,b){return f(a,b)})'));
    function warm(){for(const c of calls)for(let i=0;i<200;i++)c(Math.imul,i,3)} warm();
    var N=600000,all=new Array(N).fill(0),keep=[],drop=[];(()=>{for(let k=0;k<30000;k++){for(let j=0;j<20;j++)drop.push([]);keep.push([])}})();1`);
  await gc(); await t.ev('delete Math.imul;drop=null;1'); await gc(); await gc();
  await t.ev('(()=>{for(let i=0;i<N;i++)all[i]=[];return 1})()');
  const r = await t.ev(`(()=>{const r=[];for(let i=0;i<4000;i++){try{const x=calls[i/10|0](all[i],6,7);r.push('all['+i+'] is '+JSON.stringify(all[i])+', and called with (6, 7) it gives '+x)}catch{}}return r.join()})()`);
  if (r) bad++; console.log(`[${mode} ${tier}] ${r || 'no array can be called'}`); b.stop();
}
srv.close(); process.exit(bad ? 1 : 0);
