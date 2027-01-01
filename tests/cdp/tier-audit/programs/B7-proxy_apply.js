(() => {
  const out = [];
  const t = (name, f) => { let kinds = new Set, d; for (let k = 0; k < 6; k++) { d = 0; try { f(0) } catch (e) { kinds.add(e instanceof RangeError ? e.message : String(e)) } } out.push(name + ":" + [...kinds].join("|")) };
  const q = new Proxy(function () {}, { apply(t, th, a) { return q(...a) } }); t("proxy apply", () => q(1));
  return out.join();
})()
