@echo off
setlocal
pushd "%~dp0" || exit /b 1
if not exist node_modules\vite\bin\vite.js (
  call npm ci
  if errorlevel 1 goto failed
)
node tools/play.mjs
if errorlevel 1 goto failed
popd
exit /b 0
:failed
echo The local game server could not start. See the message above.
pause
popd
exit /b 1
