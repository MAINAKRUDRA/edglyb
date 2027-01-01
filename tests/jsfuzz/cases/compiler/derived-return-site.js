// A derived return validates the result after the last call has finished.
// Neither a tier handoff nor the last successful call should select its pc.
(() => {
  function done() { return 1 }
  class Primitive extends Object {
    constructor() { super(); 0; return 0 }
  }
  class Missing extends Object {
    constructor() { done() }
  }
  const out = [];
  for (const C of [Primitive, Missing]) {
    const sites = new Set();
    for (let i = 0; i < 100; i++) {
      try { new C() } catch (e) { sites.add(e.name + ':' + e.stack.split('\n')[1]) }
    }
    out.push([...sites]);
  }
  return JSON.stringify(out);
})()
