let o=[];function get(p){return p.v} function P(v){this.v=v} P.prototype.w=1; class Q extends P{get v2(){return this.v}} let l=[new P(1),new Q(2),{v:3},{a:1,v:4},Object.create({v:5}),{get v(){return 6}}];
for(let r=0;r<4;r++){let t=0;for(let i=0;i<40000;i++)t+=get(l[r<2?i%(2+r*2):i%6]);o.push(t); P.prototype["n"+r]=1;} [1,[o.join()],[]]
