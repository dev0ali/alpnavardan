#!/bin/bash
# تست نهایی: API باد قله + DOM جدول کوهستان (پس از اصلاحات)
cd /home/z/my-project
node node_modules/.bin/next dev -p 3000 -H 0.0.0.0 > /tmp/next-dev.log 2>&1 &
NEXT_PID=$!

for i in $(seq 1 60); do
  code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 3 http://127.0.0.1:3000/ 2>/dev/null)
  if [ "$code" = "200" ]; then echo "server ready (${i}s)"; break; fi
  sleep 1
done

echo "=== /api/weather چهار قله صفحه اصلی (میهمان) ==="
curl -s --max-time 30 "http://127.0.0.1:3000/api/weather?peaks=%D8%B9%D9%84%D9%85%E2%80%8C%DA%A9%D9%88%D9%87%D8%8C%D8%B3%D8%A8%D9%84%D8%A7%D9%86%D8%8C%D8%A7%D9%84%D9%88%D9%86%D8%AF%D8%8C%D8%AA%D9%88%DA%86%D8%A7%D9%84&provider=open-meteo" | python3 -c "
import json, sys
d = json.load(sys.stdin)
for it in d['items']:
    print(f\"{it['peak']:<14} دما: {it['tempFa']}°  باد: {it['windFa']} km/h  (سطح: {it['source']})  توصیه: {it['advisory']['title']}\")"

TOKEN=$(cat /tmp/member-session.txt)
agent-browser cookies set cg_session "$TOKEN" >/dev/null 2>&1
agent-browser set viewport 1440 900 >/dev/null
agent-browser open "http://127.0.0.1:3000/peaks/%D8%B9%D9%84%D9%85%E2%80%8C%DA%A9%D9%88%D9%87" >/dev/null 2>&1
agent-browser wait --load networkidle >/dev/null 2>&1
sleep 8
# اطمینان از تب دقیق (پیش‌فرض عضو = دقیق) و ظاهر شدن جدول
for i in $(seq 1 20); do
  cnt=$(agent-browser get count "table" 2>/dev/null)
  if [ "$cnt" != "0" ] && [ -n "$cnt" ]; then echo "table: $cnt"; break; fi
  sleep 2
done
sleep 3

echo "=== DOM جدول: سرستون روزهای باز + پنل روزهای بسته ==="
agent-browser eval "
(() => {
  const out = { open: [], closed: [] };
  document.querySelectorAll('td.mf-day-open').forEach(td => {
    const div = td.querySelector('div.flex.items-center.justify-center');
    if (!div) return;
    const svg = div.querySelector('svg');
    const span = div.querySelector('span');
    if (!span) return;
    out.open.push({ day: span.textContent.trim(), redMark: !!svg, redIsRightOfText: svg ? svg.getBoundingClientRect().left > span.getBoundingClientRect().right : null });
  });
  document.querySelectorAll('td.mf-bg-collapsed').forEach(td => {
    const kids = [...td.firstElementChild.children].map(ch => {
      const svg = ch.tagName === 'SVG' || ch.querySelector('svg');
      const cls = String(ch.getAttribute('class') || '');
      if (svg && cls.includes('text-bad')) return 'RED-MARK';
      if (cls.includes('text-[#8a5f0a]')) return 'WARN-BLOCK(' + (ch.textContent||'').trim().slice(0,14) + ')';
      return 'TEXT(' + (ch.textContent||'').trim().slice(0,16) + ')';
    });
    out.closed.push(kids);
  });
  return JSON.stringify(out, null, 1);
})()
" 2>&1 | head -50

agent-browser screenshot --full /tmp/alamkuh-fixed.png 2>&1 | tail -1
kill $NEXT_PID 2>/dev/null
echo done
