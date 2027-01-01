// C9: in a function with so many variables that a call's window begins at register 255, the receiver is register 256.
// hot_run masks the number with 255 and takes register 0: undefined. Tier off too, since b19d707.
const wrong = [];
for (let n = 240; n < 264; n++) {
  const vars = Array.from({ length: n }, (_, i) => "v" + i + " = 0").join();
  const f = (0, eval)("((s, o) => { let " + vars + "; return s.at(v0) + o.m(v0, v1); })");
  try { if (f("a", { k: n, m() { return this && this.k; } }) !== "a" + n) wrong.push(n); } catch (e) { wrong.push(n + " " + e.name); }
}
wrong.join();
