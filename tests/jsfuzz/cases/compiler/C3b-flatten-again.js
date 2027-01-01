// Forty short appends to one long string, each read once.
(()=>{function add(a,b){return a+b}for(let i=0;i<300;i++)add("a","b");let s="x";for(let i=0;i<24;i++)s=add(s,s);let t=0;for(let i=0;i<40;i++)t+=add(s,i).charCodeAt(3);return t})()
