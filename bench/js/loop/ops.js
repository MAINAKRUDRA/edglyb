'use strict';
// One kind of instruction many times per turn. Each F.x returns a function that runs its loop 20000 times.
// measure.py subtracts the empty loop and divides by the digit at the end of the name, how often a turn does it.
const F = Object.create(null);
const mk = (setup, body, times) => new Function(setup + ';return function(p,q){let a=1,b=2,c=3,s=0;for(let i=0;i<20000;i++){' + Array(times).fill(body).join(';') + '}return s|0}')();
F.empty = () => mk('', '', 1);
F.mov8 = () => mk('', 'a=b;c=a', 4);
F.load8 = () => mk('', 'a=1e9;b=1e8', 4);
F.addint8 = () => mk('', 'a=b+3', 8);
F.adddbl8 = () => mk('', 'a=c+0.5', 8);
F.xor8 = () => mk('', 'a=b^c', 8);
F.get8 = () => mk('const o={x:1,y:2}', 'const o=G', 0) && (() => { const o = { x: 1, y: 2 }; const f = new Function('o', 'let a=1,s=0;for(let i=0;i<20000;i++){' + 'a=o.y;'.repeat(8) + '}return s|0'); return () => f(o); })();
F.put8 = () => { const o = { x: 1, y: 2 }; const f = new Function('o', 'let a=1,s=0;for(let i=0;i<20000;i++){' + 'o.y=a;'.repeat(8) + '}return s|0'); return () => f(o); };
F.proto8 = () => { const o = Object.create({ y: 2 }); o.x = 1; const f = new Function('o', 'let a=1,s=0;for(let i=0;i<20000;i++){' + 'a=o.y;'.repeat(8) + '}return s|0'); return () => f(o); };
F.length8 = () => { const o = [1, 2, 3]; const f = new Function('o', 'let a=1,s=0;for(let i=0;i<20000;i++){' + 'a=o.length;'.repeat(8) + '}return s|0'); return () => f(o); };
F.jtaken8 = () => mk('', 'if(a>b)c=a', 8);   // untrue: branch to the target
F.jnot8 = () => mk('', 'if(a<b){}', 8);      // true: falls through
F.jseq8 = () => mk('', 'if(a===b){}', 8);
F.jf8 = () => { const f = new Function('t', 'let a=1,s=0;for(let i=0;i<20000;i++){' + 'if(t){}'.repeat(8) + '}return s|0'); return () => f(true); };
F.scoped8 = () => new Function('let v=1;const w=()=>{v=v+1};return function(){let a=1,s=0;for(let i=0;i<20000;i++){' + 'a=v;'.repeat(8) + '}return s|0}')();
F.index8 = () => { const o = [1, 2, 3]; const f = new Function('o', 'let a=1,k=1,s=0;for(let i=0;i<20000;i++){' + 'a=o[k];'.repeat(8) + '}return s|0'); return () => f(o); };
F.setindex8 = () => { const o = [1, 2, 3]; const f = new Function('o', 'let a=1,k=1,s=0;for(let i=0;i<20000;i++){' + 'o[k]=a;'.repeat(8) + '}return s|0'); return () => f(o); };
F.call4 = () => new Function('function g(x){if(x===1)return x;return 2};return function(){let a=1,s=0;for(let i=0;i<20000;i++){' + 'g(1);'.repeat(4) + '}return s|0}')();
F.callstrict4 = () => new Function('"use strict";function g(x){if(x===1)return x;return 2};return function(){let a=1,s=0;for(let i=0;i<20000;i++){' + 'g(1);'.repeat(4) + '}return s|0}')();
F.arrow4 = () => new Function('const g=(x)=>{if(x===1)return x;return 2};return function(){let a=1,s=0;for(let i=0;i<20000;i++){' + 'g(1);'.repeat(4) + '}return s|0}')();
F.invoke4 = () => { class A { m(x) { if (x === 1) return x; return 2; } } const o = new A(); const f = new Function('o', 'let a=1,s=0;for(let i=0;i<20000;i++){' + 'o.m(1);'.repeat(4) + '}return s|0'); return () => f(o); };
F.new4 = () => { const f = new Function('function P(x){this.x=x};return function(){let a=1,s=0;for(let i=0;i<20000;i++){' + 'a=new P(1);'.repeat(4) + '}return s|0}')(); return f; };
F.native4 = () => { const f = new Function('const g=Math.abs;return function(){let a=1,s=0;for(let i=0;i<20000;i++){' + 'g(1);'.repeat(4) + '}return s|0}')(); return f; };
F.record4 = () => mk('', 'a={x:1,y:2}', 4);
F.array4 = () => mk('', 'a=[1,2]', 4);
F.closure4 = () => mk('', 'a=()=>1', 4);
const loop = (names, vals, body, times, pre) => { const f = new Function(...names, (pre || '') + 'let a=1,s=0;for(let i=0;i<20000;i++){' + body.repeat(times) + '}return s|0'); return () => f(...vals); };
F.not8 = () => loop(['t'], [true], 'a=!t;', 8);
F.typeof8 = () => loop(['t'], [{}], 'a=typeof t;', 8);
F.seqstr8 = () => loop(['t'], ['abc'], 'if(t==="abd"){}', 8);
F.seqobj8 = () => loop(['t', 'u'], [{}, {}], 'if(t===u){}', 8);
F.seqnull8 = () => loop(['t'], [{}], 'if(t!==null){}', 8);
F.undef8 = () => loop(['t'], [{}], 'if(t===void 0){}', 8);
F.seqval8 = () => loop(['t'], ['abc'], 'a=t==="abd";', 8);
F.jfobj8 = () => loop(['t'], [{}], 'if(t){}', 8);
F.jfstr8 = () => loop(['t'], ['abc'], 'if(t){}', 8);
F.addconst8 = () => loop(['t'], [5], 'a=t+1000;', 8);
F.try4 = () => loop(['t'], [5], 'try{a=t}finally{}', 4);
F.switch4 = () => loop(['t'], [5], 'switch(t){case 1:a=1;break;case 2:a=2;break;case 3:a=3;break;case 5:a=t;break;case 6:a=1;break;case 7:a=4;break;case 8:a=3;break;case 9:a=7}', 4);
F.poly28 = () => { const p = { x: 1, y: 2 }, q = { z: 1, y: 2 }; const f = new Function('p', 'q', 'let a=1,s=0;for(let i=0;i<20000;i++){const o=i&1?p:q;' + 'a=o.y;'.repeat(8) + '}return s|0'); return () => f(p, q); };
F.arg98 = () => { const f = new Function('p1','p2','p3','p4','p5','p6','p7','p8','p9','return p9'); const g = new Function('f','let s=0;for(let i=0;i<20000;i++){f(1,2,3,4,5,6,7,8,9)}return s'); return () => g(f); };
F.locals4 = () => { const g = new Function('const f=(x)=>{let b,c,d,e;if(x)return x;return b};return function(){let a=1,s=0;for(let i=0;i<20000;i++){' + 'f(1);'.repeat(4) + '}return s}')(); return g; };
F.callback1 = () => { const xs = Array.from({ length: 100 }, (_, i) => i); const cb = (x) => { if (x === 1000) return x; return false }; return () => { let s = 0; for (let i = 0; i < 200; i++) s += xs.some(cb) ? 1 : 0; return s } };
const K = Object.create(null);
globalThis.__tg = {
  prepare(n) { K[n] = F[n](); return true; },
  once(n, reps) { const f = K[n]; let s = 0; for (let i = 0; i < reps; i++) s = (s + f(1, 2)) % 2147483647; return [0, s]; },
};
