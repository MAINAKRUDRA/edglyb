(() => {
  const out = []; const N = 9000;
  // a long straight function with forward and backward jumps over all of it
  let s = "(n)=>{let t=0;for(let r=0;r<n;r++){if(r%3==2)continue;"; for (let i = 0; i < 6000; i++) s += `t=(t+r*${i})|0;`; s += "}return t}";
  const f = (0, eval)(s); let x = 0; for (let i = 0; i < 40; i++) x ^= f(6); out.push(x);
  for (const cases of [100, 1000, 5000, 10000, 20000]) { let w = "(v)=>{switch(v){"; for (let i = 0; i < cases; i++) w += `case ${i * 7}:return ${i};`; w += "case 'q':return 'q';case 1.5:return 'd';default:return -1}}"; const g = (0, eval)(w); let y = 0; for (let i = 0; i < 400; i++) y = (y * 31 + g(i * 49 % (cases * 8))) | 0; out.push(cases + ":" + y + g("q") + g(1.5) + g((cases - 1) * 7) + g(-7)) }
  // as large as the limit of 65,536 words, and around it
  for (const n of [3000, 9000, 13100, 16400, 22000]) { let w = "(a,b)=>{let t=a;for(let k=0;k<3;k++){"; for (let i = 0; i < n; i++) w += `t=t+b|0;`; w += "}return t}"; const g = (0, eval)(w); let y = 0; for (let i = 0; i < 90; i++) y = (y + g(i, 3)) | 0; out.push(n + ":" + y) }
  return out.join(" ");
})()
