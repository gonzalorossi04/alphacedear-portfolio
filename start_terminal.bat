@echo off
title AlphaCEDEAR Pro Terminal - Launcher
color 0A

echo ========================================================================
echo   AlphaCEDEAR Pro Terminal -- Lanzador de Plataforma Cuantitativa
echo ========================================================================
echo.

cd /d "%~dp0"

echo [1/2] Iniciando Backend FastAPI en http://127.0.0.1:8000 ...
start "AlphaCEDEAR Backend (FastAPI)" cmd /k "cd /d \"%~dp0backend\" && .venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000"

echo [2/2] Iniciando Frontend Vite en http://localhost:5173 ...
start "AlphaCEDEAR Frontend (Vite/React)" cmd /k "cd /d \"%~dp0frontend\" && set NODE_TLS_REJECT_UNAUTHORIZED=0 && npm.cmd run dev"

timeout /t 3 /nobreak >nul
echo.
echo Abriendo AlphaCEDEAR Pro Terminal en el navegador web...
start http://localhost:5173

echo.
echo AlphaCEDEAR Pro Terminal iniciada con exito. Puedes minimizar esta ventana.
pause
