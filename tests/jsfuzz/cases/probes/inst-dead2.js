(()=>{let bad=0,dead=0;function is(a,f){return a instanceof f}function garbage(n){let k;for(let i=0;i<n;i++)k={a:[i,{}],k:i&7?k:null};return k}
const olds=[],refs=[];function fresh(){const f=class{};const p=f.prototype;delete p.constructor;return f}
for(let r=0;r<40;r++){for(let i=0;i<100;i++){const f=fresh();for(const o of olds)if(is(o,f)){bad++;break}const o=new f;if(!is(o,f))bad+=1000;if(olds.length<12)olds.push(o);else olds[i%12]=o;if(i%20===0)refs.push(new WeakRef(f))}garbage(60000)}
return new Promise(r=>setTimeout(()=>{garbage(200000);r(0)})).then(()=>{for(const w of refs)if(!w.deref())dead++;return [bad,[],["dead "+dead]]})})()
