// realms, sorts, adds
const document = { createElement() { let r = $262.createRealm(); const f = { contentWindow: r.global, isConnected: true, remove() {}, set srcdoc(html) { const code = html.slice(8, -9); Promise.resolve().then(() => { r = $262.createRealm(); f.contentWindow = r.global; r.evalScript(code); f.onload(); }); } }; return f; }, body: { append() {} } };
const setTimeout = (f) => { Promise.resolve().then(f); };
var s = 67, M = [], Z = 0;
function mix(v) {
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
let a1 = new Int32Array(4);
(0, eval)("var tag = 7; function lit(i) { return { v: i, t: tag }; } function arr(i) { return [i, i + 1, tag]; }\nfunction chk(o) { return (Object.getPrototypeOf(o) === Object.prototype ? 1 : 0) + (o instanceof Array ? 2 : 0) + (o instanceof Object ? 4 : 0) + (Object.getPrototypeOf(o) === Array.prototype ? 8 : 0); }\nfunction me() { return this === globalThis ? tag : typeof this; } function K(a) { this.a = a; this.r = tag; } K.prototype.get = function() { return this.a + tag; };\nvar D = class extends K { constructor(a) { super(a); this.d = [a]; } get() { return super.get() + this.d.length; } };\nfunction each(f, n) { let t = 0; for (let i = 0; i < n; i++) t = (t * 3 + (f(i) | 0)) | 0; return t; }\nfunction bounce(f, g, n) { const o = { n }; return n > 0 ? ((f(g, f, n - 1) | 0) + tag + chk(o)) | 0 : tag; }\nfunction boom(i) { if (i % 7 === 3) null.x; if (i % 11 === 5) throw [i]; return i; } function safe(f, i) { try { return f(i); } catch (e) { return e instanceof TypeError ? \"T\" : e instanceof Array ? \"A\" : e && e.name || \"?\"; } }\nfunction glob() { tag = (tag * 3 + 1) | 0; return tag; } function clos(i) { const a = () => [i++, tag]; return a; } function iter(a) { let t = 0; for (const x of a) t = (t + x) | 0; return t; }\nfunction rest(...r) { return chk(r) + r.length; } function args() { return chk(arguments) + arguments.length; } function calc(a, b) { const o = { a, b }, l = [a, b]; for (let k = 0; k < 3; k++) { o.a = ((q2) => q2)((tag + a)); l[k] = o.a; } return o.a + l.length + chk(l); }");
let w3f = document.createElement("iframe"); document.body.append(w3f); let w3 = w3f.contentWindow; w3.eval("var tag = 1007; function lit(i) { return { v: i, t: tag }; } function arr(i) { return [i, i + 1, tag]; }\nfunction chk(o) { return (Object.getPrototypeOf(o) === Object.prototype ? 1 : 0) + (o instanceof Array ? 2 : 0) + (o instanceof Object ? 4 : 0) + (Object.getPrototypeOf(o) === Array.prototype ? 8 : 0); }\nfunction me() { return this === globalThis ? tag : typeof this; } function K(a) { this.a = a; this.r = tag; } K.prototype.get = function() { return this.a + tag; };\nvar D = class extends K { constructor(a) { super(a); this.d = [a]; } get() { return super.get() + this.d.length; } };\nfunction each(f, n) { let t = 0; for (let i = 0; i < n; i++) t = (t * 3 + (f(i) | 0)) | 0; return t; }\nfunction bounce(f, g, n) { const o = { n }; return n > 0 ? ((f(g, f, n - 1) | 0) + tag + chk(o)) | 0 : tag; }\nfunction boom(i) { if (i % 7 === 3) null.x; if (i % 11 === 5) throw [i]; return i; } function safe(f, i) { try { return f(i); } catch (e) { return e instanceof TypeError ? \"T\" : e instanceof Array ? \"A\" : e && e.name || \"?\"; } }\nfunction glob() { tag = (tag * 3 + 1) | 0; return tag; } function clos(i) { const a = () => [i++, tag]; return a; } function iter(a) { let t = 0; for (const x of a) t = (t + x) | 0; return t; }\nfunction rest(...r) { return chk(r) + r.length; } function args() { return chk(arguments) + arguments.length; } function calc(a, b) { \"use strict\"; const o = { a, b }, l = [a, b]; for (let k = 0; k < 3; k++) { o.a = b; l[k] = o.a; } return o.a + l.length + chk(l); }"); let w3h = { ...hold(w3) };
let w4f = document.createElement("iframe"); document.body.append(w4f); let w4 = w4f.contentWindow; w4.eval("var tag = 2007; function lit(i) { return { v: i, t: tag }; } function arr(i) { return [i, i + 1, tag]; }\nfunction chk(o) { return (Object.getPrototypeOf(o) === Object.prototype ? 1 : 0) + (o instanceof Array ? 2 : 0) + (o instanceof Object ? 4 : 0) + (Object.getPrototypeOf(o) === Array.prototype ? 8 : 0); }\nfunction me() { return this === globalThis ? tag : typeof this; } function K(a) { this.a = a; this.r = tag; } K.prototype.get = function() { return this.a + tag; };\nvar D = class extends K { constructor(a) { super(a); this.d = [a]; } get() { return super.get() + this.d.length; } };\nfunction each(f, n) { let t = 0; for (let i = 0; i < n; i++) t = (t * 3 + (f(i) | 0)) | 0; return t; }\nfunction bounce(f, g, n) { const o = { n }; return n > 0 ? ((f(g, f, n - 1) | 0) + tag + chk(o)) | 0 : tag; }\nfunction boom(i) { if (i % 7 === 3) null.x; if (i % 11 === 5) throw [i]; return i; } function safe(f, i) { try { return f(i); } catch (e) { return e instanceof TypeError ? \"T\" : e instanceof Array ? \"A\" : e && e.name || \"?\"; } }\nfunction glob() { tag = (tag * 3 + 1) | 0; return tag; } function clos(i) { const a = () => [i++, tag]; return a; } function iter(a) { let t = 0; for (const x of a) t = (t + x) | 0; return t; }\nfunction rest(...r) { return chk(r) + r.length; } function args() { return chk(arguments) + arguments.length; } function calc(a, b) { const o = { a, b }, l = [a, b]; for (let k = 0; k < 3; k++) { o.a = (a ^= (a > a)); l[k] = o.a; } return o.a + l.length + chk(l); }"); let w4h = { ...hold(w4) };
let w5f = document.createElement("iframe"); document.body.append(w5f); let w5 = w5f.contentWindow; w5.eval("var tag = 3007; function lit(i) { return { v: i, t: tag }; } function arr(i) { return [i, i + 1, tag]; }\nfunction chk(o) { return (Object.getPrototypeOf(o) === Object.prototype ? 1 : 0) + (o instanceof Array ? 2 : 0) + (o instanceof Object ? 4 : 0) + (Object.getPrototypeOf(o) === Array.prototype ? 8 : 0); }\nfunction me() { return this === globalThis ? tag : typeof this; } function K(a) { this.a = a; this.r = tag; } K.prototype.get = function() { return this.a + tag; };\nvar D = class extends K { constructor(a) { super(a); this.d = [a]; } get() { return super.get() + this.d.length; } };\nfunction each(f, n) { let t = 0; for (let i = 0; i < n; i++) t = (t * 3 + (f(i) | 0)) | 0; return t; }\nfunction bounce(f, g, n) { const o = { n }; return n > 0 ? ((f(g, f, n - 1) | 0) + tag + chk(o)) | 0 : tag; }\nfunction boom(i) { if (i % 7 === 3) null.x; if (i % 11 === 5) throw [i]; return i; } function safe(f, i) { try { return f(i); } catch (e) { return e instanceof TypeError ? \"T\" : e instanceof Array ? \"A\" : e && e.name || \"?\"; } }\nfunction glob() { tag = (tag * 3 + 1) | 0; return tag; } function clos(i) { const a = () => [i++, tag]; return a; } function iter(a) { let t = 0; for (const x of a) t = (t + x) | 0; return t; }\nfunction rest(...r) { return chk(r) + r.length; } function args() { return chk(arguments) + arguments.length; } function calc(a, b) { \"use strict\"; const o = { a, b }, l = [a, b]; for (let k = 0; k < 3; k++) { o.a = ((b || tag) >>> undefined); l[k] = o.a; } return o.a + l.length + chk(l); }"); let w5h = { ...hold(w5) };
try { for (let i7 = 0, end = 40; i7 < end; ++i7) {
  if (i7 === 38) { delete a1[1]; }
  mix(((i7 > 6 ? g0 : i7) * a1[g0 & 3]));
  mix((g0 + a1[i7]));
} } catch (e) { note(e); }
var cc = 0; function so8(r) { let a = Array.from({ length: 63 }, (_, i) => ({ k: 0, i }));  cc = 0; const cmp9 = function(x, y) { cc++; return x.k < y.k ? -1 : x.k > y.k ? 1 : -0; }; let h = 7; try { const b = a.sort(cmp9); for (let q = 0; q < b.length; q++) h = (h * 31 + (q in b ? b[q] ? b[q].i : 5 : 6)) | 0; mix(h); mix(b === a); } catch (e) { note(e); } h = 1; for (let q = 0; q < a.length; q++) h = (h * 31 + (q in a ? a[q] ? a[q].i : 5 : 6)) | 0; mix(h); put(cc); delete Array.prototype[3]; return 1; }
for (let r = 0; r < 1; r++) so8(r);
for (let i10 = 0, end = 858; i10 < end; ++i10) {
  try { if (i10 === 5) { { const ap = Object.getPrototypeOf([][Symbol.iterator]()), old = ap.next; let left = 40; ap.next = function() { if (left > 0) { left--; mix(6); } return old.call(this); }; } }
  g0 *= ((a1[0] ^= g0) / 6);
  g0 = g0;
  mix(-2147483648); } catch (e) { note(e); } 
}
const ad11B = { b: 1 }; function ad11(o, v) { "use strict"; o.a2 = 1; o.n0 = v; return o; } const ad11K = "n0"; function ad11g(o) { return o.n0; } function ad11i(o) { return "n0" in o; }
{ const m = Object.create(ad11B), c = Object.create(m); for (let i = 0; i < 9; i++) { ad11(Object.create(ad11B), i); mix(ad11g(c)); mix(ad11i(c)); }
  try { Object.defineProperty(ad11B, "n0", { configurable: true, value: -1, writable: false }); } catch (e) { note(e); }
  for (let i = 0; i < 4; i++) try { mix(ad11g(c)); mix(ad11i(c)); const o = ad11(Object.create(ad11B), i); mix(Object.keys(o).join()); mix(ad11g(o)); } catch (e) { note(e); } delete ad11B.n0; mix(Object.keys(ad11(Object.create(ad11B), 2)).length); }
const ad12B = { b: 1 }; function ad12(o, v) { o.a2 = 1; o.n1 = v; return o; } const ad12K = "n1"; function ad12g(o) { return o.n1; } function ad12i(o) { return "n1" in o; }
{ const m = {}, c = Object.create(m); for (let i = 0; i < 30; i++) { ad12({}, i); mix(ad12g(c)); mix(ad12i(c)); }
  try { Object.prototype.n1 = 3; } catch (e) { note(e); }
  for (let i = 0; i < 4; i++) try { mix(ad12g(c)); mix(ad12i(c)); const o = ad12({}, i); mix(Object.keys(o).join()); mix(ad12g(o)); } catch (e) { note(e); } delete Object.prototype.n1; mix(Object.keys(ad12({}, 2)).length); }
const ad13B = { b: 1 }; function ad13(o, v) { o.k2 = v; return o; } const ad13K = "k2"; function ad13g(o) { return o.k2; } function ad13i(o) { return "k2" in o; }
{ const m = { a: 1 }, c = Object.create(m); for (let i = 0; i < 3; i++) { ad13({ a: 1 }, i); mix(ad13g(c)); mix(ad13i(c)); }
  try { ad13(m, -1); } catch (e) { note(e); }
  for (let i = 0; i < 4; i++) try { mix(ad13g(c)); mix(ad13i(c)); const o = ad13({ a: 1 }, i); mix(Object.keys(o).join()); mix(ad13g(o)); } catch (e) { note(e); } delete Object.prototype.k2; mix(Object.keys(ad13({ a: 1 }, 2)).length); }
const ad14B = { b: 1 }; function ad14(o, v) { o.a2 = 1; o.n3 = v; return o; } const ad14K = "n3"; function ad14g(o) { return o.n3; } function ad14i(o) { return "n3" in o; }
{ const m = Object.create(ad14B), c = Object.create(m); for (let i = 0; i < 9; i++) { ad14(Object.create(ad14B), i); mix(ad14g(c)); mix(ad14i(c)); }
  try { ad14(m, 5); mix(ad14g(c)); delete m.n3; } catch (e) { note(e); }
  for (let i = 0; i < 4; i++) try { mix(ad14g(c)); mix(ad14i(c)); const o = ad14(Object.create(ad14B), i); mix(Object.keys(o).join()); mix(ad14g(o)); } catch (e) { note(e); } delete ad14B.n3; mix(Object.keys(ad14(Object.create(ad14B), 2)).length); }
const ad15B = { b: 1 }; function ad15(o, v) { "use strict"; o.n4 = v; return o; } const ad15K = "n4"; function ad15g(o) { return o.n4; } function ad15i(o) { return "n4" in o; }
{ const m = Object.create(ad15B), c = Object.create(m); for (let i = 0; i < 9; i++) { ad15(Object.create(ad15B), i); mix(ad15g(c)); mix(ad15i(c)); }
  try { ad15B.n4 = 3; } catch (e) { note(e); }
  for (let i = 0; i < 4; i++) try { mix(ad15g(c)); mix(ad15i(c)); const o = ad15(Object.create(ad15B), i); mix(Object.keys(o).join()); mix(ad15g(o)); } catch (e) { note(e); } delete ad15B.n4; mix(Object.keys(ad15(Object.create(ad15B), 2)).length); }
function f16(p17, p18, p19, ...r20) {
  
  return (0 << (p17 + p18));
}
function hot22(t) {
for (let i21 = 0; i21 < 146; i21++) {
  mix(g0);
  mix(i21);
  mix(f16((false + i21), 0.5, 33));
}
return t;
}
for (let t = 0; t < 4; t++) { try { mix(hot22(t)); } catch (e) { note(e); } }
function hot24(t) {
for (let i23 = 176; i23 > 0; i23--) {
  g0 %= ((i23 != i23) + (i23 & i23));
  mix(f16(33, (i23 ?? i23), (g0 - i23), (i23 <= i23), i23));
  if (i23 === 33) { Array.prototype[Symbol.iterator] = function*() { yield 1; yield 2; }; }
}
return t;
}
for (let t = 0; t < 4; t++) { try { mix(hot24(t)); } catch (e) { note(e); } }
for (let i6 = 0; i6 < 40; i6++) { try { mix(w5h.boom(i6)); mix(globalThis.me()); mix(w4.bounce(w4h.bounce, w4.bounce, 1)); } catch (e) { mix(e instanceof TypeError); mix(e instanceof Array); mix(e && e.length); note(e); } }
junk(500); await null; try { Object.defineProperty(w3, "tag", { configurable: true, get() { return 5; }, set(x) { mix(x); } }); } catch (e) { note(e); }
for (let i6 = 0; i6 < 12; i6++) { try { mix(new (w4.D)("s").get()); } catch (e) { mix(e instanceof TypeError); mix(e instanceof Array); mix(e && e.length); note(e); } }
 await null; try { w5.eval("var tag = 494; function lit(i) { return { v: i, t: tag }; } function arr(i) { return [i, i + 1, tag]; }\nfunction chk(o) { return (Object.getPrototypeOf(o) === Object.prototype ? 1 : 0) + (o instanceof Array ? 2 : 0) + (o instanceof Object ? 4 : 0) + (Object.getPrototypeOf(o) === Array.prototype ? 8 : 0); }\nfunction me() { return this === globalThis ? tag : typeof this; } function K(a) { this.a = a; this.r = tag; } K.prototype.get = function() { return this.a + tag; };\nvar D = class extends K { constructor(a) { super(a); this.d = [a]; } get() { return super.get() + this.d.length; } };\nfunction each(f, n) { let t = 0; for (let i = 0; i < n; i++) t = (t * 3 + (f(i) | 0)) | 0; return t; }\nfunction bounce(f, g, n) { const o = { n }; return n > 0 ? ((f(g, f, n - 1) | 0) + tag + chk(o)) | 0 : tag; }\nfunction boom(i) { if (i % 7 === 3) null.x; if (i % 11 === 5) throw [i]; return i; } function safe(f, i) { try { return f(i); } catch (e) { return e instanceof TypeError ? \"T\" : e instanceof Array ? \"A\" : e && e.name || \"?\"; } }\nfunction glob() { tag = (tag * 3 + 1) | 0; return tag; } function clos(i) { const a = () => [i++, tag]; return a; } function iter(a) { let t = 0; for (const x of a) t = (t + x) | 0; return t; }\nfunction rest(...r) { return chk(r) + r.length; } function args() { return chk(arguments) + arguments.length; } function calc(a, b) { const o = { a, b }, l = [a, b]; for (let k = 0; k < 3; k++) { o.a = (a++); l[k] = o.a; } return o.a + l.length + chk(l); }"); } catch (e) { note(e); }
for (let i6 = 0; i6 < 12; i6++) { try { mix(w3.chk(globalThis.lit(i6))); mix(w4.chk([1].map(w3.lit)[0])); } catch (e) { mix(e instanceof TypeError); mix(e instanceof Array); mix(e && e.length); note(e); } }
junk(60000);  try { w4.lit = w3.lit; } catch (e) { note(e); }
return [s, [() => show(g0), () => show(a1)].map(f => { try { return f(); } catch (e) { return "!" + (e && e.name); } }), M];
})();
Result.then(v => { Out = JSON.stringify(v.slice(0, 2)); }, e => { Out = "throw:" + (e && e.name); });
({ toString() { return Out; } })