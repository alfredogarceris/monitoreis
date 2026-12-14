@echo off
setlocal
title Monitoreis
cd /d "%~dp0"

netstat -ano | findstr ":7443" | findstr "LISTENING" >nul
if not errorlevel 1 (
  echo Monitoreis ya esta en ejecucion. Abriendo el panel...
  start "" "https://127.0.0.1:7443/"
  exit /b 0
)

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js no esta instalado o no esta en PATH.
  echo Instala Node.js LTS desde https://nodejs.org y vuelve a intentar.
  pause
  exit /b 1
)

start "" /b powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 4; Start-Process 'https://127.0.0.1:7443/'"
call "%~dp0start-monitoreis.cmd"
