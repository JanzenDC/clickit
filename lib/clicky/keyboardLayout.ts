/** ANSI-ish rows for visualization (`KeyboardEvent.code`). */
export const KEYBOARD_ROWS: string[][] = [
  [
    "Escape",
    "F1",
    "F2",
    "F3",
    "F4",
    "F5",
    "F6",
    "F7",
    "F8",
    "F9",
    "F10",
    "F11",
    "F12",
  ],
  [
    "Backquote",
    "Digit1",
    "Digit2",
    "Digit3",
    "Digit4",
    "Digit5",
    "Digit6",
    "Digit7",
    "Digit8",
    "Digit9",
    "Digit0",
    "Minus",
    "Equal",
    "Backspace",
  ],
  ["Tab", "KeyQ", "KeyW", "KeyE", "KeyR", "KeyT", "KeyY", "KeyU", "KeyI", "KeyO", "KeyP", "BracketLeft", "BracketRight", "Backslash"],
  [
    "CapsLock",
    "KeyA",
    "KeyS",
    "KeyD",
    "KeyF",
    "KeyG",
    "KeyH",
    "KeyJ",
    "KeyK",
    "KeyL",
    "Semicolon",
    "Quote",
    "Enter",
  ],
  [
    "ShiftLeft",
    "KeyZ",
    "KeyX",
    "KeyC",
    "KeyV",
    "KeyB",
    "KeyN",
    "KeyM",
    "Comma",
    "Period",
    "Slash",
    "ShiftRight",
  ],
  ["ControlLeft", "MetaLeft", "AltLeft", "Space", "AltRight", "MetaRight", "ContextMenu", "ControlRight"],
];

/** Horizontal offset per row (rem) — classic ANSI stagger / alignment */
export const ROW_STAGGER_REM: number[] = [0, 0, 0.35, 0.85, 1.25, 0];

/** Extra gap (px) before these indices on the function row — between Esc / F4 / F8 blocks */
export const F_ROW_SPACER_BEFORE_INDEX = new Set([1, 5, 9]);

const LABELS: Record<string, string> = {
  Backquote: "`",
  Minus: "-",
  Equal: "=",
  BracketLeft: "[",
  BracketRight: "]",
  Backslash: "\\",
  Semicolon: ";",
  Quote: "'",
  Comma: ",",
  Period: ".",
  Slash: "/",
  ShiftLeft: "Shift",
  ShiftRight: "Shift",
  ControlLeft: "Ctrl",
  ControlRight: "Ctrl",
  AltLeft: "Alt",
  AltRight: "Alt",
  MetaLeft: "Win",
  MetaRight: "Win",
  ContextMenu: "☰",
  CapsLock: "Caps",
  Backspace: "⌫",
  Space: "SPACE",
};

export function keyLabel(code: string): string {
  if (LABELS[code]) return LABELS[code];
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  if (code.startsWith("F") && code.length <= 3) return code;
  return code;
}

/**
 * Keycap dimensions (~1u = 2.5rem). Heights differ for F-row vs main cluster.
 */
export function keyCapClass(code: string, rowIndex: number): string {
  const isF = rowIndex === 0;
  const h = isF ? "h-[1.75rem] min-h-[1.75rem] text-[9px]" : "h-9 min-h-[2.25rem] text-[10px] leading-none";
  const base = `relative flex shrink-0 items-center justify-center rounded-lg border px-0.5 font-medium tracking-tight transition-[transform,box-shadow,background,border-color,color] duration-100 ${h}`;

  if (code === "Space") return `${base} min-w-[12rem] flex-1 max-w-[26rem]`;
  if (code === "Backspace") return `${base} w-[4.25rem]`;
  if (code === "Tab") return `${base} w-[3rem]`;
  if (code === "Backslash") return `${base} w-[3rem]`;
  if (code === "CapsLock") return `${base} w-[3.5rem]`;
  if (code === "Enter") return `${base} w-[5rem]`;
  if (code === "ShiftLeft") return `${base} w-[4.75rem]`;
  if (code === "ShiftRight") return `${base} w-[5.5rem]`;
  if (code.startsWith("Control") || code.startsWith("Meta") || code.startsWith("Alt")) return `${base} w-[3rem]`;
  if (code === "ContextMenu") return `${base} w-[2.75rem]`;

  if (code === "Escape" || code.startsWith("F")) return `${base} w-10`;

  return `${base} w-10`;
}
