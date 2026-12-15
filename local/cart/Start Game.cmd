@echo off
cd /d "%~dp0"
if not exist "node_modules\tiktok-live-connector" (
  call npm ci --ignore-scripts --no-audit --no-fund
  if errorlevel 1 exit /b 1
)
node serve.mjs
if errorlevel 1 pause
