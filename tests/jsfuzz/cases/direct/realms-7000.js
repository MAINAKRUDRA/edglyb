// realms, strings, through, clean
const document = { createElement() { let r = $262.createRealm(); const f = { contentWindow: r.global, isConnected: true, remove() {}, set srcdoc(html) { const code = html.slice(8, -9); Promise.resolve().then(() => { r = $262.createRealm(); f.contentWindow = r.global; r.evalScript(code); f.onload(); }); } }; return f; }, body: { append() {} } };
const setTimeout = (f) => { Promise.resolve().then(f); };
var s = 31, M = [], Z = 0;
function mix(v) {
  if (v !== v) v = 11;
  else if (v === 0) { if (1 / v < 0) v = 7; }
  s = (s << 5) ^ (s >>> 3) ^ v;
  if (v !== (v | 0)) full(v);
  return s;
}
function full(v) {
  let h;
  switch (typeof v) {
    case "number": h = v !== v ? 11 : v === 0 ? (1 / v < 0 ? 7 : 3) : (v | 0) ^ ((v % 1) * 65536 | 0) ^ (v > 4294967295 ? 5 : v < -4294967295 ? 6 : 0); break;
    case "string": h = v.length * 31 + 1; for (let k = 0; k < v.length && k < 12; k++) h = (h * 7 + v.charCodeAt(k)) | 0; break;
    case "boolean": h = v ? 17 : 19; break;
    case "undefined": h = 23; break;
    case "function": h = 29; break;
    default: h = v === null ? 37 : 41;
  }
  s = (Math.imul(s, 33) + h) | 0;
  return s;
}
function note(e) {
  mix(e instanceof Error ? e.name : e);
  if (M.length < 10) put(e instanceof Error ? String(e.stack).slice(0, 400) : typeof e);
}
function put(v) { if (M.length < 60) Object.defineProperty(M, M.length, { value: v, writable: true, enumerable: true, configurable: true }); }
function trace() { if (M.length < 10) put(String(new Error("at").stack).slice(0, 500)); }
var OV = { valueOf() { mix(1); return 4; } }, OS = { toString() { trace(); return "os"; } };
var ST = "abcAB", MP = new Map([[1, 2], ["k", 3]]), SE = new Set([1, "q"]), RX = /b/;
function show(v) { if (typeof v === "undefined") return "undefined"; return typeof v === "number" ? (Object.is(v, -0) ? "-0" : String(v)) : typeof v === "string" ? v.slice(0, 40) : v === null || typeof v !== "object" ? typeof v + ":" + (typeof v === "function" ? "" : String(v)) : Array.isArray(v) ? "[" + v.length + "]" : "{" + Object.keys(v).slice(0, 8) + "}"; }
const sleep = (n = 0) => new Promise(r => setTimeout(r, n));
function junk(n) { if (n > 5000) $262.gc(); let k = null; for (let i = 0; i < n; i++) k = { a: [i, {}], k: i & 7 ? k : null }; return k ? 1 : 0; }
const hold = w => ({ lit: w.lit, arr: w.arr, chk: w.chk, me: w.me, K: w.K, D: w.D, each: w.each, bounce: w.bounce, boom: w.boom, safe: w.safe, glob: w.glob, clos: w.clos, iter: w.iter, rest: w.rest, args: w.args, calc: w.calc });
const loaded = (f, code) => new Promise(r => { f.onload = () => { f.onload = null; r(); }; f.srcdoc = "<script>" + code + "<\/script>"; if (!f.isConnected) document.body.append(f); });
const tick = () => new Promise(r => setTimeout(r, 0));
let Out = "pending"; const Result = (async function() {
let g0 = 3;
let a1 = new Uint8Array(5);
(0, eval)("var tag = 7; function lit(i) { return { v: i, t: tag }; } function arr(i) { return [i, i + 1, tag]; }\nfunction chk(o) { return (Object.getPrototypeOf(o) === Object.prototype ? 1 : 0) + (o instanceof Array ? 2 : 0) + (o instanceof Object ? 4 : 0) + (Object.getPrototypeOf(o) === Array.prototype ? 8 : 0); }\nfunction me() { return this === globalThis ? tag : typeof this; } function K(a) { this.a = a; this.r = tag; } K.prototype.get = function() { return this.a + tag; };\nvar D = class extends K { constructor(a) { super(a); this.d = [a]; } get() { return super.get() + this.d.length; } };\nfunction each(f, n) { let t = 0; for (let i = 0; i < n; i++) t = (t * 3 + (f(i) | 0)) | 0; return t; }\nfunction bounce(f, g, n) { const o = { n }; return n > 0 ? ((f(g, f, n - 1) | 0) + tag + chk(o)) | 0 : tag; }\nfunction boom(i) { if (i % 7 === 3) null.x; if (i % 11 === 5) throw [i]; return i; } function safe(f, i) { try { return f(i); } catch (e) { return e instanceof TypeError ? \"T\" : e instanceof Array ? \"A\" : e && e.name || \"?\"; } }\nfunction glob() { tag = (tag * 3 + 1) | 0; return tag; } function clos(i) { const a = () => [i++, tag]; return a; } function iter(a) { let t = 0; for (const x of a) t = (t + x) | 0; return t; }\nfunction rest(...r) { return chk(r) + r.length; } function args() { return chk(arguments) + arguments.length; } function calc(a, b) { const o = { a, b }, l = [a, b]; for (let k = 0; k < 3; k++) { o.a = ((a = b) !== tag ? (a = a) : (a & tag)); l[k] = o.a; } return o.a + l.length + chk(l); }");
let w2f = document.createElement("iframe"); document.body.append(w2f); let w2 = w2f.contentWindow; w2.eval("var tag = 1007; function lit(i) { return { v: i, t: tag }; } function arr(i) { return [i, i + 1, tag]; }\nfunction chk(o) { return (Object.getPrototypeOf(o) === Object.prototype ? 1 : 0) + (o instanceof Array ? 2 : 0) + (o instanceof Object ? 4 : 0) + (Object.getPrototypeOf(o) === Array.prototype ? 8 : 0); }\nfunction me() { return this === globalThis ? tag : typeof this; } function K(a) { this.a = a; this.r = tag; } K.prototype.get = function() { return this.a + tag; };\nvar D = class extends K { constructor(a) { super(a); this.d = [a]; } get() { return super.get() + this.d.length; } };\nfunction each(f, n) { let t = 0; for (let i = 0; i < n; i++) t = (t * 3 + (f(i) | 0)) | 0; return t; }\nfunction bounce(f, g, n) { const o = { n }; return n > 0 ? ((f(g, f, n - 1) | 0) + tag + chk(o)) | 0 : tag; }\nfunction boom(i) { if (i % 7 === 3) null.x; if (i % 11 === 5) throw [i]; return i; } function safe(f, i) { try { return f(i); } catch (e) { return e instanceof TypeError ? \"T\" : e instanceof Array ? \"A\" : e && e.name || \"?\"; } }\nfunction glob() { tag = (tag * 3 + 1) | 0; return tag; } function clos(i) { const a = () => [i++, tag]; return a; } function iter(a) { let t = 0; for (const x of a) t = (t + x) | 0; return t; }\nfunction rest(...r) { return chk(r) + r.length; } function args() { return chk(arguments) + arguments.length; } function calc(a, b) { \"use strict\"; const o = { a, b }, l = [a, b]; for (let k = 0; k < 3; k++) { o.a = 100; l[k] = o.a; } return o.a + l.length + chk(l); }"); let w2h = { ...hold(w2) };
for (let i4 = 0, end = 735; i4 < end; ++i4) {
  try { mix(Math.floor(g0));
  for (const v5 of a1.slice(0, 6)) { for (let j6 = 3; j6 > 0; j6--) { mix((j6 + j6)); } }
  a1[0] ^= a1[i4 & 3]; } catch (e) { note(e); } finally { mix(1); }
}
let s8 = "\ud83d\ude00x";
function st7(a, b) { s8 = s8.length > 30 ? "" : s8 + a; return s8.length; }
for (let i9 = 0, end = 109; i9 < end; ++i9) {
  try { if (i9 === 5) { a1.length = 3; }
  mix(i9);
  { const { w: d10 = 1073741823 } = {}, [d11 = -2] = [100]; mix(d10); mix(d11); }
  mix(st7((i9 > s8 ? i9 : s8))); } catch (e) { note(e); } 
}
class Er12 extends Error { constructor(m, k) { super(m, { cause: k }); this.k = k; } get name() { return "Er12"; } }
function fl13(k, n) { const L = Array.from({ length: n }, (_, q) => q); let t = 0; try { "abc".replace(/./g, (v) => { v = v.charCodeAt(0) - 96; `${{ toString() { const v = k; `${{ toString() { const v = k; if (v === k) null.x; return ""; } }}`; return ""; } }}`; return ""; }); t += 1;  } catch (e) { mix(e instanceof Er12); mix(e instanceof Er12 ? e.message : typeof e); mix(e && e.cause === undefined); mix(e && e.k);  t += 50; } finally { t += 7; } return t; }
for (let r = 0; r < 6; r++) { mix(fl13(r % 5, 4));  }
for (let i14 = 0; i14 < 150; i14++) {
  try { try { try { if (a1[i14 & 3]) throw -0; a1[i14 & 3] ^= g0; } finally { mix(3); } } catch (e15) { note(e15); }
  g0 -= (i14 + i14);
  a1[1] += i14;
  mix(st7(g0, i14, (s8 << s8))); } catch (e) { note(e); } 
}
try { for (let i19 = 0; i19 < 759; i19++) {
  try { if (i19) throw new TypeError("t"); for (let j21 = 0; j21 < 4; j21++) { mix(st7(j21)); if (st7(g0, j21)) continue; mix(a1[i19 & 3]); } break; } catch (e20) { note(e20); mix(a1[i19 & 3]); }
  mix(((g0 < i19 ? g0 : i19) * 1073741823));
  switch ("k" + (a1.length & 3)) {
case "k0": mix(g0);
case "k1": mix((g0 = (g0 = g0))); break;
case "k2": g0++; break;
case "k3": g0 = fl13(i19 & 7, 6);

}
  mix(st7((0.5 + g0), (i19 + 3)));
} } catch (e) { note(e); }
for (let i3 = 0; i3 < 150; i3++) { try { mix(globalThis.chk(w2h.arr(i3))); mix(globalThis.me()); } catch (e) { mix(e instanceof TypeError); mix(e instanceof Array); mix(e && e.length); note(e); } }
  try { w2f.remove(); w2 = w2h; } catch (e) { note(e); }
for (let i3 = 0; i3 < 150; i3++) { try { mix(w2.chk(globalThis.clos(i3)())); mix(globalThis.rest(1, i3)); mix(globalThis.safe(w2.boom, i3)); } catch (e) { mix(e instanceof TypeError); mix(e instanceof Array); mix(e && e.length); note(e); } }
junk(500);  try { Object.defineProperty(w2, "tag", { configurable: true, get() { return 5; }, set(x) { mix(x); } }); } catch (e) { note(e); }
for (let i3 = 0; i3 < 12; i3++) { try { mix(w2h.calc.call(w2, i3, 2)); } catch (e) { mix(e instanceof TypeError); mix(e instanceof Array); mix(e && e.length); note(e); } }
junk(60000); await null; 
for (let i3 = 0; i3 < 40; i3++) { try { mix(globalThis.K.prototype.get.call(new (w2.K)(i3))); } catch (e) { mix(e instanceof TypeError); mix(e instanceof Array); mix(e && e.length); note(e); } }
junk(60000); await sleep(); try { w2f.remove(); w2 = w2h; } catch (e) { note(e); }
return [s, [() => show(g0), () => show(a1)].map(f => { try { return f(); } catch (e) { return "!" + (e && e.name); } }), M];
})();
Result.then(v => { Out = JSON.stringify(v.slice(0, 2)); }, e => { Out = "throw:" + (e && e.name); });
({ toString() { return Out; } })