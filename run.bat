@echo off
chcp 65001 >nul
title Alpnavardan - Dev Server
cd /d "%~dp0"

echo ============================================
echo    Alpnavardan - Next.js Dev Server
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
echo Starting dev server on http://localhost:3000 ...
echo Press Ctrl+C to stop the server.
echo.

start "" cmd /c "timeout /t 6 /nobreak >nul && start http://localhost:3000"
call npm run dev:local

echo.
echo Server stopped.
pause
