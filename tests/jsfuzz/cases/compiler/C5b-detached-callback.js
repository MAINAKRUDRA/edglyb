// The same for a callback that the text hands to the native.
(()=>{const each=[].forEach,keep=["k1","k2"];let got=0;const cb=function(v){got++}.bind(null);function use(a){return a.length}function run(){use(keep);try{each(cb);return "none"}catch(e){return e.name}}let r;for(let i=0;i<400;i++)r=run();return r+" "+got})()
