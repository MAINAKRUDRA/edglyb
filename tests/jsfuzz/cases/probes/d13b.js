let o=[];
function trial(at){let base={nw:1},m=Object.create(base),c=Object.create(m),t=0;
function get(c){return c.nw} function add(x,v){x.nw=v}
let qs=[];for(let i=0;i<80;i++)qs.push(i===at?m:Object.create(base));
for(let i=0;i<80;i++){t=(t*3+get(c))|0;add(qs[i],i+5);t=(t*3+get(c))|0}return t}
for(let k=2;k<60;k+=3)o.push(trial(k)); [1,[o.join()],[]]
