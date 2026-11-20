@echo off
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"
title Alpnavardan - Stop Server

rem ===========================================================================
rem  win_stop.bat -- stop the server started by win_start.bat
rem
rem  Usage:  win_stop.bat            (no arguments needed)
rem          win_stop.bat --help     show help
rem
rem  Stops:
rem    - the process listening on port 3000 (Next.js server)
rem    - the process listening on port 81   (Caddy, if running)
rem    - the PIDs recorded in .next\run\*.pid
rem
rem  Safety: ONLY node.exe / bun.exe / caddy.exe processes are terminated,
rem  and only the ones on those ports or in our own PID files. Other apps on
rem  the machine are never touched.
rem  Messages are plain ASCII on purpose: cmd.exe codepage-safe.
rem  To use another port, change APP_PORT here AND in win_start.bat.
rem ===========================================================================

set "APP_PORT=3000"
set "CADDY_PORT=81"
set "RUN_DIR=%CD%\.next\run"
set "STOPPED=0"

:parse_args
if "%~1"=="" goto args_done
if /i "%~1"=="--help" goto usage
if /i "%~1"=="-h" goto usage
shift
goto parse_args
:args_done

echo.
echo ============================================================
echo   Alpnavardan - stop server
echo ============================================================
echo.

rem ---- 1) PIDs recorded by win_start.bat ----------------------------------------
if exist "%RUN_DIR%\caddy.pid"  call :kill_from_pidfile "%RUN_DIR%\caddy.pid"
if exist "%RUN_DIR%\server.pid" call :kill_from_pidfile "%RUN_DIR%\server.pid"

rem ---- 2) fallback sweep: anything still listening on our ports -------------
call :kill_port "%APP_PORT%"
call :kill_port "%CADDY_PORT%"

del /q "%RUN_DIR%\server.pid" "%RUN_DIR%\caddy.pid" >nul 2>&1

echo.
if "%STOPPED%"=="0" (
    echo [info] Nothing to stop - the server is not running.
) else (
    echo [ok] All related processes stopped.
)
echo.
exit /b 0

rem ---------------------------------------------------------------------------
:kill_from_pidfile
set "PID_TMP="
for /f "usebackq delims=" %%p in ("%~1") do (
    if not defined PID_TMP set "PID_TMP=%%p"
)
if defined PID_TMP call :kill_pid !PID_TMP!
goto :eof

:kill_port
for /f "tokens=5" %%p in ('netstat -ano ^| findstr /R /C:":%~1 .*LISTENING"') do (
    call :kill_pid %%p
)
goto :eof

:kill_pid
set "TPID=%~1"
if "%TPID%"=="" goto :eof
if "%TPID%"=="0" goto :eof
rem Safety gate: never kill an unrelated program that happens to own the port.
tasklist /FI "PID eq %TPID%" /NH 2>nul | findstr /i /C:"node.exe" /C:"bun.exe" /C:"caddy.exe" >nul
if errorlevel 1 (
    echo [skip] PID %TPID% is not Node/Bun/Caddy - left untouched.
    goto :eof
)
echo [stop] stopping PID %TPID% ...
taskkill /PID %TPID% /T >nul 2>&1
ping -n 3 127.0.0.1 >nul
taskkill /PID %TPID% /T /F >nul 2>&1
set "STOPPED=1"
goto :eof

:usage
echo.
echo win_stop.bat - stop the Alpnavardan server
echo.
echo   win_stop.bat           stop server on port 3000 and Caddy on port 81
echo   win_stop.bat --help    this help
echo.
echo Only node.exe / bun.exe / caddy.exe processes on those ports, or listed
echo in .next\run\*.pid, are stopped. Other programs are left alone.
echo.
exit /b 0
