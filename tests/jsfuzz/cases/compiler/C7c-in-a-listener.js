// At default settings too: what a listener calls is interpreted.
(()=>{let l=null,r="nothing";for(let i=0;i<1000;i++)l={next:l};function len(){return this.next?1+len.call(this.next):1}const t=new EventTarget;t.addEventListener("x",()=>{try{r=len.call(l)}catch(e){r=e.name}});t.dispatchEvent(new Event("x"));return r})()
