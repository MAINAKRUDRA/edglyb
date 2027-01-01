// Which ways into a page's JavaScript keep the compiled tier? The same loop is
// run through each of them with the tier off and on, and its instructions are
// counted. Code that a built-in of the host calls itself is interpreted for as
// long as that built-in runs without the provider of generated code.
//   node reach.mjs BROWSER [JOBS]        (needs perf)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFile} from 'node:child_process';
const loop='let t = 0; for (let j = 0; j < 3000000; j++) t = (t * 3 + j) | 0; return t;';
const head=`let r = 0, n = 0; function f() { ${loop} } globalThis.f = f; const W = (ms) => new Promise((q) => setTimeout(() => q(r), ms));`;
const element=(name,more)=>`class X extends HTMLElement { ${more} } customElements.define("${name}", X);`;
const ways={
  'called by the script itself':'f(); f()',
  'setTimeout':'setTimeout(() => { f(); r = f(); }); W(50)',
  'queueMicrotask':'queueMicrotask(() => { f(); r = f(); }); W(50)',
  'promise reaction':'Promise.resolve().then(() => { f(); r = f(); }); W(50)',
  'requestAnimationFrame':'requestAnimationFrame(() => { f(); r = f(); }); W(100)',
  'load event of a frame':'const i = document.createElement("iframe"); i.onload = () => { f(); r = f(); }; i.srcdoc = "<p>x"; document.body.append(i); W(200)',
  'ResizeObserver':'const d = document.createElement("p"); document.body.append(d); new ResizeObserver(() => { f(); r = f(); }).observe(d); W(100)',
  'IntersectionObserver':'const d = document.createElement("p"); document.body.append(d); new IntersectionObserver(() => { f(); r = f(); }).observe(d); W(100)',
  'NodeList.forEach':'document.body.append(document.createElement("p"), document.createElement("p")); document.querySelectorAll("p").forEach(() => { r = f(); }); r',
  'MessageChannel':'const m = new MessageChannel; m.port1.onmessage = () => { f(); r = f(); }; m.port2.postMessage(1); W(100)',
  'window.postMessage':'onmessage = () => { f(); r = f(); }; postMessage(1, "*"); W(100)',
  'MutationObserver':'const d = document.createElement("p"); new MutationObserver(() => { f(); r = f(); }).observe(d, { attributes: true }); d.id = "a"; W(50)',
  'dispatchEvent':'const e = new EventTarget; e.addEventListener("x", () => { f(); r = f(); }); e.dispatchEvent(new Event("x")); r',
  'element.click()':'const d = document.createElement("p"); d.onclick = () => { f(); r = f(); }; d.click(); r',
  'AbortController.abort()':'const a = new AbortController; a.signal.onabort = () => { f(); r = f(); }; a.abort(); r',
  'script element added by script':'const s = document.createElement("script"); s.textContent = "f(); got = f()"; document.body.append(s); got',
  'connectedCallback':element('x-y','connectedCallback() { f(); r = f(); }')+' document.body.append(document.createElement("x-y")); r',
  'attributeChangedCallback':element('x-y','static observedAttributes = ["a"]; attributeChangedCallback() { f(); r = f(); }')+' document.createElement("x-y").setAttribute("a", 1); r',
  'ReadableStream pull':'new ReadableStream({ pull(c) { f(); r = f(); c.close(); } }).getReader().read(); W(50)',
  'URLSearchParams.forEach':'new URLSearchParams("a=1&b=2").forEach(() => { r = f(); }); r',
  'function of another window':`const i = document.createElement("iframe"); document.body.append(i); i.contentWindow.eval(${JSON.stringify(`function f() { ${loop} }`)}); i.contentWindow.f(); i.contentWindow.f()`,
};
const [browser,jobs='4']=process.argv.slice(2),dir=fs.mkdtempSync(path.join(os.tmpdir(),'reach-'));
process.on('exit',()=>fs.rmSync(dir,{recursive:true}));
const run=(file,mode)=>new Promise(done=>execFile('perf',['stat','-x,','-e','instructions:u','-o',file+mode,browser,'eval','--html','','--script','@'+file],{timeout:60000,env:{...process.env,BLOOD_JS_JIT:mode}},
  (e,out)=>done({out:out.trim(),count:+(/^(\d+),/m.exec(fs.readFileSync(file+mode,'utf8'))?.[1]??NaN)})));
const list=Object.entries(ways),lines=[];
await Promise.all(Array.from({length:+jobs},async()=>{
  for(let k;(k=lines.length)<list.length;){
    lines.push('');
    const [name,code]=list[k],file=path.join(dir,k+'.js');fs.writeFileSync(file,head+'\n'+code);
    const a=await run(file,'0'),b=await run(file,'baseline');
    lines[k]=`${name.padEnd(34)}${(a.count/1e6).toFixed(0).padStart(6)} M ${(b.count/1e6).toFixed(0).padStart(6)} M  ${a.count/b.count>1.5?'compiled':'interpreted'}${a.out===b.out?'':'  ANOTHER ANSWER '+a.out.slice(0,60)+' '+b.out.slice(0,60)}`;
  }
}));
console.log(lines.join('\n'));
