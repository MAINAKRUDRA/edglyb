(()=>{let out=[],log="";function trial(k,how){const base=k&1?{b:1}:Object.prototype,nm="n"+k,add=new Function("o","v","o."+nm+"=v;return o"),mk=()=>k&1?Object.create(base):{};let r=[];for(let i=0;i<9;i++)add(mk(),i);
if(how===0)Object.defineProperty(base,nm,{configurable:true,set(v){log+="s"+v},get(){return "g"}});else if(how===1)Object.defineProperty(base,nm,{configurable:true,value:1,writable:false});
if(how===2){const m=mk(),c=Object.create(m),get=new Function("o","return o."+nm),has=new Function("o","return '"+nm+"' in o");for(let i=0;i<9;i++)r.push(get(c),has(c));add(m,5);r.push(get(c),has(c))}
const o=add(mk(),77);r.push(Object.keys(o).join(),o[nm]);delete base[nm];return r.join("/")}
for(let k=0;k<12;k++)out.push(trial(k,k%3));return out.join("|")+log})()
