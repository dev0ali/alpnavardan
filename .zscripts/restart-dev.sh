#!/bin/bash
# Restart the Next.js dev server as a fully detached daemon.
# Double-fork + setsid: the server is reparented to PID 1 immediately,
# so it survives the end of the agent tool-call session that spawned it.
# Mirrors the platform boot flow (.zscripts/dev.sh): next dev, port 3000.
#
# Usage:
#   restart-dev.sh           # restart ONLY if the server is unhealthy
#                            # (safe for watchdog / keep-alive cron calls)
#   restart-dev.sh --force   # always restart (explicit user request)
#
# Also (re)starts .zscripts/watchdog.sh — a 60s health loop that revives
# the server if it hangs again. Concurrency-safe via flock.

set -u

PROJECT_DIR="/home/z/my-project"
LOG_FILE="$PROJECT_DIR/.zscripts/dev-server.log"
PID_FILE="$PROJECT_DIR/.zscripts/dev.pid"
LOCK_FILE="$PROJECT_DIR/.zscripts/restart.lock"
FORCE="${1:-}"

cd "$PROJECT_DIR" || exit 1

# serialize concurrent restart attempts (watchdog + cron + manual)
exec 9>"$LOCK_FILE"
flock -w 120 9 || { echo "another restart is in progress — aborting"; exit 1; }

# NOTE: fd 9 (flock) MUST NOT be inherited by background children —
# an inherited lock fd keeps the lock held forever and blocks every
# future restart ("another restart is in progress" loop). 9>&- closes it.
ensure_watchdog() {
    bash "$PROJECT_DIR/.zscripts/watchdog.sh" 9>&- </dev/null >/dev/null 2>&1 &
    disown 2>/dev/null || true
}

# Unless --force, skip restart when the server already answers
if [ "$FORCE" != "--force" ]; then
    CODE=$(curl -s -o /dev/null -w "%{http_code}" -m 15 http://127.0.0.1:3000/ 2>/dev/null || true)
    if [ "$CODE" = "200" ]; then
        echo "dev server already healthy — no restart needed"
        ensure_watchdog
        exit 0
    fi
fi

# Stop anything currently on port 3000 / leftover next processes
if [ -f "$PID_FILE" ]; then
    OLD_PID=$(cat "$PID_FILE" 2>/dev/null || true)
    [ -n "${OLD_PID:-}" ] && kill "$OLD_PID" 2>/dev/null || true
fi
pkill -u z -f "next dev" 2>/dev/null || true
pkill -u z -f "next-server" 2>/dev/null || true
pkill -u z -f "turbopack-node" 2>/dev/null || true
sleep 2
pkill -9 -u z -f "next dev" 2>/dev/null || true
pkill -9 -u z -f "next-server" 2>/dev/null || true
pkill -9 -u z -f "turbopack-node" 2>/dev/null || true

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
    cd /home/z/my-project || exit 1
    export NEXT_TELEMETRY_DISABLED=1
    echo $$ > /home/z/my-project/.zscripts/dev.pid
    exec node /home/z/my-project/node_modules/.bin/next dev -p 3000 -H 0.0.0.0
' 9>&- </dev/null >>"$LOG_FILE" 2>&1 &
disown 2>/dev/null || true

sleep 1
echo "dev server pid: $(cat "$PID_FILE" 2>/dev/null || echo unknown)"

# Wait for readiness (first request triggers a compile — allow up to ~90s)
for i in $(seq 1 20); do
    CODE=$(curl -s -o /dev/null -w "%{http_code}" -m 30 http://127.0.0.1:3000/ 2>/dev/null || true)
    if [ "$CODE" = "200" ]; then
        echo "ready: HTTP 200 (attempt $i)"
        ensure_watchdog
        exit 0
    fi
    sleep 3
done

echo "WARNING: server did not return 200 within ~90s — check $LOG_FILE"
ensure_watchdog
exit 1
