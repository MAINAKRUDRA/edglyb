const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { setupUpdates } = require("../src/updates.cjs");
test("update lifecycle notifies, downloads, and installs only when ready", async () => {
  const updater = new EventEmitter(); let checks=0, installs=0; const notices=[];
  updater.checkForUpdates = async () => { checks++; updater.emit("checking-for-update"); };
  updater.quitAndInstall = () => { installs++; };
  const manager=setupUpdates({app:{isPackaged:true},updater,supported:true,changed(){},notify:(...args)=>notices.push(args)});
  assert.throws(()=>manager.install(),/No downloaded/);
  await manager.check(); assert.equal(checks,1);
  updater.emit("update-available",{version:"0.1.5"});
  updater.emit("download-progress",{percent:42});
  await manager.check(); assert.equal(checks,1);
  assert.equal(manager.state().progress,42);
  updater.emit("update-downloaded",{version:"0.1.5"});
  assert.equal(notices.length,2); assert.equal(manager.state().status,"ready");
  manager.install(); assert.equal(installs,1);
  assert.equal(updater.autoDownload,true); assert.equal(updater.allowDowngrade,false);
});
test("development builds do not contact update servers",async()=>{
  const manager=setupUpdates({app:{isPackaged:false},updater:{checkForUpdates(){throw Error("must not run");}},supported:true,changed(){},notify(){}});
  await manager.check(); assert.equal(manager.state().status,"unavailable");
});
