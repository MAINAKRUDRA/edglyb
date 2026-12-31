// About 1,300 functions of some 30 KB each: more than the arena holds, compiled under suspended callers.
function make(k){let b="let a={v:x,w:"+k+"},l=[x,"+k+",3];";for(let j=0;j<70;j++)b+="a.v=(a.v+l["+(j%3)+"]*"+(j+1)+")|0;l["+((j+1)%3)+"]=a.v&"+(1023+j)+";a.w=a.w+l["+(j%3)+"]|0;";return new Function("x","f",b+"if(f&&"+k+"%97===5)a.v+=f(x)|0;return (a.v^a.w)|0")}
const F=[];for(let k=0;k<1300;k++)F.push(make(k));
let out=[],turns=0;
function leaf(i){let t=0;for(let k=0;k<F.length;k++)for(let r=0;r<4;r++)t=(t*3+F[k](i+r,r===3?small:null))|0;return t}
function small(q){return F[(q>>>0)%50](q,null)}
function direct(n,i){const own={n,s:"k"+n},x=i*0.5;const r=n?direct(n-1,i):leaf(i);return (r+own.n+own.s.length+x*2)|0}
function through(n,i){const own=[n,{n}];const r=n?[n-1].map(q=>through(q,i))[0]:leaf(i);return (r+own[0]+own[1].n)|0}
function guarded(n,i){let t=n;try{t+=n?guarded(n-1,i):leaf(i);if(n===2)throw t}catch(e){t=e^1}finally{t=(t+n)|0}return t}
function* gen(n,i){yield n;yield direct(n,i);yield n+1}
for(let i=0;i<3;i++){direct(2,0*i)&&0;out.push(direct(6,i),through(5,i),guarded(4,i),[...gen(3,i)].join())}
[1,[out.join()],[]]
