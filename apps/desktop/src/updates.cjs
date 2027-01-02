"use strict";
function setupUpdates({ app, updater, notify, changed, supported = process.platform === "win32" }) {
  let state = { status: app.isPackaged && supported ? "idle" : "unavailable", version: "", progress: 0 };
  let checking = false;
  const set = (status, extra = {}) => { state = { ...state, status, ...extra }; changed(); };
  if (state.status !== "unavailable") {
    updater.autoDownload = true;
    updater.autoInstallOnAppQuit = true;
    updater.allowPrerelease = false;
    updater.allowDowngrade = false;
    updater.on("checking-for-update", () => set("checking"));
    updater.on("update-available", info => {
      set("downloading", { version: info.version, progress: 0 });
      notify("Edglyb update available", `Version ${info.version} is downloading in the background.`);
    });
    updater.on("download-progress", info => set("downloading", { progress: Math.round(info.percent) }));
    updater.on("update-not-available", () => set("current"));
    updater.on("update-downloaded", info => {
      set("ready", { version: info.version, progress: 100 });
      notify("Edglyb update ready", `Version ${info.version} will install when you close Edglyb. You can restart now from Settings.`);
    });
    updater.on("error", () => set("error"));
  }
  async function check() {
    if (state.status === "unavailable" || checking || ["downloading", "ready"].includes(state.status)) return;
    checking = true;
    try { await updater.checkForUpdates(); } catch { set("error"); }
    finally { checking = false; }
  }
  return { state: () => ({ ...state }), check, install() {
    if (state.status !== "ready") throw new Error("No downloaded update is ready.");
    updater.quitAndInstall(false, true);
  } };
}
module.exports = { setupUpdates };
