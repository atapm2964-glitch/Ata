@echo off
cd /d "%~dp0"
node scripts\local82.mjs start %*
if errorlevel 1 pause
