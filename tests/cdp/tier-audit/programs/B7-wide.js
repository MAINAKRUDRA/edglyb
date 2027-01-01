(() => {
  const out = [];
  const t = (name, f) => { let kinds = new Set, d; for (let k = 0; k < 6; k++) { d = 0; try { f(0) } catch (e) { kinds.add(e instanceof RangeError ? e.message : String(e)) } } out.push(name + ":" + [...kinds].join("|")) };
  const big = (a, b, c) => { let a0 = a, a1 = a, a2 = a, a3 = a, a4 = a, a5 = a, a6 = a, a7 = a, a8 = a, a9 = a; return big(a0 + 1, b, c) + a1 + a2 + a3 + a4 + a5 + a6 + a7 + a8 + a9 }; t("wide", big);
  return out.join();
})()
