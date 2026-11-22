#!/bin/bash
# سرور Production (standalone) را به‌عنوان دیمنِ کاملاً جداشده اجرا می‌کند.
# Double-fork + setsid: پروسه به PID 1 سپرده می‌شود و از پایان سشنِ
# tool-call زنده می‌ماند — قرینهٔ restart-dev.sh ولی برای خروجی build.
#
# Usage:
#   restart-prod.sh           # فقط اگر سرور سالم نباشد ری‌استارت کن
#   restart-prod.sh --force   # همیشه ری‌استارت (درخواست صریح کاربر)
#
# اگر .next/standalone/server.js وجود نداشت، اول build تولیدی گرفته می‌شود.
# همچنین (دوباره) .zscripts/watchdog.sh را راه می‌اندازد — حلقهٔ ۶۰ ثانیه‌ایِ
# سلامت که سرور را زنده نگه می‌دارد (watchdog.sh خودش این اسکریپت را صدا می‌زند).

set -u

PROJECT_DIR="/home/z/my-project"
STANDALONE="$PROJECT_DIR/.next/standalone/server.js"
LOG_FILE="$PROJECT_DIR/.zscripts/prod-server.log"
PID_FILE="$PROJECT_DIR/.zscripts/prod.pid"
LOCK_FILE="$PROJECT_DIR/.zscripts/restart.lock"
FORCE="${1:-}"

cd "$PROJECT_DIR" || exit 1

# serialize concurrent restart attempts (watchdog + cron + manual)
exec 9>"$LOCK_FILE"
flock -w 120 9 || { echo "another restart is in progress — aborting"; exit 1; }

# NOTE: fd 9 (flock) MUST NOT be inherited by background children —
# an inherited lock fd keeps the lock held forever. 9>&- closes it.
ensure_watchdog() {
    bash "$PROJECT_DIR/.zscripts/watchdog.sh" 9>&- </dev/null >/dev/null 2>&1 &
    disown 2>/dev/null || true
}

# Unless --force, skip restart when the server already answers
if [ "$FORCE" != "--force" ]; then
    CODE=$(curl -s -o /dev/null -w "%{http_code}" -m 15 http://127.0.0.1:3000/ 2>/dev/null || true)
    if [ "$CODE" = "200" ]; then
        echo "server already healthy — no restart needed"
        ensure_watchdog
        exit 0
    fi
fi

# اگر خروجی production نیست، اول build بگیر (چند دقیقه طول می‌کشد)
if [ ! -f "$STANDALONE" ]; then
    echo "standalone build missing — running production build..."
    NODE_ENV=production bun run build >>"$LOG_FILE" 2>&1 || {
        echo "ERROR: production build failed — check $LOG_FILE"
        exit 1
    }
fi

# سیم‌لینک uploads: در زمان اجرا cwd سرور = standalone است؛ آپلودها باید به
# پوشهٔ واقعی پروژه بروند تا با rebuild پاک نشوند (idempotent).
SNAP_UPLOADS="$PROJECT_DIR/.next/standalone/public/uploads"
REAL_UPLOADS="$PROJECT_DIR/public/uploads"
if [ -d "$REAL_UPLOADS" ]; then
    if [ -d "$SNAP_UPLOADS" ] && [ ! -L "$SNAP_UPLOADS" ]; then
        rm -rf "$SNAP_UPLOADS"
    fi
    [ -L "$SNAP_UPLOADS" ] || ln -s "$REAL_UPLOADS" "$SNAP_UPLOADS"
fi

# Stop anything currently on port 3000 / leftover next processes
if [ -f "$PROJECT_DIR/.zscripts/dev.pid" ]; then
    OLD_PID=$(cat "$PROJECT_DIR/.zscripts/dev.pid" 2>/dev/null || true)
    [ -n "${OLD_PID:-}" ] && kill "$OLD_PID" 2>/dev/null || true
fi
if [ -f "$PID_FILE" ]; then
    OLD_PID=$(cat "$PID_FILE" 2>/dev/null || true)
    [ -n "${OLD_PID:-}" ] && kill "$OLD_PID" 2>/dev/null || true
fi
pkill -u z -f "next dev" 2>/dev/null || true
pkill -u z -f "next-server" 2>/dev/null || true
pkill -u z -f "turbopack-node" 2>/dev/null || true
pkill -u z -f "standalone/server.js" 2>/dev/null || true
sleep 2
pkill -9 -u z -f "next dev" 2>/dev/null || true
pkill -9 -u z -f "next-server" 2>/dev/null || true
pkill -9 -u z -f "turbopack-node" 2>/dev/null || true
pkill -9 -u z -f "standalone/server.js" 2>/dev/null || true

# Wait for port 3000 to be released
for i in $(seq 1 10); do
    if ! (echo -n "" > /dev/tcp/127.0.0.1/3000) 2>/dev/null; then
        break
    fi
    sleep 1
done

: > "$LOG_FILE"

# Detached daemon: setsid + background; survives the tool-call session
setsid bash -c '
    cd /home/z/my-project/.next/standalone || exit 1
    export NEXT_TELEMETRY_DISABLED=1
    export NODE_ENV=production
    export PORT=3000
    export HOSTNAME=0.0.0.0
    echo $$ > /home/z/my-project/.zscripts/prod.pid
    exec node server.js
' 9>&- </dev/null >>"$LOG_FILE" 2>&1 &
disown 2>/dev/null || true

sleep 1
echo "prod server pid: $(cat "$PID_FILE" 2>/dev/null || echo unknown)"

# Wait for readiness (standalone boots fast — allow up to ~60s)
for i in $(seq 1 20); do
    CODE=$(curl -s -o /dev/null -w "%{http_code}" -m 10 http://127.0.0.1:3000/ 2>/dev/null || true)
    if [ "$CODE" = "200" ]; then
        echo "ready: HTTP 200 (attempt $i)"
        ensure_watchdog
        exit 0
    fi
    sleep 3
done

echo "WARNING: server did not return 200 within ~60s — check $LOG_FILE"
ensure_watchdog
exit 1
