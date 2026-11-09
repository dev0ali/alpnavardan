#!/usr/bin/env pwsh
# ─────────────────────────────────────────────────────────────
# dev-rebuild.ps1 — ری‌بیلد + ری‌استارت سرور محلی (ویندوز)
#
# چرا این اسکریپت لازم است:
#  • اسکریپت `npm run build` پروژه از `cp -r` یونیکس استفاده می‌کند که روی
#    ویندوز در cmd اجرا نمی‌شود ⇒ static/public کپی نمی‌شوند و سایت بدون CSS بالا می‌آید.
#  • سرور محلی از روی build تولیدی اجرا می‌شود (`node .next/standalone/server.js`)
#    و فایل دیتابیس را قفل می‌کند ⇒ برای build باید اول متوقف شود.
#
# استفاده:  pwsh -File scripts/dev-rebuild.ps1
# ─────────────────────────────────────────────────────────────
$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$port = if ($env:PORT) { $env:PORT } else { "3000" }

# ── ۱) توقف سرور قبلی ────────────────────────────────────────
$listeners = netstat -ano | Select-String ":$port\s.*LISTENING"
foreach ($l in $listeners) {
    $pid_ = ($l.ToString() -split "\s+")[-1]
    if ($pid_ -and $pid_ -ne "0") {
        Write-Host "› stopping pid $pid_"
        Stop-Process -Id $pid_ -Force -ErrorAction SilentlyContinue
    }
}
Start-Sleep -Seconds 2

# ── ۲) بیلد ──────────────────────────────────────────────────
Write-Host "› building…"
npx next build
if ($LASTEXITCODE -ne 0) { throw "next build failed" }

# ── ۳) کپی static/public (معادل cp -r در اسکریپت build) ───────
Write-Host "› copying static + public into .next/standalone"
node -e @"
const { cpSync, mkdirSync } = require('fs');
const s = '.next/standalone';
mkdirSync(s + '/.next', { recursive: true });
cpSync('.next/static', s + '/.next/static', { recursive: true });
cpSync('public', s + '/public', { recursive: true });
console.log('  done');
"@
node scripts/prune-standalone.mjs

# ── ۴) اجرای سرور ────────────────────────────────────────────
Write-Host "› starting server on :$port"
$env:PORT = $port
$env:HOSTNAME = "127.0.0.1"
Start-Process -FilePath "node" -ArgumentList ".next/standalone/server.js" `
    -WorkingDirectory $root -WindowStyle Hidden `
    -RedirectStandardOutput ".next/standalone/server.out.log" `
    -RedirectStandardError ".next/standalone/server.err.log"

Start-Sleep -Seconds 6
try {
    $code = (Invoke-WebRequest -Uri "http://127.0.0.1:$port/api/articles" -UseBasicParsing -TimeoutSec 15).StatusCode
    Write-Host "› health: $code"
} catch {
    Write-Host "› health check failed: $($_.Exception.Message)"
}
