#!/usr/bin/env python3
"""Parse SQLite WAL frames and dump every version of the Setting row for pageHeroes.

WAL format: 32-byte header, then frames: 24-byte frame header + one page (page size from db header).
We scan each frame's raw bytes for b'pageHeroes' and print the surrounding record bytes
(the SQLite record contains key + value as adjacent serial fields).
"""
import sys

WAL = "/home/z/my-project/db/custom.db-wal"
DB = "/home/z/my-project/db/custom.db"

with open(DB, "rb") as f:
    page_size = int.from_bytes(f.read(18)[16:18], "big")
if page_size == 1:
    page_size = 65536
print(f"page size: {page_size}")

with open(WAL, "rb") as f:
    data = f.read()

print(f"wal size: {len(data)}")

# Scan every possible frame offset (24 + pageSize stride) plus brute scan whole file
found = 0
i = 0
results = []
while True:
    idx = data.find(b"pageHeroes", i)
    if idx < 0:
        break
    i = idx + 1
    # dump a window around each hit
    start = max(0, idx - 16)
    end = min(len(data), idx + 700)
    chunk = data[start:end]
    # try to find a JSON array in the chunk
    txt = chunk.decode("utf-8", "replace")
    results.append((idx, txt))
    found += 1

print(f"hits: {found}")
seen = set()
for idx, txt in results:
    # extract printable-ish JSON fragments
    j = txt.find('[')
    frag = txt[j : j + 400] if j >= 0 else txt[:200]
    key = frag[:80]
    if key in seen:
        continue
    seen.add(key)
    print(f"--- offset {idx} ---")
    print(frag)
