(() => {
  const out = [];
  // constants past 255 and 65,535
  for (const n of [200, 300, 66000]) { let s = "(k)=>{let t=0;if(k<0){t="; for (let i = 0; i < n; i++) s += (i ? "+" : "") + (100000.5 + i); s += "}for(let j=0;j<3;j++)t+=" + (7777777.25 + n) + "+" + (123456789 + n) + ";return t+'x" + n + "'}"; const f = (0, eval)(s); let v; for (let i = 0; i < 100; i++) v = f(i); out.push(v) }
  // arguments 250..300 and 60,000, direct, by call, apply, new, spread
  for (const n of [126, 127, 128, 250, 252, 253, 254, 255, 256, 257, 300, 1000]) { const a = Array.from({ length: n }, (_, i) => i); const r = (0, eval)("(f)=>f(" + a.join() + ")"), q = (0, eval)("(f)=>f.call(" + ["null", ...a].join() + ")"), w = (0, eval)("(f)=>new f(" + a.join() + ")"); function f() { let t = arguments.length; for (let i = 0; i < arguments.length; i++) t += arguments[i] * (i + 1); return t + (arguments[n - 1] === n - 1 ? 0 : 1e9) } const g = (0, eval)("(" + a.map(i => "p" + i).join() + ")=>p" + (n - 1) + "+p0*2+p" + (n >> 1)); let t = 0; for (let i = 0; i < 100; i++) t += r(f) + q(f) + r(g) + q(g) + (w(function () { this.n = arguments.length }).n) + f(...a) + g.apply(null, a); out.push(n + ":" + t) }
  // closure slots around 121, 128, 255, 256 and up
  for (const n of [60, 120, 121, 122, 127, 128, 129, 254, 255, 256, 257, 300, 1000]) { const v = Array.from({ length: n }, (_, i) => "v" + i); const f = (0, eval)("()=>{let " + v.map((x, i) => x + "=" + i).join() + ";return [()=>{v" + (n - 1) + "++;v0+=2;return v" + (n - 1) + "+v0+v" + (n >> 1) + "},()=>[" + v.join() + "].reduce((a,b)=>a*3+b|0,0)]}"); let t = 0; for (let k = 0; k < 90; k++) { const [a, b] = f(); for (let i = 0; i < 5; i++) t += a(); t = (t + b()) | 0 } out.push(n + ":" + t) }
  // property sites past 255 and 65,536 in one function
  for (const n of [300, 20000]) { let s = "(o,k)=>{let t=0;if(k<0){"; for (let i = 0; i < n; i++) s += "t+=o.a" + (i % 50) + ";"; s += "}for(let j=0;j<9;j++){t+=o.zz+o.a7;o.a9=t;t+=o.m(j)}return t}"; const f = (0, eval)(s); const o = { zz: 5, a7: 2, a9: 0, m(x) { return x + this.zz } }; let t = 0; for (let i = 0; i < 90; i++) t = (t + f(o, i)) | 0; out.push(n + ":" + t) }
  return out.join("\n");
})()
