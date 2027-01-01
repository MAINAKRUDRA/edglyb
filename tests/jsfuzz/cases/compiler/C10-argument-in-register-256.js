// C10: a method call o.m(x) with its window at register 254 has its argument in register 256. hot_run writes it with the number
// masked, to register 0, and the callee copies what register 256 held before. Tier off too, since b19d707. Register 0 is the
// completion value of a script, which a call with its window at 255 clears.
const wrong = [], o = { m(x) { let y = x; for (let i = 0; i < 1; i++) y += 0; return y; } };
globalThis.o10 = o; globalThis.f10 = () => { let y = 1; for (let i = 0; i < 1; i++) y++; return y; };
for (let n = 236; n < 264; n++) {
  const vars = Array.from({ length: n }, (_, i) => "v" + i + " = 0").join();
  const f = (0, eval)("(o => { let " + vars + "; let r = 0; for (let k = 0; k < 4; k++) { r = r * 10 + k; r = o.m(r); } return r; })");
  const v = f(o); if (v !== 123) wrong.push(n + " " + v);
  for (const call of ["o10.m(v1)", "f10()"]) { const c = (0, eval)("{ let " + vars + "; for (var q = 0; q < 3; q++) { 7; var x = " + call + "; } }"); if (c !== 7) wrong.push(n + " completion " + c); }
}
wrong.join();
