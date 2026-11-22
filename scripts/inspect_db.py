#!/usr/bin/env python3
"""Inspect DB: peak names with ZWNJ, tracks, test track."""
import sqlite3, json

con = sqlite3.connect("/home/z/my-project/db/custom.db")
cur = con.cursor()

print("== Peaks with علم or ZWNJ in name ==")
for name, in cur.execute("SELECT name FROM Peak"):
    marks = []
    if "\u200c" in name:
        marks.append("ZWNJ")
    if " " in name:
        marks.append("SPACE")
    if "علم" in name or marks:
        print(repr(name), marks)

print("\n== All tracks ==")
for row in cur.execute("SELECT id, name, distanceKm, peakName, programSlug, reportSlug, published, featured, length(pointsJson) FROM Track"):
    print(row)

print("\n== Parking locations (non-empty) ==")
for tid, name, pj in cur.execute("SELECT id, name, parkingLocationJson FROM Track"):
    if pj and pj.strip() not in ("", "{}"):
        print(tid, name, pj[:200])

print("\n== Peak track counts ==")
for row in cur.execute("SELECT peakName, COUNT(*), GROUP_CONCAT(distanceKm) FROM Track WHERE published=1 AND peakName != '' GROUP BY peakName"):
    print(row)
con.close()
