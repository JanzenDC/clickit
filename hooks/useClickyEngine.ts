"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  playKeyDown,
  playKeyRelease,
  playMouseClick,
  previewProfile,
} from "@/lib/clicky/audioEngine";
import { physicalKeyToCategory, SWITCH_PROFILES } from "@/lib/clicky/profiles";
import { DEFAULT_SETTINGS } from "@/lib/clicky/defaults";
import {
  incrementKeyCount,
  loadPerKeyMap,
  loadSampleFromIdb,
  loadSettings,
  savePerKeyMap,
  saveSettings,
} from "@/lib/clicky/storage";
import type { GlobalKeyPayload, GlobalMousePayload } from "@/types/electron";
import { uiohookKeycodeToDom } from "@/lib/clicky/uiohookKeyMap";
import type { ClickySettings, PerKeyMap, SwitchProfileId } from "@/lib/clicky/types";

export interface PressPulse {
  code: string;
  at: number;
}

/** Match hotkey string to `KeyboardEvent` (`e.code`, e.g. `Control+Shift+KeyQ`). */
function hotkeyMatches(e: KeyboardEvent, expr: string): boolean {
  const parts = expr.split("+").map((s) => s.trim());
  let wantCtrl = false,
    wantShift = false,
    wantAlt = false;
  let wantCode = "";
  for (const p of parts) {
    const u = p.toLowerCase();
    if (u === "control" || u === "ctrl") wantCtrl = true;
    else if (u === "shift") wantShift = true;
    else if (u === "alt") wantAlt = true;
    else wantCode = p;
  }
  if (wantCtrl !== e.ctrlKey) return false;
  if (wantShift !== e.shiftKey) return false;
  if (wantAlt !== e.altKey) return false;
  if (!wantCode) return false;
  return e.code === wantCode;
}

/** Match mute hotkey against uiohook payload (Electron global listener). */
function globalHotkeyMatches(
  p: { keycode: number; altKey: boolean; ctrlKey: boolean; shiftKey: boolean; metaKey: boolean },
  expr: string,
): boolean {
  const mapped = uiohookKeycodeToDom(p.keycode);
  if (!mapped) return false;
  const parts = expr.split("+").map((s) => s.trim());
  let wantCtrl = false,
    wantShift = false,
    wantAlt = false,
    wantMeta = false;
  let wantCode = "";
  for (const part of parts) {
    const u = part.toLowerCase();
    if (u === "control" || u === "ctrl") wantCtrl = true;
    else if (u === "shift") wantShift = true;
    else if (u === "alt") wantAlt = true;
    else if (u === "meta") wantMeta = true;
    else wantCode = part;
  }
  if (wantCtrl !== p.ctrlKey) return false;
  if (wantShift !== p.shiftKey) return false;
  if (wantAlt !== p.altKey) return false;
  if (wantMeta !== p.metaKey) return false;
  if (!wantCode) return false;
  return mapped.code === wantCode;
}

export function useClickyEngine() {
  const ctxRef = useRef<AudioContext | null>(null);
  const lastKeyAt = useRef<Map<string, number>>(new Map());
  const customBuffers = useRef<Map<string, AudioBuffer>>(new Map());
  /** After global mute hotkey, skip matching keyup so release layer doesn’t fire. */
  const skipNextGlobalKeyup = useRef<number | null>(null);
  /** Same snapshot as SSR; hydrate from localStorage after mount to avoid mismatch. */
  const [settings, setSettingsState] = useState<ClickySettings>(DEFAULT_SETTINGS);
  const [perKey, setPerKeyState] = useState<PerKeyMap>({});
  const perKeyRef = useRef<PerKeyMap>({});

  useEffect(() => {
    /* After SSR (defaults only), load persisted settings — avoids hydration mismatch vs reading localStorage in useState init. */
    /* eslint-disable react-hooks/set-state-in-effect -- single mount hydration from localStorage */
    setSettingsState(loadSettings());
    const pk = loadPerKeyMap();
    setPerKeyState(pk);
    perKeyRef.current = pk;
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  const setPerKey = useCallback((update: PerKeyMap | ((prev: PerKeyMap) => PerKeyMap)) => {
    setPerKeyState((prev) => {
      const next = typeof update === "function" ? update(prev) : update;
      savePerKeyMap(next);
      perKeyRef.current = next;
      return next;
    });
  }, []);
  const [pressPulse, setPressPulse] = useState<PressPulse | null>(null);
  const [audioReady, setAudioReady] = useState(false);
  const settingsRef = useRef(settings);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    perKeyRef.current = perKey;
  }, [perKey]);

  const resumeContext = useCallback(async () => {
    if (typeof window === "undefined") return;
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!ctxRef.current) {
      ctxRef.current = new Ctx();
    }
    const ctx = ctxRef.current;
    if (ctx.state === "suspended") {
      await ctx.resume();
    }
    setAudioReady(ctx.state === "running");
  }, []);

  const ensureProfile = useCallback((id: SwitchProfileId) => SWITCH_PROFILES[id] ?? SWITCH_PROFILES.brown, []);

  const playForPhysicalKey = useCallback(
    async (code: string, key: string, dir: "down" | "up") => {
      const s = settingsRef.current;
      if (!s.enabled) return;
      await resumeContext();
      const ctx = ctxRef.current;
      if (!ctx || ctx.state !== "running") return;

      const now = performance.now();
      const last = lastKeyAt.current.get(code) ?? 0;
      if (dir === "down" && now - last < s.keySensitivityMs) return;
      if (dir === "down") lastKeyAt.current.set(code, now);

      const category = physicalKeyToCategory(key, code);
      const ov = perKeyRef.current[code];
      const profileId = ov?.profileId ?? s.profileId;
      const profile = ensureProfile(profileId);

      let customBuf: AudioBuffer | undefined;
      if (ov?.customSampleId && profile.id === "custom") {
        customBuf = customBuffers.current.get(ov.customSampleId) ?? customBuffers.current.get(code);
      }

      const vol = s.masterVolume;

      if (dir === "down") {
        playKeyDown({
          ctx,
          profile,
          category,
          masterGain: vol,
          customBuffer: customBuf ?? null,
        });
        incrementKeyCount();
        setPressPulse({ code, at: now });
        window.setTimeout(() => {
          setPressPulse((cur) => (cur?.code === code && cur?.at === now ? null : cur));
        }, 160);
      } else {
        playKeyRelease({
          ctx,
          profile,
          category,
          masterGain: vol,
          customBuffer: customBuf ?? null,
        });
      }
    },
    [ensureProfile, resumeContext],
  );

  const onKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (hotkeyMatches(e, settingsRef.current.toggleHotkey)) {
        e.preventDefault();
        setSettingsState((prev) => {
          const next = { ...prev, enabled: !prev.enabled };
          saveSettings(next);
          return next;
        });
        return;
      }
      if (!settingsRef.current.enabled) return;
      if (e.repeat) return;
      void playForPhysicalKey(e.code, e.key, "down");
    },
    [playForPhysicalKey],
  );

  const onKeyUp = useCallback(
    (e: KeyboardEvent) => {
      if (!settingsRef.current.enabled) return;
      void playForPhysicalKey(e.code, e.key, "up");
    },
    [playForPhysicalKey],
  );

  const onMouseDown = useCallback(async () => {
    const s = settingsRef.current;
    if (!s.enabled || !s.mouseEnabled) return;
    await resumeContext();
    const ctx = ctxRef.current;
    if (!ctx || ctx.state !== "running") return;
    playMouseClick(ctx, s.profileId, s.masterVolume);
  }, [resumeContext]);

  useEffect(() => {
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
    };
  }, [onKeyDown, onKeyUp]);

  useEffect(() => {
    const el = document.documentElement;
    const handler = (ev: MouseEvent) => {
      if (ev.button === 0 || ev.button === 2) void onMouseDown();
    };
    el.addEventListener("mousedown", handler, true);
    return () => el.removeEventListener("mousedown", handler, true);
  }, [onMouseDown]);

  /** Resume Web Audio after returning to the tab (browser may suspend background tabs). */
  useEffect(() => {
    const bump = () => {
      if (!document.hidden && settingsRef.current.autoResumeAudio) void resumeContext();
    };
    document.addEventListener("visibilitychange", bump);
    window.addEventListener("focus", bump);
    window.addEventListener("pageshow", bump);
    return () => {
      document.removeEventListener("visibilitychange", bump);
      window.removeEventListener("focus", bump);
      window.removeEventListener("pageshow", bump);
    };
  }, [resumeContext]);

  /** Electron: typing / mouse from other apps when Clicky is not focused. */
  useEffect(() => {
    const api = typeof window !== "undefined" ? window.clickyElectron : undefined;
    if (!api?.onGlobalKeyDown || !settings.globalDesktopSounds) return;

    const onGlobalDown = (p: GlobalKeyPayload) => {
      if (globalHotkeyMatches(p, settingsRef.current.toggleHotkey)) {
        skipNextGlobalKeyup.current = p.keycode;
        setSettingsState((prev) => {
          const next = { ...prev, enabled: !prev.enabled };
          saveSettings(next);
          return next;
        });
        return;
      }
      if (!settingsRef.current.enabled) return;
      const mapped = uiohookKeycodeToDom(p.keycode);
      if (!mapped) return;
      void playForPhysicalKey(mapped.code, mapped.key, "down");
    };

    const onGlobalUp = (p: GlobalKeyPayload) => {
      if (skipNextGlobalKeyup.current === p.keycode) {
        skipNextGlobalKeyup.current = null;
        return;
      }
      if (!settingsRef.current.enabled) return;
      const mapped = uiohookKeycodeToDom(p.keycode);
      if (!mapped) return;
      void playForPhysicalKey(mapped.code, mapped.key, "up");
    };

    const onGlobalMouse = (p: GlobalMousePayload) => {
      const s = settingsRef.current;
      if (!s.enabled || !s.mouseEnabled) return;
      const b = p.button;
      const leftish = b === 0 || b === 1;
      const rightish = b === 2 || b === 3;
      if (!leftish && !rightish) return;
      void resumeContext();
      const ctx = ctxRef.current;
      if (!ctx || ctx.state !== "running") return;
      playMouseClick(ctx, s.profileId, s.masterVolume);
    };

    const offDown = api.onGlobalKeyDown(onGlobalDown);
    const offUp = api.onGlobalKeyUp(onGlobalUp);
    const offMouse = api.onGlobalMouseDown ? api.onGlobalMouseDown(onGlobalMouse) : () => {};

    return () => {
      offDown();
      offUp();
      offMouse();
    };
  }, [settings.globalDesktopSounds, playForPhysicalKey, resumeContext]);

  const previewSwitch = useCallback(
    async (id: SwitchProfileId) => {
      await resumeContext();
      const ctx = ctxRef.current;
      if (!ctx) return;
      previewProfile(ctx, id, settingsRef.current.masterVolume * 0.9);
    },
    [resumeContext],
  );

  const updateSettings = useCallback(
    (patch: Partial<ClickySettings> | ((prev: ClickySettings) => Partial<ClickySettings>)) => {
      setSettingsState((prev) => {
        const partial = typeof patch === "function" ? patch(prev) : patch;
        const next = { ...prev, ...partial };
        saveSettings(next);
        return next;
      });
    },
    [],
  );

  return {
    settings,
    updateSettings,
    perKey,
    setPerKey,
    resumeContext,
    audioReady,
    pressPulse,
    previewSwitch,
    ctxRef,
    customBuffers,
    preloadSample: async (sampleId: string) => {
      const buf = await loadSampleFromIdb(sampleId);
      if (!buf) return;
      await resumeContext();
      const ctx = ctxRef.current;
      if (!ctx) return;
      const audio = await ctx.decodeAudioData(buf.slice(0));
      customBuffers.current.set(sampleId, audio);
    },
  };
}
