(()=>{let out=[],n=0;function f(k){try{if(k===0)return 0;return f(k-1)+1}finally{n++}}function g(k){try{return k?g(k-1)+1:0}catch(e){return -1}}function h(k,t){try{if(k===0)throw 7;h(k-1,t);return 1}catch(e){if(k<t)throw e;n+=k;return e}}
for(const d of [3,900,1022,1023,1024,1025,2047,2048,2100,4096,5000,7000]){out.push(f(d),g(d),h(d,d>>1),n);try{f(3)}finally{n++}}
return [n,out,[]]})()
