#!/usr/bin/env python3
"""Show actual differing values for programs (image/guide) and settings."""
import json, sqlite3, os

EXTRACTED = "/home/z/my-project/scripts/restore-work/extracted"
DB = "/home/z/my-project/db/custom.db"

def load(t):
    with open(os.path.join(EXTRACTED, "db", t + ".json"), encoding="utf-8") as f:
        return json.load(f)

conn = sqlite3.connect(f"file:{DB}?mode=ro", uri=True)
conn.row_factory = sqlite3.Row

def db_rows(table):
    return [dict(r) for r in conn.execute(f"SELECT * FROM [{table}]")]

# --- Peaks ---
print("=== PEAKS (backup vs current) ===")
bp = {r["id"]: r for r in load("peak")}
ck = {r["id"]: r for r in db_rows("Peak")}
print("peak fields:", list(next(iter(bp.values())).keys())[:12])
for pid, r in bp.items():
    if pid not in ck:
        name_key = "name" if "name" in r else ("title" if "title" in r else list(r.keys())[1])
        print(f"  + MISSING id={pid[:10]}: {name_key}={r.get(name_key)}")
        for k, v in r.items():
            s = json.dumps(v, ensure_ascii=False) if not isinstance(v, str) else v
            print(f"      {k} = {s[:100]}")
for pid, r in ck.items():
    if pid not in bp:
        name_key = "name" if "name" in r else ("title" if "title" in r else list(r.keys())[1])
        print(f"  - CURRENT-ONLY id={pid[:10]}: {name_key}={r.get(name_key)}")
for pid in set(bp) & set(ck):
    diffs = [k for k in bp[pid] if bp[pid][k] != ck[pid].get(k)]
    if diffs:
        name_key = "name" if "name" in bp[pid] else "title"
        print(f"  ~ {bp[pid].get(name_key)}: differs in {diffs}")

# --- Program image/guide diffs ---
print("\n=== PROGRAM image/guide diffs ===")
bp = {r["id"]: r for r in load("program")}
cp = {r["id"]: r for r in db_rows("Program")}
for pid in set(bp) & set(cp):
    for field in ("image", "guide"):
        b, c = bp[pid].get(field), cp[pid].get(field)
        if b != c:
            print(f"\n  [{bp[pid]['slug']}] {field}:")
            print(f"    backup : {str(b)[:200]}")
            print(f"    current: {str(c)[:200]}")

# --- Settings diffs (full) ---
print("\n=== SETTINGS diffs (full values) ===")
bs = {r["key"]: r["value"] for r in load("setting")}
cs = {r["key"]: r["value"] for r in db_rows("Setting")}
for k in ["footerConfig", "homeGallery", "homeHero", "homeSections", "pageHeroes"]:
    b, c = bs.get(k), cs.get(k)
    if b != c:
        print(f"\n  [{k}]")
        print(f"    backup : {str(b)[:400]}")
        print(f"    current: {str(c)[:400]}")

# --- Gallery missing rows ---
print("\n=== GALLERY missing rows ===")
bg = {r["id"]: r for r in load("galleryImage")}
cg = {r["id"]: r for r in db_rows("GalleryImage")}
for gid, r in bg.items():
    if gid not in cg:
        print(f"  + {r['url']} | title={r['title'][:40]} | folder={r.get('folder')}")

conn.close()
