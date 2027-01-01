// What a built-in with a callback costs once all of it is compiled: exits of
// compiled code per call of the method, by kind, over 400 calls after 400.
// BROWSER=... node steady.mjs [TIER]. Nothing here should leave more than once.
import {createRequire} from 'node:module';
const {chromium}=createRequire(new URL('../cdp/package.json',import.meta.url))('playwright-core');
const tier=process.argv[2]??'exit=0',names=['forEach','map','filter','some','every','find','findIndex','findLast','findLastIndex','reduce','reduceRight','flatMap','sort','toSorted','Map','Set'];
const b=await chromium.launch({executablePath:process.env.BROWSER,headless:true,env:{...process.env,BLOOD_JS_JIT:'baseline',BLOOD_JS_TIER:tier}});
const kinds=['Returns','Unsupported','Guard','Memory','Poll','Entries','Calls'];let high=0;
for(const name of names){
  const c=await b.newContext(),p=await c.newPage(),d=await c.newCDPSession(p);
  const call=name==='Map'?'m.forEach(f)':name==='Set'?'s.forEach(f)':/sort/i.test(name)?`a.slice().${name}(g)`:name.startsWith('reduce')?`a.${name}(g, 0)`:`a.${name}(f)`;
  await d.send('Runtime.evaluate',{expression:`var a = Array.from({ length: 50 }, (_, i) => (i * 7) % 50), m = new Map(a.map(v => [v, v])), s = new Set(a), t = 0, f = (v) => { t = (t + v) | 0; return ${/^(some|find)/.test(name)?'v < 0':'v + 1'}; }, g = (x, y) => x < y ? -1 : x > y ? 1 : 0; function run(n) { for (let i = 0; i < n; i++) ${call}; }`});
  const read=async()=>{const s=await d.send('Blood.getJitStats');return kinds.map(k=>s['baseline'+k]);};
  await d.send('Runtime.evaluate',{expression:'run(400)'});
  const x=await read();await d.send('Runtime.evaluate',{expression:'run(400)'});const y=await read(),per=y.map((v,i)=>(v-x[i])/400);
  const exits=per[1]+per[2]+per[3];if(exits>1.5)high++;
  console.log(name.padEnd(14),kinds.map((k,i)=>k+' '+per[i].toFixed(2)).join('  '),exits>1.5?'  <-- leaves':'');
  await c.close();
}
console.log(`built-ins ${names.length}, leaving ${high}`);
await b.close();
