export interface GlobalKeyPayload {
  keycode: number;
  altKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  metaKey: boolean;
}

export interface GlobalMousePayload {
  /** Raw libuiohook / driver button id */
  button: number;
}

export interface ClickyElectronAPI {
  setOpenAtLogin: (v: boolean) => Promise<boolean>;
  getOpenAtLogin: () => Promise<boolean>;
  minimizeToTray: () => void;
  /** Tray menu “Toggle mute” — optional desktop bridge */
  onMuteToggle: (cb: () => void) => () => void;
  /** When another app has focus — native hook (uiohook). Renderer maps keycodes. */
  onGlobalKeyDown: (cb: (p: GlobalKeyPayload) => void) => () => void;
  onGlobalKeyUp: (cb: (p: GlobalKeyPayload) => void) => () => void;
  onGlobalMouseDown: (cb: (p: GlobalMousePayload) => void) => () => void;
}

declare global {
  interface Window {
    clickyElectron?: ClickyElectronAPI;
  }
}

export {};
