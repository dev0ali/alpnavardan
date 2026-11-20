#!/usr/bin/env python3
"""Remove the `difficulty` line from Peak seed objects (lines known from grep)."""
import re

path = "/home/z/my-project/prisma/seed.ts"
with open(path, encoding="utf-8") as f:
    lines = f.readlines()

# Find all lines that are exactly a `difficulty: "..."` entry
idx = [i for i, ln in enumerate(lines) if re.match(r'^\s*difficulty:\s*"[^"]*",\s*$', ln)]
print("difficulty lines found (1-based):", [i + 1 for i in idx])

# Peak objects are lines 415..532 in the file (1-based); keep only difficulty
# lines inside that range. Program (118..373) and Report (676..787) sections
# legitimately keep their difficulty column.
peak_start, peak_end = 414, 532  # 0-based inclusive
to_remove = [i for i in idx if peak_start <= i <= peak_end]
print("removing (1-based):", [i + 1 for i in to_remove])
assert len(to_remove) == 6, f"expected 6 peak difficulty lines, got {len(to_remove)}"

for i in sorted(to_remove, reverse=True):
    del lines[i]

with open(path, "w", encoding="utf-8") as f:
    f.writelines(lines)

print("done; remaining difficulty lines (1-based):")
with open(path, encoding="utf-8") as f:
    for n, ln in enumerate(f, 1):
        if re.match(r'^\s*difficulty:\s*"[^"]*",\s*$', ln):
            print(" ", n)
