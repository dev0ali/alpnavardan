@echo off
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"
title Alpnavardan - Start Server

rem ===========================================================================
rem  win_start.bat -- stable startup for Alpnavardan on Windows
rem
rem  DEFAULT = PRODUCTION (`next start` on the compiled build).
rem  WHY: the Next.js 16 dev server writes browser console logs into the watched
rem  project tree (.next/dev/logs) and broadcasts HMR "restart" messages. Every
rem  page load writes a new log line -> HMR restart -> full page reload -> new
rem  log line ... an endless refresh loop. The production server has NO HMR
rem  websocket, NO Fast Refresh and NO dev overlay, so this cannot happen.
rem
rem  Usage:
rem    win_start.bat                production; auto-builds if the build is stale
rem    win_start.bat prod            same as default
rem    win_start.bat rebuild         force rebuild, then start production
rem    win_start.bat dev             DEV server (hot reload) -- opt-in only
rem    win_start.bat clean           wipe dev cache, then start dev
rem    win_start.bat --caddy         also start Caddy reverse proxy on port 81
rem    win_start.bat dev --caddy     flags can be combined
rem    win_start.bat --help          show help
rem
rem  Stop with win_stop.bat. Production logs + PID files: .next\run\
rem  Dev logs: %TEMP%\Alpnavardan\ (OUTSIDE the watched project tree).
rem  Messages are plain ASCII on purpose: cmd.exe codepage-safe.
rem  To use another port, change APP_PORT here AND in win_stop.bat.
rem ===========================================================================

set "APP_PORT=3000"
set "CADDY_PORT=81"
set "RUN_DIR=%CD%\.next\run"
set "DEV_LOG_DIR=%TEMP%\Alpnavardan"
rem Default = production. Use "win_start.bat dev" for the hot-reload dev server.
set "MODE=prod"
set "WITH_CADDY=0"

:parse_args
if "%~1"=="" goto args_done
if /i "%~1"=="--help" goto usage
if /i "%~1"=="-h" goto usage
if /i "%~1"=="dev" set "MODE=dev"
if /i "%~1"=="clean" set "MODE=clean"
if /i "%~1"=="prod" set "MODE=prod"
if /i "%~1"=="rebuild" set "MODE=rebuild"
if /i "%~1"=="--caddy" set "WITH_CADDY=1"
shift
goto parse_args
:args_done

echo.
echo ============================================================
echo   Alpnavardan - start server  [mode: %MODE%]
echo   Root: %CD%
echo ============================================================
echo.

where node >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js not found on PATH. Run win_install.bat first.
    goto fail
)

if not exist "%RUN_DIR%" mkdir "%RUN_DIR%" >nul 2>&1
if not exist "%RUN_DIR%" (
    echo [ERROR] Cannot create log folder: %RUN_DIR%
    goto fail
)

rem ---- rebuild mode stops the old server itself before building --------------
if /i "%MODE%"=="rebuild" (
    echo [rebuild] stopping any running server first...
    call win_stop.bat >nul 2>&1
    ping -n 3 127.0.0.1 >nul
    goto do_build
)

rem ---- never start a second server on the same port -------------------------
netstat -ano | findstr /R /C:":%APP_PORT% .*LISTENING" >nul
if not errorlevel 1 (
    echo [ERROR] Port %APP_PORT% is already in use. Run win_stop.bat first.
    goto fail
)

if /i "%MODE%"=="dev" goto do_dev
if /i "%MODE%"=="clean" goto do_clean
if /i "%MODE%"=="prod" goto do_prod
echo [ERROR] Unknown mode: %MODE%
goto usage

rem ---------------------------------------------------------------------------
rem  PRODUCTION (default) -- build only when missing or older than the source
rem ---------------------------------------------------------------------------
:do_prod
rem build-freshness exits 1 = stale sources, 2 = no build at all. Both mean
rem a rebuild is needed; 0 means the compiled app is current.
node scripts\build-freshness.mjs
if errorlevel 1 (
    echo [setup] no current production build - building it now...
    goto do_build
)
goto prod_ready

rem ---------------------------------------------------------------------------
rem  BUILD -- cross-platform; copies static + public into standalone
rem ---------------------------------------------------------------------------
:do_build
rem  Remove the previous build output with cmd's own rmdir. Otherwise next build
rem  has to delete thousands of generated files itself, which can stall behind a
rem  bulk-delete guard in some environments. These are generated caches only.
echo [build] clearing previous build output...
if exist ".next\standalone" rmdir /s /q ".next\standalone"
if exist ".next\server" rmdir /s /q ".next\server"
if exist ".next\static" rmdir /s /q ".next\static"
echo [build] building the production bundle (this can take a few minutes)...
call npm run build
if errorlevel 1 (
    echo.
    echo [ERROR] Build failed. Fix the errors printed above, then run
    echo         win_start.bat again. The old server was NOT started.
    echo.
    exit /b 1
)
echo [build] done.
goto prod_ready

rem ---------------------------------------------------------------------------
:prod_ready
rem next build wipes the whole .next folder, including the run/ log folder that
rem was created at startup. Recreate it AFTER the build, otherwise the log
rem redirection in the start command fails and the server never launches.
if not exist "%RUN_DIR%" mkdir "%RUN_DIR%" >nul 2>&1
if not exist "%RUN_DIR%" (
    echo [ERROR] Cannot create log folder: %RUN_DIR%
    goto fail
)
rem Use `next start` (not .next/standalone/server.js) for local startup.
rem The standalone server calls process.chdir(.next/standalone), so uploads and
rem the data dir would be written INSIDE the build folder and wiped by the next
rem rebuild. `next start` keeps cwd at the project root: public/uploads and db/
rem stay in their normal place. It is still a production server: no HMR socket,
rem no Fast Refresh, no dev overlay. Next prints a harmless stderr warning about
rem "output: standalone"; all pages, APIs and static files were verified 200 OK.
set "NODE_ENV=production"
set "PORT=%APP_PORT%"
if not defined HOSTNAME set "HOSTNAME=0.0.0.0"
echo [start] production server (next start) on port %APP_PORT% - no HMR
start "Alpnavardan Server" /MIN cmd /c "call npx next start -p %APP_PORT% >> .next\run\server.out.log 2>> .next\run\server.err.log"
goto wait_server

rem ---------------------------------------------------------------------------
:do_clean
echo [clean] removing the Next.js dev cache (safe - it will be rebuilt)...
if exist ".next\dev" rmdir /s /q ".next\dev"
if exist ".next\cache\turbopack" rmdir /s /q ".next\cache\turbopack"
echo         done.
goto do_dev

rem ---------------------------------------------------------------------------
rem  DEV (opt-in) -- hot reload. Logs go OUTSIDE the project so the dev server
rem  does not watch its own output and trigger an HMR restart loop.
rem ---------------------------------------------------------------------------
:do_dev
if not exist "node_modules\next\package.json" (
    echo [ERROR] Dependencies missing. Run win_install.bat first.
    goto fail
)
if not exist "%DEV_LOG_DIR%" mkdir "%DEV_LOG_DIR%" >nul 2>&1
set "DEV_OUT="%DEV_LOG_DIR%\dev.out.log""
set "DEV_ERR="%DEV_LOG_DIR%\dev.err.log""
set "PORT=%APP_PORT%"
echo [start] Next.js DEV server on port %APP_PORT% (hot reload enabled)
echo         logs: %DEV_LOG_DIR%
start "Alpnavardan Dev" /MIN cmd /c "call npx next dev -p %APP_PORT% >> %DEV_OUT% 2>> %DEV_ERR%"
goto wait_server

rem ---------------------------------------------------------------------------
:wait_server
echo.
echo [wait] waiting for port %APP_PORT% ...
set "SERVER_PID="
for /l %%i in (1,1,40) do (
    if not defined SERVER_PID (
        for /f "tokens=5" %%p in ('netstat -ano ^| findstr /R /C:":%APP_PORT% .*LISTENING"') do set "SERVER_PID=%%p"
        if not defined SERVER_PID ping -n 2 127.0.0.1 >nul
    )
)
if not defined SERVER_PID (
    echo [ERROR] Server did not start. Check the logs in .next\run\ or %DEV_LOG_DIR%
    goto fail
)
>"%RUN_DIR%\server.pid" echo !SERVER_PID!
echo [ok] server is up  -  PID !SERVER_PID!

rem ---- optional Caddy reverse proxy (port 81 -> 3000) ------------------------
if "%WITH_CADDY%"=="1" (
    where caddy >nul 2>&1
    if errorlevel 1 (
        echo [warn] Caddy is not installed - skipping. Run win_install.bat to add it.
    ) else (
        if not exist "Caddyfile" (
            echo [warn] Caddyfile not found - skipping Caddy.
        ) else (
            echo [start] Caddy reverse proxy on port %CADDY_PORT%
            start "Alpnavardan Caddy" /MIN cmd /c "caddy run --config Caddyfile --adapter caddyfile >> .next\run\caddy.out.log 2>> .next\run\caddy.err.log"
            set "CADDY_PID="
            for /l %%j in (1,1,15) do (
                if not defined CADDY_PID (
                    for /f "tokens=5" %%q in ('netstat -ano ^| findstr /R /C:":%CADDY_PORT% .*LISTENING"') do set "CADDY_PID=%%q"
                    if not defined CADDY_PID ping -n 2 127.0.0.1 >nul
                )
            )
            if defined CADDY_PID (
                >"%RUN_DIR%\caddy.pid" echo !CADDY_PID!
                echo [ok] caddy is up  -  PID !CADDY_PID!
            ) else (
                echo [warn] Caddy did not listen on port %CADDY_PORT%. See .next\run\caddy.err.log
            )
        )
    )
)

rem ---- health check ----------------------------------------------------------
echo.
where curl.exe >nul 2>&1
if not errorlevel 1 (
    curl.exe -fsS "http://127.0.0.1:%APP_PORT%/api/health" >nul 2>&1
    if errorlevel 1 (
        echo [warn] /api/health not OK yet - the app may still be warming up.
    ) else (
        echo [ok] /api/health OK
    )
)

echo.
echo ============================================================
echo   App        : http://localhost:%APP_PORT%
echo   Alt        : http://127.0.0.1:%APP_PORT%
echo   Mode       : %MODE%  (production = no HMR, no reload loop)
if "%WITH_CADDY%"=="1" echo   Via Caddy  : http://127.0.0.1:%CADDY_PORT%
echo   Logs       : .next\run\*.log   (dev: %DEV_LOG_DIR%)
echo   PID files  : .next\run\*.pid
echo   Stop       : win_stop.bat
echo   Dev mode   : win_start.bat dev    (only when you need hot reload)
echo ============================================================
echo.
exit /b 0

:usage
echo.
echo win_start.bat - start the Alpnavardan server
echo.
echo   win_start.bat              PRODUCTION (default) - stable, no HMR
echo   win_start.bat prod          same as default
echo   win_start.bat rebuild       force rebuild + restart production
echo   win_start.bat dev           DEV server - hot reload (opt-in only)
echo   win_start.bat clean         wipe dev cache, then start dev
echo   win_start.bat --caddy       also start Caddy on port 81
echo   win_start.bat dev --caddy   flags can be combined
echo   win_start.bat --help        this help
echo.
echo Production mode automatically rebuilds when src/public/config files are
echo newer than the last build, so the site always shows your latest code.
echo If the browser ever reloads repeatedly, make sure you are NOT in dev mode:
echo dev mode is the only mode with a hot-reload websocket.
echo.
echo First time / after schema changes: win_install.bat
echo To stop everything:                win_stop.bat
echo.
exit /b 0

:fail
echo.
echo [FAILED] Server was not started. Read the messages above.
echo.
exit /b 1
