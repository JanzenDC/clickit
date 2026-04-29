const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("clickyElectron", {
  setOpenAtLogin: (enabled) => ipcRenderer.invoke("clicky:set-open-at-login", enabled),
  getOpenAtLogin: () => ipcRenderer.invoke("clicky:get-open-at-login"),
  minimizeToTray: () => ipcRenderer.send("clicky:minimize-to-tray"),
  onMuteToggle: (handler) => {
    const fn = () => {
      try {
        handler();
      } catch {
        /* ignore */
      }
    };
    ipcRenderer.on("clicky:toggle-mute", fn);
    return () => ipcRenderer.removeListener("clicky:toggle-mute", fn);
  },
  onGlobalKeyDown: (handler) => {
    const fn = (_e, p) => {
      try {
        handler(p);
      } catch {
        /* ignore */
      }
    };
    ipcRenderer.on("clicky:global-keydown", fn);
    return () => ipcRenderer.removeListener("clicky:global-keydown", fn);
  },
  onGlobalKeyUp: (handler) => {
    const fn = (_e, p) => {
      try {
        handler(p);
      } catch {
        /* ignore */
      }
    };
    ipcRenderer.on("clicky:global-keyup", fn);
    return () => ipcRenderer.removeListener("clicky:global-keyup", fn);
  },
  onGlobalMouseDown: (handler) => {
    const fn = (_e, p) => {
      try {
        handler(p);
      } catch {
        /* ignore */
      }
    };
    ipcRenderer.on("clicky:global-mousedown", fn);
    return () => ipcRenderer.removeListener("clicky:global-mousedown", fn);
  },
});
