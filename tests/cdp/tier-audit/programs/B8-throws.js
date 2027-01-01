(() => {
  const log = []; let h = 0; const note = x => { h = (h * 31 + x) | 0 };
  const thrower = (i) => { if (i % 7 == 3) throw i; return i };
  const a = i => { try { note(1); return thrower(i) } catch (e) { note(2); if (i % 2) throw e + 1; return -e } finally { note(3) } };
  const b = i => { for (const x of [1, 2, 3]) { try { if (x == 2) a(i); note(x) } catch (e) { note(e); if (i % 5 == 0) break; continue } finally { note(9) } } return i };
  const c = i => { try { [1, 2, 3].forEach(x => { if (x == 2) a(i) }) } catch (e) { note(e) } try { [3, 1, 2].sort((p, q) => { thrower(i); return p - q }) } catch (e) { note(e * 3) } try { "abc".replace(/b/, () => thrower(i)) } catch (e) { note(e * 5) } };
  function* gen(i) { try { yield i; yield a(i) } finally { note(77); try { thrower(i) } catch { note(78) } } }
  const d = i => { for (const x of gen(i)) { if (i % 3 == 0) break; note(x) } };
  const e = i => { const g = gen(i); g.next(); try { note(g.return(i).value) } catch (x) { note(x) } try { const k = gen(i); k.next(); k.throw(i) } catch (x) { note(x * 11) } };
  const f = i => { const o = { get x() { return thrower(i) }, set x(v) { thrower(v) }, valueOf() { return thrower(i) } }; try { note(o.x) } catch (x) { note(x) } try { o.x = i } catch (x) { note(x) } try { note(o + 1) } catch (x) { note(x) } };
  const deep = (i, n) => { try { return n ? deep(i, n - 1) : thrower(i) } finally { note(n) } };
  const all = [b, c, d, e, f, i => deep(i, i % 17)];
  for (let i = 0; i < 4000; i++) for (const fn of all) { try { fn(i) } catch (x) { note(typeof x == "number" ? x : 99999) } }
  return h;
})()
