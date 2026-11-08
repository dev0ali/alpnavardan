#!/usr/bin/env python3
"""بستهٔ کامل v4 = سورسِ کامیت نهایی + دادهٔ runtime (دیتابیس snapshot سازگار، مدارک، رسانه‌ها، GPXها، .env)

تفاوت با v3 (پچ ۲۰۲۶-۱۱-۰۸ بخش دوم):
- پوشهٔ public/uploads/tracks (فایل‌های GPX/KML/KMZ آپلودی + ماه‌ها) هم داخل بسته
  می‌آید — جا ماندنش در v3 باعث ۴۰۴ شدن دانلود مسیرهای آپلودی بعد از دیپلوی شد؛
- راستی‌آزمایی حضور همان پوشه در must-list.

- دیتابیس با API بکاپ SQLite کپی می‌شود (سازگار با WAL و سرورِ روشن) نه cp خام.
- گیت دست‌نخورده می‌ماند: فایل‌های حساس به index برنمی‌گردند؛ فقط بستهٔ دانلودی کامل می‌شود.
- db/.auth-secret عمداً داخل بسته نمی‌آید (در بوت بعدی خودکار ساخته می‌شود؛
  هیچ دادهٔ فعلی به آن وابسته نیست — مقدار رمزنگاری‌شده‌ای در Setting نیست).
"""
import os, shutil, sqlite3, subprocess, sys, zipfile

ROOT = "/home/z/my-project"
STAGING = os.path.join(ROOT, "tool-results/pack-staging")
OUT = os.path.join(ROOT, "download/alpnavardan-source-2026-11-08--final-v4.zip")

def die(msg):
    print(f"FAIL: {msg}"); sys.exit(1)

# ---------- 1) پاک‌سازی stage ----------
shutil.rmtree(STAGING, ignore_errors=True)
os.makedirs(os.path.join(STAGING, "db"), exist_ok=True)

# ---------- 2) snapshot سازگار دیتابیس (شامل محتوای WAL) ----------
src = sqlite3.connect(f"file:{ROOT}/db/custom.db?mode=ro", uri=True)
dst = sqlite3.connect(os.path.join(STAGING, "db/custom.db"))
src.backup(dst)  # انتقال اتمی صفحات شامل WAL — cp خام این تضمین را ندارد
ok = dst.execute("PRAGMA integrity_check").fetchone()[0]
if ok != "ok":
    die(f"integrity_check روی snapshot: {ok}")
tables = [r[0] for r in dst.execute(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma%'")]
counts = {t: dst.execute(f'SELECT COUNT(*) FROM "{t}"').fetchone()[0] for t in sorted(tables)}
track_rows = dst.execute("SELECT name, fileUrl FROM Track").fetchall()
dst.close(); src.close()
print("snapshot OK — integrity_check: ok")
for t, c in counts.items():
    print(f"  {t}: {c}")

# ---------- 3) سورسِ کامیت نهایی ----------
subprocess.run(f'git -C {ROOT} archive HEAD --format=tar | tar -x -C {STAGING}',
               shell=True, check=True)

# ---------- 4) فایل‌های runtime که در گیت نیستند ----------
shutil.copy2(f"{ROOT}/.env", f"{STAGING}/.env")                                # فقط DATABASE_URL
# پوشه‌های runtime دیتابیس — اگر بعد از recycle موجود نباشند، خالی ساخته می‌شوند
# (دادهٔ واقعی پس از آپلود دوبارهٔ بستهٔ v3 توسط کاربر بازسازی و کامیت می‌شود)
for _rd in ("db/uploads", "db/migrations-backup"):
    if os.path.isdir(os.path.join(ROOT, _rd)):
        shutil.copytree(os.path.join(ROOT, _rd), os.path.join(STAGING, _rd), dirs_exist_ok=True)
    else:
        os.makedirs(os.path.join(STAGING, _rd), exist_ok=True)
        print(f"  هشدار: {_rd} در پروژه موجود نبود — داخل بسته خالی آمد")
shutil.copytree(f"{ROOT}/public/uploads/media", f"{STAGING}/public/uploads/media", dirs_exist_ok=True)
shutil.copytree(f"{ROOT}/public/uploads/tracks", f"{STAGING}/public/uploads/tracks", dirs_exist_ok=True)
# سازگاری فایل‌های مسیر: هر fileUrl دیتابیس باید داخل بسته فایل داشته باشد
missing_tracks = [u for _, u in track_rows if u and not os.path.exists(
    os.path.join(STAGING, "public", u.lstrip("/")))]
if missing_tracks:
    die(f"fileUrl های بدون فایل در بسته: {missing_tracks}")
print(f"  track files: همهٔ {len(track_rows)} fileUrl فایل دارند")
# مسیرهای ناخواسته حذف
for junk in ("dev.log", ".zscripts/dev.pid", "tsconfig.tsbuildinfo", "next-env.d.ts"):
    p = os.path.join(STAGING, junk)
    if os.path.exists(p):
        os.remove(p)

# ---------- 5) ساخت zip ----------
os.makedirs(os.path.dirname(OUT), exist_ok=True)  # پوشهٔ download بعد از بازیابی محیط ممکن است نباشد
if os.path.exists(OUT):
    os.remove(OUT)
subprocess.run(f'cd "{STAGING}" && zip -r -q "{OUT}" .', shell=True, check=True)
size = os.path.getsize(OUT)
print(f"\nzip OK: {OUT} ({size/1024/1024:.1f} MB)")

# ---------- 6) راستی‌آزمایی بسته ----------
zf = zipfile.ZipFile(OUT)
names = zf.namelist()
must = ["db/custom.db", ".env", "package.json", "Caddyfile", "db/uploads",
        "public/uploads/media", "public/uploads/tracks",
        "public/uploads/tracks/2026-10/zarinkooh-jaban.gpx",
        "src/lib/finglish.ts",
        "src/components/views/admin/sections/user-docs.tsx",
        ".gitignore"]
for m in must:
    hit = any(n == m or n.startswith(m + "/") for n in names)
    print(f"  {'OK ' if hit else 'MISSING'} {m}")
forbidden = [n for n in names if n.startswith(("node_modules", ".next/", ".git/"))
             or n.endswith((".auth-secret", "dev.log", "custom.db-wal", "custom.db-shm"))]
print(f"  محتوای ممنوع: {len(forbidden)} مورد {'— CLEAN' if not forbidden else forbidden[:5]}")
print(f"  مجموع فایل‌ها: {len([n for n in names if not n.endswith('/')])}")
# نشانهٔ نسخهٔ پچ‌شده
pj = zf.read("package.json").decode()
print(f"  next 16.4.5 در بسته: {'\"next\": \"16.4.5\"' in pj}")
dbn = [n for n in names if n == "db/custom.db"][0]
print(f"  حجم db/custom.db داخل بسته: {zf.getinfo(dbn).file_size/1024/1024:.2f} MB")
