#!/usr/bin/env python3
"""Move calendar route: /calendar -> /programs/calendar (code refs)."""
import re, sys

ROOT = "/home/z/my-project"
ok = []

def patch(path, subs):
    with open(path, encoding="utf-8") as f:
        src = f.read()
    for old, new, cnt in subs:
        found = src.count(old)
        if found != cnt:
            print(f"FAIL {path}: expected {cnt} occurrence(s) of {old[:70]!r}, found {found}")
            sys.exit(1)
        src = src.replace(old, new)
    with open(path, "w", encoding="utf-8") as f:
        f.write(src)
    ok.append(path)

# ── 1. app-shell.tsx ─────────────────────────────────────────────
patch(f"{ROOT}/src/components/site/app-shell.tsx", [
    # legacy /calendar -> /programs/calendar rewrite (add effect next to admin one)
    (
        'if (first === "admin") navigate("/cgpanel", { replace: true });\n  }, [first]);',
        'if (first === "admin") navigate("/cgpanel", { replace: true });\n  }, [first]);\n\n'
        '  // مسیر قدیمی /calendar → /programs/calendar (زیرمجموعهٔ برنامه‌ها — بدون ری‌لود)\n'
        '  useEffect(() => {\n'
        '    if (first === "calendar") navigate("/programs/calendar", { replace: true });\n  }, [first]);',
        1,
    ),
    # programs branch: calendar is a sub-view, not a program slug
    (
        '    case "programs":\n      view = second ? <ProgramDetailView slug={second} /> : <ProgramsListView />;\n      break;',
        '    case "programs":\n      // «calendar» زیرمسیر تقویم است، نه اسلاگ برنامه\n'
        '      view = second === "calendar" ? <CalendarView /> : second ? <ProgramDetailView slug={second} /> : <ProgramsListView />;\n      break;',
        1,
    ),
    # reading-progress bar is for article-like detail pages only
    (
        '(first === "programs" || first === "reports" || first === "articles" || first === "peaks") && !!second;',
        '(first === "programs" || first === "reports" || first === "articles" || first === "peaks") &&\n    !!second && !(first === "programs" && second === "calendar");',
        1,
    ),
])

# ── 2. [slug]/page.tsx — drop calendar section, 308 to new home ──
p = f"{ROOT}/src/app/[slug]/page.tsx"
with open(p, encoding="utf-8") as f:
    src = f.read()
src2, n = re.subn(r'^\s*calendar: "[^"]*",\n', "", src, count=1, flags=re.M)
assert n == 1, "calendar section title line not found"
# redirect in generateMetadata (first fn) and page (second fn)
src3, n = re.subn(
    r'(generateMetadata\(\{ params \}.*?\n  const \{ slug \} = await params;\n)',
    r'\1\n  // تقویم سفرها زیرمجموعهٔ برنامه‌ها شد — مسیر قدیمی به‌صورت دائمی منتقل می‌شود\n'
    r'  if (slug === "calendar") permanentRedirect("/programs/calendar");\n',
    src2, count=1, flags=re.S)
assert n == 1, "generateMetadata anchor not found"
src4, n = re.subn(
    r'(export default async function TopLevelPage.*?\n  const \{ slug \} = await params;\n)',
    r'\1\n  // مسیر قدیمی تقویم → جایگاه جدید زیر برنامه‌ها\n'
    r'  if (slug === "calendar") permanentRedirect("/programs/calendar");\n',
    src3, count=1, flags=re.S)
assert n == 1, "TopLevelPage anchor not found"
with open(p, "w", encoding="utf-8") as f:
    f.write(src4)
ok.append(p)

# ── 3. programs/[slug]/page.tsx — serve /programs/calendar ───────
patch(f"{ROOT}/src/app/programs/[slug]/page.tsx", [
    (
        '  const data = await programPageData(slug);\n  if (!data) return { robots: { index: false, follow: false } };',
        '  if (slug === "calendar") return { title: "تقویم سفرها" };\n'
        '  const data = await programPageData(slug);\n  if (!data) return { robots: { index: false, follow: false } };',
        1,
    ),
    (
        '  const { slug } = await params;\n  const data = await programPageData(slug);\n  if (!data) {\n    // نشانی قدیمی',
        '  const { slug } = await params;\n\n'
        '  // «تقویم سفرها» زیرمجموعهٔ برنامه‌هاست — برنامهٔ معمولی نیست\n'
        '  if (slug === "calendar") return <AppShell initialPath="/programs/calendar" />;\n\n'
        '  const data = await programPageData(slug);\n  if (!data) {\n    // نشانی قدیمی',
        1,
    ),
])

# ── 4. home.tsx + programs-list.tsx links ─────────────────────────
patch(f"{ROOT}/src/components/views/home.tsx", [
    ('<Link href="/calendar">', '<Link href="/programs/calendar">', 1),
])
patch(f"{ROOT}/src/components/views/programs-list.tsx", [
    ('href="/calendar"\n          className="group flex', 'href="/programs/calendar"\n          className="group flex', 1),
])

# ── 5. calendar.tsx breadcrumb ───────────────────────────────────
patch(f"{ROOT}/src/components/views/calendar.tsx", [
    (
        'breadcrumbItems={[HOME_CRUMB, { label: "\u062a\u0642\u0648\u06cc\u0645 \u0633\u0641\u0631\u0647\u0627" }]}',
        'breadcrumbItems={[HOME_CRUMB, { label: "برنامه\u200cها", href: "/programs" }, { label: "\u062a\u0642\u0648\u06cc\u0645 \u0633\u0641\u0631\u0647\u0627" }]}',
        1,
    ),
])

# ── 6. site-settings.ts — default menu / footer / page-heroes hrefs ─
patch(f"{ROOT}/src/lib/site-settings.ts", [
    ('{ id: "calendar", label: "تقویم سفرها", href: "/calendar", enabled: true, children: [] },',
     '{ id: "calendar", label: "تقویم سفرها", href: "/programs/calendar", enabled: true, children: [] },', 1),
    ('{ id: "calendar", label: "تقویم برنامه سفر", href: "/calendar" },',
     '{ id: "calendar", label: "تقویم برنامه سفر", href: "/programs/calendar" },', 1),
    ('href: "/calendar",\n      eyebrow: "تقویم اعزام',
     'href: "/programs/calendar",\n      eyebrow: "تقویم اعزام', 1),
])

# ── 7. sitemap-build.ts ──────────────────────────────────────────
patch(f"{ROOT}/src/lib/sitemap-build.ts", [
    ("{ loc: `${host}/calendar` },", "{ loc: `${host}/programs/calendar` },", 1),
])

# ── 8. visit-labels.ts — label for the new nested path ───────────
patch(f"{ROOT}/src/lib/visit-labels.ts", [
    (
        '    case "programs":\n      return seg1',
        '    case "programs":\n      if (seg1 === "calendar") return "تقویم سفرها";\n      return seg1',
        1,
    ),
])

print("PATCHED:", *ok, sep="\n  ")
