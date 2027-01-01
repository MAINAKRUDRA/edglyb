// sort without a receiver throws, and leaves the array of an earlier call alone.
(()=>{const sort=[].sort,keep=[3,1,2];function use(a){return a.length}function run(){use(keep);try{sort();return "sorted"}catch(e){return e.name}}let r;for(let i=0;i<400;i++)r=run();return r+" "+keep.join()})()
