const { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, powerSaveBlocker } = require("electron");
const path = require("path");
const fs = require("fs");
const { pathToFileURL } = require("url");

/** Dev server vs exported static `out/` bundle */
const isDev = process.env.CLICKY_ELECTRON_DEV === "1";

let mainWindow = null;
let tray = null;
let powerSaveBlockerId = null;
let uiohookStarted = false;

function resolveStartUrl() {
  if (isDev) return "http://127.0.0.1:3000/";
  const indexHtml = path.join(__dirname, "..", "out", "index.html");
  return pathToFileURL(indexHtml).href;
}

function createTrayIcon() {
  const candidates = [
    path.join(__dirname, "tray.png"),
    path.join(__dirname, "..", "public", "icon.svg"),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      try {
        return nativeImage.createFromPath(p);
      } catch {
        /* continue */
      }
    }
  }
  return null;
}

function buildTray() {
  const img = createTrayIcon();
  if (!img || img.isEmpty()) return;

  tray = new Tray(img);
  tray.setToolTip("Clicky");
  const menu = Menu.buildFromTemplate([
    {
      label: "Show Clicky",
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
        }
      },
    },
    {
      label: "Toggle mute (hint)",
      click: () => mainWindow?.webContents.send("clicky:toggle-mute"),
    },
    { type: "separator" },
    { label: "Quit", click: () => app.quit() },
  ]);
  tray.setContextMenu(menu);
  tray.on("click", () => {
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

function createWindow() {
  const startHidden = process.argv.includes("--hidden");

  mainWindow = new BrowserWindow({
    width: 1220,
    height: 840,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: "#06080d",
    title: "Clicky",
    show: !startHidden,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });

  mainWindow.loadURL(resolveStartUrl());

  mainWindow.on("close", (e) => {
    if (tray) {
      e.preventDefault();
      mainWindow.hide();
    }
  });

  if (isDev) {
    mainWindow.webContents.openDevTools({ mode: "detach" });
  }
}

ipcMain.handle("clicky:set-open-at-login", (_e, enabled) => {
  app.setLoginItemSettings({ openAtLogin: Boolean(enabled) });
  return app.getLoginItemSettings().openAtLogin;
});

ipcMain.handle("clicky:get-open-at-login", () => app.getLoginItemSettings().openAtLogin);

ipcMain.on("clicky:minimize-to-tray", () => {
  if (mainWindow) mainWindow.hide();
});

function startGlobalInputBridge() {
  try {
    const { uIOhook } = require("uiohook-napi");

    const forwardKey = (channel, e) => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      if (mainWindow.isFocused()) return;
      mainWindow.webContents.send(channel, {
        keycode: e.keycode,
        altKey: Boolean(e.altKey),
        ctrlKey: Boolean(e.ctrlKey),
        shiftKey: Boolean(e.shiftKey),
        metaKey: Boolean(e.metaKey),
      });
    };

    uIOhook.on("keydown", (e) => forwardKey("clicky:global-keydown", e));
    uIOhook.on("keyup", (e) => forwardKey("clicky:global-keyup", e));

    uIOhook.on("mousedown", (e) => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      if (mainWindow.isFocused()) return;
      const b = typeof e.button === "number" ? e.button : Number(e.button);
      mainWindow.webContents.send("clicky:global-mousedown", { button: b });
    });

    uIOhook.start();
    uiohookStarted = true;
  } catch (err) {
    console.warn("[clicky] uiohook-napi unavailable — global typing sounds disabled:", err.message);
  }
}

app.whenReady().then(() => {
  powerSaveBlockerId = powerSaveBlocker.start("prevent-app-suspension");

  createWindow();
  buildTray();
  startGlobalInputBridge();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("will-quit", () => {
  if (powerSaveBlockerId != null) {
    powerSaveBlocker.stop(powerSaveBlockerId);
    powerSaveBlockerId = null;
  }
  if (uiohookStarted) {
    try {
      const { uIOhook } = require("uiohook-napi");
      uIOhook.stop();
    } catch {
      /* ignore */
    }
    uiohookStarted = false;
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    }
  });
}
