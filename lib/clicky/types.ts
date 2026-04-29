export type SwitchProfileId =
  | "blue"
  | "red"
  | "brown"
  | "black"
  | "silver"
  | "silent"
  | "cream"
  | "holyPanda"
  | "custom";

export type KeyCategory =
  | "default"
  | "space"
  | "enter"
  | "backspace"
  | "shift"
  | "modifier"
  | "wide"; // stabilized keys

export interface LayerSpec {
  /** Center frequency for bandpassed noise body (Hz) */
  centerHz: number;
  /** Bandwidth / character */
  q: number;
  /** Overall layer gain 0..2 */
  gain: number;
  /** Duration in ms */
  durationMs: number;
  /** Extra high-frequency click emphasis 0..1 */
  clickEmphasis: number;
}

export interface SwitchProfile {
  id: SwitchProfileId;
  name: string;
  tagline: string;
  press: LayerSpec;
  bottomOut: LayerSpec;
  release: LayerSpec;
  /** Multiplier for stabilizer layer on wide keys */
  stabilizerGain: number;
  /** Humanization: pitch variance in cents (approx via playbackRate) */
  pitchVarianceCents: number;
  /** Gain variance ratio 0..1 */
  gainVariance: number;
  /** Timing jitter in ms */
  timingJitterMs: number;
}

export interface ClickySettings {
  profileId: SwitchProfileId;
  masterVolume: number; // 0..1
  /** Minimum ms between sounds for the same physical key (debounce feel) */
  keySensitivityMs: number;
  mouseEnabled: boolean;
  /** RGB simulation intensity 0..1 */
  rgbIntensity: number;
  /** MSI-style per-key RGB underglow + wave (visual only) */
  rgbEnabled: boolean;
  /** Global mute */
  enabled: boolean;
  /** Hotkey: serialized combo e.g. "Control+Shift+Backquote" */
  toggleHotkey: string;
  /** Start audio context on load (may require interaction on some browsers) */
  autoResumeAudio: boolean;
  /** Login item — applied only in Electron */
  openAtLogin: boolean;
  /** Minimize to tray — Electron */
  minimizeToTray: boolean;
  /**
   * Electron only: capture keys/mouse system-wide when Clicky is not focused (requires native hook).
   * In the browser, keys only fire while this tab is focused — there is no alternative API.
   */
  globalDesktopSounds: boolean;
}

export interface TypingStats {
  totalKeys: number;
  byDay: Record<string, number>; // ISO date -> count
  lastUpdated: number;
}

export interface CustomPackMeta {
  id: string;
  name: string;
  createdAt: number;
}

export interface PerKeyOverride {
  profileId?: SwitchProfileId;
  /** IndexedDB sample id from custom upload */
  customSampleId?: string;
}

export type PerKeyMap = Record<string, PerKeyOverride>;
