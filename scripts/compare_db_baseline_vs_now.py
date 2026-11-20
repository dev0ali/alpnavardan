#!/usr/bin/env python3
"""مقایسهٔ دیتابیس پایه (کامیت 800da5b — وضعیت آپلود کاربر) با snapshot جاری.
فقط خواندنی."""
import sqlite3, hashlib

A_PATH = "/tmp/baseline.db"      # پایه (هنگام آپلود)
B_PATH = "/tmp/current-snap.db"  # جاری (snapshot سازگار)

def open_ro(p):
    return sqlite3.connect(f"file:{p}?mode=ro", uri=True)

def norm(v):
    if isinstance(v, bytes):
        return "blob:" + hashlib.md5(v).hexdigest()[:10]
    if isinstance(v, str) and len(v) > 90:
        return v[:90] + "…"
    return v

a, b = open_ro(A_PATH), open_ro(B_PATH)
print("integrity:", a.execute("PRAGMA integrity_check").fetchone()[0],
      "|", b.execute("PRAGMA integrity_check").fetchone()[0])

ta = {r[0] for r in a.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")}
tb = {r[0] for r in b.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")}
print("جدول فقط در پایه:", sorted(ta - tb) or "—")
print("جدول فقط در جاری:", sorted(tb - ta) or "—")

def cols(con, t):
    return [(r[1], r[2]) for r in con.execute(f'PRAGMA table_info("{t}")')]

schema_diff = False
for t in sorted(ta & tb):
    if [c for c, _ in cols(a, t)] != [c for c, _ in cols(b, t)]:
        schema_diff = True
        print(f"⚠️ ستون‌های {t} فرق دارد")
if not schema_diff:
    print("اسکیما: همهٔ جدول‌های مشترک ستون‌های یکسان دارند")

print(f"\n{'table':<28}{'پایه':>6}{'جاری':>6}   تفاوت")
diff_tables = []
for t in sorted(ta & tb):
    ca = a.execute(f'SELECT COUNT(*) FROM "{t}"').fetchone()[0]
    cb = b.execute(f'SELECT COUNT(*) FROM "{t}"').fetchone()[0]
    mark = f"   {'+' if cb > ca else '-'}{abs(cb - ca)}" if ca != cb else ""
    if ca != cb:
        diff_tables.append(t)
    print(f"{t:<28}{ca:>6}{cb:>6}{mark}")

print("\n═══ دیف سطح ردیف ═══")
for t in sorted(ta & tb):
    try:
        ca = a.execute(f'SELECT COUNT(*) FROM "{t}"').fetchone()[0]
        cb = b.execute(f'SELECT COUNT(*) FROM "{t}"').fetchone()[0]
        if max(ca, cb) > 400:  # جداول حجیم: فقط شمارش بالا رفت
            continue
        names_a = [c for c, _ in cols(a, t)]
        names_b = [c for c, _ in cols(b, t)]
        common = [c for c in names_a if c in names_b]
        sel = ", ".join(f'"{c}"' for c in common)
        def rows(con):
            out = {}
            for r in con.execute(f'SELECT {sel} FROM "{t}"'):
                d = dict(zip(common, [norm(v) for v in r]))
                out[str(d[common[0]])] = d
            return out
        ra, rb = rows(a), rows(b)
        only_a = set(ra) - set(rb)
        only_b = set(rb) - set(ra)
        changed = []
        for k in set(ra) & set(rb):
            dc = [c for c in common if ra[k].get(c) != rb[k].get(c)]
            if dc:
                changed.append((k, dc))
        if not (only_a or only_b or changed):
            continue
        print(f"\n── {t}  (فقط-پایه={len(only_a)} فقط-جاری={len(only_b)} تغییر‌یافته={len(changed)})")
        for k in sorted(only_a):
            print(f"   حذف‌شده: {k} → {ra[k]}")
        for k in sorted(only_b):
            print(f"   اضافه‌شده: {k} → {rb[k]}")
        for k, dc in sorted(changed)[:10]:
            preview = "; ".join(f"{c}: «{ra[k].get(c)}»→«{rb[k].get(c)}»" for c in dc[:4])
            print(f"   تغییر {k}: {preview}")
    except Exception as e:
        print(f"\n── {t}: خطا — {e}")

a.close(); b.close()
