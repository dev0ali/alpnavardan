#!/usr/bin/env bash
# Reliable navigation: open, verify URL, retry if the daemon swallowed it.
# usage: goto.sh <url>
URL="$1"
for i in 1 2 3 4; do
  agent-browser open "$URL" >/dev/null 2>&1
  sleep 0.8
  CUR=$(agent-browser get url 2>/dev/null)
  if [[ "$CUR" == "$URL" ]]; then
    echo "goto: ok (try $i)"
    exit 0
  fi
done
echo "goto: FAILED wanted=$URL got=$CUR"
agent-browser close >/dev/null 2>&1
exit 1
