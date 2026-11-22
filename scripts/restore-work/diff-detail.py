#!/usr/bin/env python3
"""Detailed key-based diff: articles by slug, settings by key, program/peak/gallery/booking details."""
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

# --- Articles by slug ---
ba = {r["slug"]: r for r in load("article")}
ca = {r["slug"]: r for r in db_rows("Article")}
print("=== ARTICLES ===")
print("backup-only slugs:", sorted(set(ba) - set(ca)))
print("current-only slugs:", sorted(set(ca) - set(ba)))
for s in sorted(set(ba) - set(ca)):
    r = ba[s]
    print(f"  + {s} | title={r['title'][:60]} | kind={r.get('kind')} | published={r.get('published')} | cover={r.get('cover')[:70]}")
for s in sorted(set(ca) - set(ba)):
    r = ca[s]
    print(f"  - {s} | title={r['title'][:60]} | kind={r.get('kind')} | published={r.get('published')}")
common = set(ba) & set(ca)
for s in sorted(common):
    if ba[s] != ca[s]:
        diffs = [k for k in ba[s] if ba[s][k] != ca[s].get(k)]
        print(f"  ~ {s}: differs in fields: {diffs}")

# --- Settings by key ---
bs = {r["key"]: r["value"] for r in load("setting")}
cs = {r["key"]: r["value"] for r in db_rows("Setting")}
print("\n=== SETTINGS ===")
print("backup-only keys:", sorted(set(bs) - set(cs)))
print("current-only keys:", sorted(set(cs) - set(bs)))
for k in sorted(set(bs) & set(cs)):
    if bs[k] != cs[k]:
        b, c = bs[k], cs[k]
        print(f"  ~ {k}: backup={b[:90]!r}... current={c[:90]!r}..." if len(b) > 90 or len(c) > 90 else f"  ~ {k}: backup={b!r} current={c!r}")

# --- Programs ---
bp = {r["id"]: r for r in load("program")}
cp = {r["id"]: r for r in db_rows("Program")}
print("\n=== PROGRAMS ===")
for pid, r in bp.items():
    if pid not in cp:
        print(f"  + MISSING: slug={r['slug']} | title={r['title'][:60]} | status={r.get('status')} | start={r.get('startISO','')[:10]}")
for pid, r in cp.items():
    if pid not in bp:
        print(f"  - CURRENT-ONLY: slug={r['slug']} | title={r['title'][:60]}")
for pid in set(bp) & set(cp):
    if bp[pid] != cp[pid]:
        diffs = [k for k in bp[pid] if bp[pid][k] != cp[pid].get(k)]
        print(f"  ~ {bp[pid]['slug']}: differs in: {diffs}")

# --- Peaks ---
bk = {r["id"]: r for r in load("peak")}
ck = {r["id"]: r for r in db_rows("Peak")}
print("\n=== PEAKS ===")
for pid, r in bk.items():
    if pid not in ck:
        print(f"  + MISSING: slug={r['slug']} | name={r['name']}")
for pid, r in ck.items():
    if pid not in bk:
        print(f"  - CURRENT-ONLY: slug={r['slug']} | name={r['name']}")

# --- Gallery images ---
bg = {r["id"]: r for r in load("galleryImage")}
cg = {r["id"]: r for r in db_rows("GalleryImage")}
print("\n=== GALLERY ===")
for gid, r in bg.items():
    if gid not in cg:
        print(f"  + MISSING: url={r['url']}")
for gid, r in cg.items():
    if gid not in bg:
        print(f"  - CURRENT-ONLY: url={r['url']}")

# --- Bookings ---
bb = {r["id"]: r for r in load("booking")}
cb = {r["id"]: r for r in db_rows("Booking")}
print("\n=== BOOKINGS ===")
for bid, r in bb.items():
    if bid not in cb:
        print(f"  + MISSING: program={r['programSlug']} | name={r['fullName']} | tracking={r['trackingCode']} | status={r['status']} | createdAt={r['createdAt'][:19]}")

conn.close()
