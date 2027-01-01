// realms, clean
const document = { createElement() { let r = $262.createRealm(); const f = { contentWindow: r.global, isConnected: true, remove() {}, set srcdoc(html) { const code = html.slice(8, -9); Promise.resolve().then(() => { r = $262.createRealm(); f.contentWindow = r.global; r.evalScript(code); f.onload(); }); } }; return f; }, body: { append() {} } };
const setTimeout = (f) => { Promise.resolve().then(f); };
var s = 30, M = [], Z = 0;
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
let g0 = 2;
let o1 = Object.assign(Object.create({ z: 4 }), { x: 2, y: 5, z: 1073741823 });
let a2 = new Float64Array([1, 2.5, -0, NaN]);
(0, eval)("var tag = 7; function lit(i) { return { v: i, t: tag }; } function arr(i) { return [i, i + 1, tag]; }\nfunction chk(o) { return (Object.getPrototypeOf(o) === Object.prototype ? 1 : 0) + (o instanceof Array ? 2 : 0) + (o instanceof Object ? 4 : 0) + (Object.getPrototypeOf(o) === Array.prototype ? 8 : 0); }\nfunction me() { return this === globalThis ? tag : typeof this; } function K(a) { this.a = a; this.r = tag; } K.prototype.get = function() { return this.a + tag; };\nvar D = class extends K { constructor(a) { super(a); this.d = [a]; } get() { return super.get() + this.d.length; } };\nfunction each(f, n) { let t = 0; for (let i = 0; i < n; i++) t = (t * 3 + (f(i) | 0)) | 0; return t; }\nfunction bounce(f, g, n) { const o = { n }; return n > 0 ? ((f(g, f, n - 1) | 0) + tag + chk(o)) | 0 : tag; }\nfunction boom(i) { if (i % 7 === 3) null.x; if (i % 11 === 5) throw [i]; return i; } function safe(f, i) { try { return f(i); } catch (e) { return e instanceof TypeError ? \"T\" : e instanceof Array ? \"A\" : e && e.name || \"?\"; } }\nfunction glob() { tag = (tag * 3 + 1) | 0; return tag; } function clos(i) { const a = () => [i++, tag]; return a; } function iter(a) { let t = 0; for (const x of a) t = (t + x) | 0; return t; }\nfunction rest(...r) { return chk(r) + r.length; } function args() { return chk(arguments) + arguments.length; } function calc(a, b) { \"use strict\"; const o = { a, b }, l = [a, b]; for (let k = 0; k < 3; k++) { o.a = tag; l[k] = o.a; } return o.a + l.length + chk(l); }");
let w3f = document.createElement("iframe"); document.body.append(w3f); let w3 = w3f.contentWindow; w3.eval("var tag = 1007; function lit(i) { return { v: i, t: tag }; } function arr(i) { return [i, i + 1, tag]; }\nfunction chk(o) { return (Object.getPrototypeOf(o) === Object.prototype ? 1 : 0) + (o instanceof Array ? 2 : 0) + (o instanceof Object ? 4 : 0) + (Object.getPrototypeOf(o) === Array.prototype ? 8 : 0); }\nfunction me() { return this === globalThis ? tag : typeof this; } function K(a) { this.a = a; this.r = tag; } K.prototype.get = function() { return this.a + tag; };\nvar D = class extends K { constructor(a) { super(a); this.d = [a]; } get() { return super.get() + this.d.length; } };\nfunction each(f, n) { let t = 0; for (let i = 0; i < n; i++) t = (t * 3 + (f(i) | 0)) | 0; return t; }\nfunction bounce(f, g, n) { const o = { n }; return n > 0 ? ((f(g, f, n - 1) | 0) + tag + chk(o)) | 0 : tag; }\nfunction boom(i) { if (i % 7 === 3) null.x; if (i % 11 === 5) throw [i]; return i; } function safe(f, i) { try { return f(i); } catch (e) { return e instanceof TypeError ? \"T\" : e instanceof Array ? \"A\" : e && e.name || \"?\"; } }\nfunction glob() { tag = (tag * 3 + 1) | 0; return tag; } function clos(i) { const a = () => [i++, tag]; return a; } function iter(a) { let t = 0; for (const x of a) t = (t + x) | 0; return t; }\nfunction rest(...r) { return chk(r) + r.length; } function args() { return chk(arguments) + arguments.length; } function calc(a, b) { \"use strict\"; const o = { a, b }, l = [a, b]; for (let k = 0; k < 3; k++) { o.a = a; l[k] = o.a; } return o.a + l.length + chk(l); }"); let w3h = { ...hold(w3) };
let w4f = document.createElement("iframe"); document.body.append(w4f); let w4 = w4f.contentWindow; w4.eval("var tag = 2007; function lit(i) { return { v: i, t: tag }; } function arr(i) { return [i, i + 1, tag]; }\nfunction chk(o) { return (Object.getPrototypeOf(o) === Object.prototype ? 1 : 0) + (o instanceof Array ? 2 : 0) + (o instanceof Object ? 4 : 0) + (Object.getPrototypeOf(o) === Array.prototype ? 8 : 0); }\nfunction me() { return this === globalThis ? tag : typeof this; } function K(a) { this.a = a; this.r = tag; } K.prototype.get = function() { return this.a + tag; };\nvar D = class extends K { constructor(a) { super(a); this.d = [a]; } get() { return super.get() + this.d.length; } };\nfunction each(f, n) { let t = 0; for (let i = 0; i < n; i++) t = (t * 3 + (f(i) | 0)) | 0; return t; }\nfunction bounce(f, g, n) { const o = { n }; return n > 0 ? ((f(g, f, n - 1) | 0) + tag + chk(o)) | 0 : tag; }\nfunction boom(i) { if (i % 7 === 3) null.x; if (i % 11 === 5) throw [i]; return i; } function safe(f, i) { try { return f(i); } catch (e) { return e instanceof TypeError ? \"T\" : e instanceof Array ? \"A\" : e && e.name || \"?\"; } }\nfunction glob() { tag = (tag * 3 + 1) | 0; return tag; } function clos(i) { const a = () => [i++, tag]; return a; } function iter(a) { let t = 0; for (const x of a) t = (t + x) | 0; return t; }\nfunction rest(...r) { return chk(r) + r.length; } function args() { return chk(arguments) + arguments.length; } function calc(a, b) { \"use strict\"; const o = { a, b }, l = [a, b]; for (let k = 0; k < 3; k++) { o.a = tag; l[k] = o.a; } return o.a + l.length + chk(l); }"); let w4h = { ...hold(w4) };
let w5f = document.createElement("iframe"); document.body.append(w5f); let w5 = w5f.contentWindow; w5.eval("var tag = 3007; function lit(i) { return { v: i, t: tag }; } function arr(i) { return [i, i + 1, tag]; }\nfunction chk(o) { return (Object.getPrototypeOf(o) === Object.prototype ? 1 : 0) + (o instanceof Array ? 2 : 0) + (o instanceof Object ? 4 : 0) + (Object.getPrototypeOf(o) === Array.prototype ? 8 : 0); }\nfunction me() { return this === globalThis ? tag : typeof this; } function K(a) { this.a = a; this.r = tag; } K.prototype.get = function() { return this.a + tag; };\nvar D = class extends K { constructor(a) { super(a); this.d = [a]; } get() { return super.get() + this.d.length; } };\nfunction each(f, n) { let t = 0; for (let i = 0; i < n; i++) t = (t * 3 + (f(i) | 0)) | 0; return t; }\nfunction bounce(f, g, n) { const o = { n }; return n > 0 ? ((f(g, f, n - 1) | 0) + tag + chk(o)) | 0 : tag; }\nfunction boom(i) { if (i % 7 === 3) null.x; if (i % 11 === 5) throw [i]; return i; } function safe(f, i) { try { return f(i); } catch (e) { return e instanceof TypeError ? \"T\" : e instanceof Array ? \"A\" : e && e.name || \"?\"; } }\nfunction glob() { tag = (tag * 3 + 1) | 0; return tag; } function clos(i) { const a = () => [i++, tag]; return a; } function iter(a) { let t = 0; for (const x of a) t = (t + x) | 0; return t; }\nfunction rest(...r) { return chk(r) + r.length; } function args() { return chk(arguments) + arguments.length; } function calc(a, b) { \"use strict\"; const o = { a, b }, l = [a, b]; for (let k = 0; k < 3; k++) { o.a = (tag << b); l[k] = o.a; } return o.a + l.length + chk(l); }"); let w5h = { ...hold(w5) };
for (let i7 = 0; i7 < 155; i7++) {
  try { if (i7 === 5) { o1.x = true; }
  if ((g0 & i7)) { mix((g0++ == i7 ? g0 : (g0 + 2.25))); } else { try { if (i7) throw null; mix(i7); } catch { trace(); } } } catch (e) { note(e); } finally { mix(1); }
}
for (let i10 = 0, end = 483; i10 < end; ++i10) {
  try { if (i10 === 33) { Array.prototype[Symbol.iterator] = function*() { yield 1; yield 2; }; }
  mix(a2.length); } catch (e) { note(e); } 
}
for (let i6 = 0; i6 < 150; i6++) { try { mix(globalThis.rest(1, i6)); mix(w3.calc(6, 1.5)); } catch (e) { mix(e instanceof TypeError); mix(e instanceof Array); mix(e && e.length); note(e); } }
junk(60000); await sleep(); try { w3f.remove(); w3f = document.createElement("iframe"); document.body.append(w3f); w3 = w3f.contentWindow; w3.eval("var tag = 109; function lit(i) { return { v: i, t: tag }; } function arr(i) { return [i, i + 1, tag]; }\nfunction chk(o) { return (Object.getPrototypeOf(o) === Object.prototype ? 1 : 0) + (o instanceof Array ? 2 : 0) + (o instanceof Object ? 4 : 0) + (Object.getPrototypeOf(o) === Array.prototype ? 8 : 0); }\nfunction me() { return this === globalThis ? tag : typeof this; } function K(a) { this.a = a; this.r = tag; } K.prototype.get = function() { return this.a + tag; };\nvar D = class extends K { constructor(a) { super(a); this.d = [a]; } get() { return super.get() + this.d.length; } };\nfunction each(f, n) { let t = 0; for (let i = 0; i < n; i++) t = (t * 3 + (f(i) | 0)) | 0; return t; }\nfunction bounce(f, g, n) { const o = { n }; return n > 0 ? ((f(g, f, n - 1) | 0) + tag + chk(o)) | 0 : tag; }\nfunction boom(i) { if (i % 7 === 3) null.x; if (i % 11 === 5) throw [i]; return i; } function safe(f, i) { try { return f(i); } catch (e) { return e instanceof TypeError ? \"T\" : e instanceof Array ? \"A\" : e && e.name || \"?\"; } }\nfunction glob() { tag = (tag * 3 + 1) | 0; return tag; } function clos(i) { const a = () => [i++, tag]; return a; } function iter(a) { let t = 0; for (const x of a) t = (t + x) | 0; return t; }\nfunction rest(...r) { return chk(r) + r.length; } function args() { return chk(arguments) + arguments.length; } function calc(a, b) { const o = { a, b }, l = [a, b]; for (let k = 0; k < 3; k++) { o.a = b; l[k] = o.a; } return o.a + l.length + chk(l); }"); } catch (e) { note(e); }
for (let i6 = 0; i6 < 150; i6++) { try { mix(w5.chk(globalThis.lit(i6))); } catch (e) { mix(e instanceof TypeError); mix(e instanceof Array); mix(e && e.length); note(e); } }
junk(500); await sleep(); try { w4.tag = 86; } catch (e) { note(e); }
for (let i6 = 0; i6 < 150; i6++) { try { mix(w4.arr(6).length); } catch (e) { mix(e instanceof TypeError); mix(e instanceof Array); mix(e && e.length); note(e); } }
junk(500); await sleep(); try { Object.defineProperty(w5, "tag", { configurable: true, get() { return 5; }, set(x) { mix(x); } }); } catch (e) { note(e); }
return [s, [() => show(g0), () => show(o1), () => show(a2)].map(f => { try { return f(); } catch (e) { return "!" + (e && e.name); } }), M];
})();
Result.then(v => { Out = JSON.stringify(v.slice(0, 2)); }, e => { Out = "throw:" + (e && e.name); });
({ toString() { return Out; } })