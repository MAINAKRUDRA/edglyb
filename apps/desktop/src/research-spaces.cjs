"use strict";
const { BrowserWindow, session } = require("electron");
const { randomUUID } = require("node:crypto");
const { webURL } = require("./policy.cjs");
const snapshot = `JSON.stringify({title:document.title,url:location.href,text:(()=>{const body=document.body?.cloneNode(true);body?.querySelectorAll('script,style,noscript').forEach(node=>node.remove());return (document.body?.innerText||body?.textContent||'').slice(0,24000)})(),links:Array.from(document.querySelectorAll('a[href]')).slice(0,100).map(a=>({text:a.innerText.slice(0,200),url:a.href}))})`;
class ResearchSpaces {
  constructor(changed) { this.jobs = new Map(); this.changed = changed; }
  list() { return [...this.jobs.values()].map(({ window, timer, ...job }) => job); }
  start(urls) {
    if (!Array.isArray(urls) || !urls.length || urls.length > 5 || urls.some(url => !webURL(url))) throw new Error("Enter one to five HTTP or HTTPS URLs.");
    if ([...this.jobs.values()].some(job => job.status === "running")) throw new Error("Stop or finish the current research first.");
    this.clear();
    for (const url of urls) {
      const id = randomUUID();
      const s = session.fromPartition(`research-${id}`);
      s.setPermissionCheckHandler(() => false);
      s.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
      s.on("will-download", (event) => event.preventDefault());
      const window = new BrowserWindow({show:false,width:1280,height:900,webPreferences:{session:s,sandbox:true,contextIsolation:true,nodeIntegration:false,webSecurity:true,backgroundThrottling:false}});
      const job = {id,url,title:new URL(url).hostname,status:"running",text:"",links:[],error:"",window,timer:null};
      this.jobs.set(id,job);
      window.webContents.setWindowOpenHandler(() => ({action:"deny"}));
      window.webContents.on("will-navigate",(event,target)=>{if(!webURL(target)) event.preventDefault();});
      window.webContents.on("will-redirect",(event,target)=>{if(!webURL(target)) event.preventDefault();});
      const finish = (status,error="") => {
        if(job.status!=="running") return;
        job.status=status; job.error=error; clearTimeout(job.timer);
        if(!window.isDestroyed()) window.destroy();
        this.changed();
      };
      job.timer=setTimeout(()=>finish("failed","The page exceeded the 30-second limit."),30000);
      window.webContents.once("render-process-gone",()=>finish("failed","The page stopped responding."));
      window.loadURL(url).then(async()=>{
        if(job.status!=="running") return;
        let data;
        for(let attempt=0;attempt<30;attempt++){
          if(job.status!=="running" || window.isDestroyed()) return;
          data=JSON.parse(await window.webContents.executeJavaScript(snapshot));
          if(webURL(data.url) && data.text.trim()) break;
          await new Promise(resolve=>setTimeout(resolve,100));
        }
        if(!webURL(data?.url)) throw new Error("Page not ready");
        if(job.status!=="running") return;
        job.title=String(data.title).slice(0,300); job.url=webURL(data.url)||url;
        job.text=data.text; job.links=data.links.filter(link=>webURL(link.url));
        finish("completed");
      }).catch(()=>finish("failed","This page could not be read."));
    }
    this.changed();
  }
  stop(id) {
    const job=this.jobs.get(id);
    if(!job || job.status!=="running") return;
    job.status="stopped"; clearTimeout(job.timer);
    if(!job.window.isDestroyed()) job.window.destroy();
    this.changed();
  }
  clear() { for(const id of this.jobs.keys()) this.stop(id); this.jobs.clear(); }
  markdown() { return this.list().map(job=>`# ${job.title}\n\nSource: ${job.url}\nStatus: ${job.status}\n\n${job.text||job.error}\n\n${job.links.map(link=>`${link.text}: ${link.url}`).join('\n')}`).join('\n\n---\n\n'); }
}
module.exports={ResearchSpaces};
