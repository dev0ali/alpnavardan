#!/usr/bin/env python3
"""Edit /api/reports: attach authorAvatar to every report item (member profile by full name)."""

P = "/home/z/my-project/src/app/api/reports/route.ts"
src = open(P, encoding="utf-8").read()

# 1) member query inside the Promise.all + avatar map
old1 = '''    db.rating.groupBy({
      by: ["slug"],
      where: { kind: "report" },
      _avg: { value: true },
    }),
  ]);'''
new1 = '''    db.rating.groupBy({
      by: ["slug"],
      where: { kind: "report" },
      _avg: { value: true },
    }),
    // Member profiles -> author avatar matched by full name (same as articles list)
    db.member.findMany({ select: { fullName: true, avatar: true } }),
  ]);
  const avatarOf = new Map<string, string>();
  for (const m of members) {
    if (m.fullName?.trim() && m.avatar) avatarOf.set(m.fullName.trim(), m.avatar);
  }'''
assert src.count(old1) == 1, "groupBy block not found"
src = src.replace(old1, new1)

# 2) add authorAvatar to each item
old2 = "    items: ordered.map((r) => ({ ...hydrate(r), reviewsCount: counts.get(r.slug) ?? 0, rating: avgBySlug.get(r.slug) ?? 0 })),"
new2 = '''    items: ordered.map((r) => ({
      ...hydrate(r),
      reviewsCount: counts.get(r.slug) ?? 0,
      rating: avgBySlug.get(r.slug) ?? 0,
      authorAvatar: avatarOf.get(String(r.author ?? "").trim()) ?? null,
    })),'''
assert src.count(old2) == 1, "items mapping not found"
src = src.replace(old2, new2)

open(P, "w", encoding="utf-8").write(src)
print("api/reports/route.ts updated OK")
