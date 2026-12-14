@echo off
setlocal
cd /d "%~dp0"

if not exist "agent\node_modules" (
  echo Instalando dependencias del agente...
  pushd agent
  call npm install
  if errorlevel 1 goto :fail
  popd
)

if not exist "web\node_modules" (
  echo Instalando dependencias del panel...
  pushd web
  call npm install
  if errorlevel 1 goto :fail
  popd
)

if not exist "web\dist\index.html" (
  echo Compilando panel web...
  pushd web
  call npm run build
  if errorlevel 1 goto :fail
  popd
)

if not exist "agent\dist\index.js" (
  echo Compilando agente...
  pushd agent
  call npm run build
  if errorlevel 1 goto :fail
  popd
)

echo.
echo Iniciando Monitoreis...
echo Panel local: https://127.0.0.1:7443
echo.
cd agent
node dist\index.js
goto :eof

:fail
echo.
echo No se pudo iniciar Monitoreis. Revisa los errores anteriores.
pause
exit /b 1
