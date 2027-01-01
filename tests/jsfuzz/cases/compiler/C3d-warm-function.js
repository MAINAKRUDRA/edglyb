(()=>{function twice(g,n){for(let i=0;i<n;i++)g+=g;return g}for(let i=0;i<9;i++)twice(1,20);const g=twice("foo",27);return g.length+g.slice(0,5)})()
