"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useClickyEngine } from "@/hooks/useClickyEngine";
import { DEFAULT_SETTINGS } from "@/lib/clicky/defaults";
import { SWITCH_PROFILES } from "@/lib/clicky/profiles";
import {
  loadPresets,
  loadStats,
  savePresets,
  saveSampleToIdb,
} from "@/lib/clicky/storage";
import type { NamedPreset } from "@/lib/clicky/storage";
import type { TypingStats } from "@/lib/clicky/types";
import { KeyboardVisualizer } from "./KeyboardVisualizer";
import { ProfilePicker } from "./ProfilePicker";

function formatNumber(n: number): string {
  return n.toLocaleString();
}

/** Matches `loadStats()` when `window` is undefined so SSR === first client render. */
const EMPTY_STATS: TypingStats = { totalKeys: 0, byDay: {}, lastUpdated: 0 };

export function ClickyApp() {
  const {
    settings,
    updateSettings,
    perKey,
    setPerKey,
    resumeContext,
    audioReady,
    pressPulse,
    previewSwitch,
    preloadSample,
  } = useClickyEngine();

  const [tab, setTab] = useState<"switches" | "settings" | "advanced">("switches");
  const [testMode, setTestMode] = useState(false);
  const [testCode, setTestCode] = useState<string | null>(null);
  const [stats, setStats] = useState<TypingStats>(EMPTY_STATS);
  const [presets, setPresets] = useState<NamedPreset[]>([]);
  const [presetName, setPresetName] = useState("");
  const [perKeyCode, setPerKeyCode] = useState("KeyA");
  const [customFileStatus, setCustomFileStatus] = useState("");
  const [hasElectron, setHasElectron] = useState(false);

  const testTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    const api = typeof window !== "undefined" ? window.clickyElectron : undefined;
    if (!api?.onMuteToggle) return;
    return api.onMuteToggle(() => {
      updateSettings((prev) => ({ ...prev, enabled: !prev.enabled }));
    });
  }, [updateSettings]);

  useEffect(() => {
    const api = typeof window !== "undefined" ? window.clickyElectron : undefined;
    if (!api?.getOpenAtLogin) return;
    let cancelled = false;
    void api.getOpenAtLogin().then((v) => {
      if (!cancelled && typeof v === "boolean") updateSettings({ openAtLogin: v });
    });
    return () => {
      cancelled = true;
    };
  }, [updateSettings]);

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- single mount hydration from localStorage */
    setStats(loadStats());
    setPresets(loadPresets());
    setHasElectron(!!window.clickyElectron);
    /* eslint-enable react-hooks/set-state-in-effect */
    const id = window.setInterval(() => setStats(loadStats()), 5000);
    return () => clearInterval(id);
  }, []);

  const onStartAudio = useCallback(() => {
    void resumeContext();
  }, [resumeContext]);

  const beginTest = useCallback(() => {
    if (testTimer.current) clearInterval(testTimer.current);
    setTestMode(true);
    const codes = [
      "KeyA",
      "KeyS",
      "KeyD",
      "KeyF",
      "Space",
      "Enter",
      "Backspace",
    ];
    let i = 0;
    testTimer.current = setInterval(() => {
      const c = codes[i % codes.length]!;
      setTestCode(c);
      i += 1;
      void previewSwitch(settings.profileId);
    }, 420);
  }, [previewSwitch, settings.profileId]);

  const endTest = useCallback(() => {
    if (testTimer.current) {
      clearInterval(testTimer.current);
      testTimer.current = null;
    }
    setTestMode(false);
    setTestCode(null);
  }, []);

  const saveCurrentPreset = useCallback(() => {
    if (!presetName.trim()) return;
    const list = loadPresets();
    const next: NamedPreset = {
      id: crypto.randomUUID(),
      name: presetName.trim(),
      settings: { ...settings },
      perKey: { ...perKey },
      createdAt: Date.now(),
    };
    const merged = [...list, next];
    savePresets(merged);
    setPresets(merged);
    setPresetName("");
  }, [perKey, presetName, settings]);

  const loadPreset = useCallback((p: NamedPreset) => {
    updateSettings(p.settings);
    setPerKey(p.perKey);
  }, [setPerKey, updateSettings]);

  const handleCustomUpload: React.ChangeEventHandler<HTMLInputElement> = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCustomFileStatus("Decoding…");
    await resumeContext();
    const id = crypto.randomUUID();
    const ab = await file.arrayBuffer();
    await saveSampleToIdb(id, file.name, ab);
    setPerKey((prev) => ({
      ...prev,
      [perKeyCode]: { ...prev[perKeyCode], customSampleId: id, profileId: "custom" },
    }));
    await preloadSample(id);
    updateSettings({ profileId: "custom" });
    setCustomFileStatus(`Assigned to ${perKeyCode}`);
    e.target.value = "";
  };

  const today = new Date().toISOString().slice(0, 10);
  const weekKeys = Object.entries(stats.byDay)
    .filter(([d]) => {
      const t = new Date(today).getTime();
      const x = new Date(d).getTime();
      return t - x < 7 * 86400000;
    })
    .reduce((a, [, v]) => a + v, 0);

  return (
    <div className="mx-auto flex min-h-0 w-full max-w-6xl flex-col gap-6 px-4 py-8">
      <header className="flex flex-col gap-4 border-b border-white/10 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.28em] text-cyan-500/90">
            Low-latency Web Audio
          </p>
          <h1 className="mt-1 bg-gradient-to-r from-slate-100 to-slate-400 bg-clip-text text-3xl font-bold tracking-tight text-transparent sm:text-4xl">
            Clicky
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-500">
            Mechanical keyboard acoustics with layered press, bottom-out, release, and stabilizer chatter — humanized for natural typing.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!audioReady && (
            <button
              type="button"
              onClick={onStartAudio}
              className="rounded-full bg-cyan-500 px-4 py-2 text-sm font-medium text-slate-950 shadow-[0_0_24px_rgba(34,211,238,0.35)] hover:bg-cyan-400"
            >
              Enable audio engine
            </button>
          )}
          <span
            className={[
              "rounded-full px-3 py-1 font-mono text-xs",
              settings.enabled ? "bg-emerald-500/15 text-emerald-300" : "bg-rose-500/15 text-rose-300",
            ].join(" ")}
          >
            {settings.enabled ? "Sounds on" : "Muted"}
          </span>
          <span className="rounded-full bg-slate-800 px-3 py-1 font-mono text-[11px] text-slate-400">
            Hotkey {settings.toggleHotkey}
          </span>
        </div>
      </header>

      <nav className="flex gap-2 border-b border-white/5 pb-2">
        {(
          [
            ["switches", "Switch profiles"],
            ["settings", "Settings"],
            ["advanced", "Advanced"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={[
              "rounded-lg px-3 py-1.5 text-sm transition-colors",
              tab === id ? "bg-white/10 text-white" : "text-slate-500 hover:text-slate-300",
            ].join(" ")}
          >
            {label}
          </button>
        ))}
      </nav>

      {/* Solo keyboard strip — full width above switch selection & settings */}
      <section aria-label="Keyboard visualizer" className="relative px-0 py-1 sm:py-2">
        <KeyboardVisualizer
          pulseCode={pressPulse?.code ?? null}
          rgbEnabled={settings.rgbEnabled}
          rgbIntensity={settings.rgbIntensity}
          testActive={testMode}
          testCode={testCode}
        />
      </section>

      <div className="grid gap-8 lg:grid-cols-[1fr_280px]">
        <div className="min-w-0 space-y-6">
          {tab === "switches" && (
            <>
              <div className="space-y-1">
                <h2 className="text-lg font-semibold tracking-tight text-slate-100">Switches</h2>
                <p className="text-sm text-slate-500">
                  Choose a profile below — click a card to select, or use Preview to hear it first.
                </p>
              </div>
              <ProfilePicker
                selected={settings.profileId}
                onSelect={(id) => updateSettings({ profileId: id })}
                onPreview={(id) => void previewSwitch(id)}
              />
              <section className="rounded-xl border border-white/10 bg-slate-900/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-semibold text-slate-200">Sound test mode</h2>
                  <div className="flex gap-2">
                    {!testMode ? (
                      <button
                        type="button"
                        onClick={beginTest}
                        className="rounded-lg border border-white/15 bg-slate-800 px-3 py-1.5 text-sm text-slate-200 hover:bg-slate-700"
                      >
                        Start walkthrough
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={endTest}
                        className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-sm text-rose-200"
                      >
                        Stop
                      </button>
                    )}
                  </div>
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  Plays your active profile on a timer while highlighting keys — use headphones for the best sense of timing.
                </p>
              </section>
            </>
          )}

          {tab === "settings" && (
            <section className="space-y-5 rounded-xl border border-white/10 bg-slate-900/40 p-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="flex flex-col gap-1 text-sm">
                  <span className="text-slate-400">Master volume</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={settings.masterVolume}
                    onChange={(e) => updateSettings({ masterVolume: Number(e.target.value) })}
                    className="accent-cyan-500"
                  />
                </label>
                <label className="flex flex-col gap-1 text-sm">
                  <span className="text-slate-400">Key sensitivity (debounce ms)</span>
                  <input
                    type="range"
                    min={0}
                    max={120}
                    step={1}
                    value={settings.keySensitivityMs}
                    onChange={(e) => updateSettings({ keySensitivityMs: Number(e.target.value) })}
                    className="accent-cyan-500"
                  />
                </label>
              </div>
              <div className="flex flex-wrap gap-4">
                <label className="flex items-center gap-2 text-sm text-slate-300">
                  <input
                    type="checkbox"
                    checked={settings.mouseEnabled}
                    onChange={(e) => updateSettings({ mouseEnabled: e.target.checked })}
                    className="rounded border-white/20 bg-slate-800 accent-cyan-500"
                  />
                  Mouse click sounds
                </label>
                <label className="flex items-center gap-2 text-sm text-slate-300">
                  <input
                    type="checkbox"
                    checked={settings.enabled}
                    onChange={(e) => updateSettings({ enabled: e.target.checked })}
                    className="rounded border-white/20 bg-slate-800 accent-cyan-500"
                  />
                  Sounds enabled
                </label>
              </div>
              <div className="space-y-3 rounded-lg border border-white/10 bg-slate-950/40 p-4">
                <label className="flex cursor-pointer items-start gap-3 text-sm text-slate-300">
                  <input
                    type="checkbox"
                    checked={settings.rgbEnabled}
                    onChange={(e) => updateSettings({ rgbEnabled: e.target.checked })}
                    className="mt-1 rounded border-white/20 bg-slate-800 accent-fuchsia-500"
                  />
                  <span>
                    <span className="font-medium text-slate-200">Running RGB light bar</span>
                    <span className="mt-1 block text-xs leading-relaxed text-slate-500">
                      Animated rainbow strip along the top edge only; keycaps stay neutral steel. Toggle off for a dark bar only.
                    </span>
                  </span>
                </label>
                <label className={`flex flex-col gap-1 text-sm ${!settings.rgbEnabled ? "opacity-45" : ""}`}>
                  <span className="text-slate-400">RGB brightness / bloom</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.rgbIntensity}
                    disabled={!settings.rgbEnabled}
                    onChange={(e) => updateSettings({ rgbIntensity: Number(e.target.value) })}
                    className="accent-fuchsia-500 disabled:cursor-not-allowed"
                  />
                </label>
              </div>
              <label className="flex flex-col gap-1 text-sm">
                <span className="text-slate-400">Mute toggle hotkey (`code`, e.g. Control+Shift+KeyQ)</span>
                <input
                  type="text"
                  value={settings.toggleHotkey}
                  onChange={(e) => updateSettings({ toggleHotkey: e.target.value })}
                  className="rounded-lg border border-white/10 bg-slate-950 px-3 py-2 font-mono text-sm text-slate-200"
                  placeholder="Control+Shift+KeyQ"
                />
              </label>

              {!hasElectron && (
                <p className="rounded-lg border border-amber-500/25 bg-amber-500/5 p-3 text-xs leading-relaxed text-amber-200/90">
                  <strong className="text-amber-100">Browser:</strong> keys and mouse only reach this page while the tab is focused.
                  Switching to another tab or app stops sounds — that is a browser security rule, not something we can override on the
                  web. Use the desktop build below for typing sounds while working elsewhere.
                </p>
              )}

              {hasElectron && (
                <div className="rounded-lg border border-cyan-500/20 bg-cyan-500/5 p-4">
                  <h3 className="text-sm font-semibold text-cyan-200">Desktop (Electron)</h3>
                  <div className="mt-3 flex flex-col gap-3">
                    <label className="flex cursor-pointer items-start gap-2 text-sm text-slate-300">
                      <input
                        type="checkbox"
                        checked={settings.globalDesktopSounds}
                        onChange={(e) => updateSettings({ globalDesktopSounds: e.target.checked })}
                        className="mt-0.5 rounded border-white/20 bg-slate-800 accent-cyan-500"
                      />
                      <span>
                        Global typing &amp; mouse sounds when Clicky is in the background (native hook). Lets you hear switches while
                        using other apps or browser tabs. Uses low-level input capture — turn off if you don&apos;t need it.
                      </span>
                    </label>
                    <label className="flex items-center gap-2 text-sm text-slate-300">
                      <input
                        type="checkbox"
                        checked={settings.openAtLogin}
                        onChange={async (e) => {
                          const v = e.target.checked;
                          updateSettings({ openAtLogin: v });
                          await window.clickyElectron?.setOpenAtLogin(v);
                        }}
                        className="rounded border-white/20 bg-slate-800 accent-cyan-500"
                      />
                      Start with Windows (login item)
                    </label>
                    <button
                      type="button"
                      onClick={() => window.clickyElectron?.minimizeToTray()}
                      className="w-fit rounded-lg border border-white/15 bg-slate-800 px-3 py-1.5 text-sm text-slate-200 hover:bg-slate-700"
                    >
                      Minimize to tray
                    </button>
                    <p className="text-xs text-slate-500">
                      Close the window to send Clicky to the tray when an icon is available. Add{" "}
                      <code className="rounded bg-slate-900 px-1 py-0.5 font-mono text-[11px]">electron/tray.png</code> for a
                      reliable Windows tray image.
                    </p>
                  </div>
                </div>
              )}

              <p className="text-xs text-slate-500">
                PWA adds a shortcut; Electron adds tray, login item, and optional global sounds when enabled above.
              </p>
            </section>
          )}

          {tab === "advanced" && (
            <section className="space-y-5 rounded-xl border border-white/10 bg-slate-900/40 p-5">
              <div>
                <h3 className="font-semibold text-slate-200">Custom sample (IndexedDB)</h3>
                <p className="mt-1 text-xs text-slate-500">
                  Upload WAV/MP3; select target key code, switch profile to &quot;custom&quot; automatically.
                </p>
                <div className="mt-3 flex flex-wrap items-end gap-3">
                  <label className="flex flex-col gap-1 text-sm">
                    <span className="text-slate-400">Target `KeyboardEvent.code`</span>
                    <input
                      value={perKeyCode}
                      onChange={(e) => setPerKeyCode(e.target.value)}
                      className="rounded-lg border border-white/10 bg-slate-950 px-3 py-2 font-mono text-sm"
                    />
                  </label>
                  <label className="cursor-pointer rounded-lg border border-dashed border-cyan-500/40 bg-cyan-500/5 px-4 py-2 text-sm text-cyan-200 hover:bg-cyan-500/10">
                    Upload sample
                    <input type="file" accept=".wav,.mp3,audio/*" className="hidden" onChange={handleCustomUpload} />
                  </label>
                </div>
                {customFileStatus && <p className="mt-2 font-mono text-xs text-cyan-400">{customFileStatus}</p>}
              </div>

              <div>
                <h3 className="font-semibold text-slate-200">Presets</h3>
                <div className="mt-2 flex flex-wrap gap-2">
                  <input
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    placeholder="Preset name"
                    className="rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={saveCurrentPreset}
                    className="rounded-lg bg-slate-800 px-3 py-2 text-sm text-slate-200 hover:bg-slate-700"
                  >
                    Save preset
                  </button>
                </div>
                <ul className="mt-3 space-y-1">
                  {presets.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-950/60 px-3 py-2 text-sm">
                      <span className="truncate text-slate-300">{p.name}</span>
                      <button
                        type="button"
                        onClick={() => loadPreset(p)}
                        className="shrink-0 text-cyan-400 hover:text-cyan-300"
                      >
                        Load
                      </button>
                    </li>
                  ))}
                  {presets.length === 0 && <li className="text-xs text-slate-600">No saved presets yet.</li>}
                </ul>
              </div>

              <button
                type="button"
                onClick={() => {
                  updateSettings({ ...DEFAULT_SETTINGS });
                  setPerKey({});
                }}
                className="text-sm text-rose-400 hover:text-rose-300"
              >
                Reset settings & per-key overrides
              </button>
            </section>
          )}
        </div>

        <aside className="flex flex-col gap-4">
          <div className="rounded-xl border border-white/10 bg-slate-900/50 p-4">
            <h3 className="font-mono text-[11px] uppercase tracking-wider text-slate-500">Typing analytics</h3>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">All time</dt>
                <dd className="font-mono text-slate-200">{formatNumber(stats.totalKeys)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Today</dt>
                <dd className="font-mono text-slate-200">{formatNumber(stats.byDay[today] ?? 0)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Last 7 days</dt>
                <dd className="font-mono text-slate-200">{formatNumber(weekKeys)}</dd>
              </div>
            </dl>
          </div>

          <div className="rounded-xl border border-white/10 bg-slate-900/50 p-4 text-xs leading-relaxed text-slate-500">
            <strong className="text-slate-400">Profile:</strong> {SWITCH_PROFILES[settings.profileId].name}. Layers use band-shaped
            noise bursts with humanized pitch, gain, and timing — optimized for sub-10ms scheduling via Web Audio.
          </div>
        </aside>
      </div>
    </div>
  );
}
