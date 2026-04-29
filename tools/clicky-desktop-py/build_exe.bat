@echo off
cd /d "%~dp0"
if not exist .venv (
  python -m venv .venv
)
call .venv\Scripts\activate.bat
pip install -r requirements.txt -q
pyinstaller --onefile --noconsole --name ClickyHelper --clean --collect-all pynput --collect-all sounddevice --collect-all scipy main.py
echo.
echo Done: dist\ClickyHelper.exe
pause
