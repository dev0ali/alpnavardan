#!/usr/bin/env python3
"""Edit /api/bookmarks: hydrateReports also attaches authorAvatar (member profile by full name)."""

P = "/home/z/my-project/src/app/api/bookmarks/route.ts"
src = open(P, encoding="utf-8").read()

# 1) destructure members + query members in Promise.all + avatar map
old1 = '''  const [rows, counts, ratings] = await Promise.all([
    db.report.findMany({ where: { slug: { in: slugs }, published: true } }),'''
new1 = '''  const [rows, counts, ratings, members] = await Promise.all([
    db.report.findMany({ where: { slug: { in: slugs }, published: true } }),'''
assert src.count(old1) == 1, "promise.all not found"
src = src.replace(old1, new1)

old2 = '''    db.rating.groupBy({
      by: ["slug"],
      where: { slug: { in: slugs }, kind: "report" },
      _avg: { value: true },
    }),
  ]);'''
new2 = '''    db.rating.groupBy({
      by: ["slug"],
      where: { slug: { in: slugs }, kind: "report" },
      _avg: { value: true },
    }),
    // Member profiles -> author avatar matched by full name (same as articles)
    db.member.findMany({ select: { fullName: true, avatar: true } }),
  ]);
  const avatarOf = new Map<string, string>();
  for (const m of members) {
    if (m.fullName?.trim() && m.avatar) avatarOf.set(m.fullName.trim(), m.avatar);
  }'''
assert src.count(old2) == 1, "groupBy block not found"
src = src.replace(old2, new2)

# 2) attach authorAvatar per report
old3 = '''        reviewsCount: countBySlug.get(r.slug) ?? 0,
        rating: avgBySlug.get(r.slug) ?? 0,
      },'''
new3 = '''        reviewsCount: countBySlug.get(r.slug) ?? 0,
        rating: avgBySlug.get(r.slug) ?? 0,
        authorAvatar: avatarOf.get(String(r.author ?? "").trim()) ?? null,
      },'''
assert src.count(old3) == 1, "report item fields not found"
src = src.replace(old3, new3)

open(P, "w", encoding="utf-8").write(src)
print("api/bookmarks/route.ts updated OK")
