"""
Clicky — desktop tray app: global keyboard/mouse sounds (no browser tab).

Uses PySide6 for UI + system tray, pynput for system-wide input, numpy/sounddevice for audio.

  cd tools/clicky-desktop-py
  python -m venv .venv
  .venv\\Scripts\\activate
  pip install -r requirements.txt
  python main.py

Build .exe:

  pyinstaller --onefile --noconsole --name ClickyHelper --clean ^
    --collect-all pynput --collect-all sounddevice --collect-all scipy main.py

Output: dist\\ClickyHelper.exe
"""

from __future__ import annotations

import sys
import time
from collections.abc import Callable
from typing import Any, TypedDict

# pynput must import before PySide6: Shiboken hooks break `six.moves` inside pynput otherwise.
try:
    from pynput import keyboard, mouse
except ImportError:
    keyboard = None  # type: ignore[assignment, misc]
    mouse = None  # type: ignore[assignment, misc]

from PySide6.QtCore import QObject, QSettings, Qt, Signal, Slot
from PySide6.QtGui import QAction
from PySide6.QtWidgets import (
    QApplication,
    QCheckBox,
    QComboBox,
    QDialog,
    QDialogButtonBox,
    QHBoxLayout,
    QLabel,
    QMenu,
    QMessageBox,
    QSlider,
    QStyle,
    QSystemTrayIcon,
    QVBoxLayout,
    QWidget,
)

from audio_click import play_key_click, play_mouse_click, prime_output
from switch_profiles import DEFAULT_PROFILE_ID, PROFILE_IDS, SWITCH_PROFILES


SHEET = """
QDialog, QWidget { background-color: #202124; color: #e8eaed; }
QLabel { color: #e8eaed; }
QLabel#sub { color: #9aa0a6; font-size: 12px; }
QSlider::groove:horizontal { height: 6px; background: #3c4043; border-radius: 3px; }
QSlider::handle:horizontal { width: 16px; margin: -6px 0; background: #1a73e8; border-radius: 8px; }
QCheckBox { color: #e8eaed; }
"""


class _AudioSnap(TypedDict):
    sounds_enabled: bool
    mouse_enabled: bool
    release_sounds: bool
    volume: float
    key_debounce_ms: int
    profile: str


def _key_identity(key: Any) -> int:
    """Stable id for debouncing."""
    if hasattr(key, "vk"):
        return int(key.vk)
    val = getattr(key, "value", None)
    if val is not None and hasattr(val, "vk") and val.vk is not None:
        return int(val.vk)
    return hash(str(key)) & 0x7FFFFFFF


class SoundBridge(QObject):
    """Signals from pynput callbacks. Audio slots use DirectConnection for lowest latency."""

    key_pressed = Signal(object)
    key_released = Signal(object)
    mouse_pressed = Signal(object)


class SettingsDialog(QDialog):
    def __init__(
        self,
        settings: QSettings,
        parent: QWidget | None = None,
        *,
        on_apply: Callable[[], None] | None = None,
    ) -> None:
        super().__init__(parent)
        self._settings = settings
        self._on_apply = on_apply
        self.setWindowTitle("Clicky — settings")
        self.setMinimumWidth(400)
        self.setStyleSheet(SHEET)

        lay = QVBoxLayout(self)
        lay.setSpacing(14)

        hint = QLabel(
            "Sounds match the Clicky website (layered synthesis—not mic recordings). "
            "For real WAV clips, add a samples/ folder (see samples/README.txt). "
            "Switch choices apply immediately."
        )
        hint.setObjectName("sub")
        hint.setWordWrap(True)

        self._enabled = QCheckBox("Keyboard sounds")
        self._enabled.setChecked(settings.value("sounds_enabled", True, type=bool))

        self._mouse = QCheckBox("Mouse click sounds")
        self._mouse.setChecked(settings.value("mouse_enabled", True, type=bool))

        self._release = QCheckBox("Release sounds (extra tick on key-up)")
        self._release.setChecked(settings.value("release_sounds", True, type=bool))

        switch_row = QHBoxLayout()
        switch_row.addWidget(QLabel("Switch profile"))
        self._profile = QComboBox()
        for pid in PROFILE_IDS:
            self._profile.addItem(SWITCH_PROFILES[pid]["name"], pid)
        raw_saved = settings.value("switch_profile", DEFAULT_PROFILE_ID)
        saved = str(raw_saved).strip() if raw_saved is not None else DEFAULT_PROFILE_ID
        if saved not in SWITCH_PROFILES:
            saved = DEFAULT_PROFILE_ID
        self._profile.blockSignals(True)
        idx = self._profile.findData(saved)
        _def = self._profile.findData(DEFAULT_PROFILE_ID)
        self._profile.setCurrentIndex(
            idx if idx >= 0 else (_def if _def >= 0 else 0)
        )
        self._profile.blockSignals(False)
        self._profile.currentIndexChanged.connect(self._apply_profile_now)

        switch_row.addWidget(self._profile, 1)

        vol_row = QHBoxLayout()
        vol_row.addWidget(QLabel("Volume"))
        self._volume = QSlider(Qt.Orientation.Horizontal)
        self._volume.setRange(0, 100)
        _vol = float(settings.value("volume", 1.0))
        self._volume.blockSignals(True)
        self._volume.setValue(max(0, min(100, int(round(_vol * 100)))))
        self._volume.blockSignals(False)
        self._volume_label = QLabel()
        self._sync_vol_label()
        self._volume.valueChanged.connect(self._sync_vol_label)
        self._volume.valueChanged.connect(self._apply_volume_live)
        vol_row.addWidget(self._volume, 1)

        deb_row = QHBoxLayout()
        deb_row.addWidget(QLabel("Repeat guard (ms)"))
        self._debounce = QSlider(Qt.Orientation.Horizontal)
        self._debounce.setRange(0, 120)
        self._debounce.setValue(int(settings.value("key_debounce_ms", 18)))
        self._deb_label = QLabel()
        self._sync_deb_label()
        self._debounce.valueChanged.connect(self._sync_deb_label)
        deb_row.addWidget(self._debounce, 1)

        buttons = QDialogButtonBox(
            QDialogButtonBox.StandardButton.Save | QDialogButtonBox.StandardButton.Cancel
        )
        buttons.accepted.connect(self._save)
        buttons.rejected.connect(self.reject)

        lay.addWidget(hint)
        lay.addWidget(self._enabled)
        lay.addWidget(self._mouse)
        lay.addWidget(self._release)
        lay.addLayout(switch_row)
        lay.addLayout(vol_row)
        lay.addWidget(self._volume_label)
        lay.addLayout(deb_row)
        lay.addWidget(self._deb_label)
        lay.addWidget(buttons)

    def _sync_vol_label(self) -> None:
        self._volume_label.setText(f"{self._volume.value()}%")

    def _sync_deb_label(self) -> None:
        v = self._debounce.value()
        self._deb_label.setText("Off (fastest)" if v == 0 else f"{v} ms — caps same-key spam")

    def _profile_id_from_combo(self) -> str:
        raw = self._profile.currentData(Qt.ItemDataRole.UserRole)
        if raw is None and self._profile.currentIndex() >= 0:
            raw = self._profile.itemData(self._profile.currentIndex(), Qt.ItemDataRole.UserRole)
        sid = str(raw).strip() if raw is not None else DEFAULT_PROFILE_ID
        return sid if sid in SWITCH_PROFILES else DEFAULT_PROFILE_ID

    def _apply_profile_now(self, _idx: int | None = None) -> None:
        self._settings.setValue("switch_profile", self._profile_id_from_combo())
        self._settings.sync()
        if self._on_apply:
            self._on_apply()

    def _apply_volume_live(self) -> None:
        self._settings.setValue("volume", self._volume.value() / 100.0)
        self._settings.sync()
        if self._on_apply:
            self._on_apply()

    def _save(self) -> None:
        s = self._settings
        s.setValue("sounds_enabled", self._enabled.isChecked())
        s.setValue("mouse_enabled", self._mouse.isChecked())
        s.setValue("release_sounds", self._release.isChecked())
        s.setValue("switch_profile", self._profile_id_from_combo())
        s.setValue("volume", self._volume.value() / 100.0)
        s.setValue("key_debounce_ms", self._debounce.value())
        s.sync()
        self.accept()


class ClickyApp(QObject):
    def __init__(self, app: QApplication) -> None:
        super().__init__()
        self._app = app
        self._settings = QSettings("Clicky", "DesktopHelper")
        self._bridge = SoundBridge()
        _dir = Qt.ConnectionType.DirectConnection
        self._bridge.key_pressed.connect(self._on_key_pressed, _dir)
        self._bridge.key_released.connect(self._on_key_released, _dir)
        self._bridge.mouse_pressed.connect(self._on_mouse_pressed, _dir)

        self._last_key_fire: dict[int, float] = {}
        self._kbd_listener: Any = None
        self._mouse_listener: Any = None
        self._audio_snap: _AudioSnap = self._read_audio_snap()

        self._tray = QSystemTrayIcon(self)
        self._tray.setToolTip("Clicky — running")
        icon = app.style().standardIcon(QStyle.StandardPixmap.SP_MediaVolume)
        self._tray.setIcon(icon)

        menu = QMenu()
        self._act_toggle = QAction("Sounds enabled", self)
        self._act_toggle.setCheckable(True)
        self._act_toggle.setChecked(self._settings.value("sounds_enabled", True, type=bool))
        self._act_toggle.triggered.connect(self._toggle_sounds)

        act_settings = QAction("Settings…", self)
        act_settings.triggered.connect(self._open_settings)

        act_quit = QAction("Quit", self)
        act_quit.triggered.connect(self._quit)

        menu.addAction(self._act_toggle)
        menu.addSeparator()
        menu.addAction(act_settings)
        menu.addSeparator()
        menu.addAction(act_quit)
        self._tray.setContextMenu(menu)
        self._tray.activated.connect(self._tray_activated)

        self._refresh_tooltip()

    def _read_audio_snap(self) -> _AudioSnap:
        raw = self._settings.value("switch_profile", DEFAULT_PROFILE_ID)
        try:
            pid = str(raw).strip() if raw is not None else DEFAULT_PROFILE_ID
        except Exception:
            pid = DEFAULT_PROFILE_ID
        if pid not in SWITCH_PROFILES:
            pid = DEFAULT_PROFILE_ID
        return {
            "sounds_enabled": self._settings.value("sounds_enabled", True, type=bool),
            "mouse_enabled": self._settings.value("mouse_enabled", True, type=bool),
            "release_sounds": self._settings.value("release_sounds", True, type=bool),
            "volume": float(self._settings.value("volume", 1.0)),
            "key_debounce_ms": int(self._settings.value("key_debounce_ms", 18)),
            "profile": pid,
        }

    def _refresh_audio_snap(self) -> None:
        self._audio_snap = self._read_audio_snap()

    def start(self) -> None:
        prime_output()
        self._tray.show()
        self._tray.showMessage(
            "Clicky",
            "Running in the background. Right-click the tray icon — pick switch profile & latency.",
            QSystemTrayIcon.MessageIcon.Information,
            4000,
        )
        self._start_hooks()

    def _refresh_tooltip(self) -> None:
        on = self._settings.value("sounds_enabled", True, type=bool)
        self._tray.setToolTip("Clicky — sounds on" if on else "Clicky — muted")

    @Slot()
    def _toggle_sounds(self) -> None:
        v = self._act_toggle.isChecked()
        self._settings.setValue("sounds_enabled", v)
        self._settings.sync()
        self._refresh_audio_snap()
        self._refresh_tooltip()

    @Slot()
    def _open_settings(self) -> None:
        dlg = SettingsDialog(self._settings, on_apply=self._refresh_audio_snap)
        if dlg.exec() == QDialog.DialogCode.Accepted:
            self._act_toggle.setChecked(self._settings.value("sounds_enabled", True, type=bool))
            self._refresh_audio_snap()
            self._refresh_tooltip()

    @Slot(QSystemTrayIcon.ActivationReason)
    def _tray_activated(self, reason: QSystemTrayIcon.ActivationReason) -> None:
        if reason == QSystemTrayIcon.ActivationReason.DoubleClick:
            self._open_settings()

    @Slot()
    def _quit(self) -> None:
        self._stop_hooks()
        QApplication.quit()

    def _stop_hooks(self) -> None:
        if self._kbd_listener:
            self._kbd_listener.stop()
            self._kbd_listener = None
        if self._mouse_listener:
            self._mouse_listener.stop()
            self._mouse_listener = None

    def _start_hooks(self) -> None:
        self._stop_hooks()
        if keyboard is None or mouse is None:
            QMessageBox.warning(
                None,
                "Clicky",
                "pynput is not installed. Run: pip install pynput",
            )
            return

        bridge = self._bridge

        def on_press(key: Any) -> None:
            bridge.key_pressed.emit(key)

        def on_release(key: Any) -> None:
            bridge.key_released.emit(key)

        def on_click(x: float, y: float, button: Any, pressed: bool) -> None:
            if pressed:
                bridge.mouse_pressed.emit(button)

        self._kbd_listener = keyboard.Listener(on_press=on_press, on_release=on_release)
        self._mouse_listener = mouse.Listener(on_click=on_click)
        self._kbd_listener.start()
        self._mouse_listener.start()

    @Slot(object)
    def _on_key_pressed(self, key: Any) -> None:
        s = self._audio_snap
        if not s["sounds_enabled"]:
            return
        kid = _key_identity(key)
        now = time.monotonic()
        deb_ms = s["key_debounce_ms"]
        if deb_ms > 0:
            window = deb_ms / 1000.0
            if now - self._last_key_fire.get(kid, 0) < window:
                return
        self._last_key_fire[kid] = now
        play_key_click(s["volume"], s["profile"], up=False)

    @Slot(object)
    def _on_key_released(self, key: Any) -> None:
        s = self._audio_snap
        if not s["sounds_enabled"] or not s["release_sounds"]:
            return
        play_key_click(s["volume"], s["profile"], up=True)

    @Slot(object)
    def _on_mouse_pressed(self, button: Any) -> None:
        s = self._audio_snap
        if not s["sounds_enabled"] or not s["mouse_enabled"]:
            return
        play_mouse_click(s["volume"], s["profile"])


def main() -> int:
    app = QApplication(sys.argv)
    app.setQuitOnLastWindowClosed(False)
    app.setApplicationName("Clicky")
    app.setApplicationDisplayName("Clicky")

    if not QSystemTrayIcon.isSystemTrayAvailable():
        QMessageBox.critical(
            None,
            "Clicky",
            "System tray not available. Use Settings → Taskbar to show notification icons.",
        )
        return 1

    ctrl = ClickyApp(app)
    ctrl.start()
    return app.exec()


if __name__ == "__main__":
    raise SystemExit(main())
