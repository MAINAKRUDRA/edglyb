(()=>{let out=[];function keys(o){let s="";for(const k in o)s+=k+",";return s}
for(let r=0;r<30;r++)out.push(keys({a:1,b:2}));const e={a:1,b:2};e[3]=1;out.push(keys(e));for(let i=0;i<5;i++){const q={a:1,b:2};q[i]=0;out.push(keys(q))}
Object.defineProperty(e,"h",{value:1,enumerable:false,configurable:true});out.push(keys(e));const p=Object.create({a:9,z:1});p.b=1;for(let i=0;i<10;i++)out.push(keys(p));p.a=2;out.push(keys(p));Object.prototype.zz=1;out.push(keys({a:1,b:2}),keys(p));delete Object.prototype.zz;out.push(keys({a:1,b:2}));
function mut(o){let s="";for(const k in o){s+=k;if(k==="a"){delete o.b;o.n=1}}return s}for(let i=0;i<12;i++)out.push(mut({a:1,b:2,c:3}));function mut2(o){let s="";for(const k in o){s+=k;if(k==="a"){delete o.b;o.b=5}}return s}for(let i=0;i<12;i++)out.push(mut2({a:1,b:2,c:3}));
return [out.length,out,[]]})()
