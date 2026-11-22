#!/usr/bin/env python3
"""
Surgical merge of the .alpbak backup (from deployment alpnavardan2.ai.studio)
into the current local DB — inserts missing user content, updates user-edited
fields, PRESERVES local fixes (avatar files, footerConfig calendar link,
homeHero webp, 82 seeded bookings, current sessions/members).

- DateTime (ISO str in backup) → epoch millis int (current storage)
- bool → int
- Single transaction + full report.
"""
import json, sqlite3, os, shutil, datetime, sys

EXTRACTED = "/home/z/my-project/scripts/restore-work/extracted"
DB = "/home/z/my-project/db/custom.db"
DB_SNAPSHOT = "/home/z/my-project/scripts/restore-work/db-before-merge.db"

def load(t):
    with open(os.path.join(EXTRACTED, "db", t + ".json"), encoding="utf-8") as f:
        return json.load(f)

manifest = json.load(open(os.path.join(EXTRACTED, "manifest.json"), encoding="utf-8"))
FIELDS = {m: info["fields"] for m, info in manifest["tables"].items()}

def iso_to_ms(v):
    if isinstance(v, (int, float)):
        return int(v)
    # 2026-10-11T23:21:37.337Z
    s = str(v).replace("Z", "+00:00")
    try:
        return int(datetime.datetime.fromisoformat(s).timestamp() * 1000)
    except ValueError:
        return None

def coerce(model, row, cols):
    """Convert a backup row to values writable into the sqlite table."""
    out = {}
    ftypes = FIELDS.get(model, {})
    for c in cols:
        if c not in row:
            continue
        v = row[c]
        t = ftypes.get(c, "String")
        if v is None:
            out[c] = None
        elif t == "DateTime":
            ms = iso_to_ms(v)
            out[c] = ms if ms is not None else v
        elif t == "Boolean":
            out[c] = 1 if v else 0
        else:
            out[c] = v
    return out

# snapshot before merge
shutil.copy2(DB, DB_SNAPSHOT)
print(f"[snapshot] {DB_SNAPSHOT} ({os.path.getsize(DB_SNAPSHOT)/1024:.0f}KB)")

conn = sqlite3.connect(DB)
conn.row_factory = sqlite3.Row
conn.execute("PRAGMA foreign_keys=OFF")

def cols_of(table):
    return [c[1] for c in conn.execute(f"PRAGMA table_info([{table}])")]

def insert_row(table, model, row, pk):
    cols = cols_of(table)
    vals = coerce(model, row, cols)
    names = ", ".join(f"[{c}]" for c in vals)
    qs = ", ".join("?" for _ in vals)
    conn.execute(f"INSERT INTO [{table}] ({names}) VALUES ({qs})", list(vals.values()))
    return row.get(pk) or row.get("slug")

report = []

# ═══ 1. Program: insert 4 missing, update image/guide on common ═══
bp = {r["id"]: r for r in load("program")}
cp = {r["id"]: dict(r) for r in conn.execute("SELECT * FROM Program")}
ins = upd = 0
for pid, r in bp.items():
    if pid not in cp:
        insert_row("Program", "program", r, "id")
        ins += 1
        report.append(f"Program INSERT {r['slug']}")
    else:
        for f in ("image", "guide"):
            if r.get(f) != cp[pid].get(f):
                conn.execute(f"UPDATE Program SET [{f}]=? WHERE id=?", (r[f], pid))
                upd += 1
                report.append(f"Program UPDATE {r['slug']}.{f}")
report.append(f"== Program: +{ins} inserted, {upd} field updates")

# ═══ 2. Peak: insert 4 missing, update image/programsCount on common ═══
bk = {r["id"]: r for r in load("peak")}
ck = {r["id"]: dict(r) for r in conn.execute("SELECT * FROM Peak")}
ins = upd = 0
for pid, r in bk.items():
    if pid not in ck:
        insert_row("Peak", "peak", r, "id")
        ins += 1
        report.append(f"Peak INSERT {r['name']}")
    else:
        for f in ("image", "programsCount"):
            if r.get(f) != ck[pid].get(f):
                conn.execute(f"UPDATE Peak SET [{f}]=? WHERE id=?", (r[f], pid))
                upd += 1
                report.append(f"Peak UPDATE {r['name']}.{f} ({ck[pid].get(f)} → {r.get(f)})")
report.append(f"== Peak: +{ins} inserted, {upd} field updates")

# ═══ 3. Article (PK slug): insert 4, update 2 edited ═══
ba = {r["slug"]: r for r in load("article")}
ca = {r["slug"]: dict(r) for r in conn.execute("SELECT * FROM Article")}
ins = upd = 0
for slug, r in ba.items():
    if slug not in ca:
        insert_row("Article", "article", r, "slug")
        ins += 1
        report.append(f"Article INSERT {slug}")
    elif r != ca[slug]:
        vals = coerce("article", r, cols_of("Article"))
        sets = ", ".join(f"[{c}]=?" for c in vals)
        conn.execute(f"UPDATE Article SET {sets} WHERE slug=?", [*vals.values(), slug])
        upd += 1
        diffs = [k for k in r if r[k] != ca[slug].get(k)]
        report.append(f"Article UPDATE {slug} ({', '.join(diffs)})")
report.append(f"== Article: +{ins} inserted, {upd} updated")

# ═══ 4. GalleryImage: insert 3 ═══
bg = {r["id"]: r for r in load("galleryImage")}
cg = {r["id"] for r in conn.execute("SELECT id FROM GalleryImage")}
ins = 0
for gid, r in bg.items():
    if gid not in cg:
        insert_row("GalleryImage", "galleryImage", r, "id")
        ins += 1
        report.append(f"GalleryImage INSERT {r['url']}")
report.append(f"== GalleryImage: +{ins} inserted")

# ═══ 5. Booking: insert 11 ═══
bbk = {r["id"]: r for r in load("booking")}
cbk = {r["id"] for r in conn.execute("SELECT id FROM Booking")}
ins = 0
for bid, r in bbk.items():
    if bid not in cbk:
        try:
            insert_row("Booking", "booking", r, "id")
            ins += 1
            report.append(f"Booking INSERT {r['programSlug']} / {r['fullName']} / {r['trackingCode']}")
        except sqlite3.IntegrityError as e:
            report.append(f"Booking SKIP {bid} ({e})")
report.append(f"== Booking: +{ins} inserted")

# ═══ 6. MemberBookmark: insert 1 ═══
bmb = {r["id"]: r for r in load("memberBookmark")}
cmb = {r["id"] for r in conn.execute("SELECT id FROM MemberBookmark")}
ins = 0
for mid_, r in bmb.items():
    if mid_ not in cmb:
        try:
            insert_row("MemberBookmark", "memberBookmark", r, "id")
            ins += 1
            report.append(f"MemberBookmark INSERT {mid_}")
        except sqlite3.IntegrityError as e:
            report.append(f"MemberBookmark SKIP {mid_} ({e})")
report.append(f"== MemberBookmark: +{ins} inserted")

# ═══ 7. Setting: homeGallery + homeSections ← backup; delete dead keys ═══
bs = {r["key"]: r["value"] for r in load("setting")}
now_ms = int(datetime.datetime.now(datetime.timezone.utc).timestamp() * 1000)
for key in ("homeGallery", "homeSections"):
    cur = conn.execute("SELECT value FROM Setting WHERE key=?", (key,)).fetchone()
    if cur and cur[0] != bs[key]:
        conn.execute("UPDATE Setting SET value=?, updatedAt=? WHERE key=?", (bs[key], now_ms, key))
        report.append(f"Setting UPDATE {key} ← backup (deployment newer)")
dead = [k for k in ("shortDescription", "fullDescription")
        if conn.execute("SELECT 1 FROM Setting WHERE key=?", (k,)).fetchone()]
for k in dead:
    conn.execute("DELETE FROM Setting WHERE key=?", (k,))
    report.append(f"Setting DELETE dead key {k}")

# ═══ 8. Logs: insert missing by id ═══
for model, table in [("auditLog", "AuditLog"), ("pageVisit", "PageVisit"),
                     ("authLog", "AuthLog"), ("weatherLog", "WeatherLog")]:
    bl = {r["id"]: r for r in load(model)}
    cl = {r["id"] for r in conn.execute(f"SELECT id FROM [{table}]")}
    ins = 0
    for lid, r in bl.items():
        if lid not in cl:
            try:
                insert_row(table, model, r, "id")
                ins += 1
            except sqlite3.IntegrityError as e:
                report.append(f"{table} SKIP {lid} ({e})")
    report.append(f"== {table}: +{ins} inserted")

conn.commit()
print("\n".join(report))

# ═══ verify counts ═══
print("\n=== POST-MERGE COUNTS ===")
for t in ["Program", "Peak", "Article", "GalleryImage", "Booking", "MemberBookmark",
          "Setting", "PageVisit", "WeatherLog", "AuditLog", "AuthLog"]:
    n = conn.execute(f"SELECT COUNT(*) FROM [{t}]").fetchone()[0]
    print(f"  {t}: {n}")

# base64 scan
import re
pat = re.compile(r"data:image/[a-zA-Z]+;base64,")
n64 = 0
for t in ["Program", "Article", "Report", "Setting", "Testimonial", "Member"]:
    for c in cols_of(t):
        try:
            n = conn.execute(f"SELECT COUNT(*) FROM [{t}] WHERE [{c}] LIKE '%data:image%base64,%'").fetchone()[0]
        except Exception:
            continue
        if n:
            print(f"  !! {t}.{c}: {n} rows with base64 (will re-migrate)")
            n64 += n
print(f"base64 rows to re-migrate: {n64}")

conn.execute("PRAGMA wal_checkpoint(TRUNCATE)")
conn.close()
print("\nDONE — merge committed & WAL checkpointed.")
