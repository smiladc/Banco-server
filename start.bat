@echo off
REM Avvia il server Banco dal portatile (Windows)
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  Node.js non installato. Scaricalo da https://nodejs.org (LTS) e riprova.
  echo.
  pause
  exit /b 1
)
echo. Installazione dipendenze (la prima volta)...
call npm install --silent
echo.
node server.js
pause
