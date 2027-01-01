// Runs programs through the real browser's eval command: plain interpreter,
// compiled tier, optionally the tier of a second binary built with
// stress.patch (collections at exits, short cooldowns), and node.
//
//   BROWSER=.../blood-browser [STRESS=.../blood-browser] node browser.mjs run START COUNT DIR [JOBS]
//   ... stats DIR | check FILE | show SEED | reduce FILE | triage DIR
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {fork, spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {program} from './programs.mjs';
import {generate} from './generate.mjs';
import {ast, edits} from './reduce.mjs';
import {trap} from './traps.mjs';

const BROWSER=process.env.BROWSER, STRESS=process.env.STRESS;
// Another binary or mode in place of the tier, as for defects.patch.
const TIERED=process.env.TIERED||BROWSER, MODE=process.env.MODE||'baseline';
// Every program runs under each of these settings of BLOOD_JS_TIER: as
// shipped, never giving code up, and also compiling at the first event.
const settings=process.env.SETTINGS?process.env.SETTINGS.split(';'):['','exit=0','heat=1 exit=0'];
let pinned;
// With SETTINGS=seed there is one setting for one program, by its seed: the defaults, code given up at
// nearly every exit and compiled again, code that is never given up, and in between.
const plans=process.env.TIERS?process.env.TIERS.split(';'):['','heat=1 exit=100000 saves=0 window=6 trials=1000000 cooldown=1','heat=1 exit=0','heat=1 window=2 exit=20000 trials=2 cooldown=20','exit=0','heat=2 window=8 exit=3000 trials=5 cooldown=300'];
// The same for the binary built with stress.patch: collections at exits, a new arena after so many functions.
const harsh=process.env.HARSH?process.env.HARSH.split(';'):['gc=61 heat=1 exit=0','arena=9 heat=1 window=4 exit=1000 trials=1000000','arena=3 heat=1','gc=97 arena=14 heat=1 window=4 exit=1000 trials=1000000','gc=61 window=12 exit=20 cooldown=40','arena=40 heat=1 exit=0','gc=31 arena=5'];
const shm=fs.existsSync('/dev/shm')?'/dev/shm':os.tmpdir();
const dir=fs.mkdtempSync(path.join(shm,'jsfuzz-')), file=path.join(dir,'case.js');
process.on('exit',()=>fs.rmSync(dir,{recursive:true,force:true}));

function blood(bin,mode,tier=''){
  const first=attempt(bin,mode,tier);
  // A stalled host looks like a hang. Only a second one counts.
  return first==='timeout'&&!/gc=|trials=(?:1000000|[1-9]) |arena=/.test(tier)?attempt(bin,mode,tier):first;
}
let took=0;
function attempt(bin,mode,tier){
  const begun=performance.now();
  try{return answer(bin,mode,tier);}finally{took=performance.now()-begun;}
}
function answer(bin,mode,tier){
  const r=spawnSync(bin,['eval','--html','','--script','@'+file],{encoding:'utf8',timeout:9000,killSignal:'SIGKILL',
    maxBuffer:1<<26,env:{PATH:process.env.PATH,HOME:dir,TZ:'UTC',BLOOD_JS_JIT:mode,BLOOD_JS_TIER:tier}});
  if(r.error&&r.error.code!=='ETIMEDOUT')throw r.error;
  if(r.status===0)return r.stdout;
  const text=r.stderr.replace(/^blood-browser: page 1: /,'').trim();
  if(r.signal==='SIGKILL'||text.includes('execution timed out'))return 'timeout';
  if(text.startsWith('script_error:'))return 'throw:'+text.slice(14);
  return 'crash:'+(r.signal||r.status)+':'+text.slice(0,300);
}
// Enough of a page for programs marked //realms: a frame is another context,
// and giving it a document replaces that context.
function frames(){
  const context=code=>{const c=vm.createContext({length:0});if(code)try{vm.runInContext(code,c,{timeout:1000});}catch{}return vm.runInContext('globalThis',c);};
  class Frame{
    constructor(){this.contentWindow=context();this.isConnected=false;}
    remove(){this.isConnected=false;}
    set srcdoc(html){const code=/^<script>([^]*)<\/script>$/.exec(html)[1];setTimeout(()=>{this.contentWindow=context(code);this.onload?.();},0);}
  }
  return {document:{createElement:()=>new Frame,body:{append(f){f.isConnected=true;}}}};
}
async function node(src,ms){
  const show=v=>JSON.stringify(v)??'null';
  try{
    let v=vm.runInNewContext(src,{length:0,setTimeout,queueMicrotask,...(src.startsWith('//realms')?frames():{})},{timeout:ms});
    if(typeof v?.then==='function'){
      let timer;
      v=await Promise.race([v,new Promise((_,no)=>{timer=setTimeout(()=>no(Error('never settles')),500);})]).finally(()=>clearTimeout(timer));
    }
    return show(v);
  }catch(e){
    if(e?.code==='ERR_SCRIPT_EXECUTION_TIMEOUT'||e?.message==='never settles')return 'timeout';
    return 'throw:'+(e?.name??String(e));
  }
}
process.on('unhandledRejection',()=>{});
// Programs that need a page are compared with Chrome, one browser per worker.
let chrome;
async function page(src){
  if(!process.env.CHROME||src.includes('ShadowRealm'))return undefined;
  const {createRequire}=await import('node:module');
  const {chromium}=createRequire(new URL('../cdp/package.json',import.meta.url))('playwright-core');
  let context;
  for(let i=0;i<3&&!context;i++){
    try{
      chrome??=await chromium.launch({executablePath:process.env.CHROME,headless:true,args:['--disable-gpu']});
      context=await chrome.newContext();
    }catch{await chrome?.close().catch(()=>{});chrome=undefined;}
  }
  if(!context)return undefined;
  try{
    const p=await context.newPage(),cdp=await context.newCDPSession(p);
    const r=await Promise.race([cdp.send('Runtime.evaluate',{expression:src,awaitPromise:true,returnByValue:true}),new Promise(f=>setTimeout(f,4000))]);
    if(!r)return 'timeout';
    if(r.exceptionDetails)return 'throw:'+(r.exceptionDetails.exception?.className??String(r.exceptionDetails.exception?.value));
    return JSON.stringify(r.result.value)??'null';
  }catch(e){return 'timeout';}
  finally{await context.close().catch(()=>{});}
}
// Drop the notes: engine specific text, only for the Blood modes.
function plain(text){
  if(/^throw:(\[object )?Object\]?$/.test(text))return 'throw:Object';
  if(text.startsWith('throw:'))return text.split(/[:\n]/).slice(0,2).join(':').trim().replace(/^throw:Uncaught /,'throw:');
  try{const v=JSON.parse(text);if(Array.isArray(v)&&v.length===3&&Array.isArray(v[2]))return JSON.stringify(v.slice(0,2));}catch{}
  return text;
}
// Node again before blaming the engine: a process of its own and a script in
// its main realm (globals of vm contexts are not quite ordinary), then on half
// the stack. If that changes the answer it depends on where recursion ended,
// even when the program swallowed the error.
function confirm(src,stack){
  fs.writeFileSync(file+'.node',src);
  const code=`globalThis.length=0;let v;try{v=require('vm').runInThisContext(require('fs').readFileSync(${JSON.stringify(file+'.node')},'utf8'),{timeout:5000})}
    catch(e){process.stdout.write('throw:'+(e?.name??String(e)));process.exit()}
    Promise.resolve(v).then(v=>process.stdout.write(typeof v==='string'?v:JSON.stringify(v)??'null'),e=>process.stdout.write('throw:'+(e?.name??String(e))))`;
  return plain(spawnSync(process.execPath,['--stack-size='+stack,'-e',code],{encoding:'utf8',timeout:20000}).stdout);
}
const bad=t=>t.startsWith('crash:');
/// only: 'engine' | 'compiler' | 'stress' limits the runs, for reducing.
export async function check(src,only,ms=400,seed=+(process.env.SEED||0)){
  let plan=pinned;
  const rough=harsh[(seed>>>3)%harsh.length];
  // Programs using the page have no reference but the interpreter.
  const host=src.startsWith('//host only');
  const r={node:process.env.NODE==='0'?undefined:host?only?only!=='engine'?undefined:await page(src):seed%3?undefined:await page(src):await node(src,ms)};
  if(r.node===undefined)delete r.node;
  if(r.node==='timeout'||r.node==='throw:SyntaxError')return {kind:'invalid',...r};
  fs.writeFileSync(file,src);
  r.interpreter=blood(BROWSER,'0');
  const plainly=took;
  if(r.interpreter==='timeout'){
    if(only)return {kind:'slow',...r};
    return {kind:'slow',...r};
  }
  if(only!=='engine'&&only!=='stress'){
    const list=pinned!==undefined?[pinned]:settings[0]==='seed'?[plans[seed%plans.length]]:settings;
    for(const t of list){
      const text=blood(TIERED,MODE,t);
      // An answer can be right and still cost far too much, as ropes did (C3).
      // Not where the setting itself is slow: collections, resets, retirement.
      if(took>1200&&took>8*plainly&&!/gc=|arena=|trials=(?:1000000|[1-9]) /.test(t)){const first=took;if(attempt(TIERED,MODE,t)===text&&took>1200&&took>8*plainly)r.slower={setting:t||'default',ms:Math.round(Math.min(first,took)),interpreter:Math.round(plainly)};}
      // A known trap says nothing about this setting. The others still count.
      const name=pinned===undefined&&trap(text);
      if(name){r.trap=name;continue;}
      if(text==='timeout'&&/gc=|trials=(?:1000000|[1-9]) |arena=/.test(t))return {kind:'slow',...r,compiled:text};
      if(r.compiled===undefined||r.compiled===r.interpreter){r.compiled=text;plan=t;}
      if(text!==r.interpreter)(r.settings??=[]).push(t||'default');
    }
  }
  if(STRESS&&only!=='engine'&&only!=='compiler')r.stress=blood(STRESS,'baseline',rough);
  // How deep a stack goes is the engine's own business; the two Blood
  // modes must still agree about it exactly.
  const deep=r.interpreter.includes('Maximum call stack')||r.interpreter.includes('RangeError');
  // A collection at every other exit is slow by itself, not a hang.
  if(r.stress==='timeout'&&(r.compiled===undefined||r.compiled===r.interpreter))return {kind:'slow',...r};
  // A limit only the tier reaches is a finding (C3); one everybody reaches is not.
  const full=t=>!!t&&/Page memory limit|heap limit exceeded/.test(t);
  if(full(r.interpreter))return {kind:'memory',...r};
  if(full(r.stress)&&!full(r.compiled))return {kind:'memory',...r};
  let engine=bad(r.interpreter)||r.node!==undefined&&!deep&&plain(r.interpreter)!==plain(r.node);
  // Recursion through a callback goes to another depth once the method is
  // bytecode (C4). Such programs are told by node on half the stack.
  if(r.compiled!==undefined&&r.compiled!==r.interpreter&&r.compiled!=='timeout'&&!host&&!src.startsWith('//realms')&&confirm(src,984)!==confirm(src,492))
    return {kind:'compiler-depth',engine,...r,plan};
  if(engine&&src.startsWith('//realms')&&!bad(r.interpreter)&&process.env.CHROME){
    // The stand-in for frames is not a browser. Chrome decides.
    r.node=await page(src)??r.node;
    if(plain(r.node)===plain(r.interpreter))engine=false;
  }
  if(engine&&!host&&!src.startsWith('//realms')&&!bad(r.interpreter)&&(only==='engine'||[r.compiled,r.stress].every(t=>t===undefined||t===r.interpreter))){
    const again=confirm(src,984);
    if(again===plain(r.interpreter))return {kind:'ok',...r};
    if(confirm(src,492)!==again)return {kind:'depth',...r};
  }
  const kind=r.compiled!==undefined&&r.compiled!==r.interpreter?'compiler':
    r.stress!==undefined&&r.stress!==r.interpreter?'stress':engine?'engine':'ok';
  if(r.trap&&kind==='ok')return {kind:'trap-'+r.trap,engine,...r};
  return {kind,engine,...r,plan,...(STRESS?{rough}:{})};
}
const make=seed=>{
  // One in six from the old generator, whose single loops stress guards.
  if(seed%6===5){const p=generate(seed,{},96);return {...p,kinds:p.kinds.map(k=>'v1:'+k),src:p.src+'()'};}
  return program(seed,JSON.parse(process.env.WEIGHTS||'{}'));
};

// Same difference, for reducing: which sides disagree and how each ended.
const form=t=>t===undefined?'':t==='timeout'?'timeout':t.startsWith('throw:')?plain(t):t.startsWith('crash:')?t.slice(0,60).replace(/\d{3,}/g,'N'):'value';
function signature(r){
  const other=r.kind==='engine'?plain(r.node):r.kind==='stress'?r.stress:r.compiled;
  // Notes alone differing must not turn into a value difference, or back.
  const notes=r.kind!=='engine'&&other!==undefined&&plain(other)===plain(r.interpreter);
  return [r.kind,form(r.interpreter),form(other),notes].join('|');
}
export async function reduce(src,limit=2500,seed=0){
  let result=await check(src,undefined,400,seed);
  if(!['engine','compiler','stress'].includes(result.kind))return {src,tests:1,...result,unstable:true};
  const only=result.kind,sig=signature(result),tried=new Set([src]);
  if(only==='compiler')pinned=result.plan;
  let tests=0;
  async function accept(t){
    t=t.trim();
    for(const mark of ['//host only','//realms'])if(src.startsWith(mark)&&!t.startsWith(mark))return false;
    if(t.length>=src.length||tried.has(t))return false;
    tried.add(t);
    try{ast(t);}catch{return false;}
    tests++;
    const r=await check(t,only,60,seed);
    if(r.kind!==only||signature(r)!==sig)return false;
    result=r;src=t;if(process.env.BEST)fs.writeFileSync(process.env.BEST,src);return true;
  }
  const until=Date.now()+1000*(process.env.SECONDS||1e6);
  for(let changed=true;changed&&tests<limit&&Date.now()<until;){
    changed=false;
    // Resume near an accepted edit; whole passes repeat until nothing helps.
    for(let from=0;from>=0;){
      let k=0,hit=-1;
      for(const edit of edits(src)){
        if(k++<from)continue;
        if(tests>=limit||Date.now()>until)break;
        if(await accept(edit)){hit=Math.max(0,k-1);break;}
      }
      from=hit;
      if(hit>=0)changed=true;
    }
  }
  await accept(src.split('\n').map(s=>s.trim()).filter(Boolean).join('\n'));
  pinned=undefined;
  const again=await check(src,undefined,400,seed);
  return {src,tests,...again,unstable:signature(again)!==sig};
}

const [cmd,first='0',count='1',out='jsfuzz-browser',jobs=String(os.availableParallelism())]=process.argv.slice(2);
if(process.argv[1]===fileURLToPath(import.meta.url)){
  if(cmd==='show')console.log(make(+first).src);
  else if(cmd==='check'){const r=await check(fs.readFileSync(first,'utf8'),undefined,3000);for(const [k,v] of Object.entries(r))console.log(k.padEnd(12),v);}
  else if(cmd==='recheck'){
    // What earlier runs recorded, on this binary: recheck DIR... SETTINGS as usual.
    const seen=new Map();
    for(const d of process.argv.slice(3))for(const n of fs.readdirSync(d))if(n.startsWith('worker-')&&fs.existsSync(path.join(d,n,'failures.jsonl')))
      for(const l of fs.readFileSync(path.join(d,n,'failures.jsonl'),'utf8').split('\n').slice(0,-1)){const r=JSON.parse(l);if(r.kind.startsWith('compiler')||r.trap)seen.set(r.seed,r);}
    const list=[...seen.values()],count={};
    for(const [i,r] of list.entries()){
      if(i%(+process.env.SHARDS||1)!==(+process.env.SHARD||0))continue;
      const x=await check(r.src,undefined,800,r.seed),k=x.kind==='compiler'&&plain(x.compiled)===plain(x.interpreter)?'compiler-notes':x.kind;
      count[k]=(count[k]||0)+1;
      if(k.startsWith('compiler'))console.log(k,r.seed,r.kinds.join(),(x.settings||[]).join(' | '),'|',x.interpreter.slice(0,50).replace(/\n/g,' '),'|',(x.compiled||'').slice(0,50).replace(/\n/g,' '));
    }
    console.log(count);
  }
  else if(cmd==='reduce'){const r=await reduce(fs.readFileSync(first,'utf8'),+(process.env.LIMIT||2500),+(process.env.SEED||0));console.error({...r,src:undefined});console.log(r.src);}
  else if(cmd==='worker'){
    const id=+first,stride=+jobs,mine=path.join(out,'worker-'+id),state=mine+'/stats.json';
    fs.mkdirSync(mine,{recursive:true});
    // Restarting the same run carries on where each worker stopped.
    const stats=fs.existsSync(state)?JSON.parse(fs.readFileSync(state)):{next:id,done:0,runs:{},kinds:{},results:{}};
    const save=()=>{fs.writeFileSync(mine+'/tmp',JSON.stringify(stats));fs.renameSync(mine+'/tmp',state);};
    const stop=path.join(out,'STOP');
    let turns=0;
    for(let i=stats.next;i<+count&&!fs.existsSync(stop);i+=stride){
      const p=make(+process.env.START+i);
      // Node's ShadowRealm sometimes aborts the process. Do not come back to such a program.
      if(p.src.includes('ShadowRealm')){stats.next=i+stride;save();}
      let r=await check(p.src,undefined,400,p.seed);
      // Loads and timers can race. Only what repeats is a finding; the rest is kept apart.
      if(['compiler','stress','engine'].includes(r.kind)){
        const twice=await check(p.src,undefined,400,p.seed);
        if(twice.kind!==r.kind){fs.appendFileSync(mine+'/flaky.jsonl',JSON.stringify({...p,first:r,twice})+'\n');r={...twice,kind:'flaky'};}
      }
      if(r.slower){stats.slower=(stats.slower||0)+1;fs.appendFileSync(mine+'/slower.jsonl',JSON.stringify({...p,slower:r.slower})+'\n');}
      if(r.interpreter?.startsWith('throw:'))for(const k of p.kinds)(stats.ended??={})[k]=(stats.ended[k]||0)+1;
      stats.done++;stats.next=i+stride;
      for(const k of p.kinds)stats.kinds[k]=(stats.kinds[k]||0)+1;
      for(const k of ['node','interpreter','compiled','stress'])if(r[k]!==undefined)stats.runs[k==='node'&&p.kinds.includes('host')?'chrome':k]=(stats.runs[k==='node'&&p.kinds.includes('host')?'chrome':k]||0)+(k==='compiled'&&settings[0]!=='seed'?settings.length:1);
      // Only a message, a stack or a depth differs, not a value.
      if(r.kind==='compiler'&&plain(r.compiled)===plain(r.interpreter))r.kind='compiler-notes';
      stats.results[r.kind]=(stats.results[r.kind]||0)+1;
      if(r.kind==='slow'&&(r.compiled==='timeout'||r.stress==='timeout'))r.kind='ok';
      if(!['ok','invalid','depth','flaky','compiler-depth'].includes(r.kind)&&!r.kind.startsWith('trap-'))fs.appendFileSync(mine+'/failures.jsonl',JSON.stringify({...p,...r})+'\n');
      if(stats.done%50===0)save();
      // V8 gives contexts back late. Start afresh before that adds up.
      if(++turns===1000){save();await chrome?.close();process.exit(75);}
    }
    save();
    await chrome?.close();
  } else if(cmd==='run'){
    fs.mkdirSync(out,{recursive:true});
    fs.writeFileSync(out+'/config.json',JSON.stringify({first,count,jobs,BROWSER,STRESS,TIERED,MODE,settings,harsh:STRESS&&harsh,weights:process.env.WEIGHTS}));
    let crashes=0;
    const start=j=>fork(fileURLToPath(import.meta.url),['worker',j,count,out,jobs],{execArgv:['--experimental-shadow-realm','--no-warnings'],env:{...process.env,START:first}})
      .on('exit',(code,signal)=>{if(code===75||(code||signal)&&crashes++<500){if(code!==75)console.error('worker',j,code,signal,'restarted');start(j);}else if(code!==0){console.error('worker failed',j,code,signal);process.exitCode=1;}});
    for(let j=0;j<+jobs;j++)start(j);
  } else if(cmd==='stats'){
    const total={done:0,runs:{},results:{},kinds:{},ended:{}};
    for(const name of fs.readdirSync(first)){
      const f=path.join(first,name,'stats.json');
      if(!fs.existsSync(f))continue;
      const s=JSON.parse(fs.readFileSync(f));
      total.done+=s.done;
      for(const k of ['runs','results','kinds','ended'])for(const [x,n] of Object.entries(s[k]||{}))total[k][x]=(total[k][x]||0)+n;
    }
    console.log(total);
  } else if(cmd==='triage'){
    // MAX per signature keeps one common cause from eating the whole budget.
    const dest=path.join(first,'reduced'),done=dest+'/seeds.jsonl',max=+(process.env.MAX||6),want=process.env.KIND;
    fs.mkdirSync(dest,{recursive:true});
    const lines=f=>fs.existsSync(f)?fs.readFileSync(f,'utf8').split('\n').slice(0,-1).map(s=>JSON.parse(s)):[];
    const seen=new Set(lines(done).map(x=>x.seed)),per={};
    const all=fs.readdirSync(first).filter(n=>n.startsWith('worker-')).flatMap(n=>lines(path.join(first,n,'failures.jsonl')));
    all.sort((a,b)=>a.src.length-b.src.length);
    const mine=(+process.env.SHARD||0),of=(+process.env.SHARDS||1);
    for(const [n,p] of all.entries()){
      if(n%of!==mine||seen.has(p.seed)||want&&!p.kind.startsWith(want)||['slow','memory','depth'].includes(p.kind))continue;
      const sig=signature(p);
      if((per[sig]=(per[sig]||0)+1)>max)continue;
      const r=await reduce(p.src,+(process.env.LIMIT||2500),p.seed);
      if(['depth','ok','memory','slow'].includes(r.kind)){fs.appendFileSync(done,JSON.stringify({seed:p.seed,id:r.kind})+'\n');console.log('seed',p.seed,'now',r.kind);continue;}
      const id=createHash('sha256').update(r.kind+r.src).digest('hex').slice(0,12);
      const known=fs.existsSync(path.join(dest,id+'.js'));
      if(!known){
        fs.writeFileSync(path.join(dest,id+'.js'),r.src+'\n');
        fs.writeFileSync(path.join(dest,id+'.json'),JSON.stringify({...r,seed:p.seed},null,2));
        console.log(`\n== ${id} seed ${p.seed} ${r.kind}${r.settings?' ['+r.settings.join(' | ')+']':''}${r.unstable?' UNSTABLE':''} (${r.tests} tests)\n${r.src}`);
        for(const k of ['interpreter','compiled','stress','node'])if(r[k]!==undefined)console.log('  '+k+':',r[k].slice(0,300));
      }
      fs.appendFileSync(done,JSON.stringify({seed:p.seed,id})+'\n');
    }
  }
  await chrome?.close();
}
