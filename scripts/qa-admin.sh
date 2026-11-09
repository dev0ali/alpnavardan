#!/usr/bin/env bash
# qa-admin.sh <label-fragment> <name> — کلیک روی دکمهٔ سایدبار ادمین با تطبیق متن نرمال‌شده
set -u
LABEL="$1"; NAME="$2"
# نرمال‌سازی: حذف ZWNJ و فاصله‌ها برای مقایسه
agent-browser eval "
(() => {
  const norm = s => (s||'').replace(/[\u200c\s]/g, '');
  const target = norm('${LABEL}');
  const btns = [...document.querySelectorAll('button')];
  const b = btns.find(x => norm(x.textContent).includes(target) && x.offsetParent !== null);
  if (!b) return 'NOT_FOUND visible';
  b.click();
  return 'CLICKED: ' + b.textContent.trim().slice(0,40);
})()
" 2>&1 | head -2
agent-browser wait 2800 >/dev/null 2>&1
agent-browser screenshot "/tmp/qa/${NAME}.png" >/dev/null 2>&1
echo "== ${NAME} (${LABEL}) =="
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
  const tables = document.querySelectorAll('table').length;
  const rows = document.querySelectorAll('tbody tr').length;
  const inputs = document.querySelectorAll('input,textarea,select').length;
  const btns = document.querySelectorAll('button').length;
  return JSON.stringify({h1: h.slice(-1)[0]||null, tables, rows, inputs, btns});
})()
" 2>&1 | head -c 300
echo ""
