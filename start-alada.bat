@echo off
setlocal
set "ROOT_DIR=%~dp0"
if "%ROOT_DIR:~-1%"=="\" set "ROOT_DIR=%ROOT_DIR:~0,-1%"
cd /d "%ROOT_DIR%"
set "PATH=C:\Program Files\nodejs;%PATH%"
title ALADA Ekosistemasy - Launcher

echo.
echo ========================================================================
echo   ALADA - Tiz Komek we Saglyk Sanly Ekosistemasy
echo   Proyekti ise goyberiji (Windows Launcher)
echo ========================================================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [YALNYSLYK] Node.js tapylmady! Ilki Node.js 20+ gurnan.
  pause
  exit /b 1
)

echo [0/3] Kone 4000 we 5173 portlary arassalanyar...
for %%P in (4000 5173) do (
  for /f "tokens=5" %%A in ('netstat -ano ^| findstr ":%%P " ^| findstr "LISTENING"') do (
    taskkill /PID %%A /T /F >nul 2>&1
  )
)
timeout /t 1 /nobreak >nul

echo [1/3] @alada/shared we Prisma Client tazelenyar...
call npm run build:shared
if errorlevel 1 (
  echo [YALNYSLYK] @alada/shared gurlusynda yalnyslyk cykdy.
  pause
  exit /b 1
)
set "PRISMA_QUERY_ENGINE_LIBRARY=%ROOT_DIR%\node_modules\@prisma\engines\query_engine-windows.dll.node"
set "PRISMA_ENGINES_CHECKSUM_IGNORE_MISSING=1"
pushd "%ROOT_DIR%\backend"
call npx prisma generate >nul 2>&1
popd

echo.
echo [2/3] ALADA Backend API + Socket.IO acylyar (Port 4000, LAN 0.0.0.0)...
start "ALADA Backend API (4000)" /D "%ROOT_DIR%" cmd /k npm run dev:backend

timeout /t 3 /nobreak >nul

echo [3/3] ALADA Web Platformasy acylyar (Port 5173, LAN 0.0.0.0)...
start "ALADA Web Platform (5173)" /D "%ROOT_DIR%" cmd /k npm run dev:web

timeout /t 4 /nobreak >nul

set "LAN_IP="
node -e "const os=require('os'),n=os.networkInterfaces(),all=[];for(const[k,v]of Object.entries(n))if(!/vEthernet|WSL|VMware|VirtualBox|VPN|XVpnTun/i.test(k))for(const x of v||[])if(x.family==='IPv4'&&!x.internal&&!x.address.startsWith('169.254.'))all.push(x.address);const p=all.find(a=>a.startsWith('192.168.'))||all[0]||'';process.stdout.write(p);" > "%TEMP%\alada_lan_ip.txt" 2>nul
if exist "%TEMP%\alada_lan_ip.txt" set /p LAN_IP=<"%TEMP%\alada_lan_ip.txt"
del /f /q "%TEMP%\alada_lan_ip.txt" >nul 2>&1

echo.
echo ========================================================================
echo   ALADA USTUNLIKLI ISE GOYBERILDI!
echo ========================================================================
echo   Lokal (Kompyuter)
echo     Web Platforma  : http://localhost:5173
echo     Rayat Portaly  : http://localhost:5173/portal
echo     Dermanhana     : http://localhost:5173/dermanhana
echo     Treningler     : http://localhost:5173/treningler
echo     CRM Giris      : http://localhost:5173/crm/login
echo     Admin Panel    : http://localhost:5173/alada-core-admin
echo     Backend API    : http://localhost:4000/api/health
echo.
if defined LAN_IP (
echo   Wi-Fi / LAN (Beyleki telefon, noutbuk we sagat ucin)
echo     Web Platforma  : http://%LAN_IP%:5173
echo     Backend API    : http://%LAN_IP%:4000/api/health
echo     Mobil / Watch  : http://%LAN_IP%:4000
echo.
) else (
echo   [Bellik] Wi-Fi IPv4 awtomatiki tapylmady. "ipconfig" bilen barlan.
echo.
)
echo   Demo acar soz    : Alada2026!
echo   Admin PIN        : 202601  (admin@alada.tm)
echo   Dispetcer        : dispetcer1@alada.tm
echo   Lukman           : kardiolog@alada.tm
echo   Aptekacy         : apteka@alada.tm
echo   Rayat / Hossar   : merdan@alada.tm
echo.
echo   Duruzmak ucin stop-alada.bat ulanyn.
echo ========================================================================
echo.

start "" http://localhost:5173

pause
endlocal
