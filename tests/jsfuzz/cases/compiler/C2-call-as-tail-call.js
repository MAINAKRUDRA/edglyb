(()=>{"use strict";let n=0;function f(){n++;return f.call(null)}try{f()}catch(e){}n=0;try{f()}catch(e){}return n})()
