@echo off
setlocal
title ALADA Ekosistemasy - Duruzujy

echo.
echo ========================================================================
echo   ALADA serwerleri duruzulyar (Portlar: 4000, 5173, 5174, 5175)...
echo ========================================================================
echo.

for %%P in (4000 5173 5174 5175) do (
  for /f "tokens=5" %%A in ('netstat -ano ^| findstr ":%%P " ^| findstr "LISTENING"') do (
    echo [STOP] Port %%P (PID %%A) duruzulyar...
    taskkill /PID %%A /T /F >nul 2>&1
  )
)

echo.
echo Ahli ALADA serwerleri duruzuldy.
echo.
pause
endlocal
