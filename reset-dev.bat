@echo off
chcp 65001 >nul
title Alpnavardan — Restart Dev Server (Clean)
REM ─────────────────────────────────────────────────────────────
REM  ری‌استارت تمیز سرور توسعه:
REM  بستن پروسه‌های Node این پروژه + پاک‌کردن کش .next + اجرای مجدد
REM  وقتی «خطای ارتباط با سرور» یا خطای Jest worker دیدید، این را اجرا کنید.
REM ─────────────────────────────────────────────────────────────
echo.
echo [1/3] بستن پروسه‌های سرور توسعه...
powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'node.exe' -and $_.CommandLine -like '*Alpnavardan*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }" >nul 2>&1
timeout /t 2 /nobreak >nul

echo [2/3] پاک‌کردن کش .next...
if exist "%~dp0.next" rmdir /s /q "%~dp0.next"

echo [3/3] اجرای سرور توسعه (حافظهٔ ۶ گیگابایت)...
cd /d "%~dp0"
set NODE_OPTIONS=--max-old-space-size=6144
npm run dev
