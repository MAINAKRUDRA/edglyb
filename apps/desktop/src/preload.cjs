const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld(
  "edglyb",
  Object.freeze({
    onUpdateNotice: (callback) => ipcRenderer.on("edglyb:update-notice", (_event, text) => callback(text)),
    command: (action, payload) =>
      ipcRenderer.invoke("edglyb:command", action, payload),
    onState: (callback) => {
      ipcRenderer.on("edglyb:state", (_event, state) => callback(state));
    },
    onFocusAddress: (callback) => {
      ipcRenderer.on("edglyb:focus-address", () => callback());
    },
  }),
);
