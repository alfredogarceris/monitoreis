$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$startScript = Join-Path $root 'start-monitoreis.cmd'
$startup = [Environment]::GetFolderPath('Startup')
$launcher = Join-Path $startup 'Monitoreis.vbs'
$logDir = Join-Path $root 'agent\data'
$logFile = Join-Path $logDir 'agent.log'

if (-not (Test-Path $startScript)) {
    throw "No se encontró $startScript"
}

New-Item -ItemType Directory -Force -Path $logDir | Out-Null

$vbs = @"
Set shell = CreateObject("WScript.Shell")
shell.CurrentDirectory = "$root"
shell.Run "cmd /c ""$startScript"" >> ""$logFile"" 2>&1", 0, False
"@

Set-Content -Path $launcher -Value $vbs -Encoding ASCII
Write-Output "Acceso directo de inicio creado: $launcher"
Write-Output "El agente se iniciará al iniciar sesión y escribirá en $logFile"
