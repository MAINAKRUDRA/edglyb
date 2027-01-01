// Realm programs in the test262 host, where one runtime has several realms
// and function values pass directly between them: the only way to frames of
// two realms next to each other. Forty programs, so forty runtimes, share a
// process and its arena.
//   blood build jsprobe.main -o PROBE       (with testing.patch for gc=, arena=, defect=)
//   PROBE=... node --experimental-shadow-realm direct.mjs START COUNT DIR [JOBS]
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {fork, spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {program} from './programs.mjs';
import {trap} from './traps.mjs';
export const plans=(process.env.TIERS?process.env.TIERS.split(';'):['none','heat=1 exit=100000 saves=0 window=6 trials=1000000 cooldown=1','heat=1 exit=0','heat=1 window=2 exit=20000 trials=2 cooldown=20','exit=0',
  'gc=61 heat=1 exit=0','arena=9 heat=1 exit=100000 saves=0 window=6 trials=1000000 cooldown=1','arena=3 heat=1','gc=97 arena=14 heat=1 exit=100000 saves=0 window=6 trials=1000000 cooldown=1','arena=40 heat=1 exit=0','poison=1 heat=1 exit=0','poison=1','defect=126 heat=1 exit=0','defect=126 heat=3 arena=9']);
const shim=`const document = { createElement() { let r = $262.createRealm(); const f = { contentWindow: r.global, isConnected: true, remove() {}, set srcdoc(html) { const code = html.slice(8, -9); Promise.resolve().then(() => { r = $262.createRealm(); f.contentWindow = r.global; r.evalScript(code); f.onload(); }); } }; return f; }, body: { append() {} } };
const setTimeout = (f) => { Promise.resolve().then(f); };
`;
// Generated programs leave promises rejected on purpose.
process.on('unhandledRejection',()=>{});
export function source(seed){
  const weights=JSON.parse(process.env.WEIGHTS||'{"realms":300,"shadow":40,"later":40,"turns":30}');
  for(let i=0;;i++){
    const p=program((seed*64+i)>>>0,weights);
    if(p.src.includes('host only')||!p.src.includes('\n(async function() {'))continue;
    let src=p.src.replace(/^\/\/realms\n/,'').replace('\n(async function() {','\nlet Out = "pending"; const Result = (async function() {');
    src=src.replace('function junk(n) {','function junk(n) { if (n > 5000) $262.gc();');
    return {...p,seed,src:shim+src+`;\nResult.then(v => { Out = JSON.stringify(v); }, e => { Out = "throw:" + (e && e.name); });\n({ toString() { return Out; } })`};
  }
}
async function node(src){
  const realm=c=>{const g=vm.runInContext('globalThis',c);const h={global:g,evalScript:s=>vm.runInContext(s,c),createRealm:()=>realm(vm.createContext({})),gc(){}};g.$262=h;return h;};
  const c=vm.createContext({});realm(c);
  try{const v=vm.runInContext(src,c,{timeout:800});for(let i=0;i<400&&String(v)==='pending';i++)await null;for(let i=0;i<20&&String(v)==='pending';i++)await new Promise(r=>setImmediate(r));return String(v);}
  catch(e){return 'error:'+(e?.name??e);}
}
const cut=t=>{try{return JSON.stringify(JSON.parse(t).slice(0,2));}catch{return t;}};
function batch(dir,list,mode,tier){
  // A crash ends the process: go on behind the program it happened in.
  const out=[];
  while(out.length<list.length){
    const from=out.length;
    fs.writeFileSync(dir+'/list',list.slice(from).map((p,i)=>[`${dir}/${from+i}.js`,'eval','','',''].join('\t')).join('\n')+'\n');
    const r=spawnSync(process.env.PROBE,[dir+'/list'],{encoding:'utf8',timeout:120000,killSignal:'SIGKILL',env:{PATH:process.env.PATH,BLOOD_JS_JIT:mode,BLOOD_JS_TIER:tier},maxBuffer:1<<28});
    for(const l of r.stdout.split('\n').slice(0,-1))out.push(JSON.parse(l.slice(l.indexOf('\t')+1)).replace(/^result: /,''));
    if(out.length<list.length){if(r.status===0)throw Error('short output');out.push('crash:'+(r.signal||r.status)+':'+r.stderr.slice(0,300));}
  }
  return out;
}
const limit=t=>t==='limit'||/heap limit|memory limit/.test(t);
export async function compare(dir,list,tier,withNode=true){
  list.forEach((p,i)=>fs.writeFileSync(`${dir}/${i}.js`,p.src));
  const a=batch(dir,list,'0',''),b=batch(dir,list,'baseline',tier),out=[];
  for(let i=0;i<list.length;i++){
    const r={interpreter:a[i],compiled:b[i]};
    if(withNode)r.node=await node(list[i].src);
    r.kind=trap(b[i])?'trap-'+trap(b[i]):limit(a[i])||b[i]==='limit'?'limit':a[i]!==b[i]?'compiler':withNode&&!a[i].includes('Maximum call stack')&&!/^error:|^pending/.test(r.node)&&cut(a[i])!==cut(r.node)?'engine':'ok';
    out.push(r);
  }
  return out;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const [first,count,out,jobs='4',id]=process.argv.slice(2);
  if(first==='show')console.log(source(+count).src);
  else if(first==='check'){
    const dir=fs.mkdtempSync('/dev/shm/direct-');
    const [r]=await compare(dir,[{src:fs.readFileSync(count,'utf8')}],process.env.TIER||'none');
    for(const [k,v] of Object.entries(r))console.log(k.padEnd(12),v.slice(0,2000));
    fs.rmSync(dir,{recursive:true});
  }else if(id===undefined){
    fs.mkdirSync(out,{recursive:true});let crashes=0;
    const start=j=>fork(fileURLToPath(import.meta.url),[first,count,out,jobs,j],{execArgv:['--experimental-shadow-realm','--no-warnings']}).on('exit',(c,s)=>{if(c===75||(c||s)&&crashes++<500){if(c!==75)console.error('worker',j,c,s,'restarted');start(j);}});
    for(let j=0;j<+jobs;j++)start(j);
  }else{
    const state=`${out}/stats-${id}.json`,stats=fs.existsSync(state)?JSON.parse(fs.readFileSync(state)):{next:+id,done:0,results:{},plans:{}};
    const dir=fs.mkdtempSync('/dev/shm/direct-');process.on('exit',()=>fs.rmSync(dir,{recursive:true,force:true}));
    const save=()=>fs.writeFileSync(state,JSON.stringify(stats));
    for(let turn=0;stats.next*40<+count&&!fs.existsSync(out+'/STOP');turn++){
      if(turn===12){save();process.exit(75);}
      const n=stats.next;stats.next+=+jobs;save();
      const tier=plans[n%plans.length],list=Array.from({length:40},(_,i)=>source(+first+n*40+i)),r=await compare(dir,list,tier);
      r.forEach((x,i)=>{stats.done++;stats.results[x.kind]=(stats.results[x.kind]||0)+1;if(x.kind==='compiler'||x.kind==='engine')fs.appendFileSync(`${out}/failures-${id}.jsonl`,JSON.stringify({tier,batch:n,at:i,...list[i],...x})+'\n');});
      stats.plans[tier]=(stats.plans[tier]||0)+40;save();
    }
    save();
  }
}
