#!/usr/bin/env python3
"""حذف کامل کامپوننت ProgramRating از program-detail.tsx (سند بند ۳)."""
PATH = "src/components/views/program-detail.tsx"

with open(PATH, encoding="utf-8", newline="") as f:
    lines = f.read().split("\n")

start = next(i for i, l in enumerate(lines) if "امتیازدهی به برنامه" in l and l.strip().startswith("/*"))
end = None
depth = 0
seen_open = False
for i in range(start, len(lines)):
    l = lines[i]
    if "function ProgramRating" in l:
        seen_open = True
    if seen_open:
        depth += l.count("{") - l.count("}")
        if depth == 0 and "{" in l:
            end = i
            break
assert end is not None, "end not found"
print("removing lines", start + 1, "..", end + 1)
print("first:", lines[start][:70])
print("last:", lines[end][:70])
del_end = end + 1
if del_end < len(lines) and lines[del_end].strip() == "":
    del_end += 1
del lines[start:del_end]
with open(PATH, "w", encoding="utf-8", newline="") as f:
    f.write("\n".join(lines))
print("done")
