// node cmp.mjs PROBE file... : each program with the tier off and on (several settings), side by side
import fs from 'node:fs'; import {execFile} from 'node:child_process'; import os from 'node:os'; import path from 'node:path';
const [probe,...files]=process.argv.slice(2);
const ways=(process.env.TIERS??'|heat=2 exit=0|heat=1 exit=0|poison=1 heat=2 exit=0').split('|');
const T=+(process.env.T??20000);
const one=(f,mode,tier)=>new Promise(r=>{const l=path.join(os.tmpdir(),`l${process.pid}-${Math.random()}`);fs.writeFileSync(l,`${path.resolve(f)}\teval\t\t\t\n`);
 const t=Date.now();execFile(probe,[l],{env:{PATH:process.env.PATH,BLOOD_JS_JIT:mode,BLOOD_JS_TIER:tier},timeout:T,killSignal:'SIGKILL',maxBuffer:1<<26},(e,o,x)=>{fs.unlinkSync(l);let v=o.split('\n')[0];v=v.slice(v.indexOf('\t')+1);r((v||('CRASH '+(e?.signal||e?.code)+' '+x.slice(0,300))).slice(0,+(process.env.W??260))+`  [${Date.now()-t}ms]`)})});
const q=files.map(f=>async()=>{const r=await Promise.all([one(f,'0',''),...ways.map(w=>one(f,'baseline',w))]);const s=x=>x.replace(/  \[\d+ms\]$/,'');
 const same=r.every(x=>s(x)===s(r[0]));console.log(`${same?'same':'DIFF'} ${path.basename(f)}\n   off: ${r[0]}`);ways.forEach((w,i)=>{if(!same||process.env.V)console.log(`   on [${w}]: ${r[i+1]}`)})});
const n=3;await Promise.all(Array.from({length:n},async()=>{while(q.length)await q.shift()()}));
