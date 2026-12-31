// What the tier did with a sample of the generated programs, by its own
// counters: BROWSER=... node coverage.mjs START COUNT [MODE]
import {createRequire} from 'node:module';
import {program} from './programs.mjs';
const {chromium}=createRequire(new URL('../cdp/package.json',import.meta.url))('playwright-core');
const [start='0',count='200',mode='baseline']=process.argv.slice(2);
const browser=await chromium.launch({executablePath:process.env.BROWSER,headless:true,env:{...process.env,BLOOD_JS_JIT:mode}});
const keys=['Functions','Ops','Entries','Attempts','Calls','Returns','Unsupported','Guard','Memory','Poll','Retired'];
const by={},add=(k,row)=>{const t=by[k]??={programs:0,entered:0,retiring:0,...Object.fromEntries(keys.map(x=>[x,0]))};
  t.programs++;t.entered+=row.Functions>0;t.retiring+=row.Retired>0;for(const x of keys)t[x]+=row[x];};
for(let i=0;i<+count;i++){
  const p=program(+start+i),context=await browser.newContext(),page=await context.newPage(),cdp=await context.newCDPSession(page);
  const read=async()=>{const s=await cdp.send('Blood.getJitStats');return Object.fromEntries(keys.map(k=>[k,s['baseline'+k]]));};
  const before=await read();
  await cdp.send('Runtime.evaluate',{expression:p.src,awaitPromise:true});
  const after=await read(),row=Object.fromEntries(keys.map(k=>[k,after[k]-before[k]]));
  for(const k of ['all',p.kinds.includes('clean')?'clean':'mixed'])add(k,row);
  await context.close();
}
await browser.close();
console.table(Object.fromEntries(Object.entries(by).map(([k,t])=>[k,Object.fromEntries(Object.entries(t).map(([x,n])=>[x,['programs','entered','retiring'].includes(x)?n:Math.round(n/t.programs)]))])));
