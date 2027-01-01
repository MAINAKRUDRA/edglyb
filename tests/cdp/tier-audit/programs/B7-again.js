// The limit reached and caught 1,000 times from one place, and work in between that must stay right.
(() => {
  let n = 0, sum = 0; const f = i => f(i + 1) + 1, g = (i, a) => [i].map(x => g(x + 1, a))[0];
  const depth = new Set;
  for (let k = 0; k < 1000; k++) { let d = 0; const h = i => { d = i; return h(i + 1) + 1 }; try { k % 10 ? h(0) : g(0) } catch (e) { if (e instanceof RangeError) n++ } for (let i = 0; i < 50; i++) sum += i ^ k }
  return n + " " + sum;
})()
