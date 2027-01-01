// Programs at the edges of the numbers an instruction can hold (pkg/engine/js/bytecode.blood): registers 127/128 as a right
// operand and 255/256 everywhere, 8 bits of sites, arguments, scope levels (7 when written) and CLEAR counts, 16 bits of
// constants. Each family has one countable thing, put just below, at and above the edge, in several kinds of functions.
//   BASE=main NEW=browser [REF=browser] node edges.mjs run DIR [JOBS] [SECONDS] [FAMILY,...]     show NAME      list
// Sides: BASE and NEW with the tier off, NEW at defaults and with heat=1 exit=0. An answer that isn't BASE's is a difference.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i), times = (n, f) => Array.from({ length: n }, (_, i) => f(i));
function dice(text) { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619); let state = h >>> 0; const int = n => { state = (state + 0x6d2b79f5) >>> 0; let x = Math.imul(state ^ state >>> 15, state | 1); x ^= x + Math.imul(x ^ x >>> 7, x | 61); return ((x ^ x >>> 14) >>> 0) % n; }; return { int, pick: a => a[int(a.length)], chance: (a, b) => int(b) < a }; }
// h() sees every value; the answer is its sum and a few texts.
const START = `var S=0,T=[];function h(v){var t=typeof v,k;if(t==="number"){k=v!==v?7:v|0;k=k*31+(v*64%1024|0)|0}else if(t==="string"){k=v.length;for(var i=0;i<v.length&&i<40;i++)k=k*33+v.charCodeAt(i)|0}else k=v===null?3:v===undefined?5:t==="boolean"?(v?11:13):t==="function"?17:Array.isArray(v)?v.length*19+(v.length?h(v[v.length-1])&0:0):23;S=S*33+k|0;return v}
function note(e){h(e&&e.name||"?");if(T.length<4)T.push(String(e&&e.name)+" "+String(e&&e.message).slice(0,60))}
function two(a,b){var x=a;for(var i=0;i<1;i++)x+=b;return x}function one(a){var x=a;for(var i=0;i<1;i++)x+=0;return x}function all(){var t=arguments.length;for(var i=0;i<arguments.length;i++)t=t*3+arguments[i]|0;return t}function self(){return this===undefined||this===globalThis?"none":this.id}function K(a,b){this.a=a;this.b=b}K.prototype.sum=function(c){return this.a+(c===undefined?100:c)};class C{constructor(a){this.a=a;this.n=arguments.length}get g(){return this.a+1}set g(v){this.a=v}m(a,b){return [this.a,a,b].join()}static s(a){return this===C?a:"lost"}}class D extends C{constructor(a){super(a,1,2);this.d=a}m(a){return super.m(a,2)+"D"}}
var O={id:"O",p:1,q:{r:2},one:function(a){var x=a;for(var i=0;i<1;i++)x+=0;return this===O?x:"lost"+x},two(a,b){var x=a;for(var i=0;i<1;i++)x+=b;return this===O?x:"lost"+x},none(){for(var i=0;i<1;i++);return this===O?"ok":"lost"},small(a){return a},rest(...r){return this===O?r.join():"lost"}},A=[1,2,3];
`;
const END = '\n[S].concat(T).join("|")';

// ---- registers ----
const STATS = [
  'X=O.one(Y);', 'X=O.two(Y,Z);', 'h(O.none());', 'X=O.small(Y);', 'X=one(Y);', 'X=two(Y,Z);', 'X=all(Y,Z,X,1);', 'X="abcdef".charCodeAt(Y&3);', 'h("abcdef".slice(Y&1,3+(Z&1)));', 'h(new K(Y,Z).sum(X));', 'h(new C(Y).m(X,Z));', 'h(new D(Y).m(X));', 'X=new C(Y).g;', 'h([X,Y,Z].join());', 'h(A.map(q=>q+(Y&7)).join());', 'h([X,Y].concat(Z).length);',
  'X=Y+Z;', 'X=Y-Z*2;', 'X=Y*Z%1000;', 'X=Y/3+Z;', 'X=(Y&Z)|1;', 'X=Y<<2^Z;', 'X=Y>>>1;', 'X+=Y;', 'X-=127;', 'X+=128;', 'X=Y+200;', 'X=Y*1.5|0;', 'X=Y-1e6;', 'X=300-Y;', 'X=Y<Z?X:Z;', 'X=Y===Z?1:2;', 'if(Y<Z)X++;else X--;', 'if(Y!==Z&&X<500)X=Y;', 'if(Y==null||Z>=X)X=Z;', 'X=-Y;', 'X=~Y;', 'h(!Y);', 'h(typeof X);', 'X++;', 'X--;', 'h(X++);', 'h(--X);', 'X=Y;Z=X;', 'X=[Y,Z][1];', 'X=A[Y&1];', 'A[Y&1]=Z;h(A[0]);', 'A[Y&1]+=Z;', 'O.p=Y;X=O.p;', 'O.p+=Y;', 'O.p++;h(O.p);', 'X=O.q.r+Y;', 'h({a:Y,b:Z,c:X}.b);', 'h({["k"+(Y&1)]:Z}.k0);', 'h({...O,z:Y}.z);', 'h(`${Y}-${Z}`);', 'h("s"+Y+Z);',
  'for(X=0;X<5;X++)h(X);', 'for(X=5;X>0;X--)h(Y);', 'for(X=0;X<(Y&7);X++)h(Z);', 'for(let i=0;i<4;i++)X=X+i|0;', 'for(let i=0;i<3;i++){const g=()=>i+Y;h(g());}', 'for(const q of [Y,Z])h(q);', 'for(X of [1,2,3])h(X);', 'for(const q in {a:1,b:2})h(q+Y);', 'for(const [q,w] of [[Y,1],[Z,2]])h(q+w);', 'while(X>1000)X-=1000;', 'do{X=X+1|0;}while(X%4);', '[X,Y]=[Y,X];', '({a:X,b:Y}={a:Y,b:Z});', '{const [q=Y,w]=[undefined,Z];h(q);h(w);}', '{const {p:q,zz:w=Y,...u}=O;h(w);h(Object.keys(u).length);}', 'switch(Y&3){case 0:X=1;break;case 1:X=Z;case 2:h(X);break;default:X=Y;}', 'switch(Y){case Z:h(1);break;case X:h(2);}', 'try{X=Y;if(Z&1)throw Z;h(1);}catch(e){h(e);X=Z;}', 'try{h(Y);}finally{X=Z;}', 'try{null.x;}catch(e){note(e);}', 'a:{if(Y&1)break a;h(Z);}', 'h((()=>X+Y)());', '{const g=(q)=>q+Y;h(g(Z));}', 'h(O?.one(Y));', 'h(O.zz?.(Y));', 'h(O.q?.r);', 'X=Y??Z;', 'X=Y&&Z;', 'X=Y||Z;', 'X??=Y;', 'h(Y in A);', 'h(A instanceof Object);', 'h(all(...[Y,Z]));', 'h(all(X,...A,Y));', 'h(O.two(...[Y,Z]));', 'h(new K(...[Y,Z]).b);', 'h(self.call({id:"c"+(Y&3)}));', 'h(two.call(null,Y,Z));', 'h(two.apply(null,[Y,Z]));', 'h(O.one.call(O,Y));', 'h(C.s(Y));', 'h(O["one"](Y));', 'h(O["two"](Y,Z));', 'h((s=>s.raw.length)`a${Y}b`);', 'h(Math.max(Y,Z));', 'h(Math.floor(Y/2));', 'h(A.indexOf(Y&3));', 'A.push(Y);A.pop();', 'h(O.hasOwnProperty("p"));', 'h(O.rest(Y,Z,X));', 'h(O.one(O.one(O.one(Y))));', 'h(two(one(Y),two(Z,one(X))));', 'delete O.zz;', 'X=(h(Y),Z);', 'h(/a(b)/.exec("ab")[1]);', 'h(class{static v=3}.v);', 'h(void Y);', 'h(String(Y));', 'h(parseInt("1"+(Y&7)));', 'h(new Map([[1,Y]]).get(1));', 'h(arguments.length);', 'h(this===undefined);', 'X=S;S=Y;S=X;', 'h(Y+Z*(X&3)-(Y&Z));',
];
// Without a receiver in any call, where C9, C10 and C11 can't reach.
const PLAIN = STATS.filter(s => !/\.\w+\(|\?\.\(|\]\(|new |for\(.*\[\[/.test(s));
const KINDS = {
  function: (p, b, r) => `function F(${p}){${b}${r}}`, strict: (p, b, r) => `function F(${p}){"use strict";${b}${r}}`, arrow: (p, b, r) => `var F=({m(){return (${p})=>{${b}${r}}}}).m(1);`, generator: (p, b, r) => `function*G(${p}){${b.replace(/;;/g, ';h(yield 1);')}${r}}function F(...a){const g=G(...a);let v,n=0;do{v=g.next(n++)}while(!v.done);return v.value}`,
  constructor: (p, b, r) => `class E{constructor(${p}){this.z=1;${b}this.r=(()=>{${r}})()}}function F(...a){return new E(...a).r}`, derived: (p, b, r) => `class E extends C{constructor(${p}){super(1);${b}this.r=(()=>{${r}})()}}function F(...a){return new E(...a).r}`, tried: (p, b, r) => `function F(${p}){try{${b}${r}}catch(e){note(e);}finally{h("f");}}`, async: (p, b, r) => `async function G(${p}){${b.replace(/;;/g, ';h(await 1);')}${r}}function F(...a){G(...a).then(v=>{L.push(v)},e=>{note(e)});return 0}`,
};
function registers(name, [n, kind, seed], list = STATS) {
  const { int, pick, chance } = dice(name), how = pick(['let', 'let', 'let', 'var', 'params', 'blocks', 'captured']), near = () => 'v' + Math.max(0, n - 1 - int(pick([2, 6, 20]))), low = () => 'v' + int(Math.min(n, 12)), any = () => pick([near, near, low])();
  const P = how === 'params' ? n : int(4), decl = how === 'params' ? '' : how === 'blocks' ? times(Math.ceil((n - P) / 20), i => `let ${times(Math.min(20, n - P - i * 20), j => `v${P + i * 20 + j}=${(i * 20 + j) * 3 % 97}`).join()};`).join('{') : `${how === 'var' ? 'var' : 'let'} ${times(n - P, i => `v${P + i}=${i * 3 % 97}`).join()};`;
  const stat = () => pick(list).replace(/\b[XYZ]\b/g, (m => q => m[q] ??= any())({}));
  let body = times(3 + int(5), () => { const s = stat(), deep = chance(1, 3) ? int(8) : 0; return deep && /^h\([^;]*\);$/.test(s) ? s.replace(/h\((.*)\);$/, (_, e) => `h(all(${times(deep, String).join()},${e}));`) : s; }).join(kind === 'generator' || kind === 'async' ? ';' : '');
  if (how === 'captured') body = `const g=()=>{${near()}++;return ${near()}};h(g());` + body + 'h(g());';
  const loop = chance(1, 2) ? `for(let R=0;R<${pick([2, 5])};R++){${body}}` : body, seen = times(Math.min(n, 30), i => `h(v${n - 1 - i});`).join('') + times(Math.min(6, n), i => `h(v${i});`).join(''), close = how === 'blocks' ? '}'.repeat(Math.ceil((n - P) / 20) - 1) : '';
  const back = kind === 'constructor' || kind === 'derived' ? '' : how === 'blocks' ? '' : pick([`return ${near()};`, `return [${near()},${near()}].length;`, ...(list === STATS ? [`return O.one(${near()});`, `return O.two(${near()},2);`] : []), `return two(${near()},1);`, `return ${near()}+${near()};`, `return ${near()}<<1;`]);
  const args = how === 'params' ? times(n, i => i % 50) : times(P, i => i + 1), call = `h(F(${args.join()}));`, rounds = pick([3, 12, 40]);
  return START + 'var L=[];' + KINDS[kind](times(P, i => 'v' + i).join(), `${decl}${loop}${seen}${close}`, back || (kind.includes('onstructor') || kind === 'derived' ? 'return 1;' : 'return 2;')) + `\nfor(var R=0;R<${rounds};R++)try{${call}}catch(e){note(e)}` + (kind === 'async' ? `\nPromise.resolve().then(()=>{}).then(()=>new Promise(r=>setTimeout(r,0))).then(()=>{L.forEach(h);return [S].concat(T).join("|")})` : END);
}

// ---- arguments ----
function callArguments(name, [n, how, callee]) {
  const big = n > 2000, list = big || how.startsWith('spread') ? '...Q' : times(n, i => `${i}`).join(), few = big ? 4 : 30, par = n > 2000 ? Math.min(n, 300) : n, pick = `[arguments.length,arguments[${n - 1}],arguments[${n >> 1}],arguments[${n}],arguments[0]].join()`;
  const body = { length: [`()`, `return ${pick}`], rest: ['(...r)', `return [r.length,r[${n - 1}],r[${n >> 1}],r.reduce((a,b)=>a*3+b|0,0)].join()`], rest1: ['(a,b,...r)', 'return [a,b,r.length,r[r.length-1],r[0]].join()'], params: [`(${times(par, i => 'p' + i).join()})`, `return [${[0, 1, 2, par - 3, par - 2, par - 1].filter(i => i >= 0 && i < par).map(i => 'p' + i).join()},arguments.length].join()`], defaults: [`(${times(par, i => `p${i}=${i + 7}`).join()})`, `return [p0,p${par - 1},p${par >> 1}].join()`], sloppy: [`(${times(Math.min(par, 260), i => 'p' + i).join()})`, `p0=55;arguments[${Math.min(par, 260) - 1}]=66;return [arguments[0],p${Math.min(par, 260) - 1}].join()`], moved: [`(${times(par, i => 'p' + i).join()})`, `var t=0;for(var i=0;i<2;i++){${times(Math.min(par, 300), i => `t=t*3+p${i}|0;`).join('')}}return t`] }[callee];
  const f = `function F${body[0]}{${body[1]}}`, strict = callee === 'defaults' || callee.startsWith('rest') ? '' : '"use strict";', tail = `function W(){${strict}return F(${list})}`;
  const call = { plain: `F(${list})`, spread: `F(...Q)`, spread2: `F(...Q.slice(0,5),...Q.slice(5))`, method: `M.f(${list})`, new: `new N(${list}).v`, super: `new U(${list}).v`, tail: `W()`, call: `F.call(null,${list})`, apply: `F.apply(null,Q)`, rapply: `Reflect.apply(F,null,Q)`, construct: `Reflect.construct(N,Q).v`, bound: `F.bind(null,...Q.slice(0,${n >> 1}))(...Q.slice(${n >> 1}))`, generator: `[...Y(${list})][0]`, max: `Math.max(${list})`, chars: `String.fromCharCode(${list}).length`, push: `[].push(${list})`, of: `Array.of(${list}).length`, concat: `"".concat(${list}).length` }[how];
  return START + `var Q=Array.from({length:${n}},(_,i)=>i);${f}var M={f:F};function N(${body[0].slice(1, -1)}){this.v=(function(){${body[1]}}).apply(this,arguments)}class U0{constructor(...r){this.v=F(...r)}}class U extends U0{constructor(...r){super(...r)}}function*Y(...r){yield F(...r)}${tail}\nfor(var R=0;R<${few};R++)try{h(${call});if(R<2)T.push(String(${call}).slice(0,70))}catch(e){note(e)}` + END;
}

// All arguments and all parameters written out.
function written(name, [n, how, callee]) {
  const list = times(n, i => i % 10).join(), last = [0, 1, 254, 255, 256, n - 2, n - 1], f = { length: ['', `return [arguments.length,arguments[${n - 1}],arguments[255],arguments[256]].join()`], params: [times(n, i => 'p' + i).join(), `return [${last.map(i => 'p' + i).join()}].join()+arguments.length`], defaults: [times(n, i => i % 9 ? 'p' + i : `p${i}=3`).join(), `return [${last.map(i => 'p' + i).join()}].join()`], rest: ['a,...r', `return [a,r.length,r[255],r[r.length-1]].join()`] }[callee];
  const call = { plain: `F(${list})`, method: `M.f(${list})`, new: `new N(${list}).v`, super: `new U(${list}).v`, call: `F.call(null,${list})`, tail: `W()`, few: `F(1,2)` }[how];
  return START + `function F(${f[0]}){${f[1]}}var M={f:F};function N(...a){this.v=F(...a)}class U extends N{constructor(){super(${how === 'super' ? list : ''})}}function W(){"use strict";return F(${how === 'tail' ? list : ''})}\nfor(var R=0;R<3;R++)try{h(${call});T.push(String(${call}).slice(0,60))}catch(e){note(e)}` + END;
}

// ---- constants, names, sites, members ----
function things(name, [n, what]) {
  const few = n > 5000 ? 3 : 12, last = [n - 1, n - 2, n >> 1, 0, 255, 256, 65535, 65534].filter((v, i, a) => v >= 0 && v < n && a.indexOf(v) === i);
  const seq = (f, m = n) => times(m, f).join(''), run = (f, g = '') => START + g + `function F(x){${f}}\nfor(var R=0;R<${few};R++)try{h(F(R))}catch(e){note(e)}` + END;
  switch (what) {
    case 'numbers': return run(`var t=x;${seq(i => `t+=${i}.5;`)}h(t);return t*${n}.25`);
    case 'wide numbers': return run(`var t=x;${seq(i => `t=t<${i}.5?${i}.25:t;`)}return t`);
    case 'strings': return run(`var t=0;${seq(i => `t+="k${i}".length;`)}return t+"last"`);
    case 'compared': return run(`var t=0;${seq(i => `if(x===${i}.5)t++;`)}return t===0?"none${n}":t`);
    case 'reads': return run(`var t=x;${seq(i => `t+=P.p${i}|0;`)}h(t);return P.p${n - 1}`, `var P={};for(var i=0;i<${n};i++)P["p"+i]=i;`);
    case 'writes': return run(`var o={};${seq(i => `o.p${i % 200}=x+${i};`)}h(o.p0);return o.p${(n - 1) % 200}`);
    case 'invokes': return run(`var t=x;${seq(i => i % 3 ? `t=O.small(t);` : `t=O.p+t|0;`)}h(t);t=O.one(t);h(O.two(t,1));h(O.none());return O.one(x)`);
    case 'calls late': return run(`var t=x;${seq(() => `t=O.p;`)}t=O.one(x);h(t);h(O.two(t,1));O.p=t;h(O.q.r);h("abc".charAt(1));return new C(x).m(t,2)`);
    case 'globals': return run(`var t=x;${seq(i => `t+=g${i}|0;`)}g${n - 1}=x;return t+g${n - 1}`, seq(i => `var g${i}=${i % 9};`));
    case 'lexicals': return run(`var t=x;${seq(i => `t+=g${i};`)}g${n - 1}=x;return t+g${n - 1}`, `let ${times(n, i => `g${i}=${i % 9}`).join()};`);
    case 'captured': return run(`let ${times(n, i => `g${i}=${i % 9}`).join()};const f=()=>{g${n - 1}++;g${n >> 1}=x;return g${n - 1}+g${n >> 1}+g0+g${Math.max(0, n - 2)}};h(f());return f()`);
    case 'captured many': return run(`let ${times(n, i => `g${i}=${i % 9}`).join()};const f=()=>{${seq(i => `g${i}++;`)}return ${last.map(i => 'g' + i).join('+')}};h(f());return f()+x`);
    case 'functions': return run(`var t=x;${last.map(i => `h(f${i}(x));`).join('')}return t`, seq(i => `function f${i}(a){return a+${i}}`));
    case 'closures': return run(`${seq(i => `const f${i}=a=>a+${i};`)}${last.map(i => `h(f${i}(x));`).join('')}return 1`);
    case 'object': return run(`const o={${times(n, i => `p${i}:${i % 3 ? i : 'x+' + i}`).join()}};h(Object.keys(o).length);${last.map(i => `h(o.p${i});`).join('')}o.more=1;delete o.p1;return Object.keys(o).length+o.p${n - 1}`);
    case 'object computed': return run(`const o={${times(n, i => `["p"+${i}]:${i}`).join()}};h(Object.keys(o).length);return o.p${n - 1}+x`);
    case 'object methods': return run(`const o={${times(n, i => i % 3 ? `m${i}(a){return a+${i}}` : `get g${i}(){return ${i}}`).join()}};h(Object.keys(o).length);return o.m${n - 1 - ((n - 1) % 3 ? 0 : 1)}(x)+o.g${(n - 1) - (n - 1) % 3}`);
    case 'array': return run(`const a=[${times(n, i => i % 4 ? i : 'x+' + i).join()}];h(a.length);h(a.join());a.push(x);return a[${n - 1}]+a.length`);
    case 'array holes': return run(`const a=[${times(n, i => i % 4 ? i : '').join()},1];h(a.length);h(a.join());return a[${n - 1}]+a.length`);
    case 'array strings': return run(`const a=[${times(n, i => `"s${i}"`).join()}];h(a.join());return a[${n - 1}]+a.length`);
    case 'switch int': return run(`let t=0;for(const v of [${[...last, n, -1].join()},x])switch(v){${seq(i => `case ${i}:t=t*3+${i}|0;break;`)}default:t+=7}return t`);
    case 'switch string': return run(`let t=0;for(const v of [${[...last, n].map(i => `"c${i}"`).join()},"c"+x])switch(v){${seq(i => `case "c${i}":t=t*3+${i}|0;break;`)}default:t+=7}return t`);
    case 'switch mixed': return run(`let t=0;for(const v of [${[...last, n].map(i => i % 2 ? `"c${i}"` : i % 4 ? i : i + '.5').join()},null,x])switch(v){${seq(i => `case ${i % 2 ? `"c${i}"` : i % 4 ? i : i + '.5'}:t=t*3+${i}|0;${i % 5 ? 'break;' : ''}`)}default:t+=7}return t`);
    case 'switch calls': return run(`let t=0;for(const v of [${[...last, n].join()},x])switch(v){${seq(i => `case ${i % 3 ? i : `one(${i})`}:t=t*3+${i}|0;break;`)}default:t+=7}return t`);
    case 'template': return run('const s=`' + seq(i => `a${i}\${x+${i}}`) + '`;h(s);h(s.length);return s.slice(-9)');
    case 'tagged': return run('return ((s,...v)=>[s.length,v.length,v[v.length-1],s.raw[s.length-2]].join())`' + seq(i => `a${i}\${x+${i}}`) + '`');
    case 'class methods': return run(`class Z{${seq(i => `m${i}(a){return a+${i}}`)}}const z=new Z;${last.map(i => `h(z.m${i}(x));`).join('')}return Object.getOwnPropertyNames(Z.prototype).length`);
    case 'class fields': return run(`class Z{${seq(i => `f${i}=${i};`)}}const z=new Z;${last.map(i => `h(z.f${i});`).join('')}return Object.keys(z).length`);
    case 'class private': return run(`class Z{${seq(i => `#f${i}=${i};`)}s(){return ${last.map(i => `this.#f${i}`).join('+')}}}return new Z().s()`);
    case 'class static': return run(`class Z{${seq(i => i % 2 ? `static s${i}=${i};` : `static get s${i}(){return ${i}}`)}}return ${last.map(i => `Z.s${i}`).join('+')}`);
    case 'constructor names': return run(`const o=new Y(x);h(Object.keys(o).length);const q=new Z(x);h(Object.keys(q).length);${last.map(i => `h(o.p${i});h(q.p${i});`).join('')}o.more=2;return o.more+q.p${n - 1}`, `function Y(a){${seq(i => `this.p${i}=a+${i};`)}}class Z{constructor(a){${seq(i => `this.p${i}=a+${i};`)}}}`);
    case 'object pattern': return run(`const {${times(n, i => i % 4 ? `p${i}` : `p${i}:p${i}=${i}`).join()}}=P;return ${last.map(i => 'p' + i).join('+')}`, `var P={};for(var i=0;i<${n};i++)if(i%8)P["p"+i]=i;`);
    case 'object pattern rest': return run(`const {${times(n, i => `p${i}:{}`).join()},...r}=P;return Object.keys(r).join()`, `var P={};for(var i=0;i<${n + 3};i++)P["p"+i]=i;`);
    case 'array pattern': return run(`const [${times(n, i => i % 4 ? `p${i}` : `p${i}=${i}`).join()},...r]=P;return ${last.map(i => 'p' + i).join('+')}+r.length`, `var P=[];for(var i=0;i<${n + 2};i++)P.push(i%8?i:undefined);`);
    case 'assigned pattern': return run(`const o=[];[${times(n, i => `o[${i}]`).join()}]=P;h(o.length);return o[${n - 1}]+o[0]`, `var P=[];for(var i=0;i<${n + 2};i++)P.push(i);`);
    case 'sum': return run(`return ${times(n, i => i % 2 ? 'x' : i).join('+')}`);
    case 'nested calls': return run(`return ${'one('.repeat(n)}x${')'.repeat(n)}`);
    case 'commas': return run(`let t=0;t=(${times(n, i => `t+=${i}`).join()});return t`);
    case 'elses': return run(`${seq(i => `if(x===${i * 2})return ${i};else `)}return -1`);
    case 'conditional': return run(`return ${seq(i => `x===${i * 2}?${i}:`)}-1`);
    case 'nullish': return run(`const u=undefined;return ${seq(() => 'u??')}x`);
    case 'concat': return run(`let s="";${seq(i => `s+="${'abcdefgh'[i % 8]}"+x;`)}h(s);return s.length+s.slice(-5)`);
  }
}

// ---- jumps and nesting ----
function jumps(name, [n, what]) {
  const fill = times(n, i => `t=t+${i % 7}|0;`).join(''), few = n > 9000 ? 3 : 10;
  const body = { for: `for(let i=0;i<3;i++){${fill}if(i===1)continue;h(t)}`, while: `let i=0;while(i<3){i++;${fill}if(i===2)break;}`, do: `let i=0;do{${fill}i++}while(i<3)`, of: `for(const q of [1,2]){t+=q;${fill}}`, in: `for(const q in {a:1,b:2}){t+=q.length;${fill}}`, if: `if(x&1){${fill}}else{t=5;${fill}}`, try: `try{${fill}if(x&1)throw t;h(1)}catch(e){h(e);${fill}}finally{${fill}h(2)}`, finally: `a:for(let i=0;i<3;i++){try{${fill}if(i===1)break a;continue a}finally{${fill}h(i)}}`, switch: `switch(x%3){case 0:${fill}case 1:${fill}break;default:${fill}t++}`, and: `h(x&1&&(()=>{${fill}return t})());t=x&1?(t+1,${times(n, i => `t=t+${i % 7}|0`).join()}):3`, label: `a:{b:{if(x&1)break a;${fill}break b}t+=2;${fill}}h(t)`, generator: `h([...(function*(){for(let i=0;i<2;i++){${fill}yield t}})()].join())`, late: `h(t)` }[what];
  return START + (what === 'late' ? `function pad(t){${fill}return t}` : '') + `function F(x){let t=x;${body};return ${what === 'late' ? 'O.one(t)+two(t,1)+new C(t).g' : 't'}}\nfor(var R=0;R<${few};R++)try{h(F(R))}catch(e){note(e)}` + (what === 'late' ? 'if(S===1)pad(1);' : '') + END;
}
function nesting(name, [n, what]) {
  const deep = (open, close, mid) => times(n, open).join('') + mid + times(n, i => close(n - 1 - i)).join(''), few = 6;
  const body = { blocks: deep(i => `{let b${i}=x+${i};`, () => '}', `h(b0);h(b${n - 1});h(b${n >> 1});`), 'captured blocks': deep(i => `{let b${i}=x+${i};const c${i}=()=>b${i}++;`, () => '}', `c0();c${n - 1}();h(b0);h(b${n - 1});h(c${n >> 1}());h((()=>b0+b${n - 1}+b${n >> 1})());`), loops: deep(i => `for(let i${i}=0;i${i}<1;i${i}++){`, () => '}', `t+=i0+i${n - 1};h(t);`), 'captured loops': deep(i => `for(let i${i}=0;i${i}<1;i${i}++){F${i}=()=>i${i};`, () => '}', `h(F0()+F${n - 1}());`), 'for of': deep(i => `for(const o${i} of [${i}]){`, () => '}', `h(o0);h(o${n - 1});`), 'break out': `a:${deep(i => `for(const o${i} of [${i}]){`, () => '}', `if(x&1)break a;h(o${n - 1});`)}`, finally: deep(() => `try{`, i => `}finally{t=t*3+${i}|0;}`, 'if(x&1)return h(t),t;if(x===2)throw new Error("deep");'), 'finally break': `a:for(let q=0;q<2;q++){${deep(() => `try{`, i => `}finally{t=t*3+${i}|0;}`, 'if(x&1)break a;if(x===2)continue a;t++;')}h(q)}`, catch: deep(() => `try{`, i => `}catch(e){h(e);throw e+${i}}`, 'if(x&1)throw 1;'), labels: deep(i => `l${i}:{`, i => `}t+=${i};`, `if(x===1)break l0;if(x===2)break l${n - 1};if(x===3)break l${n >> 1};`), ifs: deep(i => `if(x>=0){t+=${i};`, () => '}else t=-1;', 'h(t);'), switch: deep(i => `switch(x>=0){case true:t+=${i};`, () => 'break;default:t=-1}', 'h(t);'), 'closures read': `h(${times(n, i => `(a${i}=>`).join('')}a0+a${n - 1}+a${n >> 1}${times(n, i => `)(x+${n - 1 - i})`).join('')});`, 'closures write': `h(${times(n, i => `(a${i}=>`).join('')}(a0=a0+1,a${n >> 1}+=2,a${n - 1}++,a0+a${n - 1}+a${n >> 1})${times(n, i => `)(x+${n - 1 - i})`).join('')});`, 'outer write': `let z=x;${times(n, i => `(()=>{let k${i}=${i};const u=()=>k${i};`).join('')}z=z+1;z+=k0;k0=5;h(z);h(k0+k${n >> 1});z++;${'})();'.repeat(n)}h(z);`, withs: deep(i => `with({w${i}:${i},t:${i}}){`, () => '}', `h(w0);h(w${n - 1});h(t);`), parens: `t=${'('.repeat(n)}x${'+1)'.repeat(n)};`, arrays: `h(JSON.stringify(${'['.repeat(n)}x${']'.repeat(n)}).length);`, unary: `t=${'- '.repeat(n)}x;` }[what];
  const g = what === 'captured loops' ? times(n, i => `var F${i};`).join('') : '';
  return START + g + `function F(x){let t=1;${body}return t}\nfor(var R=0;R<${few};R++)try{h(F(R))}catch(e){note(e)}` + END;
}
function handlers(name, [n, what]) {
  const body = { row: times(n, i => `try{if(x===${i % 5})throw ${i};t++}catch(e){t=t*3+e|0}`).join(''), 'row finally': times(n, i => `try{t++}finally{t=t*3+${i}|0}`).join(''), 'row loops': `for(let q=0;q<2;q++){${times(n, i => `try{if(q)continue;t+=${i}}finally{t=t*3|0}`).join('')}}`, 'row returns': times(n, i => `try{if(x===${i % 7}&&${i}>${n - 8})return t;t++}finally{t=t*3+1|0;h(${i})}`).join(''), 'row names': times(n, i => `try{null.x}catch{t+=${i}}`).join(''), 'row iterators': times(n, i => `for(const q of [1,2]){if(q===x)break;t+=q*${i}}`).join('') }[what];
  return START + `function F(x){let t=1;${body}return t}\nfor(var R=0;R<9;R++)try{h(F(R))}catch(e){note(e)}` + END;
}

// ---- texts, arrays, objects ----
function sizes(name, [n, what]) {
  const w = { 'rope': ['"a"', '"b"'], 'rope wide': ['"\\u4e2d"', '"b"'], 'rope wide late': ['"a"', '"\\u4e2d"'], 'rope latin': ['"\\u00e9"', '"b"'] }[what];
  const run = (f, r = 12) => START + `function F(x){${f}}\nfor(var R=0;R<${n > 20000 ? 4 : r};R++)try{h(F(R))}catch(e){note(e)}` + END;
  if (w) return run(`let s=${w[0]}.repeat(${n - 1}),u=s+${w[1]};h(u.length);h(u.charCodeAt(${n - 1}));h(u.charCodeAt(${n >> 1}));let v=u+x;h(v.slice(-3));h(v===s+${w[1]}+x);h((${w[1]}+s).indexOf(${w[0]}));let k="";for(let i=0;i<${Math.min(n, 1100)};i++)k+=i===${Math.min(n, 1100) - 1}?${w[1]}:${w[0]};h(k.length);h(k.at(-1));h({[u]:3}[s+${w[1]}]);h(u<v);return (u+u).lastIndexOf(${w[1]})+u.replace(${w[1]},"zz").length`);
  switch (what) {
    case 'array grown': return run(`const a=[];for(let i=0;i<${n};i++)a[i]=i+x;h(a.length);h(a[${n - 1}]);a[${n}]=5;a[${n + 2}]=6;h(a.length);h(a[${n + 1}]);h(a.indexOf(6));let t=0;for(const q of a)t=t*3+(q|0)|0;h(a.pop());return t`);
    case 'array gap': return run(`const a=[1,2];a[${n}]=7;h(a.length);h(a[${n}]);h(a[${n - 1}]);a[${n - 1}]=8;h(Object.keys(a).join());a.push(9);h(a.length);let t=0;a.forEach((q,i)=>{t=t*3+q+i|0});a.length=2;a[2]=3;h(a.join());return t`);
    case 'array made': return run(`const a=new Array(${n});h(a.length);h(a[0]);a[${n - 1}]=x;a[0]=1;h(Object.keys(a).join());${n < 70000 ? 'a.fill(2);h(a[5]);a[1]=4;' : ''}a.length=3;return a.join()`);
    case 'array cut': return run(`const a=Array.from({length:${n}},(_,i)=>i);a.length=${n - 1};h(a.length);a.unshift(x);h(a[1]);h(a.shift());a.splice(1,2);h(a.length);h(a.at(-1));return a.slice(-3).join()`);
    case 'index': return run(`const a=[],o={},u=new Uint8Array(4);a[${n}]=x;o[${n}]=x+1;u[${n}]=3;h(a.length);h(Object.keys(a).join());h(Object.keys(o).join());h(o["${n}"]);h(a["${n}"]);h(Object.keys(u).length);h(${n} in a);h(delete o[${n}]);return Object.keys(o).length`);
    case 'object grown': return run(`const o={};for(let i=0;i<${n};i++)o["k"+i]=i+x;h(Object.keys(o).length);h(o.k${n - 1});o.z=1;o.y=2;delete o.k0;h(Object.keys(o).slice(-3).join());h(o.k${n >> 1});const p={...o};h(Object.keys(p).length);let t=0;for(const k in o)t=t*3+o[k]|0;delete o.y;delete o.z;o.k0=3;return t+Object.keys(o).at(-1)`);
    case 'object read': return START + `var P=[];for(var j=0;j<3;j++){var o={};for(var i=0;i<${n};i++)o["k"+(i+j)]=i;P.push(o)}function F(x){const o=P[x%3];h(o.k${n - 1});h(o.k2);o.k3=x;h(o.k3);h(o.none);o.k${n - 1}=x;h(o["k"+${n - 1}]);return "k${n}" in o}\nfor(var R=0;R<30;R++)try{h(F(R))}catch(e){note(e)}` + END;
    case 'map': return run(`const m=new Map,s=new Set;for(let i=0;i<${n};i++){m.set(i,i+x);s.add("k"+i)}h(m.size);h(m.get(${n - 1}));m.delete(0);m.set(0,1);h([...m.keys()].at(-1));s.delete("k1");h(s.size);return s.has("k${n - 1}")`);
    case 'text built': return run(`let s="";for(let i=0;i<${n};i++)s+="abc"[i%3];h(s);h(s.length);s=s.toUpperCase();h(s.slice(-2));h(s.split("B").length);return s.at(-1)+s.indexOf("C",${n - 4})`);
    case 'number text': return run(`const v=${n};h(String(v));h(v+"");h((v).toString(16));h([1,2].join(v));h({[v]:1}[v]);h(parseInt("${n}"));h(+("${n}"));return v+x`);
  }
}

const bytes = range(250, 260), words = [65530, 65533, 65534, 65535, 65536, 65537, 65538, 65540], halves = [120, 126, 127, 128, 129, 130, 131], more = [510, 511, 512, 513, 514, 1020, 1023, 1024, 1025, 1026];
const WHAT = ['numbers', 'wide numbers', 'strings', 'compared', 'reads', 'writes', 'invokes', 'calls late', 'globals', 'lexicals', 'captured', 'captured many', 'functions', 'closures', 'object', 'object computed', 'object methods', 'array', 'array holes', 'array strings', 'switch int', 'switch string', 'switch mixed', 'switch calls', 'template', 'tagged', 'class methods', 'class fields', 'class private', 'class static', 'constructor names', 'object pattern', 'object pattern rest', 'array pattern', 'assigned pattern', 'sum', 'commas', 'elses', 'conditional', 'nullish', 'concat', 'nested calls'];
export const FAMILIES = {
  registers: { make: registers, list: () => [...times(24, s => [...range(236, 266)].map(n => [n, s])).flat(), ...times(6, s => [...range(114, 132), ...range(500, 516), ...range(1012, 1026)].map(n => [n, s])).flat()].flatMap(([n, s]) => Object.keys(KINDS).map(k => [n, k, s])) },
  'registers without methods': { make: (name, p) => registers(name, p, PLAIN), list: () => range(0, 11).flatMap(s => [...range(236, 266), ...range(118, 130), ...(s < 3 ? [...range(506, 514), ...range(1014, 1022)] : [])].flatMap(n => Object.keys(KINDS).filter(k => k !== 'generator').map(k => [n, k, s]))) },
  arguments: { make: callArguments, list: () => [...[0, 1, 2, 7, 8, 9, 127, 128], ...bytes, ...more.slice(0, 5), ...words].flatMap(n => ['plain', 'spread', 'spread2', 'method', 'new', 'super', 'tail', 'call', 'apply', 'rapply', 'construct', 'bound', 'generator', 'max', 'chars', 'push', 'of', 'concat'].flatMap(h => (['max', 'chars', 'push', 'of', 'concat'].includes(h) ? ['length'] : ['length', 'rest', 'rest1', 'params', 'defaults', 'sloppy', 'moved']).filter(c => n > 2 || !['params', 'defaults', 'sloppy', 'moved'].includes(c) || n > 0).map(c => [n, h, c]))) },
  'arguments written out': { make: written, list: () => ['plain', 'method', 'new', 'super', 'call', 'tail', 'few'].flatMap(h => ['length', 'params', 'defaults', 'rest'].flatMap(c => [250, 255, 256, 257, 4096, 16383, 16384, 32767, 32768, 65530, 65534, 65535, 65536, 65537, 65540].map(n => [n, h, c]))) },
  things: { make: things, list: () => WHAT.flatMap(w => [...[3, 5, 6, 7, 8, 9], ...halves, ...bytes, ...more, ...range(4094, 4098)].filter(n => w !== 'nested calls' || n < 400).map(n => [n, w])) },
  'things past 65535': { make: things, list: () => WHAT.filter(w => !['nested calls', 'conditional', 'elses', 'nullish', 'sum'].includes(w)).flatMap(w => [65534, 65535, 65536, 65537, 65540].map(n => [n, w])) },
  jumps: { make: jumps, list: () => ['for', 'while', 'do', 'of', 'in', 'if', 'try', 'finally', 'switch', 'and', 'label', 'generator', 'late'].flatMap(w => [30, 60, 63, 64, 65, 120, 127, 128, 129, 4090, 8190, 8192, 10920, 10923, 16380, 16384, 16390, 21845, 21850, 32760, 32768, 32770, 65530, 65536].map(n => [n, w])) },
  nesting: { make: nesting, list: () => ['blocks', 'captured blocks', 'loops', 'captured loops', 'for of', 'break out', 'finally', 'finally break', 'catch', 'labels', 'ifs', 'switch', 'closures read', 'closures write', 'outer write', 'withs', 'parens', 'arrays', 'unary'].flatMap(w => [2, 10, 40, 60, 62, 63, 64, 65, 66, 100, ...range(120, 131), 150, 200, 240, ...range(250, 260), 290, 300].map(n => [n, w])) },
  handlers: { make: handlers, list: () => ['row', 'row finally', 'row loops', 'row returns', 'row names', 'row iterators'].flatMap(w => [3, 60, ...halves, ...bytes, ...more, 3000].map(n => [n, w])) },
  sizes: { make: sizes, list: () => [...['rope', 'rope wide', 'rope wide late', 'rope latin', 'text built'].flatMap(w => [...range(2, 36), ...range(60, 68), ...range(126, 130), ...range(253, 259), ...range(510, 514), ...range(1021, 1027), ...range(2046, 2050), ...range(4094, 4098), ...range(8190, 8194), ...range(16382, 16386), ...range(32766, 32770), ...range(65534, 65538)].map(n => [n, w])), ...['array grown', 'array gap', 'array made', 'array cut', 'object grown', 'object read', 'map'].flatMap(w => [...range(4, 20), ...range(30, 34), ...range(62, 66), ...range(118, 130), ...range(253, 258), ...range(510, 514), ...range(1021, 1027), ...range(2046, 2050), ...range(4094, 4098), 10000, 50000, 65535, 65536, 65537].map(n => [n, w])), ...['array gap', 'array made', 'index', 'number text'].flatMap(w => [99999, 100000, 100001, 1048575, 1048576, 1048577, 16777215, 16777216, 33554431, 33554432, 1073741823, 1073741824, 2147483646, 2147483647, 2147483648, 4294967293, 4294967294, 4294967295, 4294967296].filter(n => w === 'index' || w === 'number text' || n < 4294967290).map(n => [n, w]))] },
};
export const source = name => { const [family, ...rest] = name.split('/'), p = rest.map(v => /^\d+$/.test(v) ? +v : v); return FAMILIES[family].make(name, p); };

async function main() {
  const [cmd, out, jobs = os.availableParallelism(), seconds = '600', only] = process.argv.slice(2), { BASE, NEW, REF } = process.env;
  if (cmd === 'show') { console.log(source(out)); return; }
  const families = Object.keys(FAMILIES).filter(f => !only || only.split(',').includes(f));
  const big = process.env.BIG, names = families.flatMap(f => { const l = FAMILIES[f].list().map(p => [f, ...p].join('/')); return l.map((n, i) => [n, (i * 7919 % l.length) / l.length]); }).sort((a, b) => a[1] - b[1]).map(x => x[0]).filter(n => !big || +n.split('/')[1] > 30000 && source(n).length > 1e6); // all families go on side by side
  if (cmd === 'list') { const c = {}; for (const n of names) c[n.split('/')[0]] = (c[n.split('/')[0]] ?? 0) + 1; console.log(c); return; }
  fs.mkdirSync(out, { recursive: true }); const home = fs.mkdtempSync('/dev/shm/edges-'), until = Date.now() + 1000 * seconds, count = {}, log = fs.openSync(out + '/differences.jsonl', 'a');
  // --script takes 1 MiB. Larger programs come as the script of a page.
  const pages = http.createServer((q, a) => { const f = home + q.url; if (!/^\/\d+\.js$/.test(q.url)) { a.writeHead(404); a.end(); return; } a.writeHead(200, { 'content-type': 'text/html' }); a.end('<!doctype html><script>' + fs.readFileSync(f, 'utf8').replace('\n[S].concat', '\nvar Answer=[S].concat') + '</script>'); });
  await new Promise(r => pages.listen(0, '127.0.0.1', r)); const where = file => fs.statSync(file).size > 1e6 ? [`http://127.0.0.1:${pages.address().port}/${path.basename(file)}`, '--script', 'String(Answer)'] : ['--html', '', '--script', '@' + file];
  const run = (bin, mode, tier, file) => new Promise(done => { const t0 = performance.now(), c = spawn(bin, ['eval', ...where(file), '--settle-ms', '3000'], { env: { PATH: process.env.PATH, HOME: home, TZ: 'UTC', BLOOD_JS_JIT: mode, BLOOD_JS_TIER: tier } }); let a = '', b = '', late = false; const k = setTimeout(() => { late = true; c.kill('SIGKILL'); }, 20000); c.stdout.setEncoding('utf8').on('data', d => a += d); c.stderr.setEncoding('utf8').on('data', d => b += d); c.on('close', (code, sig) => { clearTimeout(k); done({ ms: performance.now() - t0, text: late || /execution timed out/.test(b) ? 'timeout' : code === 0 ? a.trim() : /script_error/.test(b) ? 'throw ' + b.replace(/^.*?script_error: /s, '').split('\n')[0].slice(0, 120) : 'crash ' + (sig || code) + ' ' + b.slice(0, 200) }); }); });
  const save = () => fs.writeFileSync(out + '/stats.json', JSON.stringify(count, null, 1)); let n = 0;
  await Promise.all(times(+jobs, async id => { for (let name; Date.now() < until && (name = names.shift());) {
    const f = name.split('/')[0], file = `${home}/${id}.js`, c = count[f] ??= { ran: 0, quiet: 0, interpreter: 0, tier: 0, left: 0 }; fs.writeFileSync(file, source(name));
    const base = await run(BASE, '0', '', file), off = await run(NEW, '0', '', file), on = [await run(NEW, 'baseline', '', file), await run(NEW, 'baseline', 'heat=1 exit=0', file)]; c.ran++;
    if (base.text === 'timeout') c.quiet++; if (/^throw|^crash/.test(base.text)) { c.errors ??= 0; c.errors++; (c.why ??= {})[base.text.slice(0, 60)] = name; }
    const kinds = []; if (base.text !== 'timeout' && off.text !== base.text) { kinds.push('interpreter'); c.interpreter++; } if (off.text !== 'timeout' && on.some(x => x.text !== off.text)) { kinds.push('tier'); c.tier++; }
    if (kinds.length) fs.writeSync(log, JSON.stringify({ name, kinds, base: base.text.slice(0, 300), off: off.text.slice(0, 300), on: on.map(x => x.text.slice(0, 300)), ms: [base, off, ...on].map(x => Math.round(x.ms)) }) + '\n'); if (++n % 50 === 0) save();
  } })); for (const x of names) { const c = count[x.split('/')[0]] ??= { ran: 0 }; c.left = (c.left ?? 0) + 1; } save(); fs.rmSync(home, { recursive: true, force: true }); pages.close(); pages.closeAllConnections();
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
