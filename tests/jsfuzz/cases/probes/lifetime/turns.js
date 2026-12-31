(async()=>{function make(k){let b="let a={v:x,w:"+k+"};";for(let j=0;j<120;j++)b+="a.v=(a.v+"+(j+k)+")|0;a.w=(a.w^a.v)|0;";return new Function("x",b+"return a.w")}
const old=[];for(let k=0;k<40;k++)old.push(make(k));let out=[];const run=(l,i)=>{let t=0;for(const f of l)for(let r=0;r<4;r++)t=(t*3+f(i+r))|0;return t};
for(let u=0;u<14;u++){out.push(run(old,u));const l=[];for(let k=0;k<160;k++)l.push(make(1000*u+k));out.push(run(l,u));await new Promise(r=>setTimeout(r,0));out.push(run(old,u))}
return [1,[out.join()],[]]})()
