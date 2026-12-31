let o=[];function f(n){let fs=[];for(let i=0;i<n;i++){fs.push(()=>i++);if(i==3)i++;} return fs.map(g=>(g(),g())).join()} for(let i=0;i<60;i++)o.push(f(6)); [1,[o.join()],[]]
