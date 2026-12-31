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

const BROWSER=process.env.BROWSER, STRESS=process.env.STRESS;
// Another binary or mode in place of the tier, as for defects.patch.
const TIERED=process.env.TIERED||BROWSER, MODE=process.env.MODE||'baseline';
const shm=fs.existsSync('/dev/shm')?'/dev/shm':os.tmpdir();
const dir=fs.mkdtempSync(path.join(shm,'jsfuzz-')), file=path.join(dir,'case.js');
process.on('exit',()=>fs.rmSync(dir,{recursive:true,force:true}));

function blood(bin,mode){
  const first=attempt(bin,mode);
  // A stalled host looks like a hang. Only a second one counts.
  return first==='timeout'&&mode!=='stress'?attempt(bin,mode):first;
}
function attempt(bin,mode){
  const r=spawnSync(bin,['eval','--html','','--script','@'+file],{encoding:'utf8',timeout:20000,killSignal:'SIGKILL',
    maxBuffer:1<<26,env:{PATH:process.env.PATH,HOME:dir,TZ:'UTC',BLOOD_JS_JIT:mode}});
  if(r.error&&r.error.code!=='ETIMEDOUT')throw r.error;
  if(r.status===0)return r.stdout;
  const text=r.stderr.replace(/^blood-browser: page 1: /,'').trim();
  if(r.signal==='SIGKILL'||text.includes('execution timed out'))return 'timeout';
  if(text.startsWith('script_error:'))return 'throw:'+text.slice(14);
  return 'crash:'+(r.signal||r.status)+':'+text.slice(0,300);
}
async function node(src,ms){
  const show=v=>v===undefined?'null':typeof v==='string'?v:JSON.stringify(v)??'null';
  try{
    let v=vm.runInNewContext(src,{length:0,setTimeout},{timeout:ms});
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
// Drop the notes: engine specific text, only for the Blood modes.
function plain(text){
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
export async function check(src,only,ms=400){
  // Programs using the page have no reference but the interpreter.
  const host=src.startsWith('//host only');
  const r=host?{}:{node:await node(src,ms)};
  if(r.node==='timeout'||r.node==='throw:SyntaxError')return {kind:'invalid',...r};
  fs.writeFileSync(file,src);
  r.interpreter=blood(BROWSER,'0');
  if(r.interpreter==='timeout'){
    if(only)return {kind:'slow',...r};
    r.compiled=blood(TIERED,MODE);
    return {kind:'slow',...r};
  }
  if(only!=='engine'&&only!=='stress')r.compiled=blood(TIERED,MODE);
  if(STRESS&&only!=='engine'&&only!=='compiler')r.stress=blood(STRESS,'stress');
  // How deep a stack goes is the engine's own business; the two Blood
  // modes must still agree about it exactly.
  const deep=r.interpreter.includes('Maximum call stack')||r.interpreter.includes('RangeError');
  // A collection at every other exit is slow by itself, not a hang.
  if(r.stress==='timeout'&&(r.compiled===undefined||r.compiled===r.interpreter))return {kind:'slow',...r};
  if([r.interpreter,r.compiled,r.stress].some(t=>t&&/Page memory limit|heap limit exceeded/.test(t)))return {kind:'memory',...r};
  const engine=bad(r.interpreter)||!host&&!deep&&plain(r.interpreter)!==plain(r.node);
  if(engine&&!bad(r.interpreter)&&(only==='engine'||[r.compiled,r.stress].every(t=>t===undefined||t===r.interpreter))){
    const again=confirm(src,984);
    if(again===plain(r.interpreter))return {kind:'ok',...r};
    if(confirm(src,492)!==again)return {kind:'depth',...r};
  }
  const kind=r.compiled!==undefined&&r.compiled!==r.interpreter?'compiler':
    r.stress!==undefined&&r.stress!==r.interpreter?'stress':engine?'engine':'ok';
  return {kind,engine,...r};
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
export async function reduce(src,limit=2500){
  let result=await check(src);
  if(!['engine','compiler','stress'].includes(result.kind))return {src,tests:1,...result,unstable:true};
  const only=result.kind,sig=signature(result),tried=new Set([src]);
  let tests=0;
  async function accept(t){
    t=t.trim();
    if(src.startsWith('//host only')&&!t.startsWith('//host only'))return false;
    if(t.length>=src.length||tried.has(t))return false;
    tried.add(t);
    try{ast(t);}catch{return false;}
    tests++;
    const r=await check(t,only,60);
    if(r.kind!==only||signature(r)!==sig)return false;
    result=r;src=t;return true;
  }
  for(let changed=true;changed&&tests<limit;){
    changed=false;
    // Resume near an accepted edit; whole passes repeat until nothing helps.
    for(let from=0;from>=0;){
      let k=0,hit=-1;
      for(const edit of edits(src)){
        if(k++<from)continue;
        if(tests>=limit)break;
        if(await accept(edit)){hit=Math.max(0,k-1);break;}
      }
      from=hit;
      if(hit>=0)changed=true;
    }
  }
  await accept(src.split('\n').map(s=>s.trim()).filter(Boolean).join('\n'));
  const again=await check(src);
  return {src,tests,...again,unstable:signature(again)!==sig};
}

const [cmd,first='0',count='1',out='jsfuzz-browser',jobs=String(os.availableParallelism())]=process.argv.slice(2);
if(process.argv[1]===fileURLToPath(import.meta.url)){
  if(cmd==='show')console.log(make(+first).src);
  else if(cmd==='check'){const r=await check(fs.readFileSync(first,'utf8'),undefined,3000);for(const [k,v] of Object.entries(r))console.log(k.padEnd(12),v);}
  else if(cmd==='reduce'){const r=await reduce(fs.readFileSync(first,'utf8'));console.error({...r,src:undefined});console.log(r.src);}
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
      let r=await check(p.src);
      stats.done++;stats.next=i+stride;
      for(const k of p.kinds)stats.kinds[k]=(stats.kinds[k]||0)+1;
      for(const k of ['node','interpreter','compiled','stress'])if(r[k]!==undefined)stats.runs[k]=(stats.runs[k]||0)+1;
      stats.results[r.kind]=(stats.results[r.kind]||0)+1;
      if(r.kind==='slow'&&(r.compiled==='timeout'||r.stress==='timeout'))r.kind='ok';
      if(!['ok','invalid','depth'].includes(r.kind))fs.appendFileSync(mine+'/failures.jsonl',JSON.stringify({...p,...r})+'\n');
      if(stats.done%50===0)save();
      // V8 gives contexts back late. Start afresh before that adds up.
      if(++turns===1000){save();process.exit(75);}
    }
    save();
  } else if(cmd==='run'){
    fs.mkdirSync(out,{recursive:true});
    fs.writeFileSync(out+'/config.json',JSON.stringify({first,count,jobs,BROWSER,STRESS,TIERED,MODE,weights:process.env.WEIGHTS}));
    let crashes=0;
    const start=j=>fork(fileURLToPath(import.meta.url),['worker',j,count,out,jobs],{env:{...process.env,START:first}})
      .on('exit',(code,signal)=>{if(code===75||signal&&crashes++<20){if(signal)console.error('worker',j,signal,'restarted');start(j);}else if(code!==0){console.error('worker failed',j,code,signal);process.exitCode=1;}});
    for(let j=0;j<+jobs;j++)start(j);
  } else if(cmd==='stats'){
    const total={done:0,runs:{},results:{},kinds:{}};
    for(const name of fs.readdirSync(first)){
      const f=path.join(first,name,'stats.json');
      if(!fs.existsSync(f))continue;
      const s=JSON.parse(fs.readFileSync(f));
      total.done+=s.done;
      for(const k of ['runs','results','kinds'])for(const [x,n] of Object.entries(s[k]))total[k][x]=(total[k][x]||0)+n;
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
      if(n%of!==mine||seen.has(p.seed)||want&&p.kind!==want||['slow','memory','depth'].includes(p.kind))continue;
      const sig=signature(p);
      if((per[sig]=(per[sig]||0)+1)>max)continue;
      const r=await reduce(p.src,+(process.env.LIMIT||2500));
      if(['depth','ok','memory','slow'].includes(r.kind)){fs.appendFileSync(done,JSON.stringify({seed:p.seed,id:r.kind})+'\n');console.log('seed',p.seed,'now',r.kind);continue;}
      const id=createHash('sha256').update(r.kind+r.src).digest('hex').slice(0,12);
      const known=fs.existsSync(path.join(dest,id+'.js'));
      if(!known){
        fs.writeFileSync(path.join(dest,id+'.js'),r.src+'\n');
        fs.writeFileSync(path.join(dest,id+'.json'),JSON.stringify({...r,seed:p.seed},null,2));
        console.log(`\n== ${id} seed ${p.seed} ${r.kind}${r.unstable?' UNSTABLE':''} (${r.tests} tests)\n${r.src}`);
        for(const k of ['interpreter','compiled','stress','node'])if(r[k]!==undefined)console.log('  '+k+':',r[k].slice(0,300));
      }
      fs.appendFileSync(done,JSON.stringify({seed:p.seed,id})+'\n');
    }
  }
}
