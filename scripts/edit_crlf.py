#!/usr/bin/env python3
"""ویرایشگر امن فایل‌های CRLF/LF — الگوی رایج پروژه برای ویرایش فایل‌های با پایان‌خط CRLF.

ورودی: فایل JSON با ساختار:
  { "path": "src/...", "crlf": true, "edits": [ { "old": "...", "new": "...", "count": 1 } ] }

- متن old/new در JSON با \n نوشته می‌شود؛ برای فایل CRLF به \r\n تبدیل می‌گردد.
- هر ویرایش باید دقیقاً «count» بار (پیش‌فرض ۱) یافت شود؛ وگرنه کل عملیات fail می‌شود
  و فایل دست‌نخورده می‌ماند (بدون تغییر جزئی).
"""
import json
import sys

spec_path = sys.argv[1]
with open(spec_path, encoding="utf-8") as f:
    spec = json.load(f)

path = spec["path"]
crlf = spec.get("crlf", True)

with open(path, encoding="utf-8", newline="") as f:
    content = f.read()

def cv(s: str) -> str:
    return s.replace("\r\n", "\n").replace("\n", "\r\n") if crlf else s

for i, e in enumerate(spec["edits"]):
    old = cv(e["old"])
    new = cv(e["new"])
    want = e.get("count", 1)
    n = content.count(old)
    if n != want:
        sys.exit(f"FAIL edit {i} ({e.get('desc', '')}): found {n}, expected {want}")
    content = content.replace(old, new)
    print(f"  ok edit {i}: {e.get('desc', '')} (x{n})")

with open(path, "w", encoding="utf-8", newline="") as f:
    f.write(content)
print(f"saved: {path}")
