#!/bin/bash
# راه‌اندازی مجدد dev server به‌صورت دایمون مستقل از فرمان Bash.
# اسکریپت دایمون (start_dev_daemon.py) دو بار fork می‌کند و به PID 1 می‌رود،
# بنابراین بعد از پایان فرمان bash زنده می‌ماند و stdout آن فایل معمولی است
# (نه PTY بوت که با EIO حلقهٔ ۱۰۰٪ CPU می‌ساخت).
set -u
cd /home/z/my-project || exit 1

OLD_PID="${1:-}"
if [ -n "$OLD_PID" ] && kill -0 "$OLD_PID" 2>/dev/null; then
  PGID="$(ps -o pgid= -p "$OLD_PID" 2>/dev/null | tr -d ' ')"
  if [ -n "$PGID" ]; then
    kill -TERM -- "-$PGID" 2>/dev/null || true
  else
    kill -TERM "$OLD_PID" 2>/dev/null || true
  fi
  for _ in $(seq 1 30); do
    kill -0 "$OLD_PID" 2>/dev/null || break
    sleep 0.5
  done
fi

pkill -f "next dev -p 3000" 2>/dev/null || true
sleep 1
rm -f .next/dev/lock

# پورت 3000 باید آزاد شود
for _ in $(seq 1 60); do
  ss -ltn 2>/dev/null | grep -q ':3000 ' || break
  sleep 0.5
done

exec python3 scripts/start_dev_daemon.py
