// Whole pages over CDP: loads, reloads, history, isolated worlds, and timers
// still pending when their document goes. One browser with the tier off, one
// with it on (its BLOOD_JS_TIER by worker), and Chrome when CHROME is set.
//   BROWSER=... [TIERED=...] [CHROME=...] node pages.mjs START COUNT DIR [JOBS]
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {fork} from 'node:child_process';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {library} from './programs.mjs';
import {trap} from './traps.mjs';
const {chromium}=createRequire(new URL('../cdp/package.json',import.meta.url))('playwright-core');
export const plans=(process.env.TIERS?process.env.TIERS.split(';'):['','exit=0','heat=1 exit=0']);

function random(seed){let n=seed>>>0;const int=k=>{n=(n+0x6d2b79f5)>>>0;let x=Math.imul(n^n>>>15,n|1);x^=x+Math.imul(x^x>>>7,x|61);return((x^x>>>14)>>>0)%k;};return {int,pick:a=>a[int(a.length)]};}
const helpers=`var S = 0; function mix(v) { const t = typeof v; S = (Math.imul(S, 33) + (t === "number" ? v | 0 : t === "string" ? v.length * 7 + (v.charCodeAt(0) | 0) : t === "object" ? 3 : t.length)) | 0; }
function junk(n) { let k = null; for (let i = 0; i < n; i++) k = { a: [i, {}], k: i & 7 ? k : null }; return k ? 1 : 0; } function done() { const r = S; S = 0; return r; }`;
/// A scenario is documents and steps; each step gives one value.
export function scenario(seed){
  const {int,pick}=random(seed);
  const calc=()=>`function calc(a, b) { const o = { a, b }, l = [a, b]; for (let k = 0; k < 4; k++) { o.a = ${pick(['(o.a + b) | 0','o.a * 2 - k','(o.a ^ k) + l.length','o.b++ + a','(l[1] + o.a) & 1023','o.a > 9 ? o.a - 9 : o.a + b'])}; l[k] = o.a; } return (o.a | 0) + l.length + chk(l); }`;
  const call=()=>pick(['lit(i).t','chk(lit(i))','chk(arr(i))','me()','new K(i).get()','new D(i).get()',`each(${pick(['glob','me','rest','args','calc','clos','boom'])}, ${2+int(9)})`,'bounce(bounce, bounce, 5)','safe(boom, i)','glob()','clos(i)()[1]','iter(arr(i))','calc(i, 3)','rest(1, i)','each(q => calc(q, i), 6)','calc(i * 0.5, 2)']);
  const dom=()=>int(2)?'(document.querySelector("p").dispatchEvent(new Event("ping")), S)':pick(['document.body.children.length','(document.body.title = "t" + (i & 3)).length','document.querySelector("p").firstChild.data.length','(document.querySelector("p").ex = i, document.querySelector("p").ex)','document.querySelectorAll("p").length',`(document.querySelector("p").onclick = e => { S ^= ${call().replace(/\bi\b/g,'4')}; }, document.querySelector("p").click(), 1)`,'getComputedStyle(document.body).display.length']);
  // Every world listens to the same element, so a dispatch runs each in turn
  // under the frames of whoever dispatched, and may be dispatched again from there.
  const listen=()=>`{ let deep = 0; document.querySelector("p").addEventListener("ping", (e) => { if (deep > ${int(3)}) return; deep++; try { for (let i = 0; i < ${pick([1,3,12])}; i++) { mix(${call()}); mix(chk({ i })); ${int(3)?'':'document.querySelector("p").dispatchEvent(new Event("ping"));'} } } catch (x) { mix(4); } finally { deep--; } }); }`;
  const loop=(d)=>`for (let i = 0; i < ${pick([3,8,40,300])}; i++) { try { mix(${call()}); mix(${call()});${d?` if ((i & 15) === 0) mix(${dom()});`:''} } catch (e) { mix(e instanceof TypeError ? 1 : 2); } }`;
  // Work of its own that no step looks at: it must only not disturb them.
  const noise=()=>pick(['','','setInterval(() => { const s = S; for (let i = 0; i < 30; i++) calc(i, 2); S = s; }, 1);','for (let k = 0; k < 5; k++) setTimeout(() => { for (let i = 0; i < 80; i++) new D(i).get(); }, k);','(async () => { for (;;) { bounce(bounce, bounce, 4); await new Promise(r => setTimeout(r, 1)); } })();','addEventListener("pagehide", () => { for (let i = 0; i < 50; i++) calc(i, i); });','addEventListener("pageshow", () => { for (let i = 0; i < 50; i++) calc(i, i); });','requestAnimationFrame(function f() { each(calc, 9); requestAnimationFrame(f); });']);
  const lib=()=>`${helpers}\n${library(1000+int(9000),calc())}`;
  const app=int(3)>0,mods=int(3)===0;
  const docs=Array.from({length:2+int(2)},()=>`<!doctype html><body><p>one</p><p>two</p><script>${lib()}\nlet own = ${int(99)};\n${listen()}\n${loop(true)}\n${noise()}\n${noise()}</script>${app?application(int,pick,call):''}${mods?'<script type="module" src="/m/0"></script>':''}`);
  const change=()=>pick([`tag = ${int(99)};`,'K.prototype.get = function() { return this.r; };','Object.prototype.zz = 1;',`${calc().replace('function calc','calc = function')};`,'delete Array.prototype.at;','lit = i => ({ v: i, t: 5 });','Object.defineProperty(globalThis, "extra", { get() { return 1; }, configurable: true });']);
  const main=()=>({at:'main',code:`(() => { ${int(2)?change():''} ${loop(true)} ${int(3)?'':`junk(${pick([500,60000])});`} mix(own); ${loop(false)} return done(); })()`});
  const world=(k,fresh)=>({at:'world'+k,code:`${fresh?lib()+'\nvar own = 1;\n'+listen():''}\n(() => { ${loop(true)} ${int(3)?'':'junk(60000);'} ${loop(false)} return done(); })()`});
  const steps=[{go:0}];
  let worlds=new Set;
  const total=5+int(7);
  const settle='await new Promise(r => setTimeout(r, 0));';
  for(let k=0;k<total;k++)if(app&&int(5)<2)switch(int(6)){
    case 0: case 1: case 2: steps.push({at:'main',code:`(async () => { for (let k = 0; k < ${pick([11,33,80])}; k++) { App.drive(k * ${pick([1,1,2,5])} + ${int(11)}); ${int(3)?'':'if (k % 10 === 9) await null;'} } ${settle} mix(App.n); mix(App.list.children.length); return done(); })()`});break;
    case 3: steps.push({click:pick(['#b1','#b2','#sp','#list'])});steps.push({at:'main',code:`(async () => { ${settle} mix(App.n); return done(); })()`});break;
    case 4: steps.push({type:pick(['ab','xbz','q1'])});steps.push({at:'main',code:`(async () => { ${settle} mix(document.querySelector("#in").value); return done(); })()`});break;
    default: steps.push({at:'main',code:`(async () => { for (let k = 0; k < 4; k++) { const d = await fetch("/data?" + k).then(r => r.json()).then(({ list, q }) => { mix(q); return list.filter(v => v.v > 1).map(v => ({ ...v, w: v.k + k })); }); mix(d.reduce((a, v) => a + v.w, 0)); App.rows.push({ id: d.length + k, n: d[k].w, on: true }); App.render(); } ${settle} return done(); })()`});
  } else if(mods&&int(5)===0) steps.push({at:'main',code:`(async () => { for (let k = 0; k < 200 && !globalThis.Mod; k++) await new Promise(r => setTimeout(r, 5)); mix(await Mod.run(${pick([3,30,200])})); mix(await Mod.run(5)); return done(); })()`});
  else switch(int(12)){
    case 0: steps.push({go:int(docs.length)});worlds.clear();break;
    case 1: steps.push({reload:true});worlds.clear();break;
    case 2: steps.push({back:true});worlds.clear();break;
    case 3: case 4: case 5: {const w=int(2);steps.push(world(w,!worlds.has(w)));worlds.add(w);break;}
    case 6: steps.push({wait:int(6)});steps.push(main());break;
    case 7: steps.push({at:'main',code:`(async () => { await new Promise(r => setTimeout(() => { ${loop(false)} r(); }, 1)); ${loop(false)} return done(); })()`});break;
    case 8: case 9: {
      // A popup is another document in the same process. It may outlive this step, or this document.
      const n=int(docs.length),keep=int(2);
      steps.push({at:'main',code:`(async () => { const w = window.open("/${n}", "${pick(['one','two'])}"); if (!w) return "none"; for (let k = 0; k < 400 && !(w.location.pathname === "/${n}" && w.document.readyState === "complete" && typeof w.calc === "function"); k++) await new Promise(r => setTimeout(r, 5)); w.tag = 5; const lit = w.lit, calc = w.calc, chk = w.chk, each = w.each, boom = w.boom, safe = w.safe, arr = w.arr, iter = w.iter; for (let i = 0; i < ${pick([5,40,200])}; i++) { try { mix(lit(i).t); mix(calc(i, 2)); mix(each(globalThis.calc, 4)); mix(safe(boom, i)); mix(chk(arr(i))); mix(iter([i, 1])); mix(new w.K(i).get()); } catch (e) { mix(2); } } ${keep?'':'w.close();'} for (let i = 0; i < 9; i++) mix(calc(i, 1)); return done(); })()`});
      break;
    }
    default: steps.push(main());
  }
  steps.push(main());
  return {seed,docs,steps,...(mods?{modules:modules(int,pick)}:{})};
}
/// An application in a page: what its listeners, observers and elements do
/// enters compiled code from the host. `log` is part of what steps compare.
function application(int,pick,call){
  const c=()=>call().replace(/\bi\b/g,'n'),act=()=>pick([`mix(${c()});`,`mix(${c()}); mix(${c()});`,`for (let i = 0; i < ${pick([2,9,40])}; i++) mix(${call()});`,`rows.forEach(r => { r.n += n & 3; });`,`throwing(n);`,`mix([...document.querySelectorAll("li")].filter(l => l.classList.contains("on")).length);`]);
  const deed=()=>pick(['','','e.stopPropagation();','e.stopImmediatePropagation();','e.preventDefault();','list.append(row(n));','list.lastElementChild?.remove();','if (n < 40) list.dispatchEvent(new CustomEvent("sub", { bubbles: true, detail: n + 1 }));','e.target.closest("li")?.classList.toggle("on");','render();','queueMicrotask(() => mix(n));','Promise.resolve(n).then(v => mix(v + 1));']);
  const opt=()=>pick(['','','',', true',', { once: true }',', { capture: true }',', { passive: true }',', { signal: stop.signal }']);
  const on=t=>pick([`${t}.addEventListener("${pick(['click','sub','input','ping2'])}", function(e) { n++; mix(e.type); mix(e.eventPhase); mix(this === e.currentTarget); ${act()} ${deed()} }${opt()});`,`${t}.addEventListener("${pick(['click','sub'])}", { k: ${int(9)}, handleEvent(e) { n++; mix(this.k++); mix(typeof e.detail === "object" ? 1 : e.detail); ${act()} } }${opt()});`,`${t}.onclick = e => { n++; ${act()} ${deed()} };`,`{ const self = e => { n++; mix("self"); ${t}.removeEventListener("click", self); ${act()} }; ${t}.addEventListener("click", self); }`]);
  return `<div id="app"><input id="in" value="q"><button id="b1">one</button><button id="b2"><span id="sp">two</span></button><ul id="list"></ul><select id="se"><option>a<option>b</select></div><script>
{ let n = 0, observed = 0; const $ = (q) => document.querySelector(q), app = $("#app"), list = $("#list"), stop = new AbortController; let rows = Array.from({ length: ${1+int(6)} }, (_, k) => ({ id: k, n: k * 3, on: k % 2 === 0 }));
  const throwing = v => { try { rows.map(r => { if (r.id === v % 4) throw new TypeError("row"); return r; }); } catch (e) { mix(e.message); } };
  const row = k => { const l = document.createElement("li"); l.dataset.id = k; l.className = k & 1 ? "on" : "off"; l.append("row " + k, document.createElement("b")); return l; };
  const render = () => { ${pick(['list.replaceChildren(...rows.map(r => row(r.id)));','list.innerHTML = rows.map(({ id, n }) => `<li data-id="${id}" class="${n & 1 ? "on" : "off"}">${n}<b></b></li>`).join("");','while (list.firstChild) list.firstChild.remove(); for (const r of rows) list.append(row(r.n));','const f = document.createDocumentFragment(); rows.sort((a, b) => b.n - a.n).forEach(r => f.append(row(r.id))); list.textContent = ""; list.append(f);'])} };
  render(); new MutationObserver((l, o) => { for (const m of l) { mix(m.type); mix(m.addedNodes.length - m.removedNodes.length); } if (observed++ > 40) o.disconnect(); ${act()} }).observe(${pick(['list','app','list'])}, { childList: true, subtree: ${pick(['true','false'])}, attributes: ${pick(['true','false'])}${pick([', attributeOldValue: true, attributes: true',''])} }.valueOf());
  class Tick extends HTMLElement { static observedAttributes = ["v"]; #c = 0; constructor() { super(); mix("ctor"); } connectedCallback() { mix("in"); this.textContent = "t"; ${act()} } disconnectedCallback() { mix("out"); } attributeChangedCallback(k, a, b) { this.#c += (b | 0) - (a | 0); mix(this.#c); } get value() { return this.#c; } } customElements.define("x-tick", Tick);
  ${on('app')} ${on('list')} ${on('$("#b1")')} ${on('$("#b2")')} ${on('document')} ${on('$("#sp")')} ${on('window')}
  $("#in").addEventListener("input", e => { n++; mix(e.target.value); mix(e.data); ${act()} }); $("#in").addEventListener("keydown", e => { mix(e.key); ${pick(['','if (e.key === "b") e.preventDefault();'])} }); $("#se").addEventListener("change", e => mix(e.target.selectedIndex));
  globalThis.App = { get n() { return n; }, rows, list, app, render, stop, row, drive(k) { switch (k % 11) { case 0: $("#b1").click(); break; case 1: $("#sp").click(); break; case 2: list.dispatchEvent(new CustomEvent("sub", { bubbles: true, cancelable: true, detail: k })); break; case 3: render(); break; case 4: { const t = document.createElement("x-tick"); t.setAttribute("v", k); app.append(t); t.setAttribute("v", k * 2); mix(t.value); if (k & 1) t.remove(); break; } case 5: { const w = document.createTreeWalker(app, NodeFilter.SHOW_ELEMENT, { acceptNode: q => { return q.tagName === "LI" ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP; } }); let c = 0; while (w.nextNode()) c++; mix(c); break; } case 6: list.children[k % 3]?.setAttribute("title", "x" + k); break; case 7: if (k === 7) stop.abort(); break; case 8: mix(app.querySelectorAll("li.on").length); list.querySelectorAll("li").forEach((l, j) => { l.classList.toggle("on", (j + k) % 3 === 0); }); break; case 9: { const i = $("#in"); i.value += "z"; i.dispatchEvent(new InputEvent("input", { data: "z", bubbles: true })); break; } default: mix(list.textContent.length); } } }; }
</script>`;
}
/// Modules with live bindings, a cycle and a dynamic import.
const modules=(int,pick)=>[`import { count, bump, late } from "/m/1"; import * as two from "/m/2"; export let seen = 0; export const run = async (n) => { let t = 0; for (let i = 0; i < n; i++) { bump(i); t = (t * 3 + count + two.scale(i) + (late?.(i) ?? 0)) | 0; } seen += n; const m = await import("/m/" + (n & 1 ? 1 : 2)); t += n & 1 ? m.default(t & 7) : new m.default() instanceof m.default ? 2 : 3; try { two.count = 1; } catch (e) { t += e instanceof TypeError ? 5 : 6; } return t + seen + Object.keys(two).length; }; globalThis.Mod = { run };`,
  `import { scale } from "/m/2"; export let count = ${int(9)}; export function bump(i) { count = (count + ${pick(['i','scale(i)','1'])}) & 1023; } export const late = ${pick(['i => scale(i) - count','undefined','function(i) { return this === undefined ? i : -i; }'])}; export default (v) => [v, count].map(q => q + 1).length;`,
  `import { count } from "/m/1"; export const scale = (i) => i * ${2+int(4)}${pick(['',' + (count & 1)'])}; export default class { static k = 1; } export { count as again };`];
let origin,current;
const server=http.createServer((q,a)=>{const d=/^\/m\/(\d)$/.exec(q.url);if(d&&current?.modules){a.writeHead(200,{'content-type':'text/javascript'});a.end(current.modules[+d[1]]);return;}
  if(q.url.startsWith('/data')&&current){a.writeHead(200,{'content-type':'application/json'});a.end(JSON.stringify({q:q.url,list:Array.from({length:30},(_,k)=>({k,v:k*k%7}))}));return;}
  const m=/^\/(\d+)$/.exec(q.url);if(!m||!current){a.writeHead(404);a.end();return;}a.writeHead(200,{'content-type':'text/html','cache-control':process.env.CACHE||'max-age=60'});a.end(current.docs[+m[1]]);});
export async function run(browser,sc){
  current=sc;
  const context=await browser.newContext(),out=[];
  try{
    const page=await context.newPage(),cdp=await context.newCDPSession(page),worlds={};
    page.setDefaultTimeout(8000);
    const forget=()=>{for(const k in worlds)delete worlds[k];};
    for(const st of sc.steps){
      let v;
      try{
        if('go' in st){await page.goto(`${origin}/${st.go}`,{waitUntil:'load'});forget();v='go';}
        else if(st.reload){await page.reload({waitUntil:'load'});forget();v='reload';}
        else if(st.back){const r=await page.goBack({waitUntil:'load'});forget();v='back';if(page.url()==='about:blank')await page.goto(`${origin}/0`,{waitUntil:'load'});}
        else if(st.click){await page.click(st.click,{timeout:4000,force:true});v='click';}
        else if(st.type){await page.focus('#in');await page.keyboard.type(st.type);v='type';}
        else if('wait' in st){await new Promise(f=>setTimeout(f,st.wait));v='wait';}
        else{
          let contextId;
          if(st.at!=='main'){
            worlds[st.at]??=(await cdp.send('Page.createIsolatedWorld',{frameId:(await cdp.send('Page.getFrameTree')).frameTree.frame.id,worldName:st.at})).executionContextId;
            contextId=worlds[st.at];
          }
          let timer;
          const r=await Promise.race([cdp.send('Runtime.evaluate',{expression:st.code,contextId,awaitPromise:true,returnByValue:true}),new Promise((_,no)=>{timer=setTimeout(()=>no(Error('step timed out')),8000);})]).finally(()=>clearTimeout(timer));
          v=r.exceptionDetails?'throw:'+(r.exceptionDetails.exception?.description??r.exceptionDetails.exception?.value??r.exceptionDetails.text).toString().split(/[:\n]/)[0]:r.result.value;
        }
      }catch(e){v='error:'+String(e.message).split('\n')[0].slice(0,120);}
      out.push(v);
      if(typeof v==='string'&&v.startsWith('error:'))break;
    }
  }catch(e){out.push('error:'+String(e.message).split('\n')[0].slice(0,120));}
  finally{await context.close().catch(()=>{});}
  return JSON.stringify(out);
}
const serve=()=>new Promise(r=>server.listen(0,'127.0.0.1',()=>{origin='http://127.0.0.1:'+server.address().port;r();}));
class Browsers{
  constructor(plan,cache=false){this.plan=plan;this.cache=cache;this.open={};}
  async get(k){
    const {BROWSER,TIERED=BROWSER,CHROME}=process.env,env={...process.env};
    if(k==='interpreter')env.BLOOD_JS_JIT='0';if(k==='compiled'){env.BLOOD_JS_JIT='baseline';env.BLOOD_JS_TIER=this.plan;}
    return this.open[k]??=await chromium.launch({executablePath:{interpreter:BROWSER,compiled:TIERED,chrome:CHROME}[k],headless:true,env,args:this.cache&&k!=='chrome'?['--enable-back-forward-cache']:[]});
  }
  async drop(k){await this.open[k]?.close().catch(()=>{});delete this.open[k];}
  async close(){for(const k in this.open)await this.drop(k);}
}
const name=k=>k;
export async function check(b,sc,sides){
  const r={};
  for(const k of sides){
    try{r[k]=await run(await b.get(k),sc);}catch(e){r[k]='launch:'+e.message.slice(0,100);}
    if(/error:|launch:/.test(r[k]))await b.drop(k);
  }
  // A page process that dies takes its last words with it. Ask again under strace.
  if(/crashed|closed/.test(r.compiled)&&!/crashed|closed/.test(r.interpreter)&&fs.existsSync('/usr/bin/strace')){
    const dir=fs.mkdtempSync('/tmp/jsfuzz-trap-'),exe=dir+'/browser',log=dir+'/log';
    fs.writeFileSync(exe,`#!/bin/sh\nexec strace -f -q -e trace=write -e signal=none -s 400 -o ${log} ${process.env.TIERED||process.env.BROWSER} "$@"\n`,{mode:0o755});
    // Some come only now and then, as they depend on when a function compiles.
    for(let k=0;k<6&&!r.trapText;k++)try{
      const env={...process.env,BLOOD_JS_JIT:'baseline',BLOOD_JS_TIER:b.plan},t=await chromium.launch({executablePath:exe,headless:true,env,args:b.cache?['--enable-back-forward-cache']:[]});
      await run(t,sc);await t.close().catch(()=>{});
      r.trapText=/blood trap: [^"]*/.exec(fs.readFileSync(log,'latin1'))?.[0];
    }catch{}
    fs.rmSync(dir,{recursive:true,force:true});
    const name=trap(r.trapText);if(name){r.kind='trap-'+name;return r;}
  }
  // More work than eight seconds of interpretation do.
  r.kind=/step timed out/.test(r.interpreter)?'slow':r.compiled!==r.interpreter?'compiler':r.chrome!==undefined&&r.chrome!==r.interpreter?'engine':'ok';
  return r;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const [first,count,out,jobs='3',id]=process.argv.slice(2);
  if(first==='show'){console.log(JSON.stringify(scenario(+count),null,1));process.exit();}
  if(first==='check'){
    await serve();const b=new Browsers(process.env.PLAN||'',!!process.env.CACHED),sc=JSON.parse(fs.readFileSync(count));
    const r=await check(b,sc,process.env.CHROME?['interpreter','compiled','chrome']:['interpreter','compiled']);
    for(const [k,v] of Object.entries(r))console.log(k.padEnd(12),v);
    await b.close();process.exit();
  }
  if(id===undefined){
    fs.mkdirSync(out,{recursive:true});
    for(let j=0;j<+jobs;j++){let crashes=0;const start=()=>fork(fileURLToPath(import.meta.url),[first,count,out,jobs,j]).on('exit',(c,s)=>{if((c||s)&&crashes++<200){console.error('worker',j,c,s,'restarted');start();}});start();}
  }else{
    await serve();
    let plan=plans[+id%plans.length];const cache=+id%2===1,b=new Browsers(plan,cache),state=`${out}/stats-${id}.json`,stats=fs.existsSync(state)?JSON.parse(fs.readFileSync(state)):{cache,plans:{},done:0,steps:0,results:{},chrome:0};
    for(let i=+id+stats.done*+jobs;i<+count&&!fs.existsSync(out+'/STOP');i+=+jobs){
      const sc=scenario(+first+i),sides=process.env.CHROME&&!cache&&Math.floor(i/jobs)%3===0?['interpreter','compiled','chrome']:['interpreter','compiled'];
      let r=await check(b,sc,sides);
      if(r.kind!=='ok'&&!r.kind.startsWith('trap-')){const again=await check(b,sc,sides);if(again.kind!==r.kind){fs.appendFileSync(`${out}/flaky-${id}.jsonl`,JSON.stringify({seed:sc.seed,plan,first:r,again})+'\n');r.kind='flaky';}}
      stats.done++;stats.plans[plan]=(stats.plans[plan]||0)+1;stats.steps+=sc.steps.length;stats.results[r.kind]=(stats.results[r.kind]||0)+1;stats.chrome+=sides.length===3;
      if(r.kind==='compiler'||r.kind==='engine')fs.appendFileSync(`${out}/failures-${id}.jsonl`,JSON.stringify({plan,cache,...r,...sc})+'\n');
      if(stats.done%10===0)fs.writeFileSync(`${out}/stats-${id}.json`,JSON.stringify(stats));
      if(stats.done%60===0){await b.close();b.plan=plan=plans[(+id+stats.done/60)%plans.length];}
    }
    fs.writeFileSync(`${out}/stats-${id}.json`,JSON.stringify(stats));
    await b.close();process.exit();
  }
}
