import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fork} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {generate} from './generate.mjs';
import {check} from './oracle.mjs';

const [cmd,first='0',count='1',out='jsfuzz-out',jobs=String(os.availableParallelism())]=process.argv.slice(2);
const make=seed=>generate(seed,JSON.parse(process.env.WEIGHTS||'{}'),Number(process.env.HEAT||96));
if(cmd==='generate') console.log(make(+first).src);
else if(cmd==='check') console.log(check(fs.readFileSync(first,'utf8').trim(),true));
else if(cmd==='worker'){
  const id=+first, stride=+jobs;
  const stats={done:0,kinds:{},results:{},counters:[],last:null};
  const dir=path.join(out,'worker-'+id);
  fs.mkdirSync(dir,{recursive:true});
  const save=()=>{
    fs.writeFileSync(dir+'/tmp',JSON.stringify(stats));
    fs.renameSync(dir+'/tmp',dir+'/stats.json');
  };
  for(let i=id;i<+count;i+=stride){
    const p=make(Number(process.env.START)+i);
    const r=check(p.src);
    stats.done++;stats.last=p.seed;
    for(const k of p.kinds)stats.kinds[k]=(stats.kinds[k]||0)+1;
    stats.results[r.kind]=(stats.results[r.kind]||0)+1;
    r.counters?.forEach((n,j)=>stats.counters[j]=(stats.counters[j]||0)+n);
    if(r.kind!=='ok')fs.appendFileSync(dir+'/failures.jsonl',JSON.stringify({...p,...r})+'\n');
    if(stats.done%100===0)save();
  }
  save();
} else if(cmd==='run'){
  if(![first,count,jobs].every(x=>Number.isSafeInteger(+x)&&+x>=0)||+jobs<1||+first + +count>2**32)throw Error('invalid range');
  fs.mkdirSync(out,{recursive:false});
  fs.writeFileSync(out+'/config.json',JSON.stringify({first,count,jobs,weights:process.env.WEIGHTS,heat:process.env.HEAT,
    rounds:process.env.ROUNDS,bin:process.env.JSBENCH,args:process.env.BASELINE_ARGS}));
  for(let j=0;j<+jobs;j++) {
    fork(fileURLToPath(import.meta.url),['worker',j,count,out,jobs],{env:{...process.env,START:first}})
      .on('exit',(code,signal)=>{if(code!==0){console.error('worker failed',j,code,signal);process.exitCode=1;}});
  }
} else if(cmd==='stats'){
  const total={done:0,kinds:{},results:{},counters:[]};
  for(const name of fs.readdirSync(first)){
    const f=path.join(first,name,'stats.json');
    if(!fs.existsSync(f))continue;
    const s=JSON.parse(fs.readFileSync(f));
    total.done+=s.done;
    for(const k of ['kinds','results','counters'])for(const [x,n] of Object.entries(s[k]))total[k][x]=(total[k][x]||0)+n;
  }
  console.log(total);
} else console.error('run START COUNT NEW_DIR [JOBS] | stats DIR | generate SEED | check FILE');
