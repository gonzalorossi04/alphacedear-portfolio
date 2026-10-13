$ErrorActionPreference = "Stop"

Write-Host "=========================================================="
Write-Host "  AlphaCEDEAR Pro Terminal - Pipeline de Actualizacion   "
Write-Host "=========================================================="

# 1. Dependencias Backend
Write-Host "1/4 Instalando dependencias de Backend..."
$pipPath = ".\backend\.venv\Scripts\pip.exe"
if (Test-Path $pipPath) {
    & $pipPath install cachetools psycopg2-binary
} else {
    python -m pip install cachetools psycopg2-binary
}

# 2. Dependencias Frontend
Write-Host "2/4 Instalando dependencias de Frontend..."
Set-Location -Path "frontend"
& npm.cmd install zustand @tanstack/react-query

# 3. Compilacion Frontend
Write-Host "3/4 Compilando Frontend..."
& npm.cmd run build
Set-Location -Path ".."

# 4. Git Commit y Push
Write-Host "4/4 Versionando y Sincronizando con GitHub..."
$gitCmd = "git"
$gitFull = "C:\Users\gonro\AppData\Local\Programs\Git\cmd\git.exe"
if (Test-Path $gitFull) {
    $gitCmd = $gitFull
}

& $gitCmd add .
& $gitCmd status --short
& $gitCmd commit -m "feat: React Query Live Quotes, Zustand Persistence, Async Backend and Cloud DB Ready"
& $gitCmd push origin main

Write-Host "=========================================================="
Write-Host "  ACTUALIZACION PRODUCTIVA COMPLETADA CON EXITO           "
Write-Host "=========================================================="
