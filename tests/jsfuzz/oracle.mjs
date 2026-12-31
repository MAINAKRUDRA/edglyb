import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import vm from 'node:vm';
import os from 'node:os';
import path from 'node:path';

const bin = process.env.JSBENCH || '/tmp/jsbench';
const args = JSON.parse(process.env.BASELINE_ARGS || '[]');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jsfuzz-'));
const file = path.join(dir,'case.js');
process.on('exit',()=>fs.rmSync(dir,{recursive:true,force:true}));

function decode(bits) {
  const x = BigInt(bits);
  if (x >> 48n === 0xfff9n) return String(BigInt.asIntN(32,x));
  if (x >> 48n === 0xfffan) return ['undefined','null','false','true','empty'][Number(x&0xffffffffn)] ?? bits;
  if (x >> 48n > 0xfffan) return 'bits:'+bits;
  const buf=Buffer.alloc(8);
  buf.writeBigUInt64LE(x);
  const n=buf.readDoubleLE();
  return Object.is(n,-0)?'-0':String(n);
}
function run(argv) {
  return spawnSync(bin,argv,{encoding:'utf8',timeout:3000,killSignal:'SIGKILL',
    env:{...process.env,BLOOD_JS_JIT:'0'}});
}
function plain(src) {
  fs.writeFileSync(file, src+'()');
  const r=run(['1',file]);
  if(r.status!==0) return 'driver:'+(r.signal||r.status);
  const [,ns,,text]=r.stdout.trimEnd().split('\t');
  return (ns==='0'?'throw:':'')+JSON.parse(text);
}
export function check(src, reducing=false) {
  let node;
  try {
    // All generated state is function local. Indirect eval gives script
    // (not ES module) strictness. Shrinks may remove loop termination.
    const f=reducing ? vm.runInNewContext(src+'()',{}, {timeout:60}) : (0,eval)(src)();
    if (typeof f !== 'number' && typeof f !== 'string') return {kind:'invalid'};
    node=String(f);
  } catch(e) { return {kind:'invalid',detail:String(e)}; }
  fs.writeFileSync(file,src);
  const r=run(['baseline',file,process.env.ROUNDS||'1',...args]);
  if(r.error && r.error.code!=='ETIMEDOUT') throw r.error;
  let interpreter, compiled, detail, counters;
  const diff=/mismatch: (\d+) != (\d+)/.exec(r.stderr);
  if(r.status===0) {
    // measure() only prints this after SameValue(expected,result).
    const [answer,...fields]=r.stdout.trimEnd().split('\t');
    if(fields.length<11) throw Error('unrecognized jsbench output: '+r.stdout);
    interpreter=compiled=answer;
    counters=fields.slice(5).map(Number);
  } else if(diff) {
    interpreter=decode(diff[1]); compiled=decode(diff[2]);
    detail=diff[0];
  } else {
    interpreter=plain(src);
    compiled=r.status===3?'refused':r.status===6?'throw:'+r.stderr.trim():('driver:'+(r.signal||r.status));
    detail=r.stderr.slice(0,500);
  }
  const unavailable=compiled==='refused'||compiled.startsWith('driver:');
  const kind=unavailable ? compiled==='refused'?'refused':'driver' :
    interpreter.startsWith('throw:')?'engine':
    interpreter!==compiled?'compiler':interpreter!==node?'engine':'ok';
  return {kind,interpreter,compiled,node,detail,counters};
}
