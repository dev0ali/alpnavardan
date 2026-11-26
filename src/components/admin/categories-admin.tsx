"use client";

/**
 * CategoryManagerDialog — مدیریت دسته‌بندی‌های «برنامه‌ها» و «گزارش سفر».
 * ردیف ساخت دستهٔ جدید دقیقاً مثل «مدیریت دسته‌بندی‌های محتوا» است، به‌علاوهٔ
 * فیلد آیکون lucide که در فیلترهای صفحه عمومی نمایش داده می‌شود؛ آیکون دسته‌های
 * موجود هم از همان دکمهٔ تصویر قابل ویرایش است. مربع کنار هر دسته مثل دیالوگ
 * مقالات آیکون برچسب با رنگ sun دارد.
 * kind: "programs" | "reports"
 */

import { createElement, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Tag, Pencil, Plus, Trash2, ImageIcon as LucideImageIcon, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { adminApi } from "@/components/admin/api";
import { ICON_CHOICES, iconFor } from "@/lib/category-icons";
import { toFa } from "@/lib/fa";
import { cn } from "@/lib/utils";

export type CategoryKind = "programs" | "reports" | "articles" | "gallery";

export interface ManagedCategoryRow {
  name: string;
  icon: string;
  count: number;
}

interface ManageProps {
  kind: CategoryKind;
}

export function CategoryManagerDialog({
  open,
  onOpenChange,
  kind,
}: ManageProps & { open: boolean; onOpenChange: (v: boolean) => void }) {
  const qc = useQueryClient();
  const [newName, setNewName] = useState("");
  const [newIcon, setNewIcon] = useState("");
  const [showNewIcons, setShowNewIcons] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState<{ type: "rename" | "icon"; name: string } | null>(null);
  const [renameName, setRenameName] = useState<Record<string, string>>({});
  const [iconValues, setIconValues] = useState<Record<string, string>>({});

  const { data } = useQuery({
    queryKey: ["admin-categories", kind],
    queryFn: () => adminApi<{ categories: ManagedCategoryRow[] }>(`/api/admin/categories/${kind}`),
  });
  const categories = data?.categories ?? [];
  const kindLabel =
    kind === "programs"
      ? "برنامه"
      : kind === "reports"
        ? "گزارش سفر"
        : kind === "gallery"
          ? "گالری تصاویر"
          : "مقاله";
  const defaultCategory = kind === "articles" ? "عمومی" : kind === "gallery" ? "سایر" : "کوهنوردی";
  /* دستهٔ پیش‌فرض — تغییر نام/حذف ندارد */
  const PROTECTED_DEFAULTS = [defaultCategory];

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ["admin-categories", kind] });
    void qc.invalidateQueries({ queryKey: ["categories", kind] });
    void qc.invalidateQueries({ queryKey: ["admin-site-menu"] });
    void qc.invalidateQueries({ queryKey: ["admin-programs"] });
    void qc.invalidateQueries({ queryKey: ["admin-reports"] });
    void qc.invalidateQueries({ queryKey: ["admin-articles"] });
    if (kind === "gallery") {
      void qc.invalidateQueries({ queryKey: ["admin-media-categories"] });
      void qc.invalidateQueries({ queryKey: ["admin-media"] });
      void qc.invalidateQueries({ queryKey: ["gallery"] });
    }
  };

  const create = async () => {
    if (!newName.trim()) {
      toast.error("نام دسته را وارد کنید.");
      return;
    }
    setBusy(true);
    const res = await adminApi(`/api/admin/categories/${kind}`, {
      method: "POST",
      body: { name: newName.trim(), icon: newIcon.trim() },
    });
    setBusy(false);
    if (!res) return;
    toast.success(`دستهٔ «${newName.trim()}» ساخته شد.`);
    setNewName("");
    setNewIcon("");
    setShowNewIcons(false);
    invalidate();
  };

  const rename = async (from: string) => {
    const to = (renameName[from] ?? "").trim();
    if (!to || to === from) {
      setDirty(null);
      return;
    }
    setBusy(true);
    const res = await adminApi(`/api/admin/categories/${kind}`, {
      method: "POST",
      body: { name: from, renameTo: to, icon: (iconValues[from] ?? "").trim() },
    });
    setBusy(false);
    if (!res) return;
    toast.success(`دستهٔ «${from}» به «${to}» تغییر نام یافت.`);
    setDirty(null);
    invalidate();
  };

  const saveIcon = async (name: string) => {
    setBusy(true);
    const res = await adminApi(`/api/admin/categories/${kind}`, {
      method: "PUT",
      body: { name, icon: (iconValues[name] ?? "").trim() },
    });
    setBusy(false);
    if (!res) return;
    toast.success(`آیکون «${name}» ذخیره شد.`);
    setDirty(null);
    invalidate();
  };

  const remove = async (name: string) => {
    const res = await adminApi(`/api/admin/categories/${kind}?name=${encodeURIComponent(name)}`, { method: "DELETE" });
    if (!res) return;
    toast.success(`دستهٔ «${name}» حذف شد.`);
    invalidate();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-[calc(100%-2rem)] min-[32rem]:max-w-md overflow-y-auto" dir="rtl">
        <DialogHeader className="text-right">
          <DialogTitle className="flex items-center gap-2 font-display text-xl text-forest-ink">
            <Tag className="size-5 text-forest" />
            دسته‌بندی‌های {kindLabel}
          </DialogTitle>
          <DialogDescription>
            دسته‌ها در فیلترهای صفحهٔ عمومی و فرم‌های همین پنل استفاده می‌شوند — حذف یا تغییر نام دسته روی رکوردهای موجود هم اعمال می‌شود.
          </DialogDescription>
        </DialogHeader>

        {/* ساخت دستهٔ جدید — با پیش‌نمایش زنده و انتخابگر آیکون */}
        <div className="space-y-2 rounded-xl border border-dashed border-line bg-sand/50 p-2.5">
          <div className="flex flex-wrap gap-2">
            <Input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="نام دستهٔ جدید — مثال: جنگل‌نوردی"
              aria-label="نام دستهٔ جدید"
              className="min-w-36 flex-1"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void create();
                }
              }}
            />
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowNewIcons((v) => !v)}
                title="انتخاب از فهرست آیکون‌ها"
                aria-label="باز کردن فهرست آیکون‌ها"
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-lg border transition-colors",
                  showNewIcons
                    ? "border-forest bg-forest text-white"
                    : "border-line bg-card text-forest-ink hover:bg-forest-tint"
                )}
              >
                {createElement(iconFor(newIcon) ?? Tag, { className: "size-4" })}
              </button>
              <Input
                value={newIcon}
                onChange={(e) => setNewIcon(e.target.value)}
                placeholder="آیکون (مثل Mountain)"
                aria-label="آیکون دستهٔ جدید"
                dir="ltr"
                className="w-36 shrink-0"
              />
            </div>
            <Button type="button" size="sm" className="shrink-0 gap-1.5" onClick={create} disabled={busy}>
              <Plus className="size-4" />
              ایجاد
            </Button>
          </div>
          {showNewIcons ? (
            <div className="scrollbar-slim grid max-h-36 grid-cols-8 gap-1 overflow-y-auto rounded-lg border border-line bg-card p-1.5">
              <button
                type="button"
                title="بدون آیکون"
                onClick={() => {
                  setNewIcon("");
                  setShowNewIcons(false);
                }}
                className={cn(
                  "flex h-8 items-center justify-center rounded-md border text-smoke transition-colors hover:bg-sand",
                  !newIcon.trim() ? "border-forest bg-forest-tint text-forest-ink" : "border-transparent"
                )}
              >
                <X className="size-3.5" />
              </button>
              {ICON_CHOICES.map((iconName) => {
                const ChoiceIcon = iconFor(iconName) ?? Tag;
                const active = iconFor(newIcon) === ChoiceIcon && newIcon.trim() !== "";
                return (
                  <button
                    key={iconName}
                    type="button"
                    title={iconName}
                    aria-label={iconName}
                    onClick={() => {
                      setNewIcon(iconName);
                      setShowNewIcons(false);
                    }}
                    className={cn(
                      "flex h-8 items-center justify-center rounded-md border transition-colors hover:bg-forest-tint",
                      active ? "border-forest bg-forest text-white" : "border-transparent text-forest-ink"
                    )}
                  >
                    {createElement(ChoiceIcon, { className: "size-4" })}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        {/* فهرست دسته‌ها */}
        <div className="scrollbar-slim max-h-[46vh] space-y-2 overflow-y-auto pl-1">
          {categories.length === 0 ? (
            <p className="rounded-lg border border-dashed border-line px-3 py-6 text-center text-xs text-smoke">
              هنوز دسته‌ای ثبت نشده است.
            </p>
          ) : (
            categories.map((c) => {
              const isRenaming = dirty?.type === "rename" && dirty.name === c.name;
              const isIconEditing = dirty?.type === "icon" && dirty.name === c.name;
              const isProtected = PROTECTED_DEFAULTS.includes(c.name);
              const pairedIcon = iconValues[c.name] ?? c.icon;
              return (
                <div key={c.name} className="rounded-xl border border-line bg-card p-2.5 shadow-card">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-sun-tint text-sun-deep"
                      title={c.icon || "بدون آیکون اختصاصی"}
                    >
                      {createElement(iconFor(isIconEditing ? pairedIcon : c.icon) ?? Tag, { className: "size-4" })}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-forest-ink">{c.name}</p>
                      <p className="text-[11px] text-smoke">
                        {c.count > 0 ? `${toFa(c.count)} مورد` : "بدون رکورد"}
                        {c.icon ? ` · ${c.icon}` : ""}
                        {isProtected ? " · دستهٔ پیش‌فرض" : ""}
                      </p>
                    </div>
                    {isRenaming ? null : (
                      <>
                        {/* آیکون */}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          title="ویرایش آیکون"
                          aria-label={`ویرایش آیکون ${c.name}`}
                          disabled={busy}
                          onClick={() => {
                            setIconValues((prev) => ({ ...prev, [c.name]: c.icon }));
                            setDirty({ type: "icon", name: c.name });
                          }}
                          className="size-8 shrink-0 rounded-lg text-smoke hover:bg-forest-tint hover:text-forest-ink"
                        >
                          <LucideImageIcon className="size-4" />
                        </Button>
                        {/* نام */}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          title="تغییر نام دسته"
                          aria-label={`تغییر نام دسته ${c.name}`}
                          disabled={busy || isProtected}
                          onClick={() => {
                            setRenameName((prev) => ({ ...prev, [c.name]: c.name }));
                            setDirty({ type: "rename", name: c.name });
                          }}
                          className="size-8 shrink-0 rounded-lg text-smoke hover:bg-forest-tint hover:text-forest-ink"
                        >
                          <Pencil className="size-4" />
                        </Button>
                        {/* حذف */}
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              title="حذف دسته"
                              aria-label={`حذف دسته ${c.name}`}
                              disabled={busy || isProtected}
                              className="size-8 shrink-0 rounded-lg text-bad hover:bg-bad-tint hover:text-bad"
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent dir="rtl">
                            <AlertDialogHeader>
                              <AlertDialogTitle className="text-forest-ink">دستهٔ «{c.name}» حذف شود؟</AlertDialogTitle>
                              <AlertDialogDescription>
                                دسته حذف می‌شود و{" "}
                                {c.count > 0 ? `${toFa(c.count)} رکورد آن` : "هر رکوردی که در آن باشد"} به دستهٔ پیش‌فرض
                                «{defaultCategory}» منتقل می‌شود.
                                رکوردها حذف نمی‌شوند.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>انصراف</AlertDialogCancel>
                              <AlertDialogAction onClick={() => void remove(c.name)} className="bg-bad text-white hover:bg-bad/90">
                                بله، حذف کن
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </>
                    )}
                  </div>

                  {/* ردیف ویرایش آیکون */}
                  {isIconEditing ? (
                    <div className="mt-2 space-y-2 border-t border-line pt-2.5">
                      <div className="flex gap-2">
                        <Input
                          value={pairedIcon}
                          onChange={(e) => setIconValues((prev) => ({ ...prev, [c.name]: e.target.value }))}
                          placeholder="نام آیکون lucide — مثل Mountain"
                          dir="ltr"
                          aria-label={`آیکون دستهٔ ${c.name}`}
                          className="flex-1"
                        />
                        <Button type="button" size="sm" className="shrink-0" onClick={() => void saveIcon(c.name)} disabled={busy}>
                          ذخیره
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="shrink-0"
                          onClick={() => setDirty(null)}
                        >
                          انصراف
                        </Button>
                      </div>
                      <div className="scrollbar-slim grid max-h-32 grid-cols-8 gap-1 overflow-y-auto rounded-lg border border-line bg-sand/40 p-1.5">
                        <button
                          type="button"
                          title="بدون آیکون"
                          onClick={() => setIconValues((prev) => ({ ...prev, [c.name]: "" }))}
                          className={cn(
                            "flex h-7 items-center justify-center rounded-md border text-smoke transition-colors hover:bg-card",
                            !pairedIcon.trim() ? "border-forest bg-forest-tint text-forest-ink" : "border-transparent"
                          )}
                        >
                          <X className="size-3.5" />
                        </button>
                        {ICON_CHOICES.map((iconName) => {
                          const ChoiceIcon = iconFor(iconName) ?? Tag;
                          const active = iconFor(pairedIcon) === ChoiceIcon && pairedIcon.trim() !== "";
                          return (
                            <button
                              key={iconName}
                              type="button"
                              title={iconName}
                              aria-label={iconName}
                              onClick={() => setIconValues((prev) => ({ ...prev, [c.name]: iconName }))}
                              className={cn(
                                "flex h-7 items-center justify-center rounded-md border transition-colors hover:bg-forest-tint",
                                active ? "border-forest bg-forest text-white" : "border-transparent text-forest-ink"
                              )}
                            >
                              {createElement(ChoiceIcon, { className: "size-4" })}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                  {/* ردیف تغییر نام */}
                  {isRenaming ? (
                    <div className="mt-2 flex gap-2 border-t border-line pt-2.5">
                      <Input
                        value={renameName[c.name] ?? ""}
                        onChange={(e) => setRenameName((prev) => ({ ...prev, [c.name]: e.target.value }))}
                        aria-label="نام تازهٔ دسته"
                        className="flex-1"
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void rename(c.name);
                          }
                        }}
                      />
                      <Button type="button" size="sm" className="shrink-0" onClick={() => void rename(c.name)} disabled={busy}>
                        تایید
                      </Button>
                      <Button type="button" variant="ghost" size="sm" className="shrink-0" onClick={() => setDirty(null)}>
                        انصراف
                      </Button>
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ── CategoryManagerButton — دکمهٔ بازکنندهٔ دیالوگ در هدرِ SectionCard ── */

export function CategoryManagerButton({ kind, label = "دسته‌بندی" }: ManageProps & { label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setOpen(true)}>
        <Tag className="size-4" />
        {label}
      </Button>
      <CategoryManagerDialog open={open} onOpenChange={setOpen} kind={kind} />
    </>
  );
}
