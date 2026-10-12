#!/usr/bin/env python3
"""Sync live-extracted JSON data into the local Prisma SQLite DB.

Data source: site-extract/data/*.json (extracted from the deployed site
with admin access). Full-table replace for content tables; Setting is
merged (live keys win, DB-only keys preserved).
"""
import json
import re
import sqlite3
import time
import os
import random
import string

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB = os.path.join(ROOT, "db", "custom.db")
DATA = os.path.join(ROOT, "site-extract", "data")

con = sqlite3.connect(DB)
con.row_factory = sqlite3.Row
cur = con.cursor()

# ---------- parse prisma schema for field types ----------
schema = open(os.path.join(ROOT, "prisma", "schema.prisma"), encoding="utf-8").read()
models: dict[str, dict[str, str]] = {}
for m in re.finditer(r"model (\w+) \{(.*?)\n\}", schema, re.S):
    name, body = m.group(1), m.group(2)
    fields = {}
    for line in body.split("\n"):
        line = line.strip()
        if not line or line.startswith("//") or line.startswith("/**") or line.startswith("*"):
            continue
        line = re.sub(r"///.*$", "", line)
        parts = line.split()
        if len(parts) >= 2 and re.match(r"^[a-zA-Z][a-zA-Z0-9_]*$", parts[0]) and re.match(r"^[A-Z]", parts[1]):
            fields[parts[0]] = parts[1]
    models[name] = fields

def table_cols(table: str) -> list[str]:
    return [r["name"] for r in cur.execute(f'PRAGMA table_info("{table}")')]

def to_sql(col: str, typ: str, val):
    if val is None:
        return None
    if typ == "DateTime":
        if isinstance(val, (int, float)):
            return int(val)
        if isinstance(val, str):
            m = re.match(r"^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})", val)
            if not m:
                return None
            import calendar
            y, mo, d, h, mi, s = map(int, m.groups())
            return calendar.timegm((y, mo, d, h, mi, s)) * 1000
        return None
    if isinstance(val, bool):
        return 1 if val else 0
    if isinstance(val, (dict, list)):
        return json.dumps(val, ensure_ascii=False)
    return val

def replace_table(table: str, items: list[dict], pk: str):
    cols = table_cols(table)
    typemap = models[table]
    # Track: admin API strips heavy geometry (pointsJson) — preserve existing DB geometry by id
    preserve: dict[str, dict] = {}
    if table == "Track":
        for r in cur.execute('SELECT id, pointsJson, waypointsJson FROM "Track"'):
            preserve[r["id"]] = {"pointsJson": r["pointsJson"], "waypointsJson": r["waypointsJson"]}
    n = 0
    cur.execute(f'DELETE FROM "{table}"')
    for item in items:
        if table == "Track" and item.get(pk) in preserve:
            for k, v in preserve[item[pk]].items():
                if item.get(k) in (None, "") and v:
                    item[k] = v
        item.setdefault("pointsJson", preserve.get(item.get(pk), {}).get("pointsJson") or "[]") if table == "Track" else None
        use = [c for c in cols if c in item and c != pk]
        vals = [to_sql(c, typemap.get(c, "String"), item[c]) for c in use]
        if pk in item:
            use.append(pk)
            vals.append(to_sql(pk, typemap.get(pk, "String"), item[pk]))
        else:
            continue
        q = f'INSERT INTO "{table}" ({", ".join(chr(34)+c+chr(34) for c in use)}) VALUES ({", ".join("?"*len(use))})'
        cur.execute(q, vals)
        n += 1
    return n

def load(fname: str):
    p = os.path.join(DATA, fname)
    if not os.path.exists(p):
        return None
    return json.load(open(p, encoding="utf-8"))

def items_of(doc):
    if doc is None:
        return None
    if isinstance(doc, list):
        return doc
    if isinstance(doc, dict):
        for k in ("items", "docs", "programs", "articles", "reports", "peaks", "tracks", "members", "team", "testimonials", "bookings", "comments"):
            if k in doc and isinstance(doc[k], list):
                return doc[k]
    return None

report = []

# ---------- content tables (full replace) ----------
plan = [
    ("Program", "programs.json", "id"),
    ("Peak", "peaks.json", "id"),
    ("Article", "articles.json", "slug"),
    ("Report", "reports.json", "id"),
    ("Comment", "comments.json", "id"),
    ("GalleryImage", "media.json", "id"),
    ("TeamMember", "team.json", "id"),
    ("Testimonial", "testimonials.json", "id"),
    ("Booking", "bookings.json", "id"),
    ("Track", "tracks.json", "id"),
    ("Member", "members.json", "id"),
]
users_doc = items_of(load("users.json")) or []
docs_by_member = {}
for u in users_doc:
    if isinstance(u, dict) and u.get("id") and "docs" in u:
        docs_by_member[u["id"]] = u["docs"]

for table, fname, pk in plan:
    doc = items_of(load(fname))
    if doc is None:
        report.append(f"SKIP {table} ({fname} missing)")
        continue
    if table == "Member":
        for it in doc:
            if it.get("id") in docs_by_member:
                it["docsJson"] = docs_by_member[it["id"]]
    n = replace_table(table, doc, pk)
    report.append(f"OK   {table}: {n} rows replaced")

# ---------- Newsletter (4 addresses captured from live admin panel) ----------
subs = ["final-round11@example.com", "test-news-1@example.com",
        "12345@example.com", "curl-test-1@example.com"]
cur.execute('DELETE FROM "NewsletterSubscriber"')
def cuid():
    alphabet = string.ascii_lowercase + string.digits
    return "c" + "".join(random.choice(alphabet) for _ in range(24))
now_ms = int(time.time() * 1000)
for email in subs:
    cur.execute('INSERT INTO "NewsletterSubscriber" (id, email, createdAt) VALUES (?,?,?)',
                (cuid(), email, now_ms))
report.append(f"OK   NewsletterSubscriber: {len(subs)} rows")

# ---------- Settings (merge: live wins, DB-only keys preserved) ----------
settings = load("settings.json")
live_settings = settings.get("settings", {}) if isinstance(settings, dict) else {}

# derived keys from other endpoints
home = load("home.json") or {}
if isinstance(home, dict) and "hero" in home:
    live_settings["homeHero"] = json.dumps(home["hero"], ensure_ascii=False)
if isinstance(home, dict) and isinstance(home.get("sections"), list):
    secs = [{"key": s.get("key"), "enabled": bool(s.get("enabled", True))}
            for s in home["sections"] if isinstance(s, dict) and s.get("key")]
    live_settings["homeSections"] = json.dumps(secs, ensure_ascii=False)

hg = load("home-gallery.json")
if hg is not None:
    arr = hg.get("items") if isinstance(hg, dict) else hg
    live_settings["homeGallery"] = json.dumps(arr, ensure_ascii=False)

mf = load("media_folders.json")
if mf is not None:
    arr = mf.get("folders") if isinstance(mf, dict) else mf
    live_settings["mediaFolders"] = json.dumps(arr, ensure_ascii=False)

mc = load("media_categories.json")
if mc is not None:
    arr = mc.get("categories") if isinstance(mc, dict) else mc
    if isinstance(arr, list) and arr and isinstance(arr[0], dict) and "name" in arr[0]:
        arr = [a["name"] for a in arr]
    live_settings["mediaCategories"] = json.dumps(arr, ensure_ascii=False)

ac = load("media_categories.json")  # article categories live under settings.json
# keep whatever categories live inside settings.json already

cols = table_cols("Setting")
for r in cur.execute('SELECT key FROM "Setting"'):
    k = r["key"]
    if k not in live_settings:
        report.append(f"KEEP setting key (db-only): {k}")
for k, v in live_settings.items():
    sval = json.dumps(v, ensure_ascii=False) if isinstance(v, (dict, list)) else ("" if v is None else str(v))
    cur.execute('INSERT OR REPLACE INTO "Setting" (key, value, updatedAt) VALUES (?,?,?)',
                (k, sval, now_ms))
report.append(f"OK   Setting: {len(live_settings)} keys upserted")

con.commit()

# ---------- verify ----------
print("\n".join(report))
print("\n=== final counts ===")
for t in ["Program", "Peak", "Article", "Report", "Comment", "GalleryImage",
          "TeamMember", "Testimonial", "Booking", "Track", "Member",
          "NewsletterSubscriber", "Setting"]:
    n = cur.execute(f'SELECT COUNT(*) FROM "{t}"').fetchone()[0]
    print(f"{t}: {n}")
con.close()
