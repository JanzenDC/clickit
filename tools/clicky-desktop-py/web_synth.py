"""
Layered pink-noise + bandpass — same model as lib/clicky/audioEngine.ts (Clicky web).
This is synthesized audio, not microphone recordings of switches—same as the browser app.
"""

from __future__ import annotations

import math
from typing import Final

import numpy as np
from scipy import signal

from switch_profiles import SWITCH_PROFILES, LayerSpec

SR: Final[int] = 48_000
ENGINE_LOUDNESS: Final[float] = 2.35
BUFFER_AMPLITUDE: Final[float] = 3.4
FILTER_MAKEUP: Final[float] = 1.5

_BUFFER_CACHE: dict[str, np.ndarray] = {}
_rng = np.random.default_rng()


def cents_to_rate(cents: float) -> float:
    return math.pow(2.0, cents / 1200.0)


def _rand_range(amount: float) -> float:
    return (float(_rng.random()) * 2.0 - 1.0) * amount


def _hash_layer(profile_id: str, layer: str, spec: LayerSpec) -> str:
    return (
        f"v2amp:{profile_id}:{layer}:{spec['centerHz']}:{spec['q']}:"
        f"{spec['gain']}:{spec['durationMs']}:{spec['clickEmphasis']}"
    )


def _pink_noise_step(state: np.ndarray, white: float) -> float:
    state[0] = 0.99886 * state[0] + white * 0.109546
    state[1] = 0.99332 * state[1] + white * 0.071578
    state[2] = 0.969 * state[2] + white * 0.082797
    state[3] = 0.8665 * state[3] + white * 0.054146
    state[4] = 0.55 * state[4] + white * 0.536926
    state[5] = -0.7616 * state[5] + white * 0.121945
    b6 = white * 0.5362
    return float((state[0] + state[1] + state[2] + state[3] + state[4] + state[5] + b6) * 0.11)


def render_layer_buffer(profile_id: str, layer_name: str, spec: LayerSpec) -> np.ndarray:
    key = _hash_layer(profile_id, layer_name, spec)
    cached = _BUFFER_CACHE.get(key)
    if cached is not None:
        return cached.copy()

    dur_sec = max(0.006, spec["durationMs"] / 1000.0)
    n = int(SR * dur_sec)
    pink_state = np.zeros(6, dtype=np.float64)
    out = np.zeros(n, dtype=np.float64)
    ce = float(spec["clickEmphasis"])

    for i in range(n):
        t = i / max(1, n - 1)
        white = float(_rng.random() * 2.0 - 1.0)
        pink = _pink_noise_step(pink_state, white)
        mixed = pink * (1.0 - ce) + white * ce
        decay = 10.0 + ce * 22.0
        env = math.exp(-t * decay)
        out[i] = mixed * env * BUFFER_AMPLITUDE

    _BUFFER_CACHE[key] = out.copy()
    return out


def bandpass_layer(raw: np.ndarray, spec: LayerSpec) -> np.ndarray:
    """Approximation of Web Audio biquad bandpass (center Hz + Q)."""
    x = raw.astype(np.float64)
    center = float(spec["centerHz"])
    q = max(0.6, float(spec["q"]))
    nyq = SR / 2.0
    bw = center / q
    low = max(20.0, center - bw * 0.5)
    high = min(nyq - 20.0, center + bw * 0.5)
    if low >= high:
        high = low + 50.0
    sos = signal.butter(2, [low, high], btype="band", fs=SR, output="sos")
    return signal.sosfilt(sos, x)


def _apply_pitch_jitter(buf: np.ndarray, cents: float) -> np.ndarray:
    if abs(cents) < 0.01:
        return buf
    rate = cents_to_rate(cents)
    n_out = max(8, int(len(buf) / rate))
    x_old = np.linspace(0.0, 1.0, len(buf))
    x_new = np.linspace(0.0, 1.0, n_out)
    return np.interp(x_new, x_old, buf.astype(np.float64))


def _layer_output(
    raw: np.ndarray,
    spec: LayerSpec,
    master_gain: float,
    layer_gain: float,
    variance: float,
    pitch_cents: float,
) -> np.ndarray:
    filt = bandpass_layer(raw, spec)
    filt = _apply_pitch_jitter(filt, pitch_cents)
    g = (
        master_gain
        * float(spec["gain"])
        * layer_gain
        * FILTER_MAKEUP
        * (1.0 + _rand_range(variance))
    )
    return filt * g


def _loud_master(master_volume: float) -> float:
    return float(master_volume) * ENGINE_LOUDNESS


def synthesize_key_down(profile_id: str, master_volume: float) -> np.ndarray:
    """Press + delayed bottom-out (web playKeyDown without stabilizer layer)."""
    prof = SWITCH_PROFILES.get(profile_id) or SWITCH_PROFILES["brown"]
    mg = _loud_master(master_volume)
    pv = float(prof["pitchVarianceCents"])
    gv = float(prof["gainVariance"])

    press_raw = render_layer_buffer(prof["id"], "press", prof["press"])
    press_out = _layer_output(press_raw, prof["press"], mg, 1.0, gv, _rand_range(pv))

    bottom_raw = render_layer_buffer(prof["id"], "bottom", prof["bottomOut"])
    bottom_out = _layer_output(bottom_raw, prof["bottomOut"], mg, 1.0, gv, _rand_range(pv))

    delay_sec = (2.5 + _rand_range(1.2)) / 1000.0
    delay = int(SR * delay_sec)

    total_n = max(len(press_out), delay + len(bottom_out))
    mix = np.zeros(total_n, dtype=np.float64)
    mix[: len(press_out)] += press_out
    end = min(delay + len(bottom_out), total_n)
    mix[delay:end] += bottom_out[: end - delay]

    peak = np.max(np.abs(mix)) + 1e-9
    if peak > 1.0:
        mix /= peak

    return np.clip(mix.astype(np.float32), -1.0, 1.0)


def synthesize_key_release(profile_id: str, master_volume: float) -> np.ndarray:
    """Release layer + 2 ms delay like web playKeyRelease."""
    prof = SWITCH_PROFILES.get(profile_id) or SWITCH_PROFILES["brown"]
    mg = _loud_master(master_volume)
    pv = float(prof["pitchVarianceCents"]) * 0.85
    gv = float(prof["gainVariance"]) * 0.8

    rel_spec = prof["release"]
    raw = render_layer_buffer(prof["id"], "release", rel_spec)
    rel_out = _layer_output(raw, rel_spec, mg, 1.0, gv, _rand_range(pv))

    pad = int(SR * 0.002)
    rel_out = np.concatenate([np.zeros(pad, dtype=np.float64), rel_out])

    peak = np.max(np.abs(rel_out)) + 1e-9
    if peak > 1.0:
        rel_out /= peak
    return np.clip(rel_out.astype(np.float32), -1.0, 1.0)


def synthesize_mouse(profile_id: str, master_volume: float) -> np.ndarray:
    """Web playMouseClick ≈ playKeyDown with slightly lower gain."""
    return synthesize_key_down(profile_id, float(master_volume) * 0.98)
