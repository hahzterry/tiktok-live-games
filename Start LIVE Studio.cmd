@echo off
setlocal
cd /d "%~dp0local\studio" || goto error
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)" >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 22.13 or newer, then open this launcher again.
  goto error
)
if not exist "node_modules\tiktok-live-connector" goto install
if not exist "node_modules\ws" goto install
goto serve
:install
call npm ci --ignore-scripts --no-audit --no-fund
if errorlevel 1 goto error
:serve
if /i "%~1"=="--check" (
  node -e "import('./serve.mjs').then(() => console.log('Studio dependencies ready.'))"
  if errorlevel 1 exit /b 1
  exit /b 0
)
node serve.mjs --open
if not errorlevel 1 exit /b
:error
pause
