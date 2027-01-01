// Integration tests for the privileged entry. Unlike engine unit tests,
// these require Linux x64 and permission to publish executable code.
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Every run enters over a poisoned stack: see poison_entry in tier_driver.blood.
process.env.BLOOD_JS_TIER = (process.env.BLOOD_JS_TIER ?? '') + ' poison=1';

// Code outlives runtimes, and runtimes hold more than one realm.
// `cases` leaves these out; any other word picks cases by name.
if (!process.argv[3]) for (const mode of ['lifetime', 'realms'])
  console.log('ok', mode, execFileSync(process.argv[2], [mode], {encoding:'utf8'}).trim());

const dir = mkdtempSync(join(tmpdir(), 'baseline-test-'));
const cases = [
  ['overflow', '()=>2147483647 + 1'],
  // Built-ins add text and move all of it between two reads in compiled code, also below a callback.
  ['text moves', '()=>{let s="ab",w="\\u4e00",h=0;for(let i=0;i<4000;i++){s=(s+i).slice(-60).toUpperCase();w=(w+i).slice(-50).toUpperCase();h=(h*31+s.charCodeAt(i%s.length)+w.charCodeAt(i%w.length))|0;if(s.charAt(3)<"5")h++}return h}'],
  ['text moves in callbacks', '()=>{let s="start",h=0;const a=[1,2,3,4,5,6,7,8];const f=x=>{s=(s+"-"+x+h).slice(-90).toLowerCase();return s.charCodeAt(x)};for(let i=0;i<500;i++){const t=s;a.forEach(x=>{h=(h*33+f(x)+t.charCodeAt(x))|0});h=(h+t.charCodeAt(t.length-1)+"xay".replace(/a/,()=>f(2)).length)|0}return h}'],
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
  // `new` in the call stub: objects of any size, and classes.
  ['large constructors', '(()=>{function F5(i){this.a=i;this.b=1;this.c=2;this.d=3;this.e=i}function F9(i){this.a=i;this.b=1;this.c=2;this.d=3;this.e=i;this.f=5;this.g=6;this.h=7;this.i=i}return ()=>{let t=0,o;for(let i=0;i<400;i++){o=new F5(i);t+=o.a+o.e+Object.keys(o).length;o.z=i;t+=o.z;o=new F9(i);t+=o.i+o.h+(o.q===undefined?1:0)+JSON.stringify(o).length}return t}})()'],
  ['a constructor past the largest cell', `(()=>{function Big(i){${Array.from({length:130},(_,n)=>`this.p${n}=i+${n}`).join(';')}}return ()=>{let t=0;for(let i=0;i<200;i++){const o=new Big(i);t+=o.p0+o.p119+o.p120+o.p129}return t}})()`],
  ['classes', '(()=>{class P{constructor(x,y){this.x=x;this.y=y;this.z=0;this.u=1;this.v=2;this.w=x}sum(){return this.x+this.y+this.w}}class E{constructor(){}}return ()=>{let t=0;for(let i=0;i<400;i++){const p=new P(i,2);t+=p.sum()+(p instanceof P?1:0)+(p.constructor===P?1:0)+Object.keys(new E).length}return t}})()'],
  ['classes: fields, derived and returned', '(()=>{class F{a=1;constructor(x){this.b=this.a+x}}class B{constructor(x){this.x=x;if(x%3===0)return {x:-1};if(x%3===1)return 7}}class D extends B{constructor(x){super(x);this.y=new.target===D?1:2}}return ()=>{let t=0;for(let i=0;i<300;i++)t+=new F(i).b+new B(i).x+new D(i).y+(new D(i).x);return t}})()'],
  ['classes: one body, several evaluations', '(()=>{const make=n=>class{constructor(x){this.x=x}get k(){return n}};const all=[make(1),make(20),make(300)];return ()=>{let t=0;for(let i=0;i<600;i++){const C=all[i%3],o=new C(i);t+=o.k+(o instanceof C?1:0)+(o instanceof all[(i+1)%3]?5000:0)}return t}})()'],
  ['classes: called without new', '(()=>{class C{constructor(x){this.x=x}}const call=(f,x)=>{try{return f(x).x}catch(e){return e instanceof TypeError?1:100}};return ()=>{let t=0;for(let i=0;i<200;i++){t+=new C(i).x;t+=call(C,i);try{C.call({},1)}catch(e){t+=3}}return t}})()'],
  ['classes: another new.target', '(()=>{class A{constructor(){this.t=new.target===A?1:2}}class B extends A{}function O(){}return ()=>{let t=0;for(let i=0;i<200;i++){t+=new A().t+10*new B().t;const r=Reflect.construct(A,[],O);t+=r.t+(r instanceof O?100:0)+(r instanceof A?1000:0)}return t}})()'],
  ['a prototype replaced between calls', '(()=>{function G(i){this.a=i;this.b=1;this.c=2;this.d=3;this.e=4}G.prototype={k:1};return ()=>{let t=0;for(let i=0;i<300;i++){if(i%100===50)G.prototype={k:i};t+=new G(i).k}return t}})()'],
  // Members of literals that aren't all known beforehand.
  ['object literals with spread and computed names', '(()=>{const y=Symbol();function make(b,i,k){return {...b,a:i,[k]:i+1,[i&3]:5,[y]:i,a:i+2,n:k}}return ()=>{let t=0;const b={p:1,a:9};for(let i=0;i<400;i++){const o=make(b,i,"k"+(i%5));t+=o.a+o["k"+(i%5)]+o[i&3]+o[y]+Object.keys(o).join().length+b.a}return t}})()'],
  ['object literals: accessors and inherited names', '(()=>{let hits=0;Object.defineProperty(Object.prototype,"trap",{set(v){hits+=v},get(){return -1},configurable:true});Object.defineProperty(Object.prototype,"fixed",{value:3,writable:false,configurable:true});const none={};function make(i){return {...none,get g(){return 1},g:i,trap:i,fixed:i,["__proto__"]:i,toString:i}}return ()=>{let t=0;for(let i=0;i<300;i++){const o=make(i);t+=o.g+o.trap+o.fixed+o.__proto__+o.toString+Object.keys(o).length+(Object.getPrototypeOf(o)===Object.prototype?1:0);const q={...none,s:1,get s(){return i}};t+=q.s}return t+hits*100000}})()'],
  ['names made at run time', '(()=>{const w="the quick brown fox jumps over the lazy dog the end 7 12".split(" ");return ()=>{const m={},c=Object.create(null);for(let r=0;r<20;r++)for(const x of w){const k=x.toUpperCase();m[k]=(m[k]||0)+1;const j=x.slice(0,2);c[j]=(c[j]|0)+1;if(k.length+j.length<1)return 0}return JSON.stringify(m)+JSON.stringify(c)}})()'],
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
  ['tail calls with more and fewer arguments', '(()=>{function last(a,b,c,d){return a+(b===undefined?1:b)+(c===undefined?2:c)+(d===undefined?4:d)}function two(a,b){let u=a*2,v=b+1,w=u+v;return last(w,u)}function four(a){return last(a,a,a,a,a,a)}function none(a,b,c){let q=a+b+c;return two(q&255)|0}function pick(i){return i%3===0?two(i,1):i%3===1?four(i):none(i,1,2)}return ()=>{let s=0;for(let i=0;i<3000;i++)s=(s+pick(i))|0;return s}})()'],
  ['tail call from a leaf\'s caller', '(()=>{function clamp(v,a,b){if(v<a)return a;if(v>b)return b;return v}function step(a,b){let t=a+b;if(t&1)t+=3;else t-=1;return clamp(t,-1e6,1e6)}return ()=>{let s=0;for(let i=0;i<9000;i++)s=step(s,i&255);return s}})()'],
  ['script getters', '(()=>{let depth=0;class A{constructor(v){this.v=v}get x(){let a=this.v;if(a>5)a-=this.y;return a}get y(){try{if(this.v%7===0)throw this.v;return 2}catch(e){return e+this.z}finally{depth++}}get z(){return this.v?new A(this.v>>1).x:1}}const o={get a(){return [1,2].map(x=>x+this.b).join()},get b(){return depth&1}};return ()=>{let t=0;depth=0;for(let i=0;i<300;i++){const q=new A(i%23);t+=q.x*2+q.y+q.z;t+=o.a.length+Number(o.a[0])}return t+":"+depth}})()'],
  ['constructor results', '(()=>{class P{constructor(v){this.v=v;if(v%5===0)return {v:-1}}}class Q{constructor(v){this.v=v;if(v%3===0)return}}function R(v){this.v=v;if(v%4===0)return 7;if(v%4===1)return [v]}class S extends P{constructor(v){super(v);this.w=this.v+1}}class T extends P{constructor(v){super(v);if(v%6===0)return {w:3}}}return ()=>{let t=0,e=0;for(let i=0;i<400;i++){t+=new P(i).v+new Q(i).v;const r=new R(i);t+=Array.isArray(r)?r[0]:r.v;t+=new S(i).w;const x=new T(i);t+=x.w===undefined?x.v:x.w;try{P(i)}catch(q){e++}}return t+":"+e}})()'],
  ['driver tail calls', '(()=>{function deep(n,a){if(n===0)return a;return n&1?deep(n-1,a+n):wide(n-1,a,1,2,3)}function wide(n,a,b,c,d){return deep(n,a+b+c+d)}function viaTry(n){try{return deep(n,0)}finally{n++}}class C{static go(n){return deep(n,n)}}return ()=>{let t=0;for(let i=0;i<120;i++)t+=deep(i,0)+viaTry(i)+C.go(i)+[i].map(x=>deep(x,1))[0];return t}})()'],
  ['another activation at the same depth', '(()=>{function a(o,i){let k=i*3;const v=b(o,i);return v+k+o.x}function b(o,i){let q=i+1;return q+o.y}function c(o,i){let z=i*7;return z-o.x+a(o,i)}const os=[{x:1,y:2},{y:1,x:2},{z:0,x:3,y:4},{w:0,x:5,y:6},{v:0,y:7,x:8},{u:0,x:9,y:1}];return ()=>{let t=0;for(let i=0;i<900;i++){t+=a(os[i%6],i);t+=b(os[i%5],i);t+=c(os[i%4],i)}return t}})()'],
  // Runs of calls of built-ins: mixed with ones the driver's short loop does not make, with throws, with callbacks and getters
  // in between, from functions with and without calls of script functions.
  ['built-in after built-in', `(()=>{const words=['Amber','birch','Cedar','delta'],f=Math.max;function sub(x){let y=x;if(y&1)y++;return y}class T{get v(){let a=1;if(a)a=2;return a}}const t=new T;
    return ()=>{let n=0,out='';for(let i=0;i<700;i++){const w=words[i&3];const u=w.toLowerCase().indexOf('a')+w.toUpperCase().charCodeAt(i%5)+f.apply(null,[i&7,3])+f.call(null,i&3,2)+[3,1,2].map(x=>x*i).lastIndexOf(i);
    n=(n+u+w.charAt(9).length+sub(i)+Math.min(i&15,4)+t.v+'x'.repeat(i%3).length+(w.startsWith('b')?1:0))%100003;if(i%90===0){try{'a'.repeat(-1)}catch(e){n+=e instanceof RangeError?5:0}try{w.nope()}catch(e){n+=e instanceof TypeError?7:0}}
    const s=w.trim();if(s.length!==w.length)return 'lost';n+=w.replace(/[a-z]/g,c=>c==='a'?'':c).length+Number(String(i%10))+parseInt('12',10);if(i%200===0)out+=n+','}return out+n}})()`],
  // A built-in, a return through two levels, and another caller on the way down to the same depth.
  ['built-ins below changing callers', `(()=>{'use strict';return ()=>{let out='';for(let turn=0;turn<6;turn++){const log=[];for(const len of [200,700]){const a=Array.from({length:len},(_,i)=>({k:(i*7919+13)%1009,i}));
    const cmp=(x,y)=>{const f=String.fromCharCode(107);return x[f]-y[f]};const r=a.toSorted((x,y)=>{const r=cmp(x,y);return r});let g=0;for(const x of r)g=(Math.imul(g,33)+x.i)|0;log.push(g);
    for(const x of a.slice().sort((x,y)=>cmp(y,x)))g=(Math.imul(g,33)+x.i)|0;log.push(g)}out=log.join('|')}return out}})()`],
  // Compiled code reads characters between built-ins that grow, and so move, both stores of text; also below a callback.
  ['text read while built-ins make text', `(()=>{const mark='The quick brown fox',wide='\\u0416\\u0417 \\u4e2d\\u6587 fox';const sum=s=>{let h=0;for(let i=0;i<s.length;i++)h=(Math.imul(h,31)+s.charCodeAt(i)+(s[i]==='o'?7:0))|0;return h};
    return ()=>{let h=0,keep=[];for(let i=0;i<400;i++){const a=mark.repeat(1+(i&63)),b=wide.repeat(1+(i&63));keep.push(a,b);if(keep.length>40)keep=[];
    for(let k=0;k<9;k++){h=(h+mark.charCodeAt(k)+wide.charCodeAt(k)+a.charCodeAt(a.length-1-k)+b.charCodeAt(b.length-1-k))|0;if(mark[k]===a[k]&&wide[k]===b[k])h++;keep[keep.length-1]=b.toLowerCase()+k}
    h=(h+sum(mark)+sum(wide))|0;if(i%50===0)h=(h+[3,1,2].map(x=>{const t=wide.repeat(x*300);return sum(mark)+t.charCodeAt(x)}).reduce((x,y)=>(x+y)|0))|0}return h}})()`],
  ['regular expressions after string methods', `(()=>{const rows=Array.from({length:200},(_,i)=>({name:'Name '+i+(i%3?' Harbor':''),tags:['t'+i,'x harbor']}));return ()=>{const re=/harbor/i;let hit=0,sum='';for(let i=0;i<rows.length;i++){const r=rows[i];let ok=r.name.toLowerCase().indexOf('harbor')>=0||re.test(r.name);for(let j=0;!ok&&j<r.tags.length;j++)ok=re.test(r.tags[j])&&r.tags[j].toLowerCase().includes('harbor');if(ok){hit++;sum=r.name.slice(0,6).trim()+(re.exec(r.tags[1])||[''])[0]}}return hit+sum}})()`],
  // Deletions in place: the last property and others, many properties, what a prototype then shows, order, walks, and maps.
  ['delete own properties', `(()=>{const show=o=>{let s='';for(const k in o)s+=k+':'+String(o[k])+' ';return s+Object.keys(o)+JSON.stringify(o)+JSON.stringify({...o})};const ks=['a','b','c','d','e'];
    function drop(o,k){delete o[k];return o}class P{constructor(i){this.a=i;this.b=i+1;this.c=i+2}get d(){return 9}}return ()=>{let out='';for(let i=0;i<300;i++){const o={a:i,b:i+1,c:i+2,d:i+3};drop(o,ks[i%5]);drop(o,ks[(i>>2)%5]);
    if(i%3===0)o.a='again';if(i%7===0)drop(o,'a');if(i%4===0)o.x=i;const p=drop(new P(i),ks[i%4]);if(i%5===0)p.c=7;if(i%25===0)out+=show(o)+show(p)+p.d;else out=(out.length+Object.keys(o).length+(p.b||0))+out.slice(-40)}return out}})()`],
  ['delete the last one again and again', `()=>{const o={a:1,b:2};let n=0;for(let i=0;i<900;i++){o.c=i;n+=o.c;delete o.c;n+='c' in o?1:0;n+=o.c===undefined?0:1}return n+Object.keys(o).join()}`],
  ['delete with many properties', `()=>{let s='';for(let i=0;i<260;i++){const o={};for(let k=0;k<14;k++)o['k'+k]=k*i;delete o['k'+(i%14)];delete o.k13;delete o.k12;o.z=1;let t=0;for(const k in o)t=(t*3+o[k]+k.length)|0;s=t+s.slice(0,60)}return s}`],
  ['delete uncovers the prototype', `()=>{const p={x:'proto'},q=Object.create(p);let n=0;const read=o=>o.x;for(let i=0;i<400;i++){const o=Object.create(i&1?p:q);o.x=i;if(read(o)!==i)return 'own';delete o.x;if(read(o)!=='proto')return 'proto '+i;n++}q.x='q';const o=Object.create(q);o.x=1;delete o.x;delete q.x;return n+read(o)+read(q)}`],
  ['delete on a prototype', `()=>{let n=0;const read=o=>o.y;for(let i=0;i<300;i++){const p={y:1,z:2},o=Object.create(p);n+=read(o);delete p.y;n+=read(o)===undefined?1:0;p.y=5;n+=read(o);delete p.z;n+=o.z===undefined?1:0}return n}`],
  ['delete what cannot go', `()=>{let n=0;const f=Object.freeze({a:1}),s=Object.seal({a:1,b:2}),e=Object.preventExtensions({a:1,b:2}),g=Object.defineProperty({b:1},'a',{value:1});for(let i=0;i<200;i++){for(const o of [f,s,g])try{delete o.a;n+=100}catch(x){n+=x instanceof TypeError?1:50}try{delete null.a}catch(x){n++}}delete e.a;try{e.a=1;n+=7}catch(x){n++}delete [1].length;return n}`.replace('delete [1].length;','')],
  ['delete accessors and symbols', `()=>{const k=Symbol('k');let n='';for(let i=0;i<300;i++){let hits=0;const o={get a(){hits++;return 1},set a(v){hits+=10},b:2,[k]:3,c:4};if(i&1)delete o.a;else delete o[k];n=(n.length>50?'':n)+(o.a===undefined)+hits+String(o[k])+Object.keys(o)+Object.getOwnPropertySymbols(o).length}return n}`],
  ['delete during a walk', `()=>{let s='';for(let i=0;i<300;i++){const o={a:1,b:2,c:3,d:4,e:5};let t='';for(const k in o){t+=k;if(k==='b'){delete o.a;delete o.c}if(k==='d'){o.f=1;delete o.d}}s=t+Object.keys(o).join('')+s.slice(0,30)}return s}`],
  ['delete in maps whose keys never come back', `()=>{const live={};let n=0;for(let i=0;i<3000;i++){live['id'+i]=i;if(i>=3){n+=live['id'+(i-3)];delete live['id'+(i-3)]}}const one={};for(let i=0;i<2000;i++){one['k'+i]=i;delete one['k'+i]}return n+Object.keys(live).join()+Object.keys(one).length}`],
  ['delete of elements and text keys', `()=>{let n=0;for(let i=0;i<300;i++){const a=[1,2,3];delete a[1];n+=1 in a?100:1;const o={1:1,x:2,2:3};delete o[1];delete o['x'];n+=Object.keys(o).length;const f=function(){};f.p=1;f.q=2;delete f.p;n+=f.q+('p' in f?50:0);delete f.name;n+=f.name.length}return n}`],
  // The tables of the tier end where the last compiled function needed them. Functions with higher numbers, and
  // bytecode behind the end: as the caller below compiled code (C6 of the fuzzer), as callee, constructor, getter and callback.
  ['new functions call a compiled one', '()=>{function hot(a){let s=0;for(let i=0;i<9;i++)s+=a;return s}let t=0;for(let i=0;i<200;i++)t=hot(1);const f=[];for(let i=0;i<400;i++)f.push(new Function("h","return h("+i+")"));for(const g of f)t+=g(hot);return t}'],
  ['new functions call through a compiled one', '()=>{function leaf(a){return a&1?a+1:a-1}function hot(g,a){let s=0;for(let i=0;i<3;i++)s+=g(a+i);return s}let t=0;for(let i=0;i<200;i++)t+=hot(leaf,i);const f=[];for(let i=0;i<400;i++)f.push(new Function("h","g","const r=h(g,"+i+");return r+h(x=>x*2,"+i+")"));for(const g of f)t+=g(hot,leaf);return t}'],
  ['a compiled one calls new functions', '()=>{function run(g,a){let s=a;for(let i=0;i<4;i++)s=g(s);return s}let t=0;for(let i=0;i<200;i++)t=run(x=>x+1,i);const f=[];for(let i=0;i<400;i++)f.push(new Function("a","if(a&1)return a+"+i+";return a-1"));for(const g of f)t+=run(g,3);return t}'],
  ['a compiled one constructs new functions', '()=>{function make(C,a){let s=0;for(let i=0;i<4;i++)s+=new C(a+i).v;return s}function K(v){this.v=v}let t=0;for(let i=0;i<200;i++)t+=make(K,i);for(let i=0;i<400;i++)t+=make(new Function("v","this.v=v*"+(i%9)+";if(v%3===0)return {v:1}"),i);return t}'],
  ['new constructors call a compiled one', '()=>{function hot(a){let s=0;for(let i=0;i<9;i++)s+=a;return s}for(let i=0;i<200;i++)hot(i);let t=0;for(let i=0;i<400;i++){const C=new Function("h","this.v=h("+i+");if(this.v&4)return {v:h(2)}");t+=new C(hot).v}return t}'],
  ['a compiled one reads new getters', '()=>{function read(o){let s=0;for(let i=0;i<4;i++)s+=o.x;return s}let t=0;for(let i=0;i<200;i++)t+=read({get x(){let a=1;if(a)a=2;return a}});for(let i=0;i<400;i++)t+=read(Object.defineProperty({k:i},"x",{get:new Function("let a=this.k;if(a&1)a++;return a")}));return t}'],
  ['new callbacks of built-ins', '()=>{const a=Array.from({length:70},(_,i)=>i);let t=0;for(let i=0;i<90;i++)a.forEach(x=>{if(x&1)t+=x});for(let i=0;i<300;i++){const f=new Function("x","i","if(x&1)return x*"+(i%5)+";return i");t+=a.map(f)[i%70]+a.reduce(new Function("p","x","if(x&1)return p+x;return p-"+(i%3)),0)}return t}'],
  ['tables grow while functions are judged', '()=>{const f=[];for(let i=0;i<700;i++)f.push(new Function("a","s","let n=0;for(let i=0;i<6;i++){n+=a.x+s.indexOf(\\"b\\")+"+i+"}return n"));const os=[{x:1},{y:1,x:2},{get x(){return 3}},Object.create({x:4}),new Proxy({x:5},{})];let t=0;for(let r=0;r<40;r++)for(let i=0;i<700;i+=1+(r%7))t=(t+f[i](os[(i+r)%5],"abc"))%1000003;return t}'],
  ['callbacks that are not compiled', '(()=>{const a=Array.from({length:70},(_,i)=>i);const fs=['+Array.from({length:240},(_,i)=>'(x,i)=>{if(x&1)n+=x*'+(i%7)+';else n-=i}').join(',')+'];let n=0,k=0;return ()=>{n=0;k=0;for(const f of fs){a.forEach(f);k++}return n+":"+k}})()'],
  ['poll', '()=>{let x=0;for(let i=0;i<4096;i++)x+=i;return x}'],
];

// Matrices: small functions made hot with one kind of operand and then given every other kind,
// so that each guard, slow path and exit is taken. The result is a digest of all answers.
const lib = `
const show=v=>{const t=typeof v;return t==='number'?(Object.is(v,-0)?'-0':String(v)):t==='string'?'"'+v+'"':t==='bigint'?v+'n':t==='symbol'?'sym':t==='function'?'fn':v===null?'null':t==='object'?(Array.isArray(v)?'['+v.length+']':'{}'):String(v)};
const digest=list=>{let h=0;const text=list.join('|');for(let i=0;i<text.length;i++)h=(h*31+text.charCodeAt(i))|0;return h+':'+list.length};
const attempt=(f,...a)=>{try{return show(f(...a))}catch(e){return e instanceof Error?e.name:'threw '+show(e)}};
const cut='xabx'.slice(1,3),obj={a:1},arr=[1,2,3],fn=function(){};
const V=[0,-0,1,-1,2,7,31,32,255,65536,2147483647,-2147483648,2147483648,4294967295,4294967296,-4294967297,1.5,-0.5,0.5,2.5,-2.5,1e15,1e21,1e300,NaN,Infinity,-Infinity,true,false,null,undefined,'','a','ab',cut,'1','1.5','b'+cut,obj,{},arr,[],fn,Symbol.iterator,10n,0n,'a'.repeat(300)];
`;
const matrix = (body) => `(()=>{${lib}${body}})()`;
const binary = ['+','-','*','/','%','&','|','^','<<','>>','>>>','==','!=','===','!==','<','<=','>','>=','in','instanceof','**'];
cases.push(
  ...binary.map((op) => ['operator ' + op, matrix(`
    const make=()=>[(x,y)=>x ${op} y,(x,y)=>{if(x ${op} y)return 1;return 2},(x,y)=>{let n=0;while(n<2&&!(x ${op} y))n++;return n}
      ${op === 'in' || op === 'instanceof' ? '' : `,x=>x ${op} 1,x=>x ${op} 0,x=>x ${op} -3,x=>x ${op} 1.5,x=>x ${op} 'ab',x=>x ${op} null,x=>x ${op} undefined,x=>x ${op} true,x=>x ${op} 2147483647,x=>(x ${op} null)?5:6`}];
    return ()=>{const out=[];for(const [p,q] of [[3,4],[1.5,2.5],['a','ab'],[obj,arr]])for(const f of make()){for(let i=0;i<5;i++)attempt(f,p,q);for(const x of V)for(const y of f.length>1?V:[0])out.push(attempt(f,x,y))}return digest(out)}`)]),
  ['unary', matrix(`
    const make=()=>[x=>-x,x=>+x,x=>!x,x=>~x,x=>typeof x,x=>void x,x=>!!x,x=>x?1:2,x=>x||7,x=>x&&7,x=>x??7,x=>{x++;return x},x=>{x--;return x},x=>x++,x=>\`<\${x}>\`,x=>typeof x==='function',x=>{let n=0;for(;x;x=0)n++;return n},(x=3)=>x,x=>x?.a,x=>x===undefined,x=>x==null,x=>x!=null,x=>x!==null];
    return ()=>{const out=[];for(const p of [3,1.5,'a',obj,true,null])for(const f of make()){for(let i=0;i<5;i++)attempt(f,p);for(const x of V)out.push(attempt(f,x))}return digest(out)}`)],
  ['property reads', matrix(`
    class A{constructor(){this.x=1}get g(){return this.x+1}m(){return this.x}static s=4}class B extends A{constructor(){super();this.y=2}}
    const wide={};for(let i=0;i<40;i++)wide['k'+i]=i;const dict={x:9,z:1};delete dict.z;
    const getter=Object.defineProperty({x:5},'g',{get:function(){return this.x*2},configurable:true});
    const objs=()=>[new A,new B,{x:3},{y:1,x:4},{z:1,y:2,x:5},{w:1,z:1,y:2,x:6},{v:1,x:7},{u:1,x:8},wide,dict,getter,Object.create(getter),Object.create(null),[1,2],'text',5,true,fn,Object.freeze({x:11}),new Proxy({x:12},{get:(t,k)=>k==='x'?13:undefined}),null,undefined,new Uint8Array(3),new Map];
    const make=()=>[o=>o.x,o=>o.y,o=>o.g,o=>o.k30,o=>o.k2,o=>o.missing,o=>o.length,o=>o.size,o=>o.m(),o=>o.toString.length,o=>o.x+o.x,o=>o.constructor===Object,o=>o.name];
    return ()=>{const out=[];for(const first of [0,3,8,9,14])for(const f of make()){const list=objs();for(let i=0;i<5;i++)attempt(f,list[first]);for(let r=0;r<3;r++)for(const o of list)out.push(attempt(f,o))}return digest(out)}`)],
  ['property writes', matrix(`
    const make=()=>[(o,v)=>{o.x=v;return o.x},(o,v)=>{o.n1=v;o.n2=v;o.n3=v;return o.n2},(o,v)=>{for(let i=0;i<9;i++)o['p'+i]=v;return Object.keys(o).length},(o,v)=>{o.length=v;return o.length}];
    const protos=()=>{const p={};return {p,o:Object.create(p)}};
    return ()=>{const out=[];for(const f of make()){for(let r=0;r<6;r++){const q=protos();const list=[{},{x:1},{y:1},Object.freeze({x:1}),Object.preventExtensions({}),[1,2,3],{set x(v){this.z=v},get x(){return this.z}},q.o,Object.create({set n1(v){this.q=v}}),fn.bind(null),'text',5,null,function(){},new Proxy({},{})];for(const o of list)out.push(attempt(f,o,r));
      Object.defineProperty(q.p,'n1',{set(v){out.push('set '+v)},configurable:true});out.push(attempt(f,Object.create(q.p),r));Object.defineProperty(q.p,'x',{value:3,writable:false});out.push(attempt(f,Object.create(q.p),r))}}return digest(out)}`)],
  ['computed keys', matrix(`
    const read=(o,k)=>o[k],write=(o,k,v)=>{o[k]=v;return o[k]},has=(o,k)=>k in o,del=(o,k)=>delete o[k],own=(o,k)=>o.hasOwnProperty(k),own2=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
    const s=Symbol('q'),keys=()=>['a','b','k'+cut,'length','0',0,1,5,-1,1.5,2147483647,s,'constructor','toString',cut,null,true,'ab'];
    const objs=()=>[{a:1,b:2},{b:2,[s]:4},{0:7,1:8},[1,2,3],[1,,3],'text',new Uint8Array([4,5]),Object.freeze([1,2]),Object.seal([1,2]),Object.create({a:5,ab:6}),fn,new Map,(function(){return arguments})(4,5),new Proxy({a:1},{}),Object.assign(Object.create(null),{a:3})];
    return ()=>{const out=[];for(let i=0;i<6;i++)for(const f of [read,has,own,own2])attempt(f,{a:1,b:2},'a');for(let r=0;r<3;r++)for(const f of [read,has,own,own2,write,del,read,has])for(const o of objs())for(const k of keys())out.push(attempt(f,o,k,r));return digest(out)}`)],
  ['array ends', matrix(`
    const push=(a,x)=>a.push(x),put=(a,i,x)=>{a[i]=x;return a.length},fill=n=>{const a=[];for(let i=0;i<n;i++)a[i]=i;return a},grow=n=>{const a=[];for(let i=0;i<n;i++)a.push(i*2);return a};
    return ()=>{const out=[];for(let r=0;r<6;r++){for(const n of [0,1,5,33,200]){const a=fill(n),b=grow(n);out.push(a.length,b.length,a.join(),b.join())}for(const a of [[],[1],[1,,2],Object.freeze([1]),Object.preventExtensions([1]),Object.seal([1]),Object.defineProperty([1,2],'length',{writable:false}),Object.assign([1],{z:1})]){out.push(attempt(push,a,5),attempt(put,a,a.length,6),attempt(put,a,a.length+3,7),a.length,a.join())}}
      return digest(out)}`)],
  ['elements on prototypes', `(()=>{const put=(a,i,x)=>{a[i]=x;return a.length};return ()=>{let t='';for(let r=0;r<8;r++){t+=put([],0,1);if(r===4)Object.defineProperty(Array.prototype,0,{set(v){t+='s'+v},configurable:true});if(r===6)delete Array.prototype[0]}return t}})()`],
  ['for in', matrix(`
    const walk=o=>{let t='';for(const k in o)t+=k+':'+show(o[k])+',';return t},stop=o=>{for(const k in o)if(o[k]===2)return k;return 0},change=o=>{let t='';for(const k in o){t+=k;delete o.b;o.zz=1}return t};
    const objs=()=>[{a:1,b:2,c:3},{},{b:2,a:1},Object.create({p:1}),Object.assign(Object.create({p:1}),{q:2}),[4,5],'ab',{3:1,a:2},null,undefined,5,Object.defineProperty({a:1},'h',{value:1}),{get a(){return 7},b:2},new Map,fn,Object.create(null),{s:1,[Symbol.iterator]:2}];
    return ()=>{const out=[];for(let r=0;r<6;r++){for(const f of [walk,stop,change])for(const o of objs())out.push(attempt(f,o));if(r===3)Object.prototype.inherited=1;if(r===4)delete Object.prototype.inherited}return digest(out)}`)],
  ['handlers', matrix(`
    const bad=x=>{if(x%3===0)throw x;return x};
    const a=x=>{try{return bad(x)}catch(e){return 'c'+e}finally{x++}},b=x=>{let t='';for(let i=0;i<4;i++){try{if(i===1)continue;if(i===3)break;t+=bad(x+i)}catch(e){t+='e'+e}finally{t+='f'}}return t},
      c=x=>{try{try{bad(x)}finally{bad(x+1)}}catch(e){return e}return 'ok'},d=x=>{outer:for(let i=0;i<3;i++){const f=()=>i;for(let j=0;j<3;j++){try{if(j===x%3)continue outer;if(i===2)break outer}catch(e){}}if(f()>5)return 1}return 'done'},
      e=x=>{let n=0;for(let i=0;i<5;i++)try{try{n+=bad(i)}catch(q){n+=10}}catch(q){n+=100}return n},g=x=>{try{return b(x)}finally{try{bad(x)}catch(e){x=e}}},h=x=>{for(const v of [1,2,3]){try{if(v===x%4)return v;bad(v)}catch(e){continue}}return 0};
    return ()=>{const out=[];for(let i=0;i<30;i++)for(const f of [a,b,c,d,e,g,h])out.push(attempt(f,i));return digest(out)}`)],
  ['switches', matrix(`
    const few=x=>{switch(x){case 1:return 'one';case 'a':return 'a';case null:return 'null';case undefined:return 'undef';case true:return 'true'}return 'none'},
      many=x=>{switch(x){case 0:return 0;case 1:return 1;case 2:return 2;case 3:return 3;case 4:return 4;case 5:return 5;case 7:return 7;case 31:return 31;case -1:return -1;case 2147483647:return 'max';case -2147483648:return 'min';case 'ab':return 'text';case 'a':return 'A';case '1':return 'one';case 'b':return 'B';case 'c':return 'C';case 1.5:return 'half';case NaN:return 'never';default:return 'other'}},
      twice=x=>{switch(x){case 1:case 2:return 'low';case 1:return 'again';case 3:x=9;case 4:return x;case obj:return 'object';case 5:case 6:case 7:case 8:case 9:return 'high'}};
    return ()=>{const out=[];for(let r=0;r<4;r++)for(const f of [few,many,twice])for(const x of V)out.push(attempt(f,x));return digest(out)}`)],
  ['built-ins in place', matrix(`
    const own=Object.prototype.hasOwnProperty,{floor,imul}=Math;
    const make=()=>[(x,y)=>Math.imul(x,y),(x,y)=>imul(x,y),x=>Math.floor(x),x=>floor(x),x=>Math.ceil(x),x=>Math.abs(x),(x,y)=>Math.min(x,y),(x,y)=>Math.max(x,y),(x,y)=>Object.is(x,y),x=>Array.isArray(x),(x,y)=>own.call(x,y),(x,y)=>Math.floor(x*0.37)+y];
    return ()=>{const out=[];for(const [p,q] of [[3,4],[1.5,2.5]])for(const f of make()){for(let i=0;i<5;i++)attempt(f,p,q);for(const x of V)for(const y of V)out.push(attempt(f,x,y))}
      const keep=Math.floor;const f=x=>Math.floor(x);for(let i=0;i<5;i++)out.push(f(i+.5));Math.floor=x=>'mine'+x;for(let i=0;i<3;i++)out.push(f(i+.5));Math.floor=keep;out.push(f(9.5));return digest(out)}`)],
  ['iteration ends', matrix(`
    const sum=a=>{let t=0;for(const x of a)t+=x;return t},pair=a=>{const [p,q,r=9]=a;return show(p)+show(q)+show(r)},early=a=>{for(const x of a)if(x===2)return x;return 0};
    return ()=>{const out=[];for(let r=0;r<6;r++)for(const f of [sum,pair,early])for(const a of [[],[1],[1,2,3],[1,,3],new Set([1,2]),'12',new Uint8Array([1,2]),[undefined,null],(function*(){yield 1;yield 2})(),5,null])out.push(attempt(f,a));
      const grow=[1,2,3];let n=0;for(const x of grow){n+=x;if(grow.length<9)grow.push(x)}out.push(n);return digest(out)}`)],
  ['closures and dead zones', matrix(`
    const make=()=>{let a=1;const get=()=>a,set=v=>{a=v};{let deep=()=>()=>()=>a+late;out.length;return [get,set,deep,()=>{late=3}]}let late=0};const out=[];
    const early=()=>{const f=()=>x;const r=attempt(f);let x=4;return r+f()},loop=()=>{const fs=[];for(let i=0;i<4;i++){fs.push(()=>i++);if(i===2)continue;fs[fs.length-1]()}return fs.map(f=>f()).join()},fixed=()=>{const c=1;return attempt(()=>{c=2})+c};
    return ()=>{const out=[];for(let i=0;i<8;i++){const [g,s,d]=make();s(i);out.push(g(),attempt(d()()),early(),loop(),fixed())}return digest(out)}`)],
  ['text', matrix(`
    const join=(a,b,c)=>a+b+c,build=n=>{let s='';for(let i=0;i<n;i++)s+='x'+cut;return s},key=(o,s)=>o['a'+s],tag=(a,b)=>\`\${a}-\${b}!\`;
    return ()=>{const out=[];const T=['','a',cut,'\u4e2d','x'.repeat(300),'\u{1F600}'];for(let r=0;r<4;r++){for(const a of T)for(const b of T)for(const c of T){const t=join(a,b,c);out.push(t.length,t===a+(b+c),t.charCodeAt(t.length-1),t.indexOf(c),tag(a,b))}const s=build(300);out.push(s.length,s.slice(-5),s===build(300),s<'xb',key({abx:3},'bx'))}return digest(out)}`)],
  ['names of the top level', `(()=>{let g=0;const f=(n)=>{if(n<4)return 0;return Math.max(late,n)+(typeof missing==='undefined'?1:2)+parseInt('7')},w=v=>{if(v<4)return 0;late=v;return late};globalThis.late=1;
    return ()=>{const out=[];for(let r=0;r<3;r++){for(let i=0;i<9;i++)out.push(f(i),w(i),f(i));globalThis['fresh'+(g++)]=1;out.push(f(9));const keep=globalThis.parseInt;globalThis.parseInt=()=>100;out.push(f(9));globalThis.parseInt=keep;delete globalThis.missing;out.push(f(9));globalThis.missing=1;out.push(f(9));delete globalThis.missing;globalThis.late=1}return out.join()}})()`],
  ['instanceof', matrix(`
    class A{}class B extends A{}class H{static [Symbol.hasInstance](x){return x===5}}function F(){}const is=(x,C)=>x instanceof C;
    return ()=>{const out=[];const objs=()=>[new A,new B,[],{},fn,new Map,Object.create(null),Object.create(A.prototype),new F,5,null,'x',new Proxy([],{}),Object.assign(Object.create(B.prototype),{q:1}),new TypeError];
      for(let r=0;r<4;r++)for(const C of [A,B,Array,Object,Map,H,F,Error,TypeError,Function,fn.bind(1),A.bind(1),null,{},()=>1]){for(let i=0;i<4;i++)attempt(is,[],Array);for(const o of objs())out.push(attempt(is,o,C),attempt(is,o,C));const o=new A;out.push(is(o,A));Object.setPrototypeOf(o,B.prototype);out.push(is(o,B));const d={a:1,b:2};delete d.a;out.push(is(d,Object),is(d,Object));Object.setPrototypeOf(d,null);out.push(is(d,Object));Object.setPrototypeOf(d,A.prototype);out.push(is(d,Object),is(d,A));
        const mid=Object.create(A.prototype),low=Object.create(mid);out.push(is(low,A),is(low,A),is(low,A));Object.setPrototypeOf(mid,null);out.push(is(low,A));const old=F.prototype;out.push(is(new F,F));F.prototype={};out.push(is(Object.create(old),F),is(new F,F));F.prototype=old}
      Object.defineProperty(Array,Symbol.hasInstance,{value:()=>true,configurable:true});out.push(is(5,Array),is({},Array));delete Array[Symbol.hasInstance];out.push(is({},Array));return digest(out)}`)],
  // Found by the fuzzer: a call through `call` is no tail call ...
  ['depth through call', `()=>{let n=0;function f(){n++;return f.call(null)}function g(){n++;return f.call()}try{f()}catch(e){}const a=n;n=0;try{f()}catch(e){}const b=n;n=0;try{g()}catch(e){}return (Math.abs(a-b)<a/4)+','+(Math.abs(n-a)<a/4)+','+(a<20000)}`],
  ['frames through call', `(()=>{function thrower(){return new Error('x').stack}function middle(a){return thrower.call(a,1)}function outer(){return middle(1)+'|'+middle(2)}return ()=>{let t='';for(let i=0;i<9;i++)t+=/middle/.test(outer())+' ';return t.trim()}})()`],
  // ... and doubling a short text must not take it apart unit by unit later.
  ['doubled text', `()=>{let s='x';for(let i=0;i<25;i++)s+=s;let t='ab';for(let i=0;i<300;i++)t=t+'c';for(let i=0;i<14;i++)t=t+t;let u='\u4e2d';for(let i=0;i<20;i++)u=u+u+'q';return s.charCodeAt(9)+' '+s.length+' '+t.length+t.charCodeAt(301)+' '+u.length+u.charCodeAt(5)}`],
  ['text in place', matrix(`
    const code=(s,i)=>s.charCodeAt(i),at=(s,i)=>s.charAt(i),ix=(s,i)=>s[i],same=(a,b)=>a===b,other=(a,b)=>a!=b,scan=s=>{let n=0;for(let i=0;i<s.length;i++){const c=s[i];if(c==='<'||c==="&")n+=i;else if(s.charCodeAt(i)>200)n++}return n};
    const make=()=>['','a','ab<c&d','x'.repeat(40)+cut,'\u00e9t\u00e9','\u4e2d\u6587<','\u{1F600}&',cut+cut,('rope'.repeat(80)+cut)+('q'.repeat(300))];
    return ()=>{const out=[];for(let i=0;i<6;i++){attempt(code,'abc',1);attempt(at,'abc',1);attempt(ix,'abc',1);attempt(same,'ab'+i,'ab'+i);attempt(other,'ab'+i,'ac'+i);scan('ab<')}
      for(let r=0;r<3;r++){const A=make(),B=make();for(const s of A){for(const i of [0,1,2,5,39,40,41,500,-1,1.5,NaN,undefined,'1',null])for(const f of [code,at,ix])out.push(attempt(f,s,i));for(const t of B)out.push(same(s,t),other(s,t));out.push(scan(s))}for(const o of [5,null,{charCodeAt:()=>9},[1,2],new String('zz')])out.push(attempt(code,o,1),attempt(at,o,1),attempt(ix,o,1))}
      const long='k'.repeat(1000)+cut;out.push(same(long+1,long+1),same(long+1,long+2),same('z'+long,long+'z'));return digest(out)}`)],
  ['order of texts', matrix(`
    const lt=(a,b)=>a<b,le=(a,b)=>a<=b,gt=(a,b)=>a>b,ge=(a,b)=>a>=b,pick=(a,b)=>a<b?1:a>b?-1:0,sorted=l=>l.slice().sort((a,b)=>a<b?-1:a>b?1:0).join();
    const T=()=>['','a','b','ab','abc','aB','\\u00e9','\\u00ff','\\u4e2d','2026-01-02','2026-01-0'+(3),'2026-1','x'.repeat(300),'x'.repeat(299)+'y','rope'+'q'.repeat(20)+cut,cut,cut+cut,'\\0','a\\0','~'];
    return ()=>{const out=[];for(let i=0;i<8;i++)for(const f of [lt,le,gt,ge,pick]){attempt(f,'ab'+i,'ab'+(i+1));attempt(f,i,3)}for(let r=0;r<3;r++){const A=T(),B=T();for(const a of A)for(const b of B)out.push(lt(a,b),le(a,b),gt(a,b),ge(a,b),pick(a,b));for(const a of ['1','a',cut])for(const b of [1,null,undefined,obj,NaN,true])out.push(attempt(lt,a,b),attempt(ge,b,a));out.push(sorted([...A,...B,'z'+r]))}return digest(out)}`)],
  ['pop', matrix(`
    const pop=a=>a.pop(),turn=n=>{const s=[];let t=0;for(let i=0;i<n;i++){s.push(i);if(i%3)t+=s.pop();if(i%7===0)s.pop(),t+=s.length}return t+s.join()};
    return ()=>{const out=[];for(let i=0;i<6;i++)attempt(pop,[1,2]);for(let r=0;r<3;r++)for(const a of [[],[1],[1,2,3],[1,,],[,1],Object.freeze([1]),Object.seal([1,2]),Object.preventExtensions([1]),Object.defineProperty([1,2],'length',{writable:false}),Object.assign([1,2],{z:1}),{length:2,1:5,pop:Array.prototype.pop},new Proxy([1,2],{}),null,'x'])for(let k=0;k<3;k++)out.push(attempt(pop,a),a&&a.length,attempt(()=>a.join()));for(const n of [0,1,9,100])out.push(turn(n));
      Object.defineProperty(Array.prototype,1,{value:'inherited',configurable:true,writable:true});out.push(attempt(pop,[1,,]),attempt(pop,[1,2]));delete Array.prototype[1];return digest(out)}`)],
  ['maps and sets', matrix(`
    const get=(m,k)=>m.get(k),has=(m,k)=>m.has(k),set=(m,k,v)=>m.set(k,v)===m,add=(s,k)=>s.add(k)===s,keys=()=>[...V,'k'+cut,'name','length',s1,NaN,-0,0];const s1=Symbol('s');
    return ()=>{const out=[];for(let r=0;r<4;r++){const m=new Map,s=new Set,w=new WeakMap;for(let i=0;i<6;i++){m.set(i,i);attempt(get,m,i);attempt(has,m,i);attempt(set,m,i,i+1);attempt(add,s,i);attempt(has,s,i)}
      for(const pass of [0,1,2])for(const k of keys()){out.push(attempt(get,m,k),attempt(has,m,k),attempt(has,s,k));if(pass===0||r%2)out.push(attempt(set,m,k,pass),attempt(add,s,k));if(pass===1){m.delete(k);s.delete(k)}out.push(attempt(get,m,k),attempt(has,s,k))}
      for(let i=0;i<300;i++){m.set('n'+i,i);out.push(m.get('n'+(i>>1)),m.has('n'+(i+1)))}for(const bad of [s,w,{},null,5,arr])out.push(attempt(get,bad,1),attempt(set,bad,obj,1),attempt(has,bad,obj));m.clear();out.push(attempt(get,m,1),m.size,s.size)}return digest(out)}`)],
  ['deep handlers', matrix(`
    const bad=x=>{if(x%4===0)throw x;return x};
    const three=x=>{let t='';try{t+='a';try{t+='b';try{t+=bad(x)}finally{t+='c'}t+=bad(x+1)}catch(e){t+='d'+e;bad(e+x)}finally{t+='e'}}catch(e){t+='f'+e}return t},
      loop=x=>{let t='';for(let i=0;i<6;i++){try{try{if(i===4)break;try{t+=bad(i+x)}catch(e){if(e===x)continue;t+='x'}}finally{t+='y'}}catch(e){t+='z'}try{t+=three(i)}catch(e){t+='!'}}return t},
      deep=(n,x)=>{try{try{return n?deep(n-1,x)+1:bad(x)}finally{if(n===2)x++}}catch(e){if(n===1)return 100+e;throw e}},leave=x=>{a:{try{b:{try{if(x&1)break b;if(x&2)break a;return 'r'}finally{x+=4}}x+=8}finally{x+=16}}return x},over=x=>{try{return bad(x)}finally{if(x===4)return 'o'}};
    return ()=>{const out=[];for(let i=0;i<24;i++)for(const f of [three,loop,x=>deep(5,x),leave,over])out.push(attempt(f,i));return digest(out)}`)],
  ['literals built up', matrix(`
    const list=a=>[0,...a,1,...a,2],nested=(a,b)=>[a,[b,...[a,b]],...'xy'],first=([p,...q])=>show(p)+q.length,close=a=>{const [p]=a;return p};let closed=0;
    const it=()=>({[Symbol.iterator](){let i=0;return {next:()=>({value:i++,done:i>3}),return(){closed++;return {}}}}});
    return ()=>{const out=[];closed=0;for(let i=0;i<8;i++)out.push(list([1,2,i]).join(),nested(i,2).length,attempt(first,[1,2,3]),attempt(first,'abc'),attempt(first,[]),attempt(close,it()),attempt(close,[]),attempt(close,[7]),attempt(close,null),closed);return digest(out)}`)],
  ['arguments and call', matrix(`
    function all(){let t=arguments.length+';';for(let i=0;i<arguments.length+1;i++)t+=show(arguments[i])+',';return t+Object.keys(arguments)+[...arguments].length+Object.prototype.toString.call(arguments)}
    function two(a,b){a=9;return show(arguments[0])+arguments.length+b}function poison(){return arguments.callee}function edit(a){arguments[0]=5;arguments[3]=1;arguments.length=2;return a+[].slice.call(arguments).join()}
    function who(a,b){return show(this)+show(a)+show(b)}const via=(f,x,y)=>f.call(x,y),bare=f=>f.call(),one=(f,x)=>f.call(x),three=(f,x)=>f.call(x,1,2,3),own=(o,k)=>o.hasOwnProperty(k),holes=(n)=>{const a=Array(n);for(let i=n-1;i>=0;i--)a[i]=i;a[n]=n;return a.length+a.join()};
    const stop=(n,f)=>n?stop(n-1,f)||f.call(n,n):0;
    return ()=>{const out=[];for(let i=0;i<8;i++){out.push(all(),all(1),all(1,'b',null),all(...V),two(1),two(1,2,3),attempt(poison),edit(1,2,3,4,5),via(who,i,2),bare(who),one(who,obj),three(who,'q'),attempt(via,5,1),attempt(one,Math.max,1),attempt(one,fn.bind(1),2),attempt(own,obj,'a'),attempt(own,obj,'b'),attempt(own,arr,'length'),attempt(own,arr,1),attempt(own,{hasOwnProperty:()=>7},'x'),attempt(own,fn,'name'),attempt(own,'abc','length'),holes(3),holes(12),stop(4,who))}return digest(out)}`)],
  ['calls', matrix(`
    const depth=n=>n===0?0:1+depth(n-1),tail=(n,t)=>{if(n===0)return t;return tail(n-1,t+n)};function argc(){return arguments.length+':'+Array.from(arguments).join()}class P{constructor(x){this.x=x}}class Q extends P{constructor(x){super(x+1);this.y=x}}function C(x){this.x=x}
    const o={f(a,b,c){return [a,b,c,this===o].join()},get g(){return this.f(1)}};const many=(a,b,c,d,e,f,g)=>[a,b,c,d,e,f,g].join();
    return ()=>{const out=[];for(let i=0;i<8;i++){out.push(depth(40),tail(500,0),argc(),argc(1,undefined),new P(i).x,new Q(i).x,new C(i).x,o.f(i),o.f(1,2,3,4),o.g,many(1),many(1,2,3,4,5,6,7,8),attempt(P,1),attempt(()=>null.f()),attempt(()=>o.nope()),attempt(()=>new o.f),[3,1,2].sort((a,b)=>a-b).join())}return digest(out)}`)],
);
const only = process.argv[3] === 'cases' ? '' : process.argv[3];
const run = promisify(execFile);
const queue = cases.filter(([name]) => !only || name.includes(only));
let failed = 0;
async function worker(n) {
  for (;;) {
    const item = queue.shift();
    if (!item) return;
    const [name, expression] = item;
    const file = join(dir, n + '.js');
    // The reference runs in its own process: some cases change built-ins.
    const script = "'use strict';(" + expression + ')';
    writeFileSync(file, script);
    try {
      const want = (await run(process.execPath, ['-e', 'const f=eval(require("fs").readFileSync(process.argv[1],"utf8"));f();console.log(String(f()))', file])).stdout.trim();
      const { stdout } = await run(process.argv[2], ['baseline', file, expression.includes('const V=') ? '1' : '3', ...(name === 'doubled text' ? [] : ['gc'])], { maxBuffer: 1 << 26 });
      const fields = stdout.trim().split('\t');
      assert.equal(fields[0], want, name);
      // Taken apart later, the text must not cost many times what it costs the interpreter.
      if (name === 'doubled text') assert.ok(+fields[2] < 8 * +fields[1], `${fields[2]} ns against ${fields[1]}`);
      if (name === 'poll') assert.ok(+fields[11] > 0);
      // Each is asked about once and handed to the native, not called from the loop 70 times.
      if (name.startsWith('callbacks that') && !/heat=[13]\b/.test(process.env.BLOOD_JS_TIER)) assert.ok(+fields[7] + +fields[8] + +fields[9] + +fields[10] < 4000, 'callbacks handed back: ' + fields.slice(6, 12));
      if (name.startsWith('tail call')) assert.ok(+fields[8] < 600, 'tail calls stay native');
      // A tail call takes its caller's frame: two calls of a step, one return. Only a stack trace shows it otherwise.
      if (name.startsWith('tail call')) assert.ok(+fields[13] > 1000 && +fields[13] > 1.5 * +fields[14], `tail calls push no frame: ${fields[13]} calls, ${fields[14]} returns`);
      if (name === 'call') assert.ok(+fields[13] > 2000 && +fields[14] > 2000);
      console.log('ok', name);
    } catch (e) {
      failed++;
      console.log('FAILED', name, String(e.stderr || e.message).slice(0, 500));
    }
  }
}
try { await Promise.all(Array.from({ length: 8 }, (_, n) => worker(n))); }
finally { rmSync(dir, { recursive: true }); }
process.exit(failed ? 1 : 0);
