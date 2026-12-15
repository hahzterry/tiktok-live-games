@echo off
cd /d "%~dp0"
if not exist "node_modules\tiktok-live-connector" (
  call npm ci --ignore-scripts --no-audit --no-fund
  if errorlevel 1 goto error
)
node serve.mjs --open
if not errorlevel 1 exit /b
:error
pause
