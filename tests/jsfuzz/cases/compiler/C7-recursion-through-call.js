// The interpreter's fast loop gives f.call(...) a native frame, so a list of a thousand links is too long for it.
(()=>{let l=null;for(let i=0;i<1000;i++)l={next:l};function len(){return this.next?1+len.call(this.next):1}return len.call(l)})()
