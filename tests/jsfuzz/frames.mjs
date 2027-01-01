// What a page can see of frames, and in which order. Random scripts of moments: each does a few things at once (styles, focus,
// scrolling, observers, animations, callbacks) after a pause, sometimes with keys or the mouse of DevTools in between.
//   A=browser B=browser [C=reference] node frames.mjs run START COUNT DIR [JOBS] [SECONDS]       show SEED | look SEED
// Every browser by itself: the stamps of callbacks never go back, all callbacks of a frame have one, and two frames are never
// closer than a tick. Between browsers: the order within a moment, as sets over several runs, since timers race with frames.
import fs from 'node:fs';
import http from 'node:http';
import {createRequire} from 'node:module';
import {fork} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const {chromium} = createRequire(new URL('../cdp/package.json', import.meta.url))('playwright-core');
const PAGE = '<!doctype html><style>#box{width:80px;height:40px;background:#ccc}#box.on{opacity:.3;transition:opacity 80ms linear}#mv.run{animation:mv 70ms linear}@keyframes mv{from{margin-left:0}to{margin-left:20px}}#sc{width:100px;height:50px;overflow:auto}:focus-visible{outline:2px solid}@media(max-width:450px){#box{height:30px}}</style><body><input id=i1><input id=i2><button id=b1>b</button><a id=a1 href="#x">a</a><div id=ed contenteditable>edit</div><div id=box tabindex=0>box</div><div id=mv>mv</div><div id=sc><div id=in style="height:400px">in<input id=i3></div></div><p id=t>text</p><textarea id=ta>ta</textarea><div id=far style="margin-top:900px">far</div></body>';
// L: [what, strict?, time, stamp]. A strict one is caused by the moment itself, a loose one comes from a timer.
const INPAGE = `var L=[],M=-1,F=0,lastStamp=-1;var put=(w,loose,stamp)=>{L.push([M,w,loose?1:0,performance.now(),stamp??null])};
var raf=(w,f)=>{const m=M;L.push([m,"ask "+w,2,performance.now(),null]);requestAnimationFrame(t=>{L.push([m,"raf "+w,0,performance.now(),t]);if(f)f(t)})};
var tm=(w,d,f)=>setTimeout(()=>{put("timer "+w,1);if(f)f()},d),mt=(w,f)=>Promise.resolve().then(()=>{put("micro "+w);if(f)f()});
for(const n of ["focus","blur","focusin","focusout","change","input","click","select"])document.addEventListener(n,e=>put(n+" "+(e.target.id||e.target.nodeName)),true);for(const n of ["transitionrun","transitionstart","transitionend","transitioncancel","animationstart","animationend","animationcancel","scroll","scrollend","selectionchange"])document.addEventListener(n,e=>put(n+" "+(e.target.id||e.target.nodeName)),true);addEventListener("resize",()=>put("resize"));addEventListener("focus",e=>{if(e.target===window)put("window focus")});addEventListener("blur",e=>{if(e.target===window)put("window blur")});
var mq=matchMedia("(max-width:450px)");mq.onchange=e=>put("media "+e.matches);var act=()=>{const a=document.activeElement;return (a&&(a.id||a.nodeName))+(document.hasFocus()?"+":"-")+(a&&a.matches(":focus-visible")?"v":"")};
var ros=[],ios=[],anim=null;1`;
function dice(seed) { let state = seed >>> 0; const int = n => { state = (state + 0x6d2b79f5) >>> 0; let x = Math.imul(state ^ state >>> 15, state | 1); x ^= x + Math.imul(x ^ x >>> 7, x | 61); return ((x ^ x >>> 14) >>> 0) % n; }; return { int, pick: a => a[int(a.length)], chance: (a, b) => int(b) < a }; }
export function scenario(seed) {
  const { int, pick, chance } = dice(seed), calm = chance(1, 2), el = () => pick(['i1', 'i2', 'b1', 'a1', 'ed', 'box', 'i3', 'ta']); let n = 0; const id = () => 'n' + n++;
  const act = d => { const k = id(), inner = () => d > 1 || chance(1, 2) ? '' : `,()=>{${act(d + 1)}}`; return pick([
    () => `raf("${k}"${inner()})`, () => `raf("${k}"${inner()})`, () => `raf("${k}"${inner()})`, () => `raf("${k}",()=>{put("act "+act());${d < 2 ? act(d + 1) : ''}})`, () => `raf("${k}"),raf("${k}b")`, () => `{const c=requestAnimationFrame(()=>put("never"));cancelAnimationFrame(c)}`, () => `tm("${k}",${pick([0, 0, 1, 4, 16, 17, 33])}${inner()})`, () => `tm("${k}",0,()=>{raf("${k}t")})`, () => `mt("${k}"${inner()})`, () => `${pick(['i1', 'i2', 'ed', 'ta', 'b1'])}.focus();t.textContent="q${int(99)}";tm("${k}",${1 + int(20)},()=>{raf("${k}t"${d < 2 ? `,()=>{${act(d + 1)}}` : ''})})`, () => `t.textContent="q${int(99)}";tm("${k}",${1 + int(30)},()=>{t.append("z");tm("${k}u",${int(12)},()=>{raf("${k}ut")})})`, () => `{const e=document.activeElement;e.style.display="none";tm("${k}",${int(18)},()=>{raf("${k}t",()=>{put("act "+act())});e.style.display=""})}`,
    () => `${el()}.focus()`, () => `${el()}.focus()`, () => `${el()}.focus({preventScroll:true})`, () => `document.activeElement.blur()`, () => `put("act "+act())`, () => `t.textContent="t${int(99)}"`, () => `t.textContent="t${int(99)}"`, () => `${el()}.style.display="${pick(['none', 'none', ''])}"`, () => `${el()}.disabled=${pick(['true', 'true', 'false'])}`, () => `${el()}.hidden^=1`, () => `{const e=${el()},p=e.parentNode,x=e.nextSibling;e.remove();p.insertBefore(e,x)}`, () => `${el()}.style.visibility="${pick(['hidden', ''])}"`, () => `${el()}.inert=${pick(['true', 'false'])}`, () => `document.body.append(document.createElement("i"))`, () => `i1.value="v${int(9)}"`, () => `i1.select()`, () => `i2.setSelectionRange(0,0)`, () => `box.getBoundingClientRect()`,
    ...(calm ? [] : [() => `box.style.width="${40 + int(100)}px"`, () => `box.classList.toggle("on")`, () => `mv.classList.toggle("run")`, () => `sc.scrollTop=${int(300)}`, () => `scrollTo(0,${int(500)})`, () => `scrollTo({top:${int(400)},behavior:"smooth"})`, () => `far.scrollIntoView()`, () => `{const o=new ResizeObserver(()=>put("ro ${k}"));o.observe(box);ros.push(o)}`, () => `{const o=new IntersectionObserver(l=>put("io ${k} "+l.length));o.observe(${pick(['box', 'far', 'in'])});ios.push(o)}`, () => `ros.forEach(o=>o.disconnect()),ros=[]`, () => `ios.forEach(o=>o.disconnect()),ios=[]`, () => `{const a=mv.animate([{opacity:0},{opacity:1}],${pick([20, 50])});a.onfinish=()=>put("finish ${k}");a.finished.then(()=>put("finished ${k}"),()=>{})}`, () => `document.getAnimations().forEach(a=>a.cancel())`, () => `new PerformanceObserver(()=>{}).observe({type:"paint",buffered:true})`, () => `document.fonts.ready.then(()=>put("fonts"))`]),
  ])(); };
  const moments = Array.from({ length: 5 + int(6) }, () => { const code = Array.from({ length: 1 + int(4) }, () => act(0)).join(';'), m = { code, wait: 40 + int(60) }; if (chance(1, 3)) m.input = pick([['click', 20 + int(460), 10 + int(200)], ['key', pick(['Tab', 'Tab', 'a', 'Enter', 'Escape'])], ['click', 40, 12]]); if (chance(1, 12)) m.size = pick([[440, 300], [600, 400], [500, 350]]); if (chance(1, 10)) m.other = 1; if (m.input && chance(1, 2)) m.first = 1; return m; });
  return { seed, calm, moments };
}
let origin; const server = http.createServer((q, a) => { a.writeHead(200, { 'content-type': 'text/html' }); a.end(PAGE); });
export async function start() { await new Promise(r => server.listen(0, '127.0.0.1', r)); origin = 'http://127.0.0.1:' + server.address().port; }
export async function play(browser, s) {
  const context = await browser.newContext({ viewport: { width: 500, height: 350 } });
  try {
    const page = await context.newPage(), cdp = await context.newCDPSession(page); await page.goto(origin); const ask = async (expression, awaitPromise) => { const r = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise }); if (r.exceptionDetails && !/null|undefined|focus/.test(r.exceptionDetails.exception?.description)) return 'threw ' + String(r.exceptionDetails.exception?.description).split('\n')[0]; return r.result.value; };
    await ask(INPAGE); await ask('new Promise(r=>setTimeout(r,60))', true); let m = 0;
    const input = async t => { if (t.input[0] === 'click') { const [, x, y] = t.input; await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 }); await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 }); } else await page.keyboard.press(t.input[1]); };
    for (const t of s.moments) { await ask(`M=${m++},put("moment",2),1`); if (t.first) await input(t); await ask(`try{${t.code}}catch(e){put("threw "+e.name)}1`); if (t.input && !t.first) await input(t); if (t.size) await page.setViewportSize({ width: t.size[0], height: t.size[1] }); await ask(`new Promise(r=>setTimeout(r,${t.wait + 40}))`, true); }
    return await ask('put("act "+act()),L');
  } catch (e) { return 'error ' + String(e.message).split('\n')[0].slice(0, 120); } finally { await context.close().catch(() => {}); }
}
const TICK = 1000 / 60;
/// What is wrong with one log by itself, and its frames.
export function laws(log) {
  const bad = []; let last = -1, at = -1; const frames = []; for (const [m, w, k, time, stamp] of log) { if (!w.startsWith('raf ')) continue; if (stamp < last) bad.push(`${w}: stamp ${stamp} after ${last}`); if (stamp > time + 0.11) bad.push(`${w}: stamp ${stamp} is ahead of ${time}`); if (stamp !== last) { frames.push([stamp, time]); if (last >= 0 && stamp - last < TICK - 0.3) bad.push(`two frames ${(stamp - last).toFixed(2)} ms apart at ${w}`); } last = stamp; at = time; }
  // Two frames of one tick have the same stamp: a callback asked for when that tick had its frame already.
  const asked = {}, seen = []; for (const [, w, , time, stamp] of log) { if (w.startsWith('ask ')) asked[w.slice(4)] = time; else if (w.startsWith('raf ')) { const t = asked[w.slice(4)], twin = seen.find(x => x[1] === stamp && x[2] < t || x[1] === null && stamp <= x[2] && x[2] < t); if (twin) bad.push(`${w} (${stamp.toFixed(1)}), asked for at ${t.toFixed(1)}, is in the tick of ${twin[0]} at ${twin[2].toFixed(1)}`); seen.push([w, stamp, time]); } else if (/^(scroll |scrollend|ro |io |media|transition|animation)/.test(w)) /* not resize: DevTools' own task fires that */ seen.push([w, null, time]); }
  return { bad, frames };
}
/// The order of each moment, without what timers did. Callbacks of one frame are joined.
export function order(log) { const out = []; for (const [m, w, k, , stamp] of log) { if (k || / n\d+b?t$/.test(w)) continue; (out[m + 1] ??= []).push(w); } return out.map(x => x ? x.join(' > ') : ''); }
/// How long each callback waited.
export function waits(log) { const asked = {}, out = {}; for (const [, w, , time, stamp] of log) if (w.startsWith('ask ')) asked[w.slice(4)] = time; else if (w.startsWith('raf ')) out[w.slice(4)] = [time - asked[w.slice(4)], stamp]; return out; }
const launch = exe => chromium.launch({ executablePath: exe, headless: true });
const [cmd, first, n, dir, jobs = '3', seconds = '300', id] = process.argv.slice(2), { A, B, C } = process.env;
if (process.argv[1] !== fileURLToPath(import.meta.url)) { /* imported */ }
else if (cmd === 'show') console.log(JSON.stringify(scenario(+first), null, 1));
else if (cmd === 'look') { await start(); for (const exe of [A, B, C].filter(Boolean)) { const b = await launch(exe), l = await play(b, scenario(+first)); console.log(exe.split('/').pop(), typeof l === 'string' ? l : l.map(x => `${x[0]} ${x[1]}${x[2] === 1 ? '*' : ''} ${x[3].toFixed(1)}${x[4] === null ? '' : ' (' + x[4].toFixed(1) + ')'}`).join('\n  '), typeof l === 'string' ? '' : laws(l).bad); await b.close(); } process.exit(); }
else if (cmd === 'run' && id === undefined) { fs.mkdirSync(dir, { recursive: true }); for (let j = 0; j < +jobs; j++) { let bad = 0; const until = Date.now() + 1000 * seconds, go = () => fork(fileURLToPath(import.meta.url), ['run', first, n, dir, jobs, String(Math.round((until - Date.now()) / 1000)), j]).on('exit', c => { if ((c === 75 || c && bad++ < 30) && Date.now() < until) go(); }); go(); } }
else if (cmd === 'run') {
  await start(); const file = `${dir}/stats-${id}.json`, st = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : { next: +id, scripts: 0, runs: 0, same: 0, races: 0, differ: 0, laws: { A: 0, B: 0, C: 0 }, errors: 0, frames: { A: 0, B: 0, C: 0 }, callbacks: 0, earlier: 0, later: 0, wait: { A: 0, B: 0, C: 0 }, chrome: [0, 0, 0] }, until = Date.now() + 1000 * seconds, open = {}; for (const [k, exe] of Object.entries({ A, B, C })) if (exe) open[k] = await launch(exe);
  const say = o => fs.appendFileSync(`${dir}/differences-${id}.jsonl`, JSON.stringify(o) + '\n');
  for (let turn = 0; st.next < +n && Date.now() < until && !fs.existsSync(dir + '/STOP'); turn++) { if (turn === 150) process.exit(75); const seed = +first + st.next; st.next += +jobs; const s = scenario(seed), seen = { A: [], B: [], C: [] };
    const go = async k => { const l = await play(open[k], s); st.runs++; if (typeof l === 'string') { st.errors++; say({ seed, kind: 'error', side: k, l }); return false; } const w = laws(l); st.frames[k] += w.frames.length; if (w.bad.length) { st.laws[k]++; say({ seed, kind: 'law', side: k, bad: w.bad.slice(0, 4) }); } seen[k].push(l); return true; };
    if (!(await Promise.all([go('A'), go('B')])).every(Boolean)) continue; st.scripts++; if (C && turn % 3 === 0) await go('C');
    const wa = waits(seen.A[0]), wb = waits(seen.B[0]); for (const k in wa) if (wb[k]) { st.callbacks++; st.wait.A += wa[k][0]; st.wait.B += wb[k][0]; if (wa[k][0] - wb[k][0] > 8) st.earlier++; if (wb[k][0] - wa[k][0] > 8) st.later++; }
    // An order that B has and A never had in several runs.
    const fresh = () => { const a = seen.A.map(order), b = seen.B.map(order), out = []; for (let m = 0; m < b[0].length; m++) { const has = new Set(a.map(o => o[m])), odd = b.map(o => o[m]).filter(o => !has.has(o)); if (odd.length) out.push([m, odd.length, odd[0], [...has][0]]); } return out; };
    let f = fresh(); if (!f.length) st.same++; else { for (let i = 0; i < 5; i++) { await Promise.all([go('A'), go('B')]); } f = fresh().filter(x => x[1] >= 2); if (f.length) { for (let i = 0; i < 9; i++) await Promise.all([go('A'), go('B')]); f = fresh().filter(x => x[1] >= 4); } if (f.length) { st.differ++; say({ seed, kind: 'order', runs: seen.A.length, f: f.slice(0, 3), code: f.slice(0, 3).map(x => s.moments[x[0] - 1]) }); } else st.races++; }
    if (seen.C.length) { st.chrome[0]++; const c = order(seen.C[0]), a = order(seen.A[0]); st.chrome[2] += c.length; for (let m = 0; m < c.length; m++) if (c[m] === a[m]) st.chrome[1]++; }
    fs.writeFileSync(file, JSON.stringify(st)); } process.exit();
}
