#!/usr/bin/env python3
"""بستهٔ کامل v3 = سورسِ کامیت نهایی + دادهٔ runtime (دیتابیس snapshot سازگار، مدارک، رسانه‌ها، .env)

- دیتابیس با API بکاپ SQLite کپی می‌شود (سازگار با WAL و سرورِ روشن) نه cp خام.
- گیت دست‌نخورده می‌ماند: فایل‌های حساس به index برنمی‌گردند؛ فقط بستهٔ دانلودی کامل می‌شود.
- db/.auth-secret عمداً داخل بسته نمی‌آید (در بوت بعدی خودکار ساخته می‌شود؛
  هیچ دادهٔ فعلی به آن وابسته نیست — مقدار رمزنگاری‌شده‌ای در Setting نیست).
"""
import os, shutil, sqlite3, subprocess, sys, zipfile

ROOT = "/home/z/my-project"
STAGING = os.path.join(ROOT, "tool-results/pack-staging")
OUT = os.path.join(ROOT, "download/alpnavardan-source-2026-11-08--final-v3.zip")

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
dst.close(); src.close()
print("snapshot OK — integrity_check: ok")
for t, c in counts.items():
    print(f"  {t}: {c}")

# ---------- 3) سورسِ کامیت نهایی ----------
r = subprocess.run(["git", "archive", "HEAD", "--format=tar"], cwd=ROOT,
                   stdout=open(os.devnull, "wb"))
# git archive را مستقیم داخل stage تخلیه می‌کنیم:
subprocess.run(f'git -C {ROOT} archive HEAD --format=tar | tar -x -C {STAGING}',
               shell=True, check=True)

# ---------- 4) فایل‌های runtime که در گیت نیستند ----------
shutil.copy2(f"{ROOT}/.env", f"{STAGING}/.env")                                # فقط DATABASE_URL
shutil.copytree(f"{ROOT}/db/uploads", f"{STAGING}/db/uploads", dirs_exist_ok=True)
shutil.copytree(f"{ROOT}/db/migrations-backup", f"{STAGING}/db/migrations-backup", dirs_exist_ok=True)
shutil.copytree(f"{ROOT}/public/uploads/media", f"{STAGING}/public/uploads/media", dirs_exist_ok=True)
# مسیرهای ناخواسته حذف
for junk in ("dev.log", ".zscripts/dev.pid", "tsconfig.tsbuildinfo", "next-env.d.ts"):
    p = os.path.join(STAGING, junk)
    if os.path.exists(p):
        os.remove(p)

# ---------- 5) ساخت zip ----------
if os.path.exists(OUT):
    os.remove(OUT)
n = subprocess.run(f'cd "{STAGING}" && zip -r -q "{OUT}" .', shell=True, check=True)
size = os.path.getsize(OUT)
print(f"\nzip OK: {OUT} ({size/1024/1024:.1f} MB)")

# ---------- 6) راستی‌آزمایی بسته ----------
zf = zipfile.ZipFile(OUT)
names = zf.namelist()
must = ["db/custom.db", ".env", "package.json", "Caddyfile", "db/uploads",
        "public/uploads/media/2026-11", ".gitignore"]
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
print(f"  حجم db/custom.db داخل بسته: {zf.getinfo(dbn).file_size/1024/1024:.2f} MB (روی دیسک خام: 2.1 MB + WAL 1.6 MB)")
