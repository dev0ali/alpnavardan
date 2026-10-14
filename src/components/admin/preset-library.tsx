"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, Library, Loader2, Pencil, Plus, Save, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AdminLoading, DeleteButton, EmptyHint, Field } from "@/components/admin/admin-ui";
import { adminApi } from "@/components/admin/api";
import { toFa } from "@/lib/fa";

/**
 * کتابخانهٔ الگوهای آماده (توصیه‌ها / خط قرمزها / سوالات متداول) —
 * دکمهٔ کنار تیتر هر باکس در ادیتور برنامه، دیالوگ فهرست الگوهای ذخیره‌شده
 * را باز می‌کند؛ هر الگو همین‌جا قابل ویرایش است و با «فراخوانی» به
 * لیست برنامهٔ در حال ساخت اضافه می‌شود (ثبت نهایی با «ذخیره» برنامه).
 */

export type PresetSection = "includes" | "excludes" | "faq" | "gear";

export interface FaqDraft {
  q: string;
  a: string;
}

/** پیش‌نویس ردیف الگوی تجهیزات — هم‌شکل GearGroup */
export interface GearDraft {
  group: string;
  items: string[];
}

interface PresetRow {
  id: string;
  section: string;
  title: string;
  items: unknown[];
  updatedAt: string;
}

export const PRESET_SECTION_FA: Record<PresetSection, string> = {
  includes: "توصیه‌ها",
  excludes: "خط قرمزها",
  faq: "سوالات متداول",
  gear: "تجهیزات",
};

const asStrings = (items: unknown[]): string[] =>
  items.map((v) => (typeof v === "string" ? v : String(v ?? "")));

const asFaq = (items: unknown[]): FaqDraft[] =>
  items
    .filter((r): r is Record<string, unknown> => typeof r === "object" && r !== null)
    .map((r) => ({ q: String(r.q ?? ""), a: String(r.a ?? "") }));

const asGear = (items: unknown[]): GearDraft[] =>
  items
    .filter((r): r is Record<string, unknown> => typeof r === "object" && r !== null)
    .map((r) => ({
      group: String(r.group ?? ""),
      items: (Array.isArray(r.items) ? r.items : []).map((v) => String(v ?? "")),
    }));

const nonEmptyCount = (section: PresetSection, items: (string | FaqDraft | GearDraft)[]): number =>
  section === "faq"
    ? (items as FaqDraft[]).filter((r) => r.q.trim()).length
    : section === "gear"
      ? (items as GearDraft[]).filter((g) => g.group.trim() && g.items.some((it) => it.trim())).length
      : (items as string[]).filter((v) => v.trim()).length;

/* ── ویرایشگر ردیف‌های یک الگو ── */
function GearItemsEditor({
  groups,
  onChange,
}: {
  groups: GearDraft[];
  onChange: (next: GearDraft[]) => void;
}) {
  return (
    <div className="space-y-2">
      {groups.map((g, gi) => (
        <div key={gi} className="rounded-xl border border-line bg-card p-2.5">
          <div className="flex items-center gap-2">
            <Input
              value={g.group}
              placeholder={`نام گروه ${toFa(gi + 1)} — مثلاً پوشاک`}
              aria-label={`نام گروه ${toFa(gi + 1)}`}
              onChange={(e) => onChange(groups.map((x, j) => (j === gi ? { ...x, group: e.target.value } : x)))}
            />
            <button
              type="button"
              onClick={() => onChange(groups.filter((_, j) => j !== gi))}
              className="grid size-8 shrink-0 place-items-center rounded-lg text-smoke transition-colors hover:bg-bad-tint hover:text-bad"
              aria-label="حذف گروه"
              title="حذف گروه"
            >
              <X className="size-4" />
            </button>
          </div>
          <div className="mt-2 space-y-1.5 border-r-2 border-forest-tint pr-3">
            {g.items.map((it, ii) => (
              <div key={ii} className="flex items-center gap-2">
                <Input
                  value={it}
                  placeholder="قلم تجهیزات"
                  aria-label={`قلم ${toFa(ii + 1)} گروه ${toFa(gi + 1)}`}
                  onChange={(e) =>
                    onChange(groups.map((x, j) => (j === gi ? { ...x, items: x.items.map((v, k) => (k === ii ? e.target.value : v)) } : x)))
                  }
                />
                <button
                  type="button"
                  onClick={() => onChange(groups.map((x, j) => (j === gi ? { ...x, items: x.items.filter((_, k) => k !== ii) } : x)))}
                  className="grid size-8 shrink-0 place-items-center rounded-lg text-smoke transition-colors hover:bg-bad-tint hover:text-bad"
                  aria-label="حذف قلم"
                  title="حذف قلم"
                >
                  <X className="size-4" />
                </button>
              </div>
            ))}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="gap-1.5 text-forest-ink"
              onClick={() => onChange(groups.map((x, j) => (j === gi ? { ...x, items: [...x.items, ""] } : x)))}
            >
              <Plus className="size-3.5" />
              افزودن قلم
            </Button>
          </div>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => onChange([...groups, { group: "", items: [""] }])}>
        <Plus className="size-4" />
        افزودن گروه
      </Button>
    </div>
  );
}

function PresetItemsEditor({
  section,
  items,
  onChange,
}: {
  section: PresetSection;
  items: (string | FaqDraft | GearDraft)[];
  onChange: (next: (string | FaqDraft | GearDraft)[]) => void;
}) {
  if (section === "gear") {
    return <GearItemsEditor groups={items as GearDraft[]} onChange={onChange as (next: GearDraft[]) => void} />;
  }
  if (section === "faq") {
    const rows = items as FaqDraft[];
    return (
      <div className="space-y-2">
        {rows.map((row, i) => (
          <div key={i} className="rounded-xl border border-line bg-card p-2.5">
            <div className="flex items-center gap-2">
              <Input
                value={row.q}
                placeholder={`پرسش ${toFa(i + 1)}`}
                aria-label={`پرسش ${toFa(i + 1)}`}
                onChange={(e) => onChange(rows.map((r, j) => (j === i ? { ...r, q: e.target.value } : r)))}
              />
              <button
                type="button"
                onClick={() => onChange(rows.filter((_, j) => j !== i))}
                className="grid size-8 shrink-0 place-items-center rounded-lg text-smoke transition-colors hover:bg-bad-tint hover:text-bad"
                aria-label="حذف پرسش"
                title="حذف پرسش"
              >
                <X className="size-4" />
              </button>
            </div>
            <Textarea
              rows={2}
              value={row.a}
              placeholder="پاسخ"
              aria-label={`پاسخ پرسش ${toFa(i + 1)}`}
              className="mt-2 resize-none"
              onChange={(e) => onChange(rows.map((r, j) => (j === i ? { ...r, a: e.target.value } : r)))}
            />
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => onChange([...rows, { q: "", a: "" }])}>
          <Plus className="size-4" />
          افزودن پرسش
        </Button>
      </div>
    );
  }
  const rows = items as string[];
  return (
    <div className="space-y-2">
      {rows.map((it, i) => (
        <div key={i} className="flex items-center gap-2">
          <Input
            value={it}
            placeholder={`ردیف ${toFa(i + 1)}`}
            aria-label={`ردیف ${toFa(i + 1)}`}
            onChange={(e) => onChange(rows.map((v, j) => (j === i ? e.target.value : v)))}
          />
          <button
            type="button"
            onClick={() => onChange(rows.filter((_, j) => j !== i))}
            className="grid size-8 shrink-0 place-items-center rounded-lg text-smoke transition-colors hover:bg-bad-tint hover:text-bad"
            aria-label="حذف ردیف"
            title="حذف ردیف"
          >
            <X className="size-4" />
          </button>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => onChange([...rows, ""])}>
        <Plus className="size-4" />
        افزودن ردیف
      </Button>
    </div>
  );
}

/* ── دیالوگ کتابخانه ── */
function PresetLibraryDialog({
  section,
  open,
  onOpenChange,
  currentItems,
  onApply,
}: {
  section: PresetSection;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  /** ردیف‌های فعلی برنامه — برای «ذخیره لیست فعلی به‌عنوان الگو» */
  currentItems: (string | FaqDraft | GearDraft)[];
  /** فراخوانی الگو در برنامه (افزودن ردیف‌ها) */
  onApply: (items: (string | FaqDraft | GearDraft)[]) => void;
}) {
  const qc = useQueryClient();
  const label = PRESET_SECTION_FA[section];
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftItems, setDraftItems] = useState<(string | FaqDraft | GearDraft)[]>([]);
  const [saving, setSaving] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [savingCurrent, setSavingCurrent] = useState(false);

  const { data: presets, isPending } = useQuery({
    queryKey: ["content-presets", section],
    queryFn: () =>
      adminApi<{ items: PresetRow[] }>(`/api/admin/presets?section=${section}`).then((d) => d?.items ?? []),
    enabled: open,
  });
  const rows = presets ?? [];
  const invalidate = () => void qc.invalidateQueries({ queryKey: ["content-presets", section] });

  const startEdit = (p: PresetRow | null) => {
    if (!p) {
      setEditingId("new");
      setDraftTitle("");
      setDraftItems(section === "faq" ? [{ q: "", a: "" }] : section === "gear" ? [{ group: "", items: [""] }] : [""]);
      return;
    }
    setEditingId(p.id);
    setDraftTitle(p.title);
    setDraftItems(section === "faq" ? asFaq(p.items) : section === "gear" ? asGear(p.items) : asStrings(p.items));
  };
  const cancelEdit = () => {
    setEditingId(null);
    setDraftTitle("");
    setDraftItems([]);
  };

  const saveDraft = async () => {
    if (draftTitle.trim().length < 2) {
      toast.error("عنوان الگو را وارد کنید (دست‌کم ۲ نویسه).");
      return;
    }
    if (nonEmptyCount(section, draftItems) === 0) {
      toast.error("الگو باید دست‌کم یک ردیف پر داشته باشد.");
      return;
    }
    setSaving(true);
    const out =
      editingId === "new"
        ? await adminApi<{ item: PresetRow }>("/api/admin/presets", {
            method: "POST",
            body: { section, title: draftTitle.trim(), items: draftItems },
          })
        : await adminApi("/api/admin/presets", {
            method: "PUT",
            body: { id: editingId, title: draftTitle.trim(), items: draftItems },
          });
    setSaving(false);
    if (!out) return;
    toast.success(editingId === "new" ? "الگوی جدید ذخیره شد." : "الگو به‌روزرسانی شد.");
    cancelEdit();
    invalidate();
  };

  const removePreset = async (p: PresetRow) => {
    const res = await adminApi(`/api/admin/presets?id=${encodeURIComponent(p.id)}`, { method: "DELETE" });
    if (!res) return;
    toast.success(`الگوی «${p.title}» حذف شد.`);
    if (editingId === p.id) cancelEdit();
    invalidate();
  };

  const saveCurrentAsPreset = async () => {
    if (newTitle.trim().length < 2) {
      toast.error("برای ذخیره، عنوان الگو را وارد کنید.");
      return;
    }
    if (nonEmptyCount(section, currentItems) === 0) {
      toast.error("لیست فعلی برنامه خالی است — چیزی برای ذخیره نیست.");
      return;
    }
    setSavingCurrent(true);
    const out = await adminApi("/api/admin/presets", {
      method: "POST",
      body: { section, title: newTitle.trim(), items: currentItems },
    });
    setSavingCurrent(false);
    if (!out) return;
    toast.success(`لیست فعلی به‌عنوان الگوی «${newTitle.trim()}» ذخیره شد.`);
    setNewTitle("");
    invalidate();
  };

  const apply = (p: PresetRow) => {
    const items = section === "faq" ? asFaq(p.items) : section === "gear" ? asGear(p.items) : asStrings(p.items);
    onApply(items);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" className="max-w-[560px] max-h-[88vh] overflow-y-auto">
        <DialogHeader className="text-right">
          <DialogTitle className="text-forest-ink">الگوهای آمادهٔ {label}</DialogTitle>
          <DialogDescription>
            یک الگو را فراخوانی کنید تا ردیف‌هایش به برنامه اضافه شود، یا الگوها را همین‌جا ویرایش کنید.
          </DialogDescription>
        </DialogHeader>

        {/* ذخیره لیست فعلی برنامه به‌عنوان الگوی جدید */}
        {nonEmptyCount(section, currentItems) > 0 ? (
          <div className="rounded-xl border border-dashed border-forest/40 bg-forest-tint/40 p-3">
            <p className="text-xs font-bold text-forest-ink">
              ذخیره لیست فعلی برنامه ({toFa(nonEmptyCount(section, currentItems))} ردیف) به‌عنوان الگو
            </p>
            <div className="mt-2 flex gap-2">
              <Input
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="عنوان الگوی جدید…"
                aria-label="عنوان الگوی جدید"
                className="h-9 bg-card"
              />
              <Button size="sm" className="h-9 shrink-0 gap-1.5" onClick={() => void saveCurrentAsPreset()} disabled={savingCurrent}>
                {savingCurrent ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                ذخیره
              </Button>
            </div>
          </div>
        ) : null}

        {isPending ? (
          <AdminLoading label="در حال بارگذاری الگوها…" />
        ) : rows.length === 0 && editingId !== "new" ? (
          <EmptyHint icon={Library} title="هنوز الگویی ذخیره نشده است." desc="با دکمهٔ «الگوی جدید» اولین الگو را بسازید." />
        ) : (
          <div className="space-y-2.5">
            {rows.map((p) => {
              const count =
                section === "faq" ? asFaq(p.items).length : section === "gear" ? asGear(p.items).length : asStrings(p.items).length;
              const editing = editingId === p.id;
              return (
                <div key={p.id} className="rounded-xl border border-line bg-card p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="min-w-0 flex-1 text-sm font-extrabold text-forest-ink">{p.title}</p>
                    <span className="rounded-full bg-sand px-2.5 py-0.5 text-[11px] font-bold text-smoke tabular-fa">
                      {toFa(count)} {section === "gear" ? "گروه" : "ردیف"}
                    </span>
                    {!editing ? (
                      <>
                        <Button size="sm" className="h-8 gap-1.5 text-xs" onClick={() => apply(p)}>
                          <Download className="size-3.5" />
                          فراخوانی
                        </Button>
                        <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs" onClick={() => startEdit(p)}>
                          <Pencil className="size-3.5" />
                          ویرایش
                        </Button>
                        <DeleteButton onConfirm={() => void removePreset(p)} message={`الگوی «${p.title}» حذف می‌شود. مطمئنید؟`} />
                      </>
                    ) : null}
                  </div>
                  {editing ? (
                    <div className="mt-3 space-y-2.5 border-t border-line pt-3">
                      <Field label="عنوان الگو">
                        <Input value={draftTitle} onChange={(e) => setDraftTitle(e.target.value)} placeholder="عنوان الگو…" />
                      </Field>
                      <PresetItemsEditor section={section} items={draftItems} onChange={setDraftItems} />
                      <div className="flex gap-2">
                        <Button size="sm" className="gap-1.5" onClick={() => void saveDraft()} disabled={saving}>
                          {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                          ذخیره الگو
                        </Button>
                        <Button size="sm" variant="ghost" onClick={cancelEdit} disabled={saving}>
                          انصراف
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}

        {editingId === "new" ? (
          <div className="rounded-xl border border-forest/40 bg-card p-3">
            <p className="mb-2 text-sm font-extrabold text-forest-ink">الگوی جدید</p>
            <div className="space-y-2.5">
              <Field label="عنوان الگو">
                <Input value={draftTitle} onChange={(e) => setDraftTitle(e.target.value)} placeholder="مثلاً الگوی صعود زمستانی…" />
              </Field>
              <PresetItemsEditor section={section} items={draftItems} onChange={setDraftItems} />
              <div className="flex gap-2">
                <Button size="sm" className="gap-1.5" onClick={() => void saveDraft()} disabled={saving}>
                  {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                  ذخیره الگو
                </Button>
                <Button size="sm" variant="ghost" onClick={cancelEdit} disabled={saving}>
                  انصراف
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => startEdit(null)}>
            <Plus className="size-4" />
            الگوی جدید
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}

/* ── دکمهٔ کنار تیتر باکس (الگوهای آماده) ── */
export function PresetLibraryButton({
  section,
  currentItems,
  onApply,
}: {
  section: PresetSection;
  currentItems: (string | FaqDraft | GearDraft)[];
  onApply: (items: (string | FaqDraft | GearDraft)[]) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" size="sm" className="gap-1.5 text-xs" onClick={() => setOpen(true)}>
        <Library className="size-4" />
        الگوهای آماده
      </Button>
      {open ? (
        <PresetLibraryDialog
          section={section}
          open={open}
          onOpenChange={setOpen}
          currentItems={currentItems}
          onApply={onApply}
        />
      ) : null}
    </>
  );
}
