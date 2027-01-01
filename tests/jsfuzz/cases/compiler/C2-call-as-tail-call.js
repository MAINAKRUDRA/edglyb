// f.call(...) in tail position goes as deep as an ordinary call of f, not twice as deep.
(()=>{"use strict";let n=0;function f(){n++;return f.call(null)}function g(){n++;return g()+1}const deep=h=>{n=0;try{h()}catch(e){}return n};let a,b;for(let i=0;i<6;i++){a=deep(f);b=deep(g)}return a<b*1.5})()
