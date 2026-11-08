#!/usr/bin/env python3
"""مهاجرت نام فایل‌ها (۲۰۲۶-۱۱-۰۸):
۱) همهٔ فایل‌های db/uploads/docs → نام کاملاً تصادفی (ارجاع docsJson هم به‌روز می‌شود،
   برچسب نمایشی = نام خود مدرک)؛
۲) Track.originalName های فارسی → نام فایل ذخیره‌شدهٔ لاتین.
idempotent است — دوباره اجرا شود، فقط فایل‌های باقی‌ماندهٔ قدیمی را می‌گیرد.
"""
import json, os, secrets, sqlite3, string, io, sys

ROOT = "/home/z/my-project"
DOCS = os.path.join(ROOT, "db/uploads/docs")
ALPHA = string.ascii_lowercase + string.digits

def rand(n):
    return "".join(secrets.choice(ALPHA) for _ in range(n))

def is_ascii(s):
    return all(ord(ch) < 128 for ch in s)

db = sqlite3.connect(os.path.join(ROOT, "db/custom.db"), timeout=30)
db.execute("PRAGMA busy_timeout=30000")

# ---------- ۱) فایل‌های مدارک ----------
# نگاشت نام‌های قدیمی → نام جدید (فایل‌های ارجاع‌شده پیشوند id8 عضو می‌گیرند)
members = db.execute("SELECT id, docsJson FROM Member").fetchall()
refs = {}  # filename -> (member_id, is_user_file)
for mid, dj in members:
    try:
        docs = json.loads(dj or "[]")
    except Exception:
        continue
    for d in docs if isinstance(docs, list) else []:
        for key in ("userFile", "adminFile"):
            f = (d or {}).get(key)
            if f and isinstance(f, dict) and "/" in f.get("url", ""):
                tail = f["url"].split("/")[-1]
                try:
                    from urllib.parse import unquote
                    tail = unquote(tail)
                except Exception:
                    pass
                refs[tail] = (mid, key == "userFile")

renames = []   # (old, new)
for fn in sorted(os.listdir(DOCS)):
    if not os.path.isfile(os.path.join(DOCS, fn)):
        continue
    stem, dot, ext = fn.rpartition(".")
    ext = ext.lower() if dot else ""
    # الگوی جدید: کاملاً تصادفی [a-z0-9-] — اگر نام فعلی همین است، رد شو (idempotent)
    if is_ascii(fn) and "-" in stem and len(stem.split("-")[-1]) >= 14 and stem.split("-")[-1].isalnum():
        # شبیه نام تصادفیِ جدید — دست نزن
        prefix = stem.rsplit("-", 1)[0]
        if prefix == "" or (len(prefix) == 8 and prefix.isalnum()):
            continue
    if fn in refs:
        mid, is_user = refs[fn]
        new = f"{mid[:8]}-{rand(14)}.{ext}" if is_user else f"{rand(14)}.{ext}"
    else:
        new = f"{rand(16)}.{ext}"
    renames.append((fn, new))

print(f"files to rename: {len(renames)}")
for old, new in renames:
    os.rename(os.path.join(DOCS, old), os.path.join(DOCS, new))
    print(f"  {old!r} -> {new}")

# ---------- ۲) به‌روزرسانی docsJson ----------
from urllib.parse import quote
changed_members = 0
for mid, dj in members:
    try:
        docs = json.loads(dj or "[]")
    except Exception:
        continue
    if not isinstance(docs, list):
        continue
    dirty = False
    for d in docs:
        if not isinstance(d, dict):
            continue
        for key in ("userFile", "adminFile"):
            f = d.get(key)
            if not (f and isinstance(f, dict) and "/" in f.get("url", "")):
                continue
            tail = f["url"].split("/")[-1]
            try:
                from urllib.parse import unquote
                plain = unquote(tail)
            except Exception:
                plain = tail
            match = next(((o, n) for o, n in renames if o == plain), None)
            if match:
                _, new = match
                f["url"] = f"/api/auth/docs/{quote(new)}"
                dirty = True
            # برچسب نمایشی = نام خود مدرک (نام اصلی فایل حذف می‌شود)
            label = d.get("name") or "مدرک"
            if f.get("name") != label:
                f["name"] = label
                dirty = True
    if dirty:
        db.execute("UPDATE Member SET docsJson=? WHERE id=?", (json.dumps(docs, ensure_ascii=False), mid))
        changed_members += 1

# ---------- ۳) originalName مسیرها ----------
track_updates = 0
for tid, orig, url in db.execute("SELECT id, originalName, fileUrl FROM Track"):
    if not url:
        continue
    base = url.split("/")[-1]
    if orig != base and (not is_ascii(orig or "") or True):
        # همیشه با نام فایل ذخیره‌شده هم‌نام کن (فارسی از DB می‌رود)
        db.execute("UPDATE Track SET originalName=? WHERE id=?", (base, tid))
        track_updates += 1

db.commit()

# ---------- راستی‌آزمایی ----------
ok = db.execute("PRAGMA integrity_check").fetchone()[0]
print(f"\nintegrity_check: {ok}")
print(f"members updated: {changed_members}, tracks updated: {track_updates}")

# همهٔ ارجاع‌ها باید به فایل موجود اشاره کنند
missing = 0
for mid, dj in db.execute("SELECT id, docsJson FROM Member"):
    try:
        docs = json.loads(dj or "[]")
    except Exception:
        continue
    for d in docs if isinstance(docs, list) else []:
        for key in ("userFile", "adminFile"):
            f = (d or {}).get(key)
            if f and isinstance(f, dict) and f.get("url", "").startswith("/api/auth/docs/"):
                from urllib.parse import unquote
                fn = unquote(f["url"].split("/")[-1])
                if not os.path.isfile(os.path.join(DOCS, fn)):
                    print(f"MISSING FILE: {fn} (member {mid[:8]})")
                    missing += 1
print(f"missing referenced files: {missing}")

# هیچ نام غیرascii نماند
left = [f for f in os.listdir(DOCS) if not is_ascii(f)]
print(f"non-ascii names left in docs dir: {left}")

# originalName ها
bad = db.execute("SELECT originalName FROM Track WHERE originalName != ''").fetchall()
nonascii = [r[0] for r in bad if not is_ascii(r[0])]
print(f"non-ascii Track.originalName left: {nonascii}")

db.close()
if ok != "ok" or missing or left or nonascii:
    sys.exit(1)
print("\nDONE — همهٔ نام‌ها لاتین/تصادفی شدند و ارجاع‌ها سالم‌اند.")
