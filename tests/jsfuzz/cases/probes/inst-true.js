(()=>{let bad=0;function is(a,f){return a instanceof f}function garbage(n){let k;for(let i=0;i<n;i++)k={a:[i,{}],k:i&7?k:null};return k}
const olds=[];for(let r=0;r<6;r++){(()=>{for(let i=0;i<40;i++){let f=class{};const p=f.prototype;delete p.constructor;const o=new f;olds.push(o);for(let j=0;j<3;j++)if(!is(o,f))bad+=1000}})();garbage(200000);const keep=[];for(let i=0;i<400;i++){const g=class{};keep.push(g);for(const o of olds)if(is(o,g)){bad++;break}}}
return [bad,[],[]]})()
