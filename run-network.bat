@echo off
chcp 65001 >nul
title Alpnavardan - Network Server
cd /d "%~dp0"

echo ============================================
echo    Alpnavardan - Network Dev Server
echo    (دسترسی از دستگاه‌های دیگر شبکه)
echo ============================================
echo.

where node >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Node.js not found! Install it from https://nodejs.org
    pause
    exit /b 1
)

if not exist "node_modules" (
    echo [1/2] Installing dependencies ...
    call npm install
    if errorlevel 1 (
        echo [ERROR] npm install failed.
        pause
        exit /b 1
    )
) else (
    echo [1/2] Dependencies already installed.
)

if not exist "node_modules\.prisma\client" (
    echo [2/2] Generating Prisma client ...
    call npx prisma generate
) else (
    echo [2/2] Prisma client ready.
)

echo.
set PORT=3000
if not "%~1"=="" set PORT=%~1

echo Detecting private IP ...
echo    --- IPv4 addresses on this machine: ---
ipconfig | findstr /i "IPv4"
echo    --- (use the one matching your Wi-Fi/LAN, e.g. 192.168.x.x or 10.x.x.x) ---
echo.
set LAN_IP=
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /i "IPv4"') do (
    for /f "tokens=* delims= " %%b in ("%%a") do (
        set IP_CANDIDATE=%%b
        echo %%b | findstr /b "192.168. 10." >nul && set LAN_IP=%%b
    )
)

if not defined LAN_IP if defined IP_CANDIDATE set LAN_IP=%IP_CANDIDATE%
if not defined LAN_IP set LAN_IP=YOUR-IP

echo ============================================
echo    Local:   http://localhost:%PORT%
echo    Network: http://%LAN_IP%:%PORT%
echo.
echo    روی دستگاه دیگر (موبایل/لپ‌تاپ هم‌شبکه):
echo    http://%LAN_IP%:%PORT%
echo ============================================
echo.
echo NOTE: Both devices must be on the SAME Wi-Fi/LAN.
echo NOTE: If the other device cannot connect, allow port %PORT% in
echo       Windows Firewall once (as Administrator):
echo       netsh advfirewall firewall add rule name="Alpnavardan %PORT%" dir=in action=allow protocol=TCP localport=%PORT%
echo.
echo Starting server on 0.0.0.0:%PORT% ...
echo Press Ctrl+C to stop.
echo.

call npx next dev -p %PORT% -H 0.0.0.0

echo.
echo Server stopped.
pause
