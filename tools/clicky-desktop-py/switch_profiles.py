"""
Same switch definitions as lib/clicky/profiles.ts (minus procedural duplication comments).
Used by web-matching synthesis in web_synth.py.
"""

from __future__ import annotations

from typing import TypedDict


class LayerSpec(TypedDict):
    centerHz: float
    q: float
    gain: float
    durationMs: float
    clickEmphasis: float


class SwitchProfile(TypedDict):
    id: str
    name: str
    press: LayerSpec
    bottomOut: LayerSpec
    release: LayerSpec
    stabilizerGain: float
    pitchVarianceCents: float
    gainVariance: float
    timingJitterMs: float


def L(
    center_hz: float,
    q: float,
    gain: float,
    duration_ms: float,
    click_emphasis: float,
) -> LayerSpec:
    return LayerSpec(
        centerHz=center_hz,
        q=q,
        gain=gain,
        durationMs=duration_ms,
        clickEmphasis=click_emphasis,
    )


SWITCH_PROFILES: dict[str, SwitchProfile] = {
    "blue": {
        "id": "blue",
        "name": "Cherry MX Blue",
        "press": L(3200, 4.2, 1.15, 6, 0.95),
        "bottomOut": L(480, 2.5, 0.85, 18, 0.15),
        "release": L(2600, 3.8, 0.55, 8, 0.55),
        "stabilizerGain": 1.35,
        "pitchVarianceCents": 18,
        "gainVariance": 0.12,
        "timingJitterMs": 2.5,
    },
    "red": {
        "id": "red",
        "name": "Cherry MX Red",
        "press": L(900, 1.8, 0.55, 10, 0.12),
        "bottomOut": L(220, 2.2, 1.1, 28, 0.08),
        "release": L(650, 2.0, 0.45, 14, 0.1),
        "stabilizerGain": 1.15,
        "pitchVarianceCents": 12,
        "gainVariance": 0.08,
        "timingJitterMs": 1.8,
    },
    "brown": {
        "id": "brown",
        "name": "Cherry MX Brown",
        "press": L(1400, 3.0, 0.95, 9, 0.42),
        "bottomOut": L(340, 2.6, 0.95, 22, 0.18),
        "release": L(1100, 2.8, 0.5, 12, 0.22),
        "stabilizerGain": 1.25,
        "pitchVarianceCents": 15,
        "gainVariance": 0.1,
        "timingJitterMs": 2.2,
    },
    "black": {
        "id": "black",
        "name": "Cherry MX Black",
        "press": L(750, 2.0, 0.62, 11, 0.15),
        "bottomOut": L(180, 2.4, 1.25, 35, 0.1),
        "release": L(520, 1.9, 0.55, 20, 0.12),
        "stabilizerGain": 1.2,
        "pitchVarianceCents": 10,
        "gainVariance": 0.07,
        "timingJitterMs": 2.0,
    },
    "silver": {
        "id": "silver",
        "name": "Cherry MX Silver",
        "press": L(1600, 3.2, 0.88, 5, 0.55),
        "bottomOut": L(380, 3.0, 0.78, 16, 0.2),
        "release": L(1400, 3.4, 0.62, 9, 0.35),
        "stabilizerGain": 1.2,
        "pitchVarianceCents": 14,
        "gainVariance": 0.09,
        "timingJitterMs": 1.5,
    },
    "silent": {
        "id": "silent",
        "name": "Silent Linear",
        "press": L(1100, 2.2, 0.35, 12, 0.05),
        "bottomOut": L(160, 1.6, 0.55, 40, 0.04),
        "release": L(700, 2.0, 0.22, 22, 0.05),
        "stabilizerGain": 0.85,
        "pitchVarianceCents": 8,
        "gainVariance": 0.06,
        "timingJitterMs": 2.5,
    },
    "cream": {
        "id": "cream",
        "name": "NovelKeys Cream",
        "press": L(1200, 2.6, 0.72, 10, 0.22),
        "bottomOut": L(210, 2.0, 1.05, 42, 0.12),
        "release": L(880, 2.4, 0.48, 18, 0.14),
        "stabilizerGain": 1.28,
        "pitchVarianceCents": 16,
        "gainVariance": 0.11,
        "timingJitterMs": 2.3,
    },
    "holyPanda": {
        "id": "holyPanda",
        "name": "Holy Panda",
        "press": L(1700, 3.4, 1.05, 7, 0.58),
        "bottomOut": L(300, 2.8, 0.92, 24, 0.2),
        "release": L(1300, 3.2, 0.58, 11, 0.32),
        "stabilizerGain": 1.32,
        "pitchVarianceCents": 17,
        "gainVariance": 0.1,
        "timingJitterMs": 2.0,
    },
}

DEFAULT_PROFILE_ID = "brown"
PROFILE_IDS: tuple[str, ...] = tuple(SWITCH_PROFILES.keys())
