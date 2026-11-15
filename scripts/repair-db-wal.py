#!/usr/bin/env python3
"""بازسازی دیتابیس SQLite وقتی خطای «file is not a database» (کد ۲۶) می‌دهد.

این خطا معمولاً یعنی فایل اصلی سالم است ولی «custom.db-shm» (ایندکس WAL) کهنه
مانده یا انتهای WAL در اثر kill شدن ناگهانی سرور نیمه‌نوشته شده است.

کاری که می‌کند (بدون از دست دادن داده):
  ۱. از وضعیت فعلی (db + wal + shm) در db-backups/repair-<تاریخ>/ نسخه می‌گیرد.
  ۲. db و wal را در یک پوشهٔ موقت کپی می‌کند (بدون shm) تا SQLite خودش
     ایندکس WAL را از نو بسازد و فریم‌های خراب انتهای WAL را کنار بگذارد.
  ۳. integrity_check می‌گیرد و در صورت سالم بودن، فایل بازیابی‌شده را جای
     فایل جاری می‌گذارد و wal/shm کهنه را پاک (یا صفر) می‌کند.

مهم: اول سرور را ببندید (win_stop.bat) و بعد اجرا کنید:

    python scripts/repair-db-wal.py
"""
from __future__ import annotations

import os
import shutil
import sqlite3
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DBDIR = ROOT / "db"
LIVE = DBDIR / "custom.db"
WAL = Path(str(LIVE) + "-wal")
SHM = Path(str(LIVE) + "-shm")
STAMP = time.strftime("%Y%m%d-%H%M%S")
BACKUP = ROOT / "db-backups" / f"repair-{STAMP}"
STAGE = Path(os.environ.get("TEMP", str(ROOT))) / f"alp-repair-{STAMP}"

KEY_TABLES = ("Member", "Setting", "PageVisit", "Program", "Peak", "Track")


def fail(msg: str) -> None:
    print(f"[FAILED] {msg}")
    sys.exit(1)


def truncate_or_remove(p: Path) -> None:
    """حذف فایل؛ اگر پروسهٔ دیگری قفلش کرده، صفر کردنش هم کافی است."""
    if not p.exists():
        return
    try:
        p.unlink()
        print(f"  removed {p.name}")
    except OSError:
        with open(p, "r+b", buffering=0) as f:
            f.truncate(0)
        print(f"  truncated {p.name} (locked, zero length is safe for SQLite)")


def main() -> None:
    if not LIVE.exists():
        fail(f"database not found: {LIVE}")

    BACKUP.mkdir(parents=True, exist_ok=True)
    STAGE.mkdir(parents=True, exist_ok=True)
    print(f"backup : {BACKUP}")
    for p in (LIVE, WAL, SHM):
        if p.exists():
            shutil.copy2(p, BACKUP / p.name)
            print(f"  saved {p.name} ({p.stat().st_size} bytes)")

    rec = STAGE / "custom.db"
    shutil.copy2(LIVE, rec)
    if WAL.exists() and WAL.stat().st_size > 0:
        shutil.copy2(WAL, Path(str(rec) + "-wal"))

    print(f"staging: {STAGE}")
    con = sqlite3.connect(rec, timeout=30)
    con.execute("PRAGMA busy_timeout=30000")
    try:
        check = con.execute("PRAGMA integrity_check").fetchall()
        if check != [("ok",)]:
            fail(f"integrity_check failed, original DB left untouched: {check[:3]}")
        print("  integrity_check: ok")
        for t in KEY_TABLES:
            n = con.execute(f'SELECT COUNT(*) FROM "{t}"').fetchone()[0]
            print(f"  {t}: {n}")
        con.execute("PRAGMA wal_checkpoint(TRUNCATE)")
        con.commit()
    finally:
        con.close()

    shutil.copy2(rec, LIVE)
    truncate_or_remove(WAL)
    truncate_or_remove(SHM)

    con = sqlite3.connect(LIVE, timeout=30)
    con.execute("PRAGMA busy_timeout=30000")
    try:
        if con.execute("PRAGMA quick_check").fetchone()[0] != "ok":
            fail("repaired DB failed quick_check - restore from " + str(BACKUP))
        print(f"  live journal_mode: {con.execute('PRAGMA journal_mode').fetchone()[0]}")
        print(f"  live members: {con.execute('SELECT COUNT(*) FROM Member').fetchone()[0]}")
    finally:
        con.close()

    print("[OK] database repaired. You can start the server again (win_start.bat).")


if __name__ == "__main__":
    main()
