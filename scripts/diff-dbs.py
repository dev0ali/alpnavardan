#!/usr/bin/env python3
"""مقایسهٔ کامل دو دیتابیس، جدول‌به‌جدول و ردیف‌به‌ردیف."""
import sqlite3, sys

A = "/tmp/dbcheck/userdb/db/custom.db"   # بکاپ کاربر
B = "/home/z/my-project/db/custom.db"    # دیتابیس فعلی

def fetch_all(path):
    con = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
    con.row_factory = sqlite3.Row
    cur = con.cursor()
    out = {}
    tables = [r[0] for r in cur.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")]
    for t in tables:
        try:
            cols = [r[1] for r in cur.execute(f'PRAGMA table_info("{t}")')]
            pk = [r[1] for r in cur.execute(f'PRAGMA table_info("{t}")') if r[5]] or cols[:1]
            rows = {}
            for r in cur.execute(f'SELECT * FROM "{t}"'):
                key = tuple(str(r[c]) for c in pk)
                rows[key] = {c: r[c] for c in cols}
            out[t] = (cols, rows)
        except sqlite3.Error as e:
            out[t] = (None, {})
    con.close()
    return out

a = fetch_all(A)
b = fetch_all(B)

print(f"{'TABLE':<28} {'user-zip':>9} {'current':>9}  diff")
print("-" * 70)
for t in sorted(set(a) | set(b)):
    na = len(a.get(t, (None, {}))[1] or {})
    nb = len(b.get(t, (None, {}))[1] or {})
    mark = "" if na == nb else "  <-- DIFFERENT"
    print(f"{t:<28} {na:>9} {nb:>9}{mark}")

print()
print("=== ONLY IN USER BACKUP (missing from current) ===")
for t in sorted(set(a) & set(b)):
    cols_a, rows_a = a[t]
    cols_b, rows_b = b[t]
    if not rows_a: continue
    # فقط روی ستون‌های مشترک مقایسه کن
    common = [c for c in (cols_a or []) if c in (cols_b or [])]
    only_a = [k for k in rows_a if k not in rows_b]
    if only_a:
        print(f"[{t}] rows only in user backup: {len(only_a)}")
        for k in only_a[:5]:
            row = rows_a[k]
            label = row.get('title') or row.get('name') or row.get('slug') or row.get('key') or str(k)[:40]
            print(f"   + {label}")
    # ردیف‌های مشترک با محتوای متفاوت
    if common and set(rows_a) & set(rows_b):
        diff_vals = []
        for k in rows_a:
            if k in rows_b:
                ra, rb = rows_a[k], rows_b[k]
                changed = [c for c in common if str(ra.get(c)) != str(rb.get(c))]
                if changed:
                    diff_vals.append((k, changed))
        if diff_vals:
            print(f"[{t}] rows with different values: {len(diff_vals)}")
            for k, changed in diff_vals[:3]:
                print(f"   ~ key={str(k)[:40]} changed cols: {changed[:6]}")
