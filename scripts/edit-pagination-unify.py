#!/usr/bin/env python3
"""شمارندهٔ صفحه مثل /reports:
- peaks.tsx: حذف PeaksPagination اختصاصی → PaginationRTL مشترک (alwaysShow)
- programs-list.tsx: شمارنده حتی با کمتر از ۶ برنامه دیده شود (alwaysShow)
"""

def rd(p):
    return open(p, encoding="utf-8").read()

def wr_crlf(p, s):
    open(p, "w", encoding="utf-8", newline="\r\n").write(s)

# ─────────────────────────── peaks.tsx ───────────────────────────
P = "/home/z/my-project/src/components/views/peaks.tsx"
src = rd(P)

# 1) imports — ChevronLeft/ChevronRight فقط در PeaksPagination استفاده می‌شدند
old = "  ChevronDown,\n  ChevronLeft,\n  ChevronRight,\n  Map,\n  Route,\n} from \"lucide-react\";"
new = "  ChevronDown,\n  Map,\n  Route,\n} from \"lucide-react\";"
assert src.count(old) == 1, "peaks: lucide import block"
src = src.replace(old, new)

old = 'import { EmptyState, GridSkeleton, ActiveChips } from "@/components/site/ui-bits";'
new = 'import { EmptyState, GridSkeleton, ActiveChips, PaginationRTL } from "@/components/site/ui-bits";'
assert src.count(old) == 1, "peaks: ui-bits import"
src = src.replace(old, new)

# 2) حذف کامپوننت PeaksPagination (از کامنت تا انتهای تابع، قبل از fetchPeaks)
start = src.index("/** صفحه‌بندی — حتی با یک صفحه")
end = src.index("const fetchPeaks")
src = src[:start] + src[end:]

# 3) استفاده از PaginationRTL مشترک — همیشه دیده می‌شود
old = "<PeaksPagination page={currentPage} pageCount={pageCount} onChange={setPage} />"
new = "<PaginationRTL page={currentPage} totalPages={pageCount} onChange={setPage} alwaysShow />"
assert src.count(old) == 1, "peaks: pagination usage"
src = src.replace(old, new)

wr_crlf(P, src)
print("peaks.tsx OK")

# ──────────────────────── programs-list.tsx ───────────────────────
P = "/home/z/my-project/src/components/views/programs-list.tsx"
src = rd(P)

old = "<PaginationRTL page={data?.page ?? 1} totalPages={data?.totalPages ?? 1} onChange={setPage} />"
new = "<PaginationRTL page={data?.page ?? 1} totalPages={Math.max(1, data?.totalPages ?? 1)} onChange={setPage} alwaysShow />"
assert src.count(old) == 1, "programs: pagination usage"
src = src.replace(old, new)

wr_crlf(P, src)
print("programs-list.tsx OK")
