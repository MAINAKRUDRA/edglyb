let o=[];function f(a,b){return a*b+1} function hot(n){let t=0;for(let i=0;i<n;i++)t=f(t&1023,i)|0;return t}
for(let k=0;k<6;k++){o.push(hot(30000)); let bad={valueOf(){return k}};for(let i=0;i<300;i++)o[0]+=f(bad,i)|0;} [1,[o.join()],[]]
