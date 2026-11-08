#!/usr/bin/env python3
"""مقایسهٔ دیتابیس آپلودی (نسخهٔ v3) با دیتابیس جاری سندباکس (نسخهٔ v4)

فقط خواندنی — هیچ‌کدام از دو فایل تغییر نمی‌کنند.
"""
import sqlite3, os, datetime, hashlib

A_PATH = "/home/z/my-project/upload/custom.db"   # v3 (آپلودی کاربر)
B_PATH = "/home/z/my-project/db/custom.db"       # v4 (جاری سندباکس)


def open_ro(p):
    return sqlite3.connect(f"file:{p}?mode=ro", uri=True)


def md5(p):
    h = hashlib.md5()
    with open(p, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def norm(v):
    """نرمال‌سازی مقدار برای مقایسه و نمایش"""
    if isinstance(v, bytes):
        return "blob:" + hashlib.md5(v).hexdigest()[:10]
    if isinstance(v, str) and len(v) > 80:
        return v[:80] + "…"
    return v


print("=== 1) مشخصات فایل ===")
for label, p in (("v3 (آپلودی)", A_PATH), ("v4 (جاری)  ", B_PATH)):
    if not os.path.exists(p):
        print(f"{label}: فایل پیدا نشد! {p}")
        raise SystemExit(1)
    mt = datetime.datetime.fromtimestamp(os.path.getmtime(p)).strftime("%Y-%m-%d %H:%M:%S")
    print(f"{label}: {os.path.getsize(p):,} bytes | mtime {mt} | md5 {md5(p)[:12]}")

a, b = open_ro(A_PATH), open_ro(B_PATH)
print("\n=== 2) سلامت ===")
for label, con in (("v3", a), ("v4", b)):
    try:
        print(f"integrity {label}: {con.execute('PRAGMA integrity_check').fetchone()[0]}")
    except Exception as e:
        print(f"integrity {label}: خطا — {e}")

ta = {r[0] for r in a.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")}
tb = {r[0] for r in b.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")}

print("\n=== 3) اسکیما ===")
print("جدول فقط در v3:", sorted(ta - tb) or "—")
print("جدول فقط در v4:", sorted(tb - ta) or "—")


def cols(con, t):
    return [(r[1], r[2]) for r in con.execute(f'PRAGMA table_info("{t}")')]


col_diffs = []
for t in sorted(ta & tb):
    na = {c for c, _ in cols(a, t)}
    nb = {c for c, _ in cols(b, t)}
    if na != nb:
        col_diffs.append((t, sorted(na - nb), sorted(nb - na)))
if col_diffs:
    for t, only_a, only_b in col_diffs:
        print(f"  ستون متفاوت در {t}: فقط-v3={only_a} فقط-v4={only_b}")
else:
    print("ستون‌ها: هیچ تفاوتی بین دو دیتابیس نیست")

print("\n=== 4) شمارش ردیف‌ها (همهٔ جداول) ===")
print(f"{'table':<26}{'v3':>7}{'v4':>7}   تفاوت")
diffs = []
for t in sorted(ta & tb):
    try:
        ca = a.execute(f'SELECT COUNT(*) FROM "{t}"').fetchone()[0]
        cb = b.execute(f'SELECT COUNT(*) FROM "{t}"').fetchone()[0]
    except Exception as e:
        print(f"{t:<26}  خطا: {e}")
        continue
    mark = ""
    if ca != cb:
        mark = f"   v4 {'+' if cb > ca else '-'}{abs(cb - ca)}"
        diffs.append(t)
    print(f"{t:<26}{ca:>7}{cb:>7}{mark}")


def rows_dict(con, t, cols_list):
    names = [c for c, _ in cols_list]
    out = {}
    for r in con.execute(f'SELECT * FROM "{t}"'):
        d = dict(zip(names, [norm(v) for v in r]))
        out[d[names[0]]] = (d, names)
    return out


def timecol(cols_list):
    for c, _ in cols_list:
        lc = c.lower()
        if "createdat" in lc or "created_at" in lc:
            return c
    for c, _ in cols_list:
        lc = c.lower()
        if lc.endswith("at") or lc.endswith("_at") or lc in ("time", "timestamp", "date"):
            return c
    return None


print("\n=== 5) دیف سطح ردیف — جداول محتوایی (≤۶۰ ردیف) ===")
any_content_diff = False
for t in sorted(ta & tb):
    if t in diffs and True:
        pass
    try:
        ca = a.execute(f'SELECT COUNT(*) FROM "{t}"').fetchone()[0]
        cb = b.execute(f'SELECT COUNT(*) FROM "{t}"').fetchone()[0]
        if max(ca, cb) > 60:
            continue
        ra, rb = rows_dict(a, t, cols(a, t)), rows_dict(b, t, cols(b, t))
        only_a = sorted(set(ra) - set(rb), key=str)
        only_b = sorted(set(rb) - set(ra), key=str)
        changed = []
        for k in sorted(set(ra) & set(rb), key=str):
            da, na = ra[k]
            db_, nb = rb[k]
            common = [c for c in na if c in nb]
            diff_cols = [c for c in common if da.get(c) != db_.get(c)]
            if diff_cols:
                changed.append((k, diff_cols, da, db_))
        if not (only_a or only_b or changed):
            continue
        any_content_diff = True
        print(f"\n  ── {t}: فقط-v3={len(only_a)} فقط-v4={len(only_b)} تغییر‌یافته={len(changed)}")
        for k in only_a[:4]:
            print(f"     فقط در v3: id={k}")
        for k in only_b[:4]:
            print(f"     فقط در v4: id={k}")
        for k, dc, da, db_ in changed[:5]:
            preview = "; ".join(f"{c}: «{da.get(c)}»→«{db_.get(c)}»" for c in dc[:3])
            print(f"     تغییر id={k}: {preview}")
    except Exception as e:
        print(f"\n  ── {t}: خطا — {e}")
if not any_content_diff:
    print("  (هیچ جدول محتوایی تفاوت ردیفی ندارد)")

print("\n=== 6) جداول لاگ/حجمی — آخرین فعالیت ===")
for t in sorted(ta & tb):
    ca = a.execute(f'SELECT COUNT(*) FROM "{t}"').fetchone()[0]
    cb = b.execute(f'SELECT COUNT(*) FROM "{t}"').fetchone()[0]
    if max(ca, cb) <= 60:
        continue
    cl = timecol(cols(a, t)) or timecol(cols(b, t))
    la = lb = "—"
    if cl:
        try:
            la = str(a.execute(f'SELECT MAX("{cl}") FROM "{t}"').fetchone()[0])[:19]
            lb = str(b.execute(f'SELECT MAX("{cl}") FROM "{t}"').fetchone()[0])[:19]
        except Exception:
            pass
    print(f"  {t:<20} v3:{ca:>5} (آخرین: {la})   v4:{cb:>5} (آخرین: {lb})")

print("\n=== 7) صحت fileUrl مسیرها نسبت به فایل‌های فعلی public ===")
for label, con in (("v3", a), ("v4", b)):
    try:
        urls = [r[0] for r in con.execute("SELECT fileUrl FROM Track WHERE fileUrl IS NOT NULL")]
        missing = [u for u in urls if not os.path.exists(os.path.join("/home/z/my-project/public", u.lstrip("/")))]
        print(f"  v{label}: {len(urls)} مسیر | بدون فایل: {missing or 'هیچ'}")
    except Exception as e:
        print(f"  {label}: خطا — {e}")

a.close(); b.close()
print("\nپایان مقایسه — هیچ‌کدام از فایل‌ها تغییر نکردند.")
