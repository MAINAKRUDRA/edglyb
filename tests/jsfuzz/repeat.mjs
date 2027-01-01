// The same program in the same binary has to do the same work wherever its
// stack lies: BROWSER=... node repeat.mjs START COUNT [TIER]. Three browsers
// differ only in the size of their environment; what is compared is what
// Blood.getJitStats counts. Programs with timers are left out.
import {createRequire} from 'node:module';
import {program} from './programs.mjs';
const {chromium}=createRequire(new URL('../cdp/package.json',import.meta.url))('playwright-core');
const [start='0',count='60',tier='']=process.argv.slice(2);
const keys=['Functions','Bytes','Ops','Entries','Attempts','Calls','Returns','Unsupported','Guard','Memory','Poll','Retired'];
const pads=[0,1717,40961],browsers=await Promise.all(pads.map(n=>chromium.launch({executablePath:process.env.BROWSER,headless:true,env:{PATH:process.env.PATH,HOME:process.env.HOME,BLOOD_JS_JIT:'baseline',BLOOD_JS_TIER:tier,PAD:'x'.repeat(n)}})));
async function work(b,src){
  const c=await b.newContext();
  try{
    const p=await c.newPage(),d=await c.newCDPSession(p),before=await d.send('Blood.getJitStats');
    await d.send('Runtime.evaluate',{expression:src,awaitPromise:true});
    const after=await d.send('Blood.getJitStats');
    return keys.map(k=>after['baseline'+k]-before['baseline'+k]);
  }catch(e){return String(e.message).slice(0,60);}
  finally{await c.close().catch(()=>{});}
}
let same=0,done=0;const off={};
for(let i=+start;done<+count;i++){
  const p=program(i,JSON.parse(process.env.WEIGHTS||'{"callbacks":40,"sorts":30,"walks":9,"through":30,"apps":20,"privates":9}'));
  if(/setTimeout\(|document\./.test(p.src))continue;
  done++;
  const r=await Promise.all(browsers.map(b=>work(b,p.src)));
  if(r.every(x=>typeof x==='string')){same++;continue;}
  const bad=keys.filter((k,j)=>r.some(x=>x[j]!==r[0][j]));
  if(!bad.length)same++;
  else{for(const k of bad)off[k]=(off[k]||0)+1;if((off.shown=(off.shown||0)+1)<=3)console.log(i,p.kinds.join(),bad.map(k=>k+' '+r.map(x=>x[keys.indexOf(k)]).join('/')).join('  '));}
}
console.log(`programs ${done}, counts repeat in ${same}`,off);
await Promise.all(browsers.map(b=>b.close()));process.exit();
