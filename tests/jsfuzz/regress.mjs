import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const [browser,probe]=process.argv.slice(2);
if(!browser||!fs.existsSync(browser)||probe&&!fs.existsSync(probe)){console.error('usage: regress.sh BROWSER [JSPROBE]');process.exit(2);}
const root=path.join(path.dirname(fileURLToPath(import.meta.url)),'cases');
const LIMIT=20000,settings=[['off','0',''],['default','baseline',''],['exit=0','baseline','exit=0'],['heat=1 exit=0','baseline','heat=1 exit=0']];
// EXTRA="poison=1 heat=1 exit=0;..." adds settings.
for(const t of (process.env.EXTRA||'').split(';').filter(Boolean))settings.push([t,'baseline',t]);
const home=fs.mkdtempSync(path.join(os.tmpdir(),'jsfuzz-regress-'));
process.on('exit',()=>fs.rmSync(home,{recursive:true,force:true}));

const files=dir=>fs.existsSync(path.join(root,dir))?fs.readdirSync(path.join(root,dir),{withFileTypes:true}).flatMap(f=>f.isDirectory()?files(dir+'/'+f.name):f.name.endsWith('.js')?[dir+'/'+f.name]:[]):[];
const cases=['compiler','engine','probes',...(probe?['direct']:[])].flatMap(files).sort();
const answers=JSON.parse(fs.readFileSync(path.join(root,'answers.json'),'utf8'));
// case, how it may fail (answer, timeout, trap), why
const known=new Map(fs.readFileSync(path.join(root,'known.txt'),'utf8').split('\n').filter(l=>l.trim()&&!l.startsWith('#')).map(l=>{const [name,how,...why]=l.trim().split(/\s+/);return [name,{how:how.split(','),why:why.join(' ')}];}));
for(const name of known.keys())if(!fs.existsSync(path.join(root,name))){console.error('cases/known.txt names a case that is not there: '+name);process.exit(2);}

function run(name,[,mode,tier]){
  const file=path.join(root,name),direct=name.startsWith('direct/');
  let bin=browser,args=['eval','--html','','--script','@'+file];
  if(direct){const list=path.join(home,name.replace(/\W/g,'_')+mode+tier.replace(/\W/g,'_'));fs.writeFileSync(list,[file,'eval','','',''].join('\t')+'\n');bin=probe;args=[list];}
  return new Promise(done=>{
    const c=spawn(bin,args,{env:{PATH:process.env.PATH,HOME:home,TZ:'UTC',BLOOD_JS_JIT:mode,BLOOD_JS_TIER:tier},stdio:['ignore','pipe','pipe'],detached:true});
    let out='',err='',late=false;
    const timer=setTimeout(()=>{late=true;try{process.kill(-c.pid,'SIGKILL');}catch{}},LIMIT);
    c.stdout.on('data',d=>out+=d);c.stderr.on('data',d=>err+=d);
    c.on('error',e=>{clearTimeout(timer);done({how:'trap',text:String(e)});});
    c.on('close',(code,signal)=>{
      clearTimeout(timer);
      // The probe prints nanoseconds and the answer as JSON.
      if(direct&&out)try{out=JSON.parse(out.slice(out.indexOf('\t')+1)).replace(/^result: /,'');}catch{}
      const text=(out||err).trim();
      if(late||/Script execution timed out/.test(text)||direct&&text==='limit')done({how:'timeout',text:late?`nothing after ${LIMIT/1000} s`:'the script deadline'});
      else if(signal||/blood trap/.test(err)||code!==0&&!/script_error:/.test(err))done({how:'trap',text:(signal||'exit '+code)+' '+err.trim().split('\n')[0]});
      else done({text});
    });
  });
}
const short=t=>{t=t.replace(/\s+/g,' ');return t.length>110?t.slice(0,110)+'...':t;};
function judge(name,r){
  const bad=[],want=answers[name];
  settings.forEach(([label],i)=>{
    const x=r[i];
    if(x.how)bad.push({label,how:x.how,say:x.text});
    else if(want&&x.text!==JSON.stringify(want.answer)&&x.text!==want.answer)bad.push({label,how:'answer',say:`${short(x.text)} for ${want.from}'s ${short(String(want.answer))}`});
    else if(i&&!r[0].how&&x.text!==r[0].text){let k=0;while(x.text[k]===r[0].text[k])k++;k=Math.max(0,k-20);bad.push({label,how:'answer',say:`${short(x.text.slice(k))} for ${short(r[0].text.slice(k))} with the tier off`});}
  });
  return bad;
}
const results=new Map(cases.map(n=>[n,[]])),work=cases.flatMap(n=>settings.map((s,i)=>[n,s,i]));
let late=0;
await Promise.all(Array.from({length:Math.min(8,os.availableParallelism())},async()=>{for(let w;w=work.shift();){
  // A build that hangs everywhere is told in a minute, not in twenty.
  const x=late>12?{how:'timeout',text:'not run, too many others timed out'}:await run(w[0],w[1]);
  if(x.how==='timeout'&&!known.get(w[0])?.how.includes('timeout'))late++;
  results.get(w[0])[w[2]]=x;
}}));
// A busy machine can be late once. Alone and late again is the program's doing.
if(late<=4)for(const [n,r] of results)for(const [i,s] of settings.entries())if(r[i].how==='timeout'&&!known.get(n)?.how.includes('timeout'))r[i]=await run(n,s);

let failing=0;const expected=[],passing=[];
for(const [name,r] of results){
  const bad=judge(name,r),k=known.get(name);
  if(!bad.length){if(k)passing.push(name);continue;}
  const others=k?bad.filter(b=>!k.how.includes(b.how)):bad;
  if(!others.length){expected.push(`known    ${name}: ${k.why}`);continue;}
  failing++;
  console.log(`FAIL     ${name}: `+others.map(b=>`[${b.label}] ${b.how}: ${short(b.say)}`).join('; ')+(k?' (known to fail, but not like this)':''));
}
for(const l of expected)console.log(l);
for(const n of passing)console.log(`PASSES   ${n}: now passing, take it off the list (cases/known.txt)`);
console.log(`cases ${cases.length}, failing ${failing}`);
process.exitCode=failing?1:0;
