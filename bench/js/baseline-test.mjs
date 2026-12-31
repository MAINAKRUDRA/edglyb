// Integration tests for the privileged entry. Unlike engine unit tests,
// these require Linux x64 and permission to publish executable code.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Code outlives runtimes, and runtimes hold more than one realm.
if (process.argv[3] !== "cases") for (const mode of ['lifetime', 'realms'])
  console.log('ok', mode, execFileSync(process.argv[2], [mode], {encoding:'utf8'}).trim());

const dir = mkdtempSync(join(tmpdir(), 'baseline-test-'));
const cases = [
  ['overflow', '()=>2147483647 + 1'],
  ['signed zero', '()=>{let x=-1;return 1/(x*0)}'],
  ['unordered', '()=>{let x=0/0;return x<1 || x>=1 ? 1:0}'],
  ['mixed', '()=>{let t=0.25;for(let i=1000;i>0;i--)t=t*0.5+i;return t}'],
  ['dense', '()=>{let a=[1,2,3]; a[1]=7;return a[1]}'],
  ['holes', '()=>{let a=[1,,3];a[1]=2;return a[1]}'],
  ['bounds', '()=>{let a=[1];a[-1]=2;return a[-1]}'],
  ['frozen', '(()=>{let a=Object.freeze([3]);return ()=>{try {a[0]=4}catch(e){return a[0]}return 0}})()'],
  ['accessor', '(()=>{let o={get x(){return 7}};return ()=>o.x+1})()'],
  ['proxy', '(()=>{let o=new Proxy({},{get(){return 8}});return ()=>o.x+1})()'],
  ['call', '(()=>{function step(x){return x+1}return ()=>{let t=0;for(let i=0;i<800;i++)t=step(t);return t}})()'],
  ['throw', '(()=>{function bad(){throw 42}return ()=>{try{bad()}catch(e){return e}}})()'],
  ['native', '()=>Math.floor(4.5)+1'],
  ['missing', '(()=>{function sum(x,y){return y===undefined?x:0}return ()=>{let t=0;for(let i=0;i<100;i++)t+=sum(i);return t}})()'],
  ['extra', '(()=>{function sum(x){return arguments.length+x}return ()=>{let t=0;for(let i=0;i<100;i++)t+=sum(i,1,2);return t}})()'],
  ['method', '(()=>{class A{f(x){return x+this.n}}const a=new A;a.n=7;return ()=>{let t=0;for(let i=0;i<100;i++)t+=a.f(i);return t}})()'],
  ['constructor', '(()=>{function C(x){this.n=x;if(x>8)return {n:7}}return ()=>{let t=0;for(let i=0;i<100;i++)t+=new C(i).n;return t}})()'],
  ['closure', '(()=>{const add=x=>y=>x+y;return ()=>{let t=0;for(let i=0;i<100;i++)t+=add(i)(2);return t}})()'],
  ['recursive', '(()=>{function rec(x){return x?rec(x-1)+1:0}return ()=>rec(30)})()'],
  ['nested handlers', '(()=>{function check(i){if(i%7===0)throw i;return i}return ()=>{let n=0;for(let i=0;i<200;i++){try{n+=check(i)}catch(e){n-=e}finally{n++}}return n}})()'],
  ['nested cleanup', '(()=>{function check(x){try{if(x)throw 2;return 4}finally{x=3}}return ()=>{let n=0;for(let i=0;i<50;i++)try{n+=check(i&1)}catch(e){n+=e}return n}})()'],
  ['spread', '()=>{let x=[1,2,3], y=[0,...x];let [a,b=5,...r]=y;return a+b+r.length}'],
  ['primitive guards', '()=>{let z=0;for(let x of [true,false,null,undefined,0,1,{},[],NaN,"","x"]){if(x)z++;if(!x)z+=2;z+=typeof x==="string"?4:8}return z}'],
  ['shift and remainder', '()=>{let z=0;for(let i=1;i<2000;i++)z+=((i<<5)^(i>>3)^(i>>>2))%i;return z}'],
  ['prototype invalidation', '(()=>{const p={x:1},o=Object.create(p);return ()=>{let z=0;p.x=1;for(let i=0;i<100;i++){if(i===50){delete p.x;p.x=3}z+=o.x}return z}})()'],
  ['transition', '()=>{let n=0;for(let i=0;i<500;i++){let p={};p.x=i;n+=p.x}return n}'],
  ['builtin cooldown', '()=>{let m=new Map(),n=0;for(let i=0;i<500;i++){m.set(i,"AB");n+=m.get(i).toLowerCase().length}return n}'],
  ['scope spill', '(()=>{let '+Array.from({length:160},(_,i)=>'v'+i+'='+i).join(',')+';return ()=>{let t=v159;v159++;let n='+Array.from({length:160},(_,i)=>'v'+i).join('+')+';v159=t;return n}})()'],
  ['switch', '()=>{let x=0;for(let i=0;i<200;i++){switch(i%8){case 0:x+=1;break;case 1:x+=3;case 2:x-=1;break;case 3:x+=7;break;case 4:x+=4;break;case 5:x-=2;break;default:x++}}return x}'],
  ['switch strings', '()=>{let n=0;for(let i=0;i<100;i++){switch("key"+(i%7)){case "key0":n++;break;case "key1":n+=2;break;case "key2":n-=4;break;case "key3":n+=8;break;case "key4":n+=7;break;default:n+=3}}return n}'],
  ['leaf-to-caller', '(()=>{function f(i){return i?1:2}function g(i){return f(i)+1}return ()=>{let t=0;for(let i=0;i<500;i++)t+=g(i);return t}})()'],
  ['tail call from a leaf\'s caller', '(()=>{function clamp(v,a,b){if(v<a)return a;if(v>b)return b;return v}function step(a,b){let t=a+b;if(t&1)t+=3;else t-=1;return clamp(t,-1e6,1e6)}return ()=>{let s=0;for(let i=0;i<9000;i++)s=step(s,i&255);return s}})()'],
  ['another activation at the same depth', '(()=>{function a(o,i){let k=i*3;const v=b(o,i);return v+k+o.x}function b(o,i){let q=i+1;return q+o.y}function c(o,i){let z=i*7;return z-o.x+a(o,i)}const os=[{x:1,y:2},{y:1,x:2},{z:0,x:3,y:4},{w:0,x:5,y:6},{v:0,y:7,x:8},{u:0,x:9,y:1}];return ()=>{let t=0;for(let i=0;i<900;i++){t+=a(os[i%6],i);t+=b(os[i%5],i);t+=c(os[i%4],i)}return t}})()'],
  ['poll', '()=>{let x=0;for(let i=0;i<4096;i++)x+=i;return x}'],
];
try {
  for (const [name, expression] of cases) {
    const file = join(dir, 'case.js');
    const script = "'use strict';(" + expression + ')';
    writeFileSync(file, script);
    const line = execFileSync(process.argv[2], ['baseline', file, '3', 'gc'], {encoding:'utf8'});
    const fields = line.trim().split('\t');
    assert.equal(fields[0], String(eval(script)()), name);
    if (name === 'poll') assert.ok(+fields[11] > 0);
    if (name.startsWith('tail call')) assert.ok(+fields[8] < 600, 'tail calls stay native');
    if (name === 'call') assert.ok(+fields[13] > 2000 && +fields[14] > 2000);
    console.log('ok', name);
  }
} finally { rmSync(dir, {recursive:true}); }
