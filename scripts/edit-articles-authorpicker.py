#!/usr/bin/env python3
"""Refactor articles.tsx: use the shared AuthorPicker from components/admin/author-picker."""

P = "/home/z/my-project/src/components/views/admin/sections/articles.tsx"
src = open(P, encoding="utf-8").read()

# ── 1) remove the local AuthorOption / AuthorCombobox / AuthorPicker block ──
i_iface = src.find("interface AuthorOption {")
assert i_iface != -1, "AuthorOption not found"
start = src.rfind("/**", 0, i_iface)
assert start != -1, "block comment start not found"
end = src.find("function ArticleEditor({", i_iface)
assert end != -1, "ArticleEditor not found"
removed = src[start:end]
# sanity: the removed block must contain both components
assert "AuthorCombobox" in removed and "AuthorPicker" in removed and "useAuthorPicker" not in removed
src = src[:start] + src[end:]

# ── 2) replace the session/authors wiring inside ArticleEditor with the shared hook ──
old_block = '''  const me = useAuth((s) => s.user);
  const isAdmin = me?.role === "admin";
  const myRole = me?.label?.trim() || authorRoleFor(me?.role, me?.teamRole);
  const { data: authorsData } = useQuery({
    queryKey: ["admin-article-authors"],
    queryFn: () =>
      adminApi<{ authors: AuthorOption[] }>("/api/admin/articles/authors").then((d) => d?.authors ?? []),
    enabled: isAdmin,
  });
  const authors = authorsData ?? [];'''
new_block = '''  const { me, isAdmin, myRole, authors } = useAuthorPicker();'''
assert src.count(old_block) == 1, "editor wiring block not found"
src = src.replace(old_block, new_block)

# ── 3) imports ──
# lucide: drop icons only used by the extracted components
for icon in ("  Check,\n", "  ChevronsUpDown,\n", "  Lock,\n"):
    assert src.count(icon) == 1, f"icon line not found: {icon!r}"
    src = src.replace(icon, "")

# popover / command / cn / InitialsAvatar were only used by the extracted components
old_pop = 'import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";\n'
assert src.count(old_pop) == 1
src = src.replace(old_pop, "")

old_cmd = '''import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
'''
assert src.count(old_cmd) == 1
src = src.replace(old_cmd, "")

old_cn = 'import { cn } from "@/lib/utils";\n'
assert src.count(old_cn) == 1
src = src.replace(old_cn, "")

old_av = 'import { InitialsAvatar } from "@/components/site/ui-bits";\n'
assert src.count(old_av) == 1
src = src.replace(old_av, "")

# add the shared picker import right after the admin-ui import block
old_admin_ui_end = '} from "@/components/admin/admin-ui";\n'
assert src.count(old_admin_ui_end) == 1
src = src.replace(
    old_admin_ui_end,
    old_admin_ui_end + 'import { AuthorPicker, useAuthorPicker } from "@/components/admin/author-picker";\n',
)

open(P, "w", encoding="utf-8").write(src)
print("articles.tsx refactored OK")
