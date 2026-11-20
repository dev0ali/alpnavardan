#!/usr/bin/env python3
"""گرفتن بکاپ zip از سورس (آخرین کامیت) + اسنپ‌شات کامل دیتابیس در public/

روش:
  ۱) git archive HEAD → استخراج درختمان کامیت‌شده در stage
  ۲) اسنپ‌شات سازگار دیتابیس با Backup API (شامل داده‌های WAL، بدون توقف سرور)
  ۳) جایگزینی db/custom.db در stage با اسنپ‌شات تازه
  ۴) ساخت zip (deflate) در public/ و راستی‌آزمایی (testzip + بازگشایی db)
"""
import os
import shutil
import sqlite3
import subprocess
import sys
import tarfile
import zipfile
from datetime import date

ROOT = "/home/z/my-project"
DB_PATH = os.path.join(ROOT, "db", "custom.db")
STAGE = "/tmp/public-backup"
ZIP_NAME = f"backup-source-db-{date.today().isoformat()}.zip"
ZIP_PATH = os.path.join(ROOT, "public", ZIP_NAME)


def die(msg: str) -> None:
    print(f"FAIL: {msg}")
    sys.exit(1)


# --- stage تمیز ---
shutil.rmtree(STAGE, ignore_errors=True)
os.makedirs(STAGE)

# --- ۱) سورسِ آخرین کامیت ---
commit = subprocess.run(
    ["git", "-C", ROOT, "rev-parse", "--short", "HEAD"],
    capture_output=True, text=True, check=True,
).stdout.strip()
archive = subprocess.Popen(
    ["git", "-C", ROOT, "archive", "HEAD"], stdout=subprocess.PIPE
)
with tarfile.open(fileobj=archive.stdout, mode="r|") as tar:
    tar.extractall(STAGE, filter="data")
if archive.wait() != 0:
    die("git archive failed")
n_files = sum(len(files) for _, _, files in os.walk(STAGE))
print(f"OK: git archive {commit} -> {n_files} مسیر در stage")

# --- ۲) اسنپ‌شات سازگار دیتابیس (Backup API) ---
src = sqlite3.connect(DB_PATH)
snap_path = os.path.join(STAGE, "db", "custom.db")
dst = sqlite3.connect(snap_path)
src.backup(dst)
dst.close()

# راستی‌آزمایی اسنپ‌شات
chk = sqlite3.connect(snap_path)
integrity = chk.execute("PRAGMA integrity_check").fetchone()[0]
if integrity != "ok":
    die(f"integrity_check = {integrity}")
tables = [
    r[0] for r in chk.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
    )
]
print(f"OK: integrity_check=ok؛ جدول‌ها: {len(tables)}")
for t in sorted(tables):
    c = chk.execute(f'SELECT COUNT(*) FROM "{t}"').fetchone()[0]
    if c:
        print(f"   - {t}: {c} رکورد")
chk.close()

# اتصال فقط-خواندنی به منبع را ببند
src.close()

# --- ۳) ساخت zip ---
if os.path.exists(ZIP_PATH):
    os.remove(ZIP_PATH)
with zipfile.ZipFile(ZIP_PATH, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
    for base, _, files in os.walk(STAGE):
        for f in sorted(files):
            full = os.path.join(base, f)
            rel = os.path.relpath(full, STAGE)
            zf.write(full, rel)

# --- ۴) راستی‌آزمایی zip ---
with zipfile.ZipFile(ZIP_PATH) as zf:
    bad = zf.testzip()
    if bad is not None:
        die(f"CRC خراب در: {bad}")
    names = zf.namelist()
    assert "db/custom.db" in names, "db داخل zip نیست!"
    info = zf.getinfo("db/custom.db")
    print(f"OK: zip سالم است؛ {len(names)} ورودی؛ db/custom.db = {info.file_size:,} بایت")
    # بازگشایی db از خودِ zip و شمردن برنامه‌ها
    import tempfile
    with tempfile.NamedTemporaryFile(suffix=".db", delete=False) as tmp:
        tmp.write(zf.read("db/custom.db"))
        tmp_path = tmp.name
    v = sqlite3.connect(tmp_path)
    programs = v.execute("SELECT COUNT(*) FROM Program").fetchone()[0]
    v.close()
    os.unlink(tmp_path)
    print(f"OK: db داخل zip باز شد؛ تعداد برنامه‌ها = {programs}")

size = os.path.getsize(ZIP_PATH)
print(f"DONE: {ZIP_PATH} ({size/1024/1024:.2f} MB) از کامیت {commit}")
