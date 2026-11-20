#!/usr/bin/env bash
# qa-admin-ref.sh <ref> <name> — کلیک روی آیتم سایدبار با ref + اسکرین‌شات + خطاها + هدینگ بخش
set -u
REF="$1"; NAME="$2"
agent-browser click "$REF" 2>&1 | head -1
agent-browser wait 2500 >/dev/null 2>&1
agent-browser screenshot "/tmp/qa/${NAME}.png" >/dev/null 2>&1
echo "== ${NAME} (${REF}) =="
echo "--errors--"
agent-browser errors 2>&1 | head -10
echo "--console-err--"
agent-browser console 2>&1 | rg -i "error|fail|unhandled" | rg -v "LCP|loading=" | head -6
echo "--hoverflow--"
agent-browser eval "document.documentElement.scrollWidth > window.innerWidth" 2>&1 | head -1
echo "--section--"
agent-browser eval "
(() => {
  const h = [...document.querySelectorAll('h1')].map(e=>e.textContent.trim()).filter(t=>t);
  const buttons = document.querySelectorAll('button').length;
  const tables = document.querySelectorAll('table').length;
  const rows = document.querySelectorAll('tbody tr').length;
  const inputs = document.querySelectorAll('input,textarea,select').length;
  return JSON.stringify({h1: h[h.length-1]||h[0]||null, buttons, tables, rows, inputs});
})()
" 2>&1 | head -c 300
echo ""
