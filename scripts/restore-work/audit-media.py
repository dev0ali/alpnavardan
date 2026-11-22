#!/usr/bin/env python3
"""Audit media images: size, DB references, and flag heavy files."""
import sqlite3, os, json

ROOT = "/home/z/my-project"
MEDIA = os.path.join(ROOT, "public", "uploads", "media")

conn = sqlite3.connect(f"file:{ROOT}/db/custom.db?mode=ro", uri=True)
conn.row_factory = sqlite3.Row

refs = {}  # path -> [where]
def add(path, where):
    if path and path.startswith("/uploads/media/"):
        refs.setdefault(path[1:], []).append(where)

# Program.image
for r in conn.execute("SELECT slug, image FROM Program"):
    add(r["image"], f"Program:{r['slug']}")
# Peak.image
for r in conn.execute("SELECT name, image FROM Peak"):
    add(r["image"], f"Peak:{r['name']}")
# Article.cover
for r in conn.execute("SELECT slug, cover FROM Article"):
    add(r["cover"], f"Article:{r['slug']}")
# Report.cover?
try:
    for r in conn.execute("SELECT slug, cover FROM Report"):
        add(r["cover"], f"Report:{r['slug']}")
except Exception: pass
# GalleryImage.url
for r in conn.execute("SELECT id, url FROM GalleryImage"):
    add(r["url"], f"Gallery:{r['id'][:8]}")
# Settings with images
for key in ["homeHero", "homeGallery", "homeSections", "footerConfig", "mediaCategories"]:
    row = conn.execute("SELECT value FROM Setting WHERE key=?", (key,)).fetchone()
    if row:
        for m in __import__("re").finditer(r'/uploads/media/[^\s"\',\]]+', row[0]):
            add(m.group(0), f"Setting:{key}")

# walk media dir
total = 0
files = []
for dirpath, _, names in os.walk(MEDIA):
    for n in names:
        p = os.path.join(dirpath, n)
        rel = os.path.relpath(p, os.path.join(ROOT, "public"))
        sz = os.path.getsize(p)
        total += sz
        files.append((sz, rel, rel in refs))

files.sort(reverse=True)
print(f"TOTAL media: {len(files)} files, {total/1024/1024:.2f} MB\n")
print(f"{'SIZE':>8}  {'REFS':>5}  PATH")
unref = []
for sz, rel, has_ref in files:
    mark = "" if has_ref else "  ← UNREFERENCED"
    if not has_ref:
        unref.append((sz, rel))
    if sz > 100_000 or not has_ref:
        print(f"{sz/1024:7.0f}KB  {len(refs.get(rel, [])):>5}  {rel}{mark}")

print(f"\nHeavy (>150KB): {sum(1 for s, r, h in files if s > 150_000)} files, "
      f"{sum(s for s, r, h in files if s > 150_000)/1024/1024:.2f} MB")
print(f"Unreferenced: {len(unref)} files, {sum(s for s, r in unref)/1024:.0f}KB")
for s, r in unref:
    print(f"   {s/1024:6.0f}KB  {r}")
