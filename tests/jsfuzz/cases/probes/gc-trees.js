let o=[];function tree(d){return d?{l:tree(d-1),r:tree(d-1),d}:{l:null,r:null,d}} function sum(t){return t?t.d+sum(t.l)+sum(t.r):0} for(let i=0;i<25;i++)o.push(sum(tree(12)));[1,[o.join()],[]]
