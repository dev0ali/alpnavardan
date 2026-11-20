#!/usr/bin/env python3
"""Edit reports.tsx admin section: author picked from the users list (like articles)."""

P = "/home/z/my-project/src/components/views/admin/sections/reports.tsx"
src = open(P, encoding="utf-8").read()

# ── 1) imports: drop LockedAuthorFields/useAuthorFromSession, add shared picker ──
old_imp = "  LockedAuthorFields,\n  useAuthorFromSession,\n"
assert src.count(old_imp) == 1, "admin-ui author imports not found"
src = src.replace(old_imp, "")

old_admin_ui_end = '} from "@/components/admin/admin-ui";\n'
assert src.count(old_admin_ui_end) == 1
src = src.replace(
    old_admin_ui_end,
    old_admin_ui_end + 'import { AuthorPicker, useAuthorPicker } from "@/components/admin/author-picker";\n',
)

# ── 2) ReportEditor: session hook → shared picker hook ──
old_lock = "  const authorLock = useAuthorFromSession();\n"
assert src.count(old_lock) == 1, "authorLock line not found"
src = src.replace(old_lock, "  const { me, isAdmin, myRole, authors } = useAuthorPicker();\n")

# ── 3) save payload: admin → selected author; editor → own account (locked) ──
old_save = """      author: authorLock.name,
      authorRole: authorLock.role,
"""
assert src.count(old_save) == 1, "save payload author lines not found"
new_save = """      // \u0646\u0648\u06cc\u0633\u0646\u062f\u0647 \u2014 \u0645\u062f\u06cc\u0631: \u0627\u0646\u062a\u062e\u0627\u0628\u06cc \u0627\u0632 \u0644\u06cc\u0633\u062a \u06a9\u0627\u0631\u0628\u0631\u0627\u0646\u061b \u0648\u06cc\u0631\u0627\u06cc\u0634\u06af\u0631: \u062d\u0633\u0627\u0628 \u062e\u0648\u062f\u0634 (\u0642\u0641\u0644)
      author: isAdmin ? f.author : (me?.fullName ?? f.author),
      authorRole: isAdmin ? f.authorRole : myRole,
"""
src = src.replace(old_save, new_save)

# ── 4) editor field: locked boxes → AuthorPicker (comment line above is Persian) ──
lines = src.split("\n")
idx = next(i for i, l in enumerate(lines) if "LockedAuthorFields" in l)
assert lines[idx].strip().startswith("<LockedAuthorFields")
# the line above is the outdated Persian comment — replace it too
assert lines[idx - 1].strip().startswith("{/*"), "comment line above not found"
picker_jsx = (
    "              {/* \u0646\u0648\u06cc\u0633\u0646\u062f\u0647 \u2014 \u0645\u062f\u06cc\u0631 \u0627\u0632 \u0644\u06cc\u0633\u062a \u06a9\u0627\u0631\u0628\u0631\u0627\u0646 \u0627\u0646\u062a\u062e\u0627\u0628 \u0645\u06cc\u200c\u06a9\u0646\u062f\u061b \u0648\u06cc\u0631\u0627\u06cc\u0634\u06af\u0631 \u0631\u0648\u06cc \u062e\u0648\u062f\u0634 \u0642\u0641\u0644 \u0627\u0633\u062a */}\n"
    "              <AuthorPicker\n"
    "                value={f.author}\n"
    "                authors={authors}\n"
    '                lockedName={isAdmin ? undefined : (me?.fullName ?? "")}\n'
    "                lockedRole={isAdmin ? undefined : myRole}\n"
    "                onChange={(name, role) => {\n"
    '                  set("author", name);\n'
    '                  set("authorRole", role);\n'
    "                }}\n"
    "              />"
)
lines[idx - 1 : idx + 1] = picker_jsx.split("\n")
src = "\n".join(lines)

# ── 5) new report: default author = logged-in user (like articles) ──
old_btn = '<Button size="sm" className="gap-1.5" onClick={() => { setForm(emptyForm()); setEditorOpen(true); }}>'
assert src.count(old_btn) == 1, "new-report button not found"
src = src.replace(old_btn, '<Button size="sm" className="gap-1.5" onClick={() => openNew()}>')

old_sec = """export function ReportsSection() {
  const [editorOpen, setEditorOpen] = useState(false);
  const [form, setForm] = useState<ReportForm>(emptyForm);
"""
assert src.count(old_sec) == 1, "ReportsSection head not found"
new_sec = """export function ReportsSection() {
  const [editorOpen, setEditorOpen] = useState(false);
  const [form, setForm] = useState<ReportForm>(emptyForm);
  /* \u0646\u0648\u06cc\u0633\u0646\u062f\u0647\u0654 \u067e\u06cc\u0634\u200c\u0641\u0631\u0636 \u06af\u0632\u0627\u0631\u0634 \u062c\u062f\u06cc\u062f \u2014 \u06a9\u0627\u0631\u0628\u0631 \u0648\u0627\u0631\u062f\u0634\u062f\u0647 (\u0645\u062f\u06cc\u0631 \u0628\u0639\u062f\u0627\u064b \u0645\u06cc\u200c\u062a\u0648\u0627\u0646\u062f \u062a\u063a\u06cc\u06cc\u0631\u0634 \u062f\u0647\u062f) */
  const { me, myRole } = useAuthorPicker();
  const openNew = () => {
    const f = emptyForm();
    f.author = me?.fullName ?? "";
    f.authorRole = myRole;
    setForm(f);
    setEditorOpen(true);
  };
"""
src = src.replace(old_sec, new_sec)

assert "authorLock" not in src, "authorLock still referenced"
assert "LockedAuthorFields" not in src, "LockedAuthorFields still referenced"
open(P, "w", encoding="utf-8").write(src)
print("reports.tsx admin section updated OK")
