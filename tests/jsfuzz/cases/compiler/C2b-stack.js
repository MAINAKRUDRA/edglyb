(()=>{"use strict";function g(){throw new Error("x")}function f(n){return g.call(null,n)}let s="";for(let i=0;i<9;i++)try{f(3)}catch(e){s=e.stack}return s})()
