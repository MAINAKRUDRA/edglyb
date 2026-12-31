//host only
(()=>{let f=document.createElement("iframe");document.body.append(f);let w=f.contentWindow;w.eval("function K(){} function D(){} function mk(a,b){return Reflect.construct(a,[],b)}");
function K(){} function D(){}
let who=o=>{let p=Object.getPrototypeOf(o);return p===w.K.prototype?"w.K":p===w.D.prototype?"w.D":p===K.prototype?"K":p===D.prototype?"D":p===Object.prototype?"Object":p===w.Object.prototype?"w.Object":"?"};
return ["new w.D: "+who(new w.D), "RC(w.K,w.D): "+who(Reflect.construct(w.K,[],w.D)), "RC(w.K,D): "+who(Reflect.construct(w.K,[],D)), "RC(K,w.D): "+who(Reflect.construct(K,[],w.D)), "RC(K,D): "+who(Reflect.construct(K,[],D)), "w.RC(w.K,w.D): "+who(w.Reflect.construct(w.K,[],w.D)), "w.mk(w.K,w.D): "+who(w.mk(w.K,w.D)), "w.mk(K,D): "+who(w.mk(K,D)), "class: "+(()=>{class B extends w.K{} return Object.getPrototypeOf(new B)===B.prototype})()].join("\n")})()
