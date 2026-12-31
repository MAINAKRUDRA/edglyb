// More pairs of shape and key than the lookup table has entries, with facts that change.
(()=>{let out=[],h=0;const mix=v=>{h=(Math.imul(h,31)+(typeof v==="string"?v.length*7+v.charCodeAt(0):v===undefined?5:v|0))|0};function g(o,k){return o[k]}function i(o,k){return k in o}function w(o,k,v){o[k]=v}function d(o,k){return delete o[k]}function hh(o,k){return o.hasOwnProperty(k)}
const base={shared:1},objs=[];for(let n=0;n<60;n++){const o=n&1?Object.create(base):{};for(let k=0;k<n%9;k++)o["p"+((n*7+k)%23)]=k;objs.push(o)}
for(let r=0;r<10;r++){for(const o of objs)for(let k=0;k<30;k++){const key="p"+k;mix(g(o,key));mix(i(o,key)?1:2);mix(hh(o,key)?3:4)}
const key="p"+(r*3+1);if(r%3===0)base[key]="b"+r;else if(r%3===1)Object.prototype[key]="O"+r;else{delete base["p"+((r-2)*3+1)];delete Object.prototype["p"+((r-1)*3+1)]}
for(let n=r;n<60;n+=7){w(objs[n],"p"+(n%30),r);mix(g(objs[n],"p"+(n%30)));if(n%2)mix(d(objs[n],"p"+((n+1)%30))?1:0)}out.push(h)}return [h,out,[]]})()
