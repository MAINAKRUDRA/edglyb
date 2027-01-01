// realms
const document = { createElement() { let r = $262.createRealm(); const f = { contentWindow: r.global, isConnected: true, remove() {}, set srcdoc(html) { const code = html.slice(8, -9); Promise.resolve().then(() => { r = $262.createRealm(); f.contentWindow = r.global; r.evalScript(code); f.onload(); }); } }; return f; }, body: { append() {} } };
const setTimeout = (f) => { Promise.resolve().then(f); };
var s = 9, M = [], Z = 0;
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
let g0 = 8;
let a1 = [];
(0, eval)("var tag = 7; function lit(i) { return { v: i, t: tag }; } function arr(i) { return [i, i + 1, tag]; }\nfunction chk(o) { return (Object.getPrototypeOf(o) === Object.prototype ? 1 : 0) + (o instanceof Array ? 2 : 0) + (o instanceof Object ? 4 : 0) + (Object.getPrototypeOf(o) === Array.prototype ? 8 : 0); }\nfunction me() { return this === globalThis ? tag : typeof this; } function K(a) { this.a = a; this.r = tag; } K.prototype.get = function() { return this.a + tag; };\nvar D = class extends K { constructor(a) { super(a); this.d = [a]; } get() { return super.get() + this.d.length; } };\nfunction each(f, n) { let t = 0; for (let i = 0; i < n; i++) t = (t * 3 + (f(i) | 0)) | 0; return t; }\nfunction bounce(f, g, n) { const o = { n }; return n > 0 ? ((f(g, f, n - 1) | 0) + tag + chk(o)) | 0 : tag; }\nfunction boom(i) { if (i % 7 === 3) null.x; if (i % 11 === 5) throw [i]; return i; } function safe(f, i) { try { return f(i); } catch (e) { return e instanceof TypeError ? \"T\" : e instanceof Array ? \"A\" : e && e.name || \"?\"; } }\nfunction glob() { tag = (tag * 3 + 1) | 0; return tag; } function clos(i) { const a = () => [i++, tag]; return a; } function iter(a) { let t = 0; for (const x of a) t = (t + x) | 0; return t; }\nfunction rest(...r) { return chk(r) + r.length; } function args() { return chk(arguments) + arguments.length; } function calc(a, b) { const o = { a, b }, l = [a, b]; for (let k = 0; k < 3; k++) { o.a = ((5 === b ? a : b) >> (~b)); l[k] = o.a; } return o.a + l.length + chk(l); }");
let w2f = document.createElement("iframe"); document.body.append(w2f); let w2 = w2f.contentWindow; w2.eval("var tag = 1007; function lit(i) { return { v: i, t: tag }; } function arr(i) { return [i, i + 1, tag]; }\nfunction chk(o) { return (Object.getPrototypeOf(o) === Object.prototype ? 1 : 0) + (o instanceof Array ? 2 : 0) + (o instanceof Object ? 4 : 0) + (Object.getPrototypeOf(o) === Array.prototype ? 8 : 0); }\nfunction me() { return this === globalThis ? tag : typeof this; } function K(a) { this.a = a; this.r = tag; } K.prototype.get = function() { return this.a + tag; };\nvar D = class extends K { constructor(a) { super(a); this.d = [a]; } get() { return super.get() + this.d.length; } };\nfunction each(f, n) { let t = 0; for (let i = 0; i < n; i++) t = (t * 3 + (f(i) | 0)) | 0; return t; }\nfunction bounce(f, g, n) { const o = { n }; return n > 0 ? ((f(g, f, n - 1) | 0) + tag + chk(o)) | 0 : tag; }\nfunction boom(i) { if (i % 7 === 3) null.x; if (i % 11 === 5) throw [i]; return i; } function safe(f, i) { try { return f(i); } catch (e) { return e instanceof TypeError ? \"T\" : e instanceof Array ? \"A\" : e && e.name || \"?\"; } }\nfunction glob() { tag = (tag * 3 + 1) | 0; return tag; } function clos(i) { const a = () => [i++, tag]; return a; } function iter(a) { let t = 0; for (const x of a) t = (t + x) | 0; return t; }\nfunction rest(...r) { return chk(r) + r.length; } function args() { return chk(arguments) + arguments.length; } function calc(a, b) { \"use strict\"; const o = { a, b }, l = [a, b]; for (let k = 0; k < 3; k++) { o.a = 1; l[k] = o.a; } return o.a + l.length + chk(l); }"); let w2h = { ...hold(w2) };
function hot10(t) {
for (let i6 = 0; i6 < 35; i6++) {
  if (i6 === 17) { delete a1[1]; }
  try { if (i6) throw g0; for (let j8 = 7; j8 > 0; j8--) { mix((i6 < i6)); } } catch (e7) { note(e7);  } finally { if (i6) { mix((i6 && g0)); } else { mix((g0 / i6)); } }
  if ((g0--)) { g0 -= (g0 ?? i6); } else { switch ((i6 ?? i6) & 3) {
case 1: mix((g0 | i6)); break;
case 2: mix(parseInt(i6));
case 3: mix((6 % g0));
default: mix(g0);
} }
}
return t;
}
for (let t = 0; t < 2; t++) { try { mix(hot10(t)); } catch (e) { note(e); } }
for (let i3 = 0; i3 < 40; i3++) { try { mix(globalThis.safe(w2.boom, i3)); mix(globalThis.me()); mix(globalThis.clos(i3)()[1]); } catch (e) { mix(e instanceof TypeError); mix(e instanceof Array); mix(e && e.length); note(e); } }
junk(60000);  try { await loaded(w2f, "(0, eval)(\"var tag = 123; function lit(i) { return { v: i, t: tag }; } function arr(i) { return [i, i + 1, tag]; }\\nfunction chk(o) { return (Object.getPrototypeOf(o) === Object.prototype ? 1 : 0) + (o instanceof Array ? 2 : 0) + (o instanceof Object ? 4 : 0) + (Object.getPrototypeOf(o) === Array.prototype ? 8 : 0); }\\nfunction me() { return this === globalThis ? tag : typeof this; } function K(a) { this.a = a; this.r = tag; } K.prototype.get = function() { return this.a + tag; };\\nvar D = class extends K { constructor(a) { super(a); this.d = [a]; } get() { return super.get() + this.d.length; } };\\nfunction each(f, n) { let t = 0; for (let i = 0; i < n; i++) t = (t * 3 + (f(i) | 0)) | 0; return t; }\\nfunction bounce(f, g, n) { const o = { n }; return n > 0 ? ((f(g, f, n - 1) | 0) + tag + chk(o)) | 0 : tag; }\\nfunction boom(i) { if (i % 7 === 3) null.x; if (i % 11 === 5) throw [i]; return i; } function safe(f, i) { try { return f(i); } catch (e) { return e instanceof TypeError ? \\\"T\\\" : e instanceof Array ? \\\"A\\\" : e && e.name || \\\"?\\\"; } }\\nfunction glob() { tag = (tag * 3 + 1) | 0; return tag; } function clos(i) { const a = () => [i++, tag]; return a; } function iter(a) { let t = 0; for (const x of a) t = (t + x) | 0; return t; }\\nfunction rest(...r) { return chk(r) + r.length; } function args() { return chk(arguments) + arguments.length; } function calc(a, b) { const o = { a, b }, l = [a, b]; for (let k = 0; k < 3; k++) { o.a = (((q4) => q4)(a) ^ tag); l[k] = o.a; } return o.a + l.length + chk(l); }\")"); w2 = w2f.contentWindow; } catch (e) { note(e); }
for (let i3 = 0; i3 < 150; i3++) { try { mix(globalThis.glob()); mix(globalThis.each(q => globalThis.calc(q, i3), 6)); } catch (e) { mix(e instanceof TypeError); mix(e instanceof Array); mix(e && e.length); note(e); } }
  
for (let i3 = 0; i3 < 150; i3++) { try { mix(w2.boom(i3)); } catch (e) { mix(e instanceof TypeError); mix(e instanceof Array); mix(e && e.length); note(e); } }
junk(500);  try { await loaded(w2f, "(0, eval)(\"var tag = 77; function lit(i) { return { v: i, t: tag }; } function arr(i) { return [i, i + 1, tag]; }\\nfunction chk(o) { return (Object.getPrototypeOf(o) === Object.prototype ? 1 : 0) + (o instanceof Array ? 2 : 0) + (o instanceof Object ? 4 : 0) + (Object.getPrototypeOf(o) === Array.prototype ? 8 : 0); }\\nfunction me() { return this === globalThis ? tag : typeof this; } function K(a) { this.a = a; this.r = tag; } K.prototype.get = function() { return this.a + tag; };\\nvar D = class extends K { constructor(a) { super(a); this.d = [a]; } get() { return super.get() + this.d.length; } };\\nfunction each(f, n) { let t = 0; for (let i = 0; i < n; i++) t = (t * 3 + (f(i) | 0)) | 0; return t; }\\nfunction bounce(f, g, n) { const o = { n }; return n > 0 ? ((f(g, f, n - 1) | 0) + tag + chk(o)) | 0 : tag; }\\nfunction boom(i) { if (i % 7 === 3) null.x; if (i % 11 === 5) throw [i]; return i; } function safe(f, i) { try { return f(i); } catch (e) { return e instanceof TypeError ? \\\"T\\\" : e instanceof Array ? \\\"A\\\" : e && e.name || \\\"?\\\"; } }\\nfunction glob() { tag = (tag * 3 + 1) | 0; return tag; } function clos(i) { const a = () => [i++, tag]; return a; } function iter(a) { let t = 0; for (const x of a) t = (t + x) | 0; return t; }\\nfunction rest(...r) { return chk(r) + r.length; } function args() { return chk(arguments) + arguments.length; } function calc(a, b) { \\\"use strict\\\"; const o = { a, b }, l = [a, b]; for (let k = 0; k < 3; k++) { o.a = ((a + b) || b); l[k] = o.a; } return o.a + l.length + chk(l); }\")"); w2 = w2f.contentWindow; } catch (e) { note(e); }
return [s, [() => show(g0), () => show(a1)].map(f => { try { return f(); } catch (e) { return "!" + (e && e.name); } }), M];
})();
Result.then(v => { Out = JSON.stringify(v.slice(0, 2)); }, e => { Out = "throw:" + (e && e.name); });
({ toString() { return Out; } })