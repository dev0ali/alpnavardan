#!/usr/bin/env python3
"""Finish article-cards.tsx: Sparkles -> Pin in the two pinned badges."""

P = "/home/z/my-project/src/components/site/article-cards.tsx"
src = open(P, encoding="utf-8").read()

# featured card badge (keeps the Persian label line untouched)
old_feat = '<Sparkles className="size-3.5" aria-hidden="true" />'
assert src.count(old_feat) == 1, "featured badge not found"
src = src.replace(old_feat, '<Pin className="size-3.5" aria-hidden="true" />')

# grid card pinned chip icon
old_chip = '<Sparkles className="size-3.5" />'
assert src.count(old_chip) == 1, "grid chip not found"
src = src.replace(old_chip, '<Pin className="size-3.5" />')

assert "Sparkles" not in src, "Sparkles still present"
open(P, "w", encoding="utf-8").write(src)
print("OK - both Sparkles replaced with Pin")
