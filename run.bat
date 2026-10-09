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
    echo [1/3] Installing dependencies ...
    call npm install
    if errorlevel 1 (
        echo [ERROR] npm install failed.
        pause
        exit /b 1
    )
) else (
    echo [1/3] Dependencies already installed.
)

if not exist "node_modules\.prisma\client" (
    echo [2/3] Generating Prisma client ...
    call npx prisma generate
) else (
    echo [2/3] Prisma client ready.
)

rem ── Security pre-flight: required environment secrets ──────────────────────
rem Next.js loads .env automatically. The app refuses to boot without
rem AUTH_SECRET (no default/fallback exists), so we fail early with a clear
rem message instead of a runtime crash.
set "ENVFILE=.env"
if not exist "%ENVFILE%" (
    echo [ERROR] .env file not found!
    echo         Copy .env.example to .env and fill in the real values:
    echo           DATABASE_URL=file:../db/custom.db
    echo           ADMIN_PASSWORD=^<initial admin password - used only on first creation^>
    echo           AUTH_SECRET=^<independent random secret, e.g. openssl rand -base64 48^>
    echo           ADMIN_EMAIL=^<admin account email^>
    echo         Never commit .env to the repository.
    pause
    exit /b 1
)
set "HAS_AUTH_SECRET="
for /f "usebackq tokens=1,* delims==" %%a in ("%ENVFILE%") do (
    if /i "%%a"=="AUTH_SECRET" if not "%%b"=="" set "HAS_AUTH_SECRET=1"
)
if not defined HAS_AUTH_SECRET (
    echo [ERROR] AUTH_SECRET is missing or empty in .env!
    echo         The session signer has no default secret by design.
    echo         Generate one, e.g.:  openssl rand -base64 48
    pause
    exit /b 1
)
echo [OK] Environment secrets found in .env ^(values are never printed^).
echo.

rem ── Database initialization (fresh clones: db/*.db is gitignored) ──────────
rem A fresh clone has no db\custom.db. Create the schema (prisma db push)
rem and seed initial content — same lifecycle as docker-entrypoint.sh.
if not exist "db" mkdir "db"
if not exist "db\custom.db" (
    echo [3/3] Fresh install: creating database schema ...
    call npx prisma db push --skip-generate
    if errorlevel 1 (
        echo [ERROR] prisma db push failed - cannot create the database schema.
        pause
        exit /b 1
    )
    echo       Seeding initial content ...
    call node --experimental-strip-types prisma\seed.ts
    if errorlevel 1 (
        echo [WARN] Seed failed - the site starts with an empty database.
        echo        Content can be added later from the admin panel.
    )
) else (
    echo [3/3] Database found - schema untouched.
)
echo.

echo.
echo Starting dev server on http://localhost:3000 ...
echo Press Ctrl+C to stop the server.
echo.

start "" cmd /c "timeout /t 6 /nobreak >nul && start http://localhost:3000"
call npm run dev:local

echo.
echo Server stopped.
pause
