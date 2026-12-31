(()=>{let bad=0,first="",dead=0;const o={},p2={};function is(a,f){return a instanceof f}
function garbage(n){let k;for(let i=0;i<n;i++)k={a:[i,{}],k:i&7?k:null};return k}
const refs=[];function plain(){return class{}}function own(){return class{static[Symbol.hasInstance](){return true}}}
function frozen(){const f=function(){};Object.defineProperty(f,"prototype",{value:Object.prototype,writable:false});return f}
for(let i=0;i<30;i++)is(o,plain());
for(let r=0;r<60;r++){for(let i=0;i<300;i++){const m=(i+r)%3;const f=m===0?plain():m===1?own():frozen();if(i%50===0)refs.push(new WeakRef(f));const v=is(o,f);if(v!==(m!==0)){bad++;first||=r+":"+i+":"+m}}garbage(60000)}
return new Promise(r=>setTimeout(()=>{garbage(200000);r(0)})).then(()=>{for(const w of refs)if(!w.deref())dead++;return [bad,[first],["dead "+(dead>0)+" "+dead]]})})()
