import type { KeyCategory, SwitchProfile, SwitchProfileId } from "./types";

function L(
  centerHz: number,
  q: number,
  gain: number,
  durationMs: number,
  clickEmphasis: number,
) {
  return { centerHz, q, gain, durationMs, clickEmphasis };
}

export const SWITCH_PROFILES: Record<SwitchProfileId, SwitchProfile> = {
  blue: {
    id: "blue",
    name: "Cherry MX Blue",
    tagline: "Sharp clicky tactile — the classic office cannon.",
    press: L(3200, 4.2, 1.15, 6, 0.95),
    bottomOut: L(480, 2.5, 0.85, 18, 0.15),
    release: L(2600, 3.8, 0.55, 8, 0.55),
    stabilizerGain: 1.35,
    pitchVarianceCents: 18,
    gainVariance: 0.12,
    timingJitterMs: 2.5,
  },
  red: {
    id: "red",
    name: "Cherry MX Red",
    tagline: "Smooth linear with a soft, damped thock.",
    press: L(900, 1.8, 0.55, 10, 0.12),
    bottomOut: L(220, 2.2, 1.1, 28, 0.08),
    release: L(650, 2.0, 0.45, 14, 0.1),
    stabilizerGain: 1.15,
    pitchVarianceCents: 12,
    gainVariance: 0.08,
    timingJitterMs: 1.8,
  },
  brown: {
    id: "brown",
    name: "Cherry MX Brown",
    tagline: "Tactile bump with a muted, earthy knock.",
    press: L(1400, 3.0, 0.95, 9, 0.42),
    bottomOut: L(340, 2.6, 0.95, 22, 0.18),
    release: L(1100, 2.8, 0.5, 12, 0.22),
    stabilizerGain: 1.25,
    pitchVarianceCents: 15,
    gainVariance: 0.1,
    timingJitterMs: 2.2,
  },
  black: {
    id: "black",
    name: "Cherry MX Black",
    tagline: "Heavy linear — deeper bottom-out, slower return.",
    press: L(750, 2.0, 0.62, 11, 0.15),
    bottomOut: L(180, 2.4, 1.25, 35, 0.1),
    release: L(520, 1.9, 0.55, 20, 0.12),
    stabilizerGain: 1.2,
    pitchVarianceCents: 10,
    gainVariance: 0.07,
    timingJitterMs: 2.0,
  },
  silver: {
    id: "silver",
    name: "Cherry MX Silver",
    tagline: "Fast linear — short travel, crisp top-out.",
    press: L(1600, 3.2, 0.88, 5, 0.55),
    bottomOut: L(380, 3.0, 0.78, 16, 0.2),
    release: L(1400, 3.4, 0.62, 9, 0.35),
    stabilizerGain: 1.2,
    pitchVarianceCents: 14,
    gainVariance: 0.09,
    timingJitterMs: 1.5,
  },
  silent: {
    id: "silent",
    name: "Silent Linear",
    tagline: "Gasket-dampened clamshell — minimal ping, soft pads.",
    press: L(1100, 2.2, 0.35, 12, 0.05),
    bottomOut: L(160, 1.6, 0.55, 40, 0.04),
    release: L(700, 2.0, 0.22, 22, 0.05),
    stabilizerGain: 0.85,
    pitchVarianceCents: 8,
    gainVariance: 0.06,
    timingJitterMs: 2.5,
  },
  cream: {
    id: "cream",
    name: "NovelKeys Cream",
    tagline: "Thocky long-pole — creamy mid-bass body.",
    press: L(1200, 2.6, 0.72, 10, 0.22),
    bottomOut: L(210, 2.0, 1.05, 42, 0.12),
    release: L(880, 2.4, 0.48, 18, 0.14),
    stabilizerGain: 1.28,
    pitchVarianceCents: 16,
    gainVariance: 0.11,
    timingJitterMs: 2.3,
  },
  holyPanda: {
    id: "holyPanda",
    name: "Holy Panda",
    tagline: "Snappy tactile — rounded bump, controlled ping.",
    press: L(1700, 3.4, 1.05, 7, 0.58),
    bottomOut: L(300, 2.8, 0.92, 24, 0.2),
    release: L(1300, 3.2, 0.58, 11, 0.32),
    stabilizerGain: 1.32,
    pitchVarianceCents: 17,
    gainVariance: 0.1,
    timingJitterMs: 2.0,
  },
  custom: {
    id: "custom",
    name: "Custom pack",
    tagline: "Uses samples from your uploaded sound pack.",
    press: L(1500, 3, 0.8, 8, 0.4),
    bottomOut: L(300, 2.5, 0.9, 22, 0.15),
    release: L(1200, 3, 0.5, 12, 0.25),
    stabilizerGain: 1.2,
    pitchVarianceCents: 14,
    gainVariance: 0.09,
    timingJitterMs: 2,
  },
};

const WIDE_KEYS = new Set([
  "Backspace",
  "Tab",
  "Enter",
  "ShiftLeft",
  "ShiftRight",
  "Space",
  "Backslash",
]);

export function physicalKeyToCategory(key: string, code: string): KeyCategory {
  if (code === "Space" || key === " ") return "space";
  if (code === "Enter" || key === "Enter") return "enter";
  if (code === "Backspace" || key === "Backspace") return "backspace";
  if (code.startsWith("Shift") || key === "Shift") return "shift";
  if (
    code.startsWith("Control") ||
    code.startsWith("Alt") ||
    code.startsWith("Meta") ||
    key === "Control" ||
    key === "Alt" ||
    key === "Meta"
  )
    return "modifier";
  if (WIDE_KEYS.has(code)) return "wide";
  return "default";
}

/** Category gain / timing modifiers layered on profile */
export const CATEGORY_MODIFIERS: Record<
  KeyCategory,
  { gainMul: number; bottomMul: number; releaseMul: number; stabilizerExtra: number }
> = {
  default: { gainMul: 1, bottomMul: 1, releaseMul: 1, stabilizerExtra: 0 },
  space: { gainMul: 1.08, bottomMul: 1.35, releaseMul: 0.85, stabilizerExtra: 0.45 },
  enter: { gainMul: 1.05, bottomMul: 1.22, releaseMul: 0.95, stabilizerExtra: 0.35 },
  backspace: { gainMul: 1.02, bottomMul: 1.12, releaseMul: 1.02, stabilizerExtra: 0.25 },
  shift: { gainMul: 0.95, bottomMul: 1.18, releaseMul: 0.9, stabilizerExtra: 0.3 },
  modifier: { gainMul: 0.78, bottomMul: 0.95, releaseMul: 0.75, stabilizerExtra: 0.15 },
  wide: { gainMul: 1, bottomMul: 1.15, releaseMul: 1, stabilizerExtra: 0.4 },
};
