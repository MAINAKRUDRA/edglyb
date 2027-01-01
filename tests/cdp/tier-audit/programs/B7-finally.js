(() => {
  const out = [];
  let d = 0; const t = (name, f) => { let kinds = new Set; for (let k = 0; k < 2; k++) { d = 0; try { f(0) } catch (e) { kinds.add(e instanceof RangeError ? e.message : String(e)) } } out.push(name + ":" + [...kinds].join("|")) };
  const fin = n => { try { return fin(n + 1) + 1 } finally { d++ } }; t("finally", fin);
  return out.join();
})()
