// C11: compiled f.call(x, ...) with its window at register 255 packs the window of f, 256, into 8 bits: it runs into the number of
// the register for the result. Since 781fa66 at the latest, at the default settings.
const wrong = [], o = { m(a) { let y = this === o ? a : "lost"; for (let i = 0; i < 1; i++); return y; } };
for (let n = 236; n < 264; n++) {
  const f = (0, eval)("((o, k) => { let " + Array.from({ length: n }, (_, i) => "v" + i + " = " + i).join() + "; return o.m.call(o, k); })");
  let bad = 0; for (let k = 0; k < 300; k++) try { if (f(o, k) !== k) bad++; } catch { bad++; }
  if (bad) wrong.push(n + (bad > 9 ? " often" : " seldom"));
}
wrong.join();
