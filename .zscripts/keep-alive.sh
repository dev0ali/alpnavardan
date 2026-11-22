#!/bin/bash
# One-shot maintenance task (designed for the scheduled cron job):
#   1. ensure the health watchdog is running
#   2. health-check the dev server; restart it only if unhealthy
#      (and not restarted very recently — no restart thrashing)
# Prints a one-line status for the agent to report.

set -u

PROJ="/home/z/my-project"

# 1) ensure watchdog (idempotent — it exits immediately if already running)
bash "$PROJ/.zscripts/watchdog.sh" </dev/null >/dev/null 2>&1 &
disown 2>/dev/null || true

# 2) health check
CODE=$(curl -s -o /dev/null -w "%{http_code}" -m 45 http://127.0.0.1:3000/ 2>/dev/null || true)
if [ "${CODE:-}" = "200" ]; then
    echo "OK: dev server healthy (HTTP 200)"
    exit 0
fi

# 3) if our own restart happened <3 min ago, give it time to finish compiling
if [ -f "$PROJ/.zscripts/dev.pid" ]; then
    PID=$(cat "$PROJ/.zscripts/dev.pid" 2>/dev/null || true)
    AGE=$(( $(date +%s) - $(stat -c %Y "$PROJ/.zscripts/dev.pid" 2>/dev/null || echo 0) ))
    if [ -n "${PID:-}" ] && kill -0 "$PID" 2>/dev/null && [ "$AGE" -lt 180 ]; then
        echo "WAIT: dev server restarting (pid $PID, ${AGE}s ago) — not touching it"
        exit 0
    fi
fi

# 4) unhealthy → restart (restart-dev.sh re-checks health under a lock)
echo "UNHEALTHY (code=${CODE:-none}) — restarting dev server"
bash "$PROJ/.zscripts/restart-dev.sh"
