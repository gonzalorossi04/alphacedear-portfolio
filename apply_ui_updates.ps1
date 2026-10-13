# apply_ui_updates.ps1
$ErrorActionPreference = "Stop"

# Ensure Git is in PATH
$env:Path = "C:\Users\gonro\AppData\Local\Programs\Git\cmd;" + $env:Path

Write-Host ">>> 1. Verificando build de Frontend (Vite)..." -ForegroundColor Cyan
Set-Location -Path "frontend"
& npm.cmd run build
if ($LASTEXITCODE -ne 0) {
    Write-Error "Fallo la compilacion del Frontend con npm run build."
    exit $LASTEXITCODE
}
Set-Location -Path ".."

Write-Host ">>> 2. Registrando cambios en Git..." -ForegroundColor Cyan
& git add .
& git commit -m "style: UI Cocos, Gráficos de barras y líneas perfeccionados, Dólar Oficial BNA"
if ($LASTEXITCODE -ne 0) {
    Write-Host "No hay cambios pendientes para commitear o commit ya realizado." -ForegroundColor Yellow
} else {
    Write-Host ">>> 3. Subiendo a GitHub origin main..." -ForegroundColor Cyan
    & git push origin main
}

Write-Host ">>> Actualizacion UI Cocos completada con exito." -ForegroundColor Green
