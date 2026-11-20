#!/usr/bin/env python3
"""api/programs/route.ts با حفظ CRLF — استفاده از هیدرات‌کنندهٔ مشترک program-hydrate."""
PATH = "src/app/api/programs/route.ts"

with open(PATH, encoding="utf-8", newline="") as f:
    content = f.read()

NL = "\r\n" if "\r\n" in content else "\n"


def must(old, new, desc):
    global content
    if content.count(old) != 1:
        raise SystemExit(f"FAIL {desc}: anchor count = {content.count(old)}")
    content = content.replace(old, new)
    print(f"  ok: {desc}")


# ── import هیدرات‌کنندهٔ مشترک ──
must(
    'import { applyPeakAltitudes } from "@/lib/peak-altitude";',
    NL.join([
        'import { applyPeakAltitudes } from "@/lib/peak-altitude";',
        'import { hydrateProgram } from "@/lib/program-hydrate";',
    ]),
    "import hydrateProgram",
)

# ── حذف تعریف محلی hydrate (به lib مشترک منتقل شد — api/bookmarks هم می‌خواندش) ──
must(
    NL.join([
        "const hydrate = <T extends Record<string, unknown>>(r: T) => ({",
        "  ...r,",
        "  // D6: past-date programs are automatically «پایان یافته» → registration closed",
        "  status: effectiveStatus(r as unknown as { startISO: string; status: string }),",
        "  itinerary: JSON.parse(String(r.itinerary)),",
        "  meals: JSON.parse(String(r.meals)),",
        "  gear: JSON.parse(String(r.gear)),",
        "  faq: JSON.parse(String(r.faq)),",
        "  includes: JSON.parse(String(r.includes)),",
        "  excludes: JSON.parse(String(r.excludes)),",
        "  guide: JSON.parse(String(r.guide)),",
        "});",
        "",
    ]),
    "",
    "حذف hydrate محلی",
)

# ── جایگزینی فراخوانی‌ها ──
old_call = "let items = rows.map((r) => ({\r\n    ...hydrate(r),\r\n    pinned: rank.has(r.slug),\r\n  }));"
new_call = "let items = rows.map((r) => ({\r\n    ...hydrateProgram(r),\r\n    pinned: rank.has(r.slug),\r\n  }));"
if content.count(old_call) != 1:
    raise SystemExit("FAIL فراخوانی hydrate: anchor count = " + str(content.count(old_call)))
content = content.replace(old_call, new_call)
print("  ok: فراخوانی hydrateProgram")

with open(PATH, "w", encoding="utf-8", newline="") as f:
    f.write(content)
print("done")
