@echo off
setlocal
cd /d "%~dp0"
set "TOOLS=%~dp0..\.tools"
set "PATH=%TOOLS%\node;%TOOLS%\node_modules\.bin;%PATH%"
set "ASTRO_TELEMETRY_DISABLED=1"
if exist "%TOOLS%\integration\src\config\editor.json" pushd "%TOOLS%\integration"
curl.exe -fsS --noproxy "*" --max-time 6 http://127.0.0.1:4587/ -o NUL 2>NUL
if errorlevel 1 (
  call pnpm.cmd dev:bg --host 127.0.0.1 --port 4587
  if errorlevel 1 goto failed
)
cd /d "%~dp0"
curl.exe -fsS --noproxy "*" --max-time 5 http://127.0.0.1:4590/state -o NUL 2>NUL
if not errorlevel 1 (
  start "" "http://127.0.0.1:4590/"
  exit /b 0
)
echo Keep this window open. Visit http://127.0.0.1:4590/
call pnpm.cmd admin
if not errorlevel 1 exit /b 0
:failed
echo Unable to start the local editor. Check ports 4587 and 4590 and the project dependencies.
pause
