// Validation must name RET, not the preceding call, its continuation or
// the function start. Repeating each case crosses the compilation threshold.
(() => {
  function done() { return 1 }
  class Primitive extends Object {
    constructor() { super(); 0; return 0 }
  }
  class Missing extends Object {
    constructor() { done() }
  }
  class Later extends Object {
    constructor() {
      super();
      return Symbol.iterator;
    }
  }
  class Cleanup extends Object {
    constructor() {
      try {
        return done();
      } finally { done() }
    }
  }
  class FallsThrough extends Object {
    constructor() {
      done();
    }
  }
  const out = [];
  for (const [C, expected] of [[Primitive, '6:33'], [Missing, '9:28'], [Later, '14:7'],
                               [Cleanup, '20:9'], [FallsThrough, '27:5']]) {
    const sites = new Set();
    for (let i = 0; i < 100; i++) {
      try { new C() } catch (e) {
        const site = e.stack.split('\n')[1];
        if (!site.includes(':' + expected + ')')) throw Error(site);
        sites.add(e.name + ':' + site);
      }
    }
    out.push([...sites]);
  }
  return JSON.stringify(out);
})()
