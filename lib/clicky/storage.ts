import { DEFAULT_SETTINGS } from "./defaults";
import type { ClickySettings, PerKeyMap, TypingStats } from "./types";

const SETTINGS_KEY = "clicky:settings:v1";
const STATS_KEY = "clicky:stats:v1";
const PERKEY_KEY = "clicky:perkey:v1";
const PRESETS_KEY = "clicky:presets:v1";

const DB_NAME = "clicky-db";
const DB_VERSION = 1;
const STORE_SAMPLES = "samples";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_SAMPLES)) {
        db.createObjectStore(STORE_SAMPLES, { keyPath: "id" });
      }
    };
  });
}

export async function saveSampleToIdb(
  id: string,
  name: string,
  arrayBuffer: ArrayBuffer,
): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_SAMPLES, "readwrite");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.objectStore(STORE_SAMPLES).put({
      id,
      name,
      buffer: arrayBuffer,
      updatedAt: Date.now(),
    });
  });
  db.close();
}

export async function loadSampleFromIdb(id: string): Promise<ArrayBuffer | null> {
  const db = await openDb();
  const buf = await new Promise<ArrayBuffer | null>((resolve, reject) => {
    const tx = db.transaction(STORE_SAMPLES, "readonly");
    const req = tx.objectStore(STORE_SAMPLES).get(id);
    req.onsuccess = () => {
      const v = req.result as { buffer?: ArrayBuffer } | undefined;
      resolve(v?.buffer ?? null);
    };
    req.onerror = () => reject(req.error);
  });
  db.close();
  return buf;
}

export function loadSettings(): ClickySettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<ClickySettings>;
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s: ClickySettings): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
}

export function loadStats(): TypingStats {
  if (typeof window === "undefined") {
    return { totalKeys: 0, byDay: {}, lastUpdated: 0 };
  }
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return { totalKeys: 0, byDay: {}, lastUpdated: Date.now() };
    return JSON.parse(raw) as TypingStats;
  } catch {
    return { totalKeys: 0, byDay: {}, lastUpdated: Date.now() };
  }
}

export function saveStats(stats: TypingStats): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(STATS_KEY, JSON.stringify(stats));
}

export function incrementKeyCount(): TypingStats {
  const stats = loadStats();
  const day = new Date().toISOString().slice(0, 10);
  stats.totalKeys += 1;
  stats.byDay[day] = (stats.byDay[day] ?? 0) + 1;
  stats.lastUpdated = Date.now();
  saveStats(stats);
  return stats;
}

export function loadPerKeyMap(): PerKeyMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(PERKEY_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as PerKeyMap;
  } catch {
    return {};
  }
}

export function savePerKeyMap(m: PerKeyMap): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(PERKEY_KEY, JSON.stringify(m));
}

export interface NamedPreset {
  id: string;
  name: string;
  settings: ClickySettings;
  perKey: PerKeyMap;
  createdAt: number;
}

export function loadPresets(): NamedPreset[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(PRESETS_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as NamedPreset[];
  } catch {
    return [];
  }
}

export function savePresets(p: NamedPreset[]): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(PRESETS_KEY, JSON.stringify(p));
}
