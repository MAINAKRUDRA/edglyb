// Twenty-eight doublings of one character make a string that can be read.
(()=>{function dbl(a){return a+a}for(let i=0;i<300;i++)dbl("a");let s="x";for(let i=0;i<28;i++)s=dbl(s);return s.charCodeAt(9)+" "+s.length})()
