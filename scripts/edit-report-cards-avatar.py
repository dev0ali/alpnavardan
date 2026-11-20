#!/usr/bin/env python3
"""Edit report-cards.tsx: show author avatar next to the byline (grid + featured cards)."""

P = "/home/z/my-project/src/components/site/report-cards.tsx"
src = open(P, encoding="utf-8").read()

BE_GHALAM = "\u0628\u0647 \u0642\u0644\u0645"  # به قلم

# 1) import InitialsAvatar
old_imp = 'import { BookmarkButton, CategoryMetaCell, tripCategoryMeta } from "@/components/site/cards";'
assert src.count(old_imp) == 1, "cards import not found"
src = src.replace(old_imp, old_imp + '\nimport { InitialsAvatar } from "@/components/site/ui-bits";')

# 2) ReportGridCard bottom row — avatar beside the byline (mirrors ArticleGridCard)
old_row = (
    '          <div className="min-w-0">\n'
    f'            <span className="block text-[10px] text-smoke">{BE_GHALAM}</span>\n'
    '            <span className="block truncate text-[13px] font-bold text-forest-ink">{report.author}</span>\n'
    '          </div>\n'
)
new_row = (
    '          <div className="flex min-w-0 items-center gap-2">\n'
    '            <InitialsAvatar\n'
    '              name={report.author}\n'
    '              size={32}\n'
    '              src={report.authorAvatar ?? undefined}\n'
    '              className="bg-forest-ink bg-none text-[11px] text-primary-foreground"\n'
    '            />\n'
    '            <div className="min-w-0">\n'
    f'              <span className="block text-[10px] text-smoke">{BE_GHALAM}</span>\n'
    '              <span className="block truncate text-[13px] font-bold text-forest-ink">{report.author}</span>\n'
    '            </div>\n'
    '          </div>\n'
)
assert src.count(old_row) == 1, "grid byline row not found"
src = src.replace(old_row, new_row)

# 3) ReportFeaturedCard byline — avatar + bold name (mirrors ArticleFeaturedCard)
old_feat = f'          <span className="text-sm text-white/75">{BE_GHALAM} {{report.author}}</span>\n'
new_feat = (
    '          <span className="inline-flex items-center gap-2 text-sm text-white/75">\n'
    '            <InitialsAvatar name={report.author} size={30} src={report.authorAvatar} className="ring-2 ring-white/25" />\n'
    f'            <span className="font-bold text-white">{BE_GHALAM} {{report.author}}</span>\n'
    '          </span>\n'
)
assert src.count(old_feat) == 1, "featured byline not found"
src = src.replace(old_feat, new_feat)

open(P, "w", encoding="utf-8").write(src)
print("report-cards.tsx updated OK")
