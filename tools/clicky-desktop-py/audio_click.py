"""
Playback: optional real WAVs in a `samples` folder, otherwise same synthesis as Clicky web (web_synth).
"""

from __future__ import annotations

import queue
import sys
import threading
import wave
from pathlib import Path
from typing import Final

import numpy as np

from web_synth import SR, synthesize_key_down, synthesize_key_release, synthesize_mouse

_QUEUE_MAX: Final[int] = 4
_STREAM_BLOCKSIZE: Final[int] = 128

_queue: queue.Queue[np.ndarray | None] = queue.Queue(maxsize=_QUEUE_MAX)
_writer_thread: threading.Thread | None = None
_writer_lock = threading.Lock()
_SYNTH_LOCK = threading.Lock()


def _base_dirs() -> list[Path]:
    out: list[Path] = []
    if getattr(sys, "frozen", False):
        out.append(Path(sys.executable).resolve().parent)
    out.append(Path(__file__).resolve().parent)
    return out


def _read_wav_mono_resampled(path: Path) -> np.ndarray:
    with wave.open(str(path), "rb") as wf:
        ch = wf.getnchannels()
        sw = wf.getsampwidth()
        sr_file = wf.getframerate()
        raw = wf.readframes(wf.getnframes())

    if sw == 2:
        x = np.frombuffer(raw, dtype=np.int16).astype(np.float64)
        if ch >= 2:
            x = x.reshape(-1, ch).mean(axis=1)
        x = np.clip(x / 32768.0, -1.0, 1.0)
    elif sw == 4:
        x = np.frombuffer(raw, dtype=np.int32).astype(np.float64)
        if ch >= 2:
            x = x.reshape(-1, ch).mean(axis=1)
        x = np.clip(x / 2147483648.0, -1.0, 1.0)
    else:
        raise ValueError("Use 16-bit or 32-bit PCM WAV")

    if sr_file != SR:
        t_old = np.linspace(0.0, 1.0, len(x), dtype=np.float64)
        n_new = max(8, int(len(x) * SR / sr_file))
        t_new = np.linspace(0.0, 1.0, n_new, dtype=np.float64)
        x = np.interp(t_new, t_old, x)

    return x.astype(np.float32)


def try_load_sample_wav(profile_id: str, kind: str) -> np.ndarray | None:
    """
    Optional recordings — searches samples/ next to the exe and next to this package.
    Names: {profile}_press.wav / {profile}_release.wav, or {profile}.wav (press only).
    """
    kinds = []
    if kind == "press":
        kinds = [f"{profile_id}_press.wav", f"{profile_id}.wav"]
    else:
        kinds = [f"{profile_id}_release.wav"]

    for base in _base_dirs():
        folder = base / "samples"
        if not folder.is_dir():
            continue
        for fname in kinds:
            p = folder / fname
            if p.is_file():
                try:
                    return _read_wav_mono_resampled(p)
                except Exception:
                    continue
    return None


def _ensure_writer() -> None:
    global _writer_thread
    import sounddevice as sd

    with _writer_lock:
        if _writer_thread is not None and _writer_thread.is_alive():
            return

        def writer() -> None:
            try:
                with sd.OutputStream(
                    samplerate=SR,
                    channels=1,
                    dtype="float32",
                    blocksize=_STREAM_BLOCKSIZE,
                    latency="low",
                ) as stream:
                    while True:
                        item = _queue.get()
                        if item is None:
                            break
                        data = np.asarray(item, dtype=np.float32).reshape(-1, 1)
                        stream.write(data)
            except Exception:
                pass

        _writer_thread = threading.Thread(target=writer, name="clicky-audio", daemon=True)
        _writer_thread.start()


def _enqueue(samples: np.ndarray) -> None:
    _ensure_writer()
    while True:
        try:
            _queue.put_nowait(samples)
            return
        except queue.Full:
            try:
                _queue.get_nowait()
            except queue.Empty:
                pass


def play_key_click(volume: float, profile_id: str, *, up: bool = False) -> None:
    if volume <= 0:
        return
    with _SYNTH_LOCK:
        if up:
            w = try_load_sample_wav(profile_id, "release")
            if w is not None:
                arr = (w * np.float32(volume)).astype(np.float32)
            else:
                arr = synthesize_key_release(profile_id, volume)
        else:
            w = try_load_sample_wav(profile_id, "press")
            if w is not None:
                arr = (w * np.float32(volume)).astype(np.float32)
            else:
                arr = synthesize_key_down(profile_id, volume)

    _enqueue(np.clip(arr.astype(np.float32), -1.0, 1.0))


def play_mouse_click(volume: float, profile_id: str) -> None:
    if volume <= 0:
        return
    with _SYNTH_LOCK:
        w = try_load_sample_wav(profile_id, "press")
        if w is not None:
            arr = (w * np.float32(volume * 0.98)).astype(np.float32)
        else:
            arr = synthesize_mouse(profile_id, volume)

    _enqueue(np.clip(arr.astype(np.float32), -1.0, 1.0))


def prime_output() -> None:
    _ensure_writer()
    try:
        _enqueue(np.zeros(_STREAM_BLOCKSIZE, dtype=np.float32))
    except Exception:
        pass
