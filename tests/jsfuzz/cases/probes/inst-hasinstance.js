// f1 dies after `o instanceof f1` was learned; its cell goes to a class with its own Symbol.hasInstance.
(()=>{let bad=0,out=[];const o={};function is(a,f){return a instanceof f}
function garbage(n){let k;for(let i=0;i<n;i++)k={a:[i,{}],k:i&7?k:null};return k}
for(let r=0;r<6;r++){(()=>{for(let i=0;i<40;i++){const f=class{};for(let j=0;j<3;j++)if(is(o,f))bad++}})();garbage(200000);const keep=[];for(let i=0;i<400;i++){const g=class{static[Symbol.hasInstance](){return true}};keep.push(g);if(!is(o,g))bad++}out.push(bad)}
return [bad,out,[]]})()
