#!/usr/bin/env bash
# qa-page.sh <path> <name> — باز کردن صفحه، گرفتن اسکرین‌شات + خطاهای کنسول
# فقط برای تست QA خواندنی؛ چیزی را تغییر نمی‌دهد.
set -u
PATH_ARG="$1"; NAME="$2"
FULL="http://localhost:3000${PATH_ARG}"
agent-browser open "$FULL" >/dev/null 2>&1
agent-browser wait --load networkidle >/dev/null 2>&1 || agent-browser wait 2500 >/dev/null 2>&1
agent-browser errors --clear >/dev/null 2>&1
# بازبارگذاری برای گرفتن خطاهای تازهٔ این صفحه
agent-browser reload >/dev/null 2>&1
agent-browser wait --load networkidle >/dev/null 2>&1 || agent-browser wait 2500 >/dev/null 2>&1
agent-browser screenshot "/tmp/qa/${NAME}.png" >/dev/null 2>&1
echo "== ${NAME} (${PATH_ARG}) =="
echo "--errors--"
agent-browser errors 2>&1 | head -12
echo "--console--"
agent-browser console 2>&1 | rg -i "error|warn|fail|failed|unhandled" | head -8
echo "--hoverflow--"
agent-browser eval "document.documentElement.scrollWidth > window.innerWidth" 2>&1 | head -1
