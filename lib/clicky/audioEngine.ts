import { CATEGORY_MODIFIERS, SWITCH_PROFILES } from "./profiles";
import type { KeyCategory, LayerSpec, SwitchProfile, SwitchProfileId } from "./types";

/**
 * Applied after UI master volume (0–1). Procedural noise + bandpass are fairly quiet; this maps
 * “100%” on the slider closer to a subjectively full level (still clamped by the DAC / soft clip).
 */
export const ENGINE_LOUDNESS = 2.35;

/** Raw burst samples are tiny (pink ×0.11 + decay); scale before cache so filters get healthy levels. */
const BUFFER_AMPLITUDE = 3.4;

/** Bandpass strips energy vs broadband noise — makeup so peaks aren’t whisper-quiet at 100%. */
const FILTER_MAKEUP = 1.5;

function loudMaster(masterGain: number): number {
  return masterGain * ENGINE_LOUDNESS;
}

const BUFFER_CACHE = new Map<string, AudioBuffer>();

function centsToRate(cents: number): number {
  return Math.pow(2, cents / 1200);
}

function hashProfileLayer(profileId: string, layer: string, spec: LayerSpec): string {
  return `v2amp:${profileId}:${layer}:${spec.centerHz}:${spec.q}:${spec.gain}:${spec.durationMs}:${spec.clickEmphasis}`;
}

/** Pink noise (Paul Kellet) */
function pinkNoiseStep(state: Float64Array, white: number): number {
  state[0] = 0.99886 * state[0] + white * 0.109546;
  state[1] = 0.99332 * state[1] + white * 0.071578;
  state[2] = 0.969 * state[2] + white * 0.082797;
  state[3] = 0.8665 * state[3] + white * 0.054146;
  state[4] = 0.55 * state[4] + white * 0.536926;
  state[5] = -0.7616 * state[5] + white * 0.121945;
  const b6 = white * 0.5362;
  return (state[0] + state[1] + state[2] + state[3] + state[4] + state[5] + b6) * 0.11;
}

function initPinkState(): Float64Array {
  return new Float64Array(6);
}

/**
 * Cached burst: pink/white blend with fast decay envelope (timbre shaped at playback via bandpass).
 */
export function renderLayerBuffer(
  ctx: AudioContext,
  profileId: string,
  layerName: string,
  spec: LayerSpec,
): AudioBuffer {
  const key = hashProfileLayer(profileId, layerName, spec);
  const cached = BUFFER_CACHE.get(key);
  if (cached) return cached;

  const rate = ctx.sampleRate;
  const durSec = Math.max(0.006, spec.durationMs / 1000);
  const len = Math.floor(rate * durSec);
  const buffer = ctx.createBuffer(1, len, rate);
  const out = buffer.getChannelData(0);
  const pinkState = initPinkState();

  for (let i = 0; i < len; i++) {
    const t = i / len;
    const white = Math.random() * 2 - 1;
    const pink = pinkNoiseStep(pinkState, white);
    const mixed = pink * (1 - spec.clickEmphasis) + white * spec.clickEmphasis;
    const decay = 10 + spec.clickEmphasis * 22;
    const env = Math.exp(-t * decay);
    out[i] = mixed * env * BUFFER_AMPLITUDE;
  }

  BUFFER_CACHE.set(key, buffer);
  return buffer;
}

function randRange(rng: () => number, amount: number): number {
  return (rng() * 2 - 1) * amount;
}

export interface PlayKeyArgs {
  ctx: AudioContext;
  profile: SwitchProfile;
  category: KeyCategory;
  masterGain: number;
  customBuffer?: AudioBuffer | null;
}

function connectFilteredLayer(
  ctx: AudioContext,
  when: number,
  buf: AudioBuffer,
  spec: LayerSpec,
  layerGain: number,
  pitchRate: number,
  masterGain: number,
  variance: number,
  rng: () => number,
): void {
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = pitchRate;

  const band = ctx.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = spec.centerHz;
  band.Q.value = Math.max(0.6, spec.q);

  const g = ctx.createGain();
  g.gain.value =
    masterGain * spec.gain * layerGain * FILTER_MAKEUP * (1 + randRange(rng, variance));

  src.connect(band);
  band.connect(g);
  g.connect(ctx.destination);

  try {
    src.start(when);
  } catch {
    src.start();
  }
}

export function playKeyDown(args: PlayKeyArgs): void {
  const { ctx, profile, category, masterGain, customBuffer } = args;
  const cat = CATEGORY_MODIFIERS[category];
  const rng = Math.random;
  const mg = loudMaster(masterGain);

  if (customBuffer && profile.id === "custom") {
    const src = ctx.createBufferSource();
    src.buffer = customBuffer;
    const g = ctx.createGain();
    const rate = centsToRate(randRange(rng, 25));
    src.playbackRate.value = rate;
    g.gain.value = mg * cat.gainMul * FILTER_MAKEUP * (1 + randRange(rng, profile.gainVariance));
    src.connect(g);
    g.connect(ctx.destination);
    src.start();
    return;
  }

  const when = ctx.currentTime + randRange(rng, profile.timingJitterMs / 1000);
  const pitchJitter = centsToRate(randRange(rng, profile.pitchVarianceCents));

  const pressBuf = renderLayerBuffer(ctx, profile.id, "press", profile.press);
  connectFilteredLayer(
    ctx,
    when,
    pressBuf,
    profile.press,
    cat.gainMul,
    pitchJitter,
    mg,
    profile.gainVariance,
    rng,
  );

  const bottomBuf = renderLayerBuffer(ctx, profile.id, "bottom", profile.bottomOut);
  connectFilteredLayer(
    ctx,
    when + (2.5 + randRange(rng, 1.2)) / 1000,
    bottomBuf,
    profile.bottomOut,
    cat.bottomMul,
    pitchJitter,
    mg,
    profile.gainVariance,
    rng,
  );

  if (category !== "modifier" && cat.stabilizerExtra > 0.05) {
    const stabSpec: LayerSpec = {
      ...profile.bottomOut,
      centerHz: profile.bottomOut.centerHz * 0.95,
      gain: profile.bottomOut.gain * profile.stabilizerGain * (1 + cat.stabilizerExtra),
      durationMs: profile.bottomOut.durationMs * 1.12,
      clickEmphasis: profile.bottomOut.clickEmphasis * 0.85,
    };
    const stabBuf = renderLayerBuffer(ctx, profile.id, "stab", stabSpec);
    connectFilteredLayer(
      ctx,
      when + (4 + randRange(rng, 2)) / 1000,
      stabBuf,
      stabSpec,
      1,
      pitchJitter * centsToRate(randRange(rng, 8)),
      mg,
      profile.gainVariance,
      rng,
    );
  }
}

export function playKeyRelease(args: PlayKeyArgs): void {
  const { ctx, profile, category, masterGain, customBuffer } = args;
  if (customBuffer && profile.id === "custom") return;

  const cat = CATEGORY_MODIFIERS[category];
  const rng = Math.random;
  const mg = loudMaster(masterGain);
  const when = ctx.currentTime + randRange(rng, profile.timingJitterMs / 1000);
  const pitchJitter = centsToRate(randRange(rng, profile.pitchVarianceCents * 0.85));

  const spec = { ...profile.release, gain: profile.release.gain * cat.releaseMul };
  const buf = renderLayerBuffer(ctx, profile.id, "release", spec);
  connectFilteredLayer(ctx, when + 0.002, buf, spec, 1, pitchJitter, mg, profile.gainVariance * 0.8, rng);
}

export function playMouseClick(
  ctx: AudioContext,
  profileId: SwitchProfileId,
  masterGain: number,
): void {
  const profile = SWITCH_PROFILES[profileId];
  playKeyDown({
    ctx,
    profile,
    category: "default",
    masterGain: masterGain * 0.98,
  });
}

export function previewProfile(ctx: AudioContext, profileId: SwitchProfileId, volume: number): void {
  const profile = SWITCH_PROFILES[profileId];
  playKeyDown({
    ctx,
    profile,
    category: "default",
    masterGain: volume,
  });
  window.setTimeout(() => {
    playKeyRelease({
      ctx,
      profile,
      category: "default",
      masterGain: volume,
    });
  }, 55);
}
