// The caller is in the stack of an error thrown by g.call(...) in tail position.
(()=>{"use strict";function g(){throw new Error("x")}function f(n){return g.call(null,n)}let s="";for(let i=0;i<400;i++)try{f(3)}catch(e){s=e.stack}return /\bat f\b/.test(s)})()
