@echo off
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"
title Alpnavardan - Install / Prisma regenerate

rem ===========================================================================
rem  win_install.bat -- install prerequisites, dependencies, regenerate Prisma
rem
rem  Usage:
rem    win_install.bat                install missing tools + deps + prisma generate
rem    win_install.bat --db-push      ALSO apply schema to db\custom.db (see warning)
rem    win_install.bat --no-winget    skip system tools; only deps + Prisma
rem    win_install.bat --help         show help
rem
rem  Tools (via winget): Node.js LTS, Bun, Caddy. Existing installs are skipped.
rem  Messages are plain ASCII on purpose: cmd.exe codepage-safe.
rem ===========================================================================

set "DB_PUSH=0"
set "NO_WINGET=0"

:parse_args
if "%~1"=="" goto args_done
if /i "%~1"=="--help" goto usage
if /i "%~1"=="-h" goto usage
if /i "%~1"=="--db-push" set "DB_PUSH=1"
if /i "%~1"=="--no-winget" set "NO_WINGET=1"
shift
goto parse_args
:args_done

echo.
echo ============================================================
echo   Alpnavardan - install / Prisma regenerate
echo   Root: %CD%
echo ============================================================
echo.

rem ---- 0) .env + data folder (Prisma needs DATABASE_URL) -------------------
if not exist ".env" (
    echo [setup] .env missing - creating default one
    >".env" echo DATABASE_URL=file:../db/custom.db
    >>".env" echo DATA_DIR=./db
)
if not exist "db" mkdir "db" >nul 2>&1

rem ---- 1) system prerequisites ----------------------------------------------
if "%NO_WINGET%"=="1" (
    echo [skip] system tools skipped by --no-winget
    goto deps
)
where winget >nul 2>&1
if errorlevel 1 (
    echo [warn] winget not found - cannot auto-install system tools.
    echo        Install Node.js LTS manually, then re-run win_install.bat.
    goto deps
)
echo [1/4] Checking system tools - already-installed ones are skipped...
call :ensure_tool "OpenJS.NodeJS.LTS"  "node.exe"  "Node.js LTS"
call :ensure_tool "Oven-sh.Bun"        "bun.exe"   "Bun"
call :ensure_tool "CaddyServer.Caddy"  "caddy.exe" "Caddy - optional reverse proxy"
call :refresh_path

:deps
where node >nul 2>&1
if errorlevel 1 (
    echo.
    echo [ERROR] Node.js is required but is not on PATH.
    echo         Open a NEW terminal and run win_install.bat again.
    goto fail
)
for /f "delims=" %%v in ('node -v') do echo       Node %%v
for /f "delims=" %%v in ('npm -v')  do echo       npm  %%v

rem ---- 2) project dependencies ----------------------------------------------
echo.
echo [2/4] Installing project dependencies...
where bun >nul 2>&1
if not errorlevel 1 (
    echo       bun found - running: bun install
    call bun install
) else (
    echo       bun not found - running: npm install --no-package-lock
    call npm install --no-package-lock
)
if errorlevel 1 goto fail

rem ---- 3) regenerate Prisma client ------------------------------------------
echo.
echo [3/4] Regenerating Prisma client...
call npx prisma validate
if errorlevel 1 goto fail
call npx prisma generate
if errorlevel 1 goto fail

rem ---- 4) optional schema sync ----------------------------------------------
if "%DB_PUSH%"=="1" (
    echo.
    echo [4/4] Applying schema to SQLite: prisma db push
    echo       WARNING: this CHANGES db\custom.db. Back it up first!
    call npx prisma db push
    if errorlevel 1 goto fail
) else (
    echo.
    echo [4/4] Skipped db push. If the schema changed, run: win_install.bat --db-push
)

echo.
echo ============================================================
echo   Done. Next step:  win_start.bat
echo   Other options  :  win_start.bat dev  /  win_start.bat rebuild
echo   Stop server    :  win_stop.bat
echo ============================================================
echo.
exit /b 0

rem ---------------------------------------------------------------------------
:ensure_tool
where %~2 >nul 2>&1
if not errorlevel 1 (
    echo       [ok]   %~3 already installed
    goto :eof
)
echo       [..]   installing %~3 via winget %~1 ...
winget install --id %~1 -e --accept-source-agreements --accept-package-agreements --silent --disable-interactivity
if errorlevel 1 (
    echo       [warn] could not auto-install %~3 - continuing anyway.
    echo              Install it manually if you need it: winget install %~1
) else (
    echo       [ok]   %~3 installed
)
goto :eof

:refresh_path
rem winget installs do not update PATH of the already-running cmd session.
rem Add the usual install locations so freshly installed tools become visible.
set "PATH=%PATH%;%ProgramFiles%\nodejs;%USERPROFILE%\.bun\bin;%LOCALAPPDATA%\Microsoft\WindowsApps"
goto :eof

:usage
echo.
echo win_install.bat - prerequisites + dependencies + Prisma regenerate
echo.
echo   win_install.bat                install missing tools, deps, prisma generate
echo   win_install.bat --db-push      also apply schema to db\custom.db - backup first!
echo   win_install.bat --no-winget    skip system tools; only deps + Prisma
echo   win_install.bat --help         this help
echo.
echo System tools checked: Node.js LTS required, Bun, Caddy.
echo Note: after a fresh tool install, a NEW terminal may be needed for PATH.
echo.
exit /b 0

:fail
echo.
echo [FAILED] Install did not complete. Read the messages above.
echo.
exit /b 1
