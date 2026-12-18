@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0local.ps1"
if errorlevel 1 (pause) else (start "" http://127.0.0.1:8787/)
