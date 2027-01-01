// callbacks, realms, clean
const document = { createElement() { let r = $262.createRealm(); const f = { contentWindow: r.global, isConnected: true, remove() {}, set srcdoc(html) { const code = html.slice(8, -9); Promise.resolve().then(() => { r = $262.createRealm(); f.contentWindow = r.global; r.evalScript(code); f.onload(); }); } }; return f; }, body: { append() {} } };
const setTimeout = (f) => { Promise.resolve().then(f); };
var s = 67, M = [], Z = 0;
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
let g0 = 4;
var st = 0, dz = 0; let cb1z = (x) => x; let cb1 = (function(a, v, i, o, z = 3) { return v; }).bind({ q: 1 });
const ar2m = Array.prototype.reduce; const ar2s = v => { mix(v); if (v && typeof v === "object") { mix(v.length); mix(Array.isArray(v)); mix(Object.getPrototypeOf(v) === Array.prototype); let k = 0; for (const q of Object.keys(v)) { if (k++ > 70) break; mix(q); mix(v[q]); } } }; function run3(times, small) { for (let t = 0; t < times; t++) { const a = small ? [1, 2] : (() => { const a = Array.from({ length: 5 }, (_, i) => i); Object.defineProperty(a, 3, { configurable: true, enumerable: true, get() { mix("get"); return 100; }, set(v) { mix(v); } }); return a; })(); try { ar2s(Reflect.apply(ar2m, a, [cb1, "i"])); } catch (e) { note(e); } ar2s(a); } return times; }
function deep4(n) { return n ? (() => deep4(n - 1))() : run3(3, false); }
 deep4(9); Array.prototype.reduce = ar2m; { const m = ar2m; mix(m.name); mix(m.length); mix(Object.getOwnPropertyNames(m).join()); mix("prototype" in m); mix(String(m).includes("[native code]")); mix(Object.keys(m).length); try { new m(); } catch (e) { mix(e.name); } put(String(m)); }
try { for (let i5 = 30; i5 > 0; i5--) {
  if (i5 === 5) { g0 = [7]; }
  mix(2.25);
  if (g0++) { if (g0) { mix((!8)); } else { mix(g0); } } else { try { g0 = (g0 = g0); mix(((65536 << g0) >> (i5 <= i5 ? i5 : i5)));  } catch (e6) { note(e6); mix(run3(1, true)); } }
  mix(((g0 = (g0 = i5)) * g0++));
  mix(run3(1, true));
  if (i5 === 8) { g0 = false; }
} } catch (e) { note(e); }
(0, eval)("var tag = 7; function lit(i) { return { v: i, t: tag }; } function arr(i) { return [i, i + 1, tag]; }\nfunction chk(o) { return (Object.getPrototypeOf(o) === Object.prototype ? 1 : 0) + (o instanceof Array ? 2 : 0) + (o instanceof Object ? 4 : 0) + (Object.getPrototypeOf(o) === Array.prototype ? 8 : 0); }\nfunction me() { return this === globalThis ? tag : typeof this; } function K(a) { this.a = a; this.r = tag; } K.prototype.get = function() { return this.a + tag; };\nvar D = class extends K { constructor(a) { super(a); this.d = [a]; } get() { return super.get() + this.d.length; } };\nfunction each(f, n) { let t = 0; for (let i = 0; i < n; i++) t = (t * 3 + (f(i) | 0)) | 0; return t; }\nfunction bounce(f, g, n) { const o = { n }; return n > 0 ? ((f(g, f, n - 1) | 0) + tag + chk(o)) | 0 : tag; }\nfunction boom(i) { if (i % 7 === 3) null.x; if (i % 11 === 5) throw [i]; return i; } function safe(f, i) { try { return f(i); } catch (e) { return e instanceof TypeError ? \"T\" : e instanceof Array ? \"A\" : e && e.name || \"?\"; } }\nfunction glob() { tag = (tag * 3 + 1) | 0; return tag; } function clos(i) { const a = () => [i++, tag]; return a; } function iter(a) { let t = 0; for (const x of a) t = (t + x) | 0; return t; }\nfunction rest(...r) { return chk(r) + r.length; } function args() { return chk(arguments) + arguments.length; } function calc(a, b) { const o = { a, b }, l = [a, b]; for (let k = 0; k < 3; k++) { o.a = (a * a); l[k] = o.a; } return o.a + l.length + chk(l); }");
let w7f = document.createElement("iframe"); document.body.append(w7f); let w7 = w7f.contentWindow; w7.eval("var tag = 1007; function lit(i) { return { v: i, t: tag }; } function arr(i) { return [i, i + 1, tag]; }\nfunction chk(o) { return (Object.getPrototypeOf(o) === Object.prototype ? 1 : 0) + (o instanceof Array ? 2 : 0) + (o instanceof Object ? 4 : 0) + (Object.getPrototypeOf(o) === Array.prototype ? 8 : 0); }\nfunction me() { return this === globalThis ? tag : typeof this; } function K(a) { this.a = a; this.r = tag; } K.prototype.get = function() { return this.a + tag; };\nvar D = class extends K { constructor(a) { super(a); this.d = [a]; } get() { return super.get() + this.d.length; } };\nfunction each(f, n) { let t = 0; for (let i = 0; i < n; i++) t = (t * 3 + (f(i) | 0)) | 0; return t; }\nfunction bounce(f, g, n) { const o = { n }; return n > 0 ? ((f(g, f, n - 1) | 0) + tag + chk(o)) | 0 : tag; }\nfunction boom(i) { if (i % 7 === 3) null.x; if (i % 11 === 5) throw [i]; return i; } function safe(f, i) { try { return f(i); } catch (e) { return e instanceof TypeError ? \"T\" : e instanceof Array ? \"A\" : e && e.name || \"?\"; } }\nfunction glob() { tag = (tag * 3 + 1) | 0; return tag; } function clos(i) { const a = () => [i++, tag]; return a; } function iter(a) { let t = 0; for (const x of a) t = (t + x) | 0; return t; }\nfunction rest(...r) { return chk(r) + r.length; } function args() { return chk(arguments) + arguments.length; } function calc(a, b) { \"use strict\"; const o = { a, b }, l = [a, b]; for (let k = 0; k < 3; k++) { o.a = 2.25; l[k] = o.a; } return o.a + l.length + chk(l); }"); let w7h = { ...hold(w7) };
let w8f = document.createElement("iframe"); document.body.append(w8f); let w8 = w8f.contentWindow; w8.eval("var tag = 2007; function lit(i) { return { v: i, t: tag }; } function arr(i) { return [i, i + 1, tag]; }\nfunction chk(o) { return (Object.getPrototypeOf(o) === Object.prototype ? 1 : 0) + (o instanceof Array ? 2 : 0) + (o instanceof Object ? 4 : 0) + (Object.getPrototypeOf(o) === Array.prototype ? 8 : 0); }\nfunction me() { return this === globalThis ? tag : typeof this; } function K(a) { this.a = a; this.r = tag; } K.prototype.get = function() { return this.a + tag; };\nvar D = class extends K { constructor(a) { super(a); this.d = [a]; } get() { return super.get() + this.d.length; } };\nfunction each(f, n) { let t = 0; for (let i = 0; i < n; i++) t = (t * 3 + (f(i) | 0)) | 0; return t; }\nfunction bounce(f, g, n) { const o = { n }; return n > 0 ? ((f(g, f, n - 1) | 0) + tag + chk(o)) | 0 : tag; }\nfunction boom(i) { if (i % 7 === 3) null.x; if (i % 11 === 5) throw [i]; return i; } function safe(f, i) { try { return f(i); } catch (e) { return e instanceof TypeError ? \"T\" : e instanceof Array ? \"A\" : e && e.name || \"?\"; } }\nfunction glob() { tag = (tag * 3 + 1) | 0; return tag; } function clos(i) { const a = () => [i++, tag]; return a; } function iter(a) { let t = 0; for (const x of a) t = (t + x) | 0; return t; }\nfunction rest(...r) { return chk(r) + r.length; } function args() { return chk(arguments) + arguments.length; } function calc(a, b) { \"use strict\"; const o = { a, b }, l = [a, b]; for (let k = 0; k < 3; k++) { o.a = a; l[k] = o.a; } return o.a + l.length + chk(l); }"); let w8h = { ...hold(w8) };
const sr9 = new ShadowRealm(); sr9.evaluate("var tag = 1007; function lit(i) { return { v: i, t: tag }; } function arr(i) { return [i, i + 1, tag]; }\nfunction chk(o) { return (Object.getPrototypeOf(o) === Object.prototype ? 1 : 0) + (o instanceof Array ? 2 : 0) + (o instanceof Object ? 4 : 0) + (Object.getPrototypeOf(o) === Array.prototype ? 8 : 0); }\nfunction me() { return this === globalThis ? tag : typeof this; } function K(a) { this.a = a; this.r = tag; } K.prototype.get = function() { return this.a + tag; };\nvar D = class extends K { constructor(a) { super(a); this.d = [a]; } get() { return super.get() + this.d.length; } };\nfunction each(f, n) { let t = 0; for (let i = 0; i < n; i++) t = (t * 3 + (f(i) | 0)) | 0; return t; }\nfunction bounce(f, g, n) { const o = { n }; return n > 0 ? ((f(g, f, n - 1) | 0) + tag + chk(o)) | 0 : tag; }\nfunction boom(i) { if (i % 7 === 3) null.x; if (i % 11 === 5) throw [i]; return i; } function safe(f, i) { try { return f(i); } catch (e) { return e instanceof TypeError ? \"T\" : e instanceof Array ? \"A\" : e && e.name || \"?\"; } }\nfunction glob() { tag = (tag * 3 + 1) | 0; return tag; } function clos(i) { const a = () => [i++, tag]; return a; } function iter(a) { let t = 0; for (const x of a) t = (t + x) | 0; return t; }\nfunction rest(...r) { return chk(r) + r.length; } function args() { return chk(arguments) + arguments.length; } function calc(a, b) { \"use strict\"; const o = { a, b }, l = [a, b]; for (let k = 0; k < 3; k++) { o.a = 2.25; l[k] = o.a; } return o.a + l.length + chk(l); }"); const sr9e = sr9.evaluate("(f, n) => each(f, n)"), sr9c = sr9.evaluate("(a, b) => chk({ a }) + chk([b]) + (a | 0)"), sr9g = sr9.evaluate("glob");
function hot14(t) {
for (let i11 = 0, end = 115; i11 < end; ++i11) {
  try { try { if ((i11 >> i11)) throw null; if (run3(1, true)) { mix(g0++); } else { g0 += ((i11 | i11) << g0++); } } finally { mix(3); } } catch (e12) { note(e12); }
  mix(run3(1, true));
  if (i11 === 3) { g0 = 2147483647; }
}
return t;
}
for (let t = 0; t < 5; t++) { try { mix(hot14(t)); } catch (e) { note(e); } }
for (let i10 = 0; i10 < 40; i10++) { try { mix(w8h.chk(globalThis.clos(i10)())); mix(w8.safe(w7.boom, i10)); } catch (e) { mix(e instanceof TypeError); mix(e instanceof Array); mix(e && e.length); note(e); } }
junk(500); await sleep(); 
for (let i10 = 0; i10 < 12; i10++) { try { mix(w8.lit(i10).t); mix(globalThis.clos(i10)()[1]); } catch (e) { mix(e instanceof TypeError); mix(e instanceof Array); mix(e && e.length); note(e); } }
junk(500); await sleep(); try { await loaded(w8f, "(0, eval)(\"var tag = 435; function lit(i) { return { v: i, t: tag }; } function arr(i) { return [i, i + 1, tag]; }\\nfunction chk(o) { return (Object.getPrototypeOf(o) === Object.prototype ? 1 : 0) + (o instanceof Array ? 2 : 0) + (o instanceof Object ? 4 : 0) + (Object.getPrototypeOf(o) === Array.prototype ? 8 : 0); }\\nfunction me() { return this === globalThis ? tag : typeof this; } function K(a) { this.a = a; this.r = tag; } K.prototype.get = function() { return this.a + tag; };\\nvar D = class extends K { constructor(a) { super(a); this.d = [a]; } get() { return super.get() + this.d.length; } };\\nfunction each(f, n) { let t = 0; for (let i = 0; i < n; i++) t = (t * 3 + (f(i) | 0)) | 0; return t; }\\nfunction bounce(f, g, n) { const o = { n }; return n > 0 ? ((f(g, f, n - 1) | 0) + tag + chk(o)) | 0 : tag; }\\nfunction boom(i) { if (i % 7 === 3) null.x; if (i % 11 === 5) throw [i]; return i; } function safe(f, i) { try { return f(i); } catch (e) { return e instanceof TypeError ? \\\"T\\\" : e instanceof Array ? \\\"A\\\" : e && e.name || \\\"?\\\"; } }\\nfunction glob() { tag = (tag * 3 + 1) | 0; return tag; } function clos(i) { const a = () => [i++, tag]; return a; } function iter(a) { let t = 0; for (const x of a) t = (t + x) | 0; return t; }\\nfunction rest(...r) { return chk(r) + r.length; } function args() { return chk(arguments) + arguments.length; } function calc(a, b) { const o = { a, b }, l = [a, b]; for (let k = 0; k < 3; k++) { o.a = (b < b ? tag : a); l[k] = o.a; } return o.a + l.length + chk(l); }\")"); w8 = w8f.contentWindow; } catch (e) { note(e); }
for (let i10 = 0; i10 < 12; i10++) { try { mix(w7h.lit(1.5).t); mix(globalThis.lit(1.5).t); mix(w7h.safe(q => globalThis.boom(q), i10)); } catch (e) { mix(e instanceof TypeError); mix(e instanceof Array); mix(e && e.length); note(e); } }
junk(500); await sleep(); try { w8.lit = globalThis.lit; } catch (e) { note(e); }
return [s, [() => show(g0)].map(f => { try { return f(); } catch (e) { return "!" + (e && e.name); } }), M];
})();
Result.then(v => { Out = JSON.stringify(v.slice(0, 2)); }, e => { Out = "throw:" + (e && e.name); });
({ toString() { return Out; } })