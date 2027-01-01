// More than 65,535 property and call sites in one heap; the last functions use the last ones.
(() => {
  const fs = []; let src = ""; for (let i = 0; i < 1500; i++) { src += "(function(o,f){let t=0;"; for (let j = 0; j < 25; j++) src += "t=(t+o.p" + (j % 5) + "+f(" + j + "))|0;"; src += "return t+" + i + "}),"; }
  const all = (0, eval)("[" + src + "]"), o = { p0: 1, p1: 2, p2: 3, p3: 4, p4: 5 }, f = x => x + 1; let h = 0;
  for (const g of all) for (let k = 0; k < 5; k++) h = (h * 31 + g(o, f)) | 0; o.p3 = "x"; h += String(all[1499](o, f)) + all[0]({ p4: 1 }, Math.abs); return h
})()
