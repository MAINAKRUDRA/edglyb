// Generators and async functions suspended in functions whose code is given up, compiled again, and reset.
(() => {
  const log = [];
  function* g(n) { let s = 0; for (let i = 0; i < n; i++) { s += i; if (i % 50 == 49) s += yield s } return s }
  const gs = Array.from({ length: 50 }, (_, i) => g(400 + i));
  let sum = 0;
  for (let round = 0; round < 9; round++) {
    for (const x of gs) { const r = x.next(round); sum += r.value || 0 }
    for (let k = 0; k < 200; k++) { const f = eval("(a,b)=>{let t=0;for(let i=0;i<a;i++)t+=b^i^" + k + ";return t}"); for (let j = 0; j < 9; j++) sum += f(20, j) }
    $262.gc();
  }
  function rec(n, f) { return n == 0 ? f() : rec(n - 1, f) + 1 }
  for (let i = 0; i < 300; i++) sum += rec(50, () => { if (i % 60 == 0) { $262.gc(); for (let k = 0; k < 80; k++) eval("(a=>{let t=0;for(let i=0;i<50;i++)t+=a;return t})")(k) } return i });
  return sum;
})()
