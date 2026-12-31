let o=[];let base={nw:"base"};function pair(){let m=Object.create(base);return [m,Object.create(m)]} let ps=[];for(let i=0;i<8;i++)ps.push(pair());
function trial(k){const add=new Function("x","v","x.nw=v"),get=new Function("c","return c.nw");let [m,c]=ps[k];let r=[];for(let i=0;i<12;i++)add(Object.create(base),i);for(let i=0;i<12;i++)r.push(get(c));add(m,k);for(let i=0;i<4;i++)r.push(get(c));return r.join()}
for(let k=0;k<8;k++)o.push(trial(k)); [1,[o.join("|")],[]]
