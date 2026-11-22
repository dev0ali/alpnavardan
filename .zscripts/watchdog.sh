#!/bin/bash
# Dev-server health watchdog: checks http://127.0.0.1:3000 every 60s.
# After 2 consecutive failed checks (>=2 min of downtime) it runs
# restart-prod.sh (serves the standalone production build when available,
# falls back to restart-dev.sh otherwise), which itself refuses to restart
# a healthy server.
# Single instance via pid file. Started automatically by restart-dev.sh
# and keep-alive.sh; survives across tool-call sessions (setsid parent).
# NOTE: dies together with the sandbox on platform recycle — the scheduled
# keep-alive cron job revives it within 15 minutes.

set -u

PROJ="/home/z/my-project"
PID_FILE="$PROJ/.zscripts/watchdog.pid"
LOG="$PROJ/.zscripts/watchdog.log"

# single-instance guard
if [ -f "$PID_FILE" ]; then
    OLD=$(cat "$PID_FILE" 2>/dev/null || true)
    if [ -n "${OLD:-}" ] && kill -0 "$OLD" 2>/dev/null; then
        exit 0
    fi
fi
echo $$ > "$PID_FILE"
echo "[$(date '+%F %T')] watchdog started (pid $$)" >> "$LOG"

FAILS=0
while true; do
    sleep 60
    CODE=$(curl -s -o /dev/null -w "%{http_code}" -m 30 http://127.0.0.1:3000/ 2>/dev/null || true)
    if [ "${CODE:-}" = "200" ]; then
        FAILS=0
        continue
    fi
    FAILS=$((FAILS + 1))
    echo "[$(date '+%F %T')] health check failed (code=${CODE:-none}, streak=$FAILS)" >> "$LOG"
    if [ "$FAILS" -ge 2 ]; then
        if [ -f "$PROJ/.next/standalone/server.js" ]; then
            echo "[$(date '+%F %T')] triggering production server restart" >> "$LOG"
            bash "$PROJ/.zscripts/restart-prod.sh" >> "$LOG" 2>&1
        else
            echo "[$(date '+%F %T')] triggering dev server restart" >> "$LOG"
            bash "$PROJ/.zscripts/restart-dev.sh" >> "$LOG" 2>&1
        fi
        FAILS=0
    fi
done
