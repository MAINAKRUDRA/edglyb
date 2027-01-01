(() => {
  const out = [];
  const t = (name, f) => { let kinds = new Set, d; for (let k = 0; k < 6; k++) { d = 0; try { f(0) } catch (e) { kinds.add(e instanceof RangeError ? e.message : String(e)) } } out.push(name + ":" + [...kinds].join("|")) };
  class L { constructor(n) { this.x = n && new L(n + 1) } } class M extends L { constructor(n) { super(0); this.y = new M(n + 1) } } t("super", n => new M(n));
  return out.join();
})()
