// More than 32 MB of code: the arena is begun again while callers wait in natives with functions compiled before.
(() => { let h = 0; const mix = x => { h = (h * 31 + x) | 0 }; const src = k => { let s = "(a=>{let t=a;for(let i=0;i<1;i++){"; for (let j = 0; j < 3000; j++) s += "t=(t*3+" + (j ^ k) + ")|0;"; return s + "}return t})" };
  const old = (0, eval)(src(1)); const keep = []; const outer = i => [i].map(x => { const f = (0, eval)(src(i)); let t = 0; for (let k = 0; k < 4; k++) t ^= f(k + x); if (i % 20 == 0) keep.push(f); return t + old(x) })[0];
  for (let i = 0; i < 78; i++) { mix(outer(i)); mix(old(i)); for (const f of keep) mix(f(i)) } return h })()
