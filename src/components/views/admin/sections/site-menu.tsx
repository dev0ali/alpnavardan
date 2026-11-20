"use client";

import { useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  ListTree,
  Lock,
  MousePointerClick,
  Pencil,
  Plus,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DeleteButton,
  EmptyHint,
  MiniIconBtn,
  SectionCard,
  TextField,
  useExclusiveOpen,
} from "@/components/admin/admin-ui";
import {
  DEFAULT_SITE_MENU,
  type MenuSideButtons,
  type SiteMenuChild,
  type SiteMenuItem,
} from "@/lib/site-settings";
import { cn } from "@/lib/utils";

const newId = () =>
  typeof globalThis.crypto?.randomUUID === "function"
    ? globalThis.crypto.randomUUID()
    : `m-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

const blankChild = (): SiteMenuChild => ({ id: newId(), label: "", href: "", enabled: true });
const blankItem = (): SiteMenuItem => ({ ...blankChild(), children: [] });

/** JSON ذخیره‌شده — آرایهٔ خالی واقعی یعنی «منوی خالی»؛ خالی/خراب یعنی پیش‌فرض. */
export function loadStoredMenu(raw: string | undefined | null): SiteMenuItem[] {
  if (!raw) return DEFAULT_SITE_MENU.map((m) => ({ ...m, children: m.children.map((c) => ({ ...c })) }));
  try {
    const v = JSON.parse(raw);
    if (!Array.isArray(v)) return DEFAULT_SITE_MENU;
    return v as SiteMenuItem[];
  } catch {
    return DEFAULT_SITE_MENU;
  }
}

/* ── دیالوگ ویرایش «دکمه‌های کنار منو» — سه سوییچ جستجو/تم/علاقه‌مندی ── */

function MenuSideButtonsDialog({
  initial,
  onSave,
  onClose,
}: {
  initial: MenuSideButtons;
  onSave: (next: MenuSideButtons) => void;
  onClose: () => void;
}) {
  const [search, setSearch] = useState(initial.search);
  const [theme, setTheme] = useState(initial.theme);
  const [favorites, setFavorites] = useState(initial.favorites);

  const rows: { key: keyof MenuSideButtons; label: string; desc: string }[] = [
    {
      key: "search",
      label: "آیکون جستجوی در نوار منو",
      desc: "دکمهٔ ذره‌بین کنار نوار منو (دسکتاپ) و ردیف «جستجو در سایت» در منوی موبایل. پیش‌فرض: خاموش.",
    },
    {
      key: "theme",
      label: "آیکون تم روز و شب",
      desc: "دکمهٔ تغییر پوستهٔ روشن/تاریک کنار نوار منو. پیش‌فرض: روشن.",
    },
    {
      key: "favorites",
      label: "آیکون علاقه‌مندی‌ها",
      desc: "دکمهٔ قلب کنار نوار منو. خاموش = نشان قلب روی همهٔ کارت‌های سایت هم مخفی می‌شود. پیش‌فرض: روشن.",
    },
  ];
  const valueOf = { search, theme, favorites } as MenuSideButtons;
  const setValueOf = { search: setSearch, theme: setTheme, favorites: setFavorites };

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[85vh] max-w-[calc(100%-2rem)] min-[32rem]:max-w-md overflow-y-auto" dir="rtl">
        <DialogHeader className="text-right">
          <DialogTitle className="font-display text-xl text-forest-ink">دکمه‌های کنار منو</DialogTitle>
        </DialogHeader>
        <div className="space-y-2.5">
          {rows.map((r) => (
            <div key={r.key} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-card px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="text-xs font-bold text-forest-ink">{r.label}</p>
                <p className="text-[11px] leading-4 text-smoke">{r.desc}</p>
              </div>
              <Switch
                checked={valueOf[r.key]}
                onCheckedChange={setValueOf[r.key]}
                aria-label={r.label}
              />
            </div>
          ))}
          <p className="rounded-xl bg-sand px-3 py-2.5 text-[11px] leading-5 text-smoke">
            جایگاه این باکس ثابت است و در فهرست منو جابه‌جا نمی‌شود؛ فقط تنظیمات دکمه‌ها از همین پنجره تغییر می‌کند.
          </p>
        </div>
        <DialogFooter className="gap-2">
          <Button type="button" className="min-w-28" onClick={() => onSave({ search, theme, favorites })}>
            ذخیره
          </Button>
          <Button type="button" variant="ghost" onClick={onClose}>
            انصراف
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ── دیالوگ ویرایش آیتم — متن، لینک، فعال/غیرفعال + مدیریت زیرمنوها (فقط سطح اول) ── */

function MenuItemDialog({
  initial,
  isChild,
  create,
  pages,
  onSave,
  onClose,
}: {
  initial: SiteMenuItem | SiteMenuChild;
  /** true = زیرمنو: بخش مدیریت زیرمنو ندارد و دکمهٔ «+» هم ندارد */
  isChild: boolean;
  /** true = حالت افزودن (تیتر «افزودن…»)؛ false = ویرایش */
  create: boolean;
  /** صفحات آمادهٔ سایت — کلیک روی هرکدام، لینک (و متن خالی) را پر می‌کند */
  pages: { label: string; href: string }[];
  onSave: (item: SiteMenuItem | SiteMenuChild) => void;
  onClose: () => void;
}) {
  const [label, setLabel] = useState(initial.label);
  const [href, setHref] = useState(initial.href);
  const [enabled, setEnabled] = useState(initial.enabled);
  const [kids, setKids] = useState<SiteMenuChild[]>(
    !isChild ? ((initial as SiteMenuItem).children ?? []).map((c) => ({ ...c })) : []
  );
  const [kidEditing, setKidEditing] = useState<{ kid: SiteMenuChild; index: number } | null>(null);

  const moveKid = (i: number, dir: -1 | 1) => {
    const t = i + dir;
    if (t < 0 || t >= kids.length) return;
    const next = [...kids];
    [next[i], next[t]] = [next[t], next[i]];
    setKids(next);
  };

  const save = () => {
    if (!label.trim()) {
      toast.error("متن منو الزامی است.");
      return;
    }
    if (!href.trim()) {
      toast.error("لینک منو الزامی است.");
      return;
    }
    onSave(
      isChild
        ? { ...initial, label: label.trim(), href: href.trim(), enabled }
        : { ...initial, label: label.trim(), href: href.trim(), enabled, children: kids }
    );
  };

  return (
    <>
      <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
        <DialogContent className="max-h-[85vh] max-w-[calc(100%-2rem)] min-[32rem]:max-w-md overflow-y-auto" dir="rtl">
          <DialogHeader className="text-right">
            <DialogTitle className="font-display text-xl text-forest-ink">
              {create ? (isChild ? "افزودن زیرمنو" : "افزودن آیتم منو") : isChild ? "ویرایش زیرمنو" : "ویرایش آیتم منو"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <TextField label="متن منو" value={label} onChange={setLabel} placeholder="مثلاً برنامه‌ها" />
            <TextField
              label="لینک منو"
              value={href}
              onChange={setHref}
              placeholder="/programs"
              dir="ltr"
              hint="مسیر داخلی مثل /programs یا آدرس کامل مثل https://…"
            />
            {pages.length > 0 && (
              <div className="space-y-1.5 rounded-xl border border-line bg-sand/60 p-3">
                <p className="text-xs font-bold text-forest-ink">صفحات سایت — برای پرشدن خودکار لینک کلیک کنید</p>
                <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
                  {pages.map((pg) => (
                    <button
                      key={pg.href}
                      type="button"
                      onClick={() => {
                        setHref(pg.href);
                        if (!label.trim()) setLabel(pg.label);
                      }}
                      className="rounded-full border border-line bg-card px-2.5 py-1 text-[11px] font-bold text-forest-ink hover:bg-forest-tint/60 transition-colors"
                    >
                      {pg.label}
                    </button>
                  ))}
                </div>
                <p className="text-[10.5px] leading-4 text-smoke">
                  صفحات ساخته‌شده در «مقالات و صفحات ← صفحات» هم در این فهرست دیده می‌شوند.
                </p>
              </div>
            )}
            <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-card px-3.5 py-2.5">
              <div>
                <p className="text-xs font-bold text-forest-ink">نمایش در منو</p>
                <p className="text-[11px] leading-4 text-smoke">خاموش = در سایت نمایش داده نمی‌شود.</p>
              </div>
              <Switch checked={enabled} onCheckedChange={setEnabled} aria-label="نمایش در منو" />
            </div>
            {!isChild && (
              <div className="space-y-2 rounded-xl border border-line bg-sand/60 p-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-forest-ink">زیرمنوها</p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="gap-1"
                    onClick={() => setKidEditing({ kid: blankChild(), index: -1 })}
                  >
                    <Plus className="size-3.5" />
                    افزودن زیرمنو
                  </Button>
                </div>
                {kids.length === 0 ? (
                  <p className="text-[11px] text-smoke">زیرمنویی ثبت نشده است.</p>
                ) : (
                  kids.map((k, i) => (
                    <div key={k.id} className="flex items-center gap-2 rounded-lg border border-line bg-card p-2">
                      <div className="min-w-0 flex-1">
                        <p className={cn("truncate text-[13px] font-bold", k.enabled ? "text-forest-ink" : "text-smoke line-through")}>
                          {k.label || "بدون عنوان"}
                        </p>
                        <p className="truncate text-[11px] text-smoke" dir="auto">{k.href}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-0.5">
                        <DeleteButton
                          title="حذف زیرمنو"
                          message={`زیرمنوی «${k.label}» حذف می‌شود. مطمئنید؟`}
                          onConfirm={() => setKids(kids.filter((_, j) => j !== i))}
                        />
                        <MiniIconBtn icon={Pencil} title="ویرایش زیرمنو" onClick={() => setKidEditing({ kid: { ...k }, index: i })} />
                        <MiniIconBtn icon={ChevronUp} title="انتقال به بالا" disabled={i === 0} onClick={() => moveKid(i, -1)} />
                        <MiniIconBtn icon={ChevronDown} title="انتقال به پایین" disabled={i === kids.length - 1} onClick={() => moveKid(i, 1)} />
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" onClick={save} className="min-w-28">
              ذخیره
            </Button>
            <Button type="button" variant="ghost" onClick={onClose}>
              انصراف
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {kidEditing && (
        <MenuItemDialog
          initial={kidEditing.kid}
          isChild
          create={kidEditing.index < 0}
          pages={pages}
          onClose={() => setKidEditing(null)}
          onSave={(saved) => {
            const kid = saved as SiteMenuChild;
            setKids(kidEditing.index < 0 ? [...kids, kid] : kids.map((k, j) => (j === kidEditing.index ? kid : k)));
            setKidEditing(null);
          }}
        />
      )}
    </>
  );
}

/* ── مدیر منوی سایت — باکس «منوی سایت» پایین بخش صفحه اصلی.
      کنترل‌شده (مثل SectionsManager): تغییرها فقط در state والد می‌نشینند و
      با دکمهٔ «ذخیره تغییرات» صفحه اصلی در سایت اعمال می‌شوند. ── */

export function SiteMenuManager({
  items,
  pages = [],
  sideButtons,
  onSideButtonsChange,
  onChange,
}: {
  items: SiteMenuItem[];
  /** صفحات آمادهٔ سایت (اصلی + ایستا + دستی) — برای انتخاب سریع لینک در دیالوگ */
  pages?: { label: string; href: string }[];
  /** دکمه‌های کنار منو (جستجو/تم/علاقه‌مندی) — باکس ثابت بالای آیتم «صفحه اصلی» */
  sideButtons: MenuSideButtons;
  onSideButtonsChange: (v: MenuSideButtons) => void;
  onChange: (items: SiteMenuItem[]) => void;
}) {
  const [editing, setEditing] = useState<{ item: SiteMenuItem | SiteMenuChild; parentId: string | null; create: boolean } | null>(null);
  const [sideEditing, setSideEditing] = useState(false);
  const [open, setOpen] = useExclusiveOpen("site-customize");

  const list = items;

  /** خلاصهٔ وضعیت سه دکمه — زیر عنوان باکس ثابت نمایش داده می‌شود */
  const sideSummary = [
    `جستجو: ${sideButtons.search ? "روشن" : "خاموش"}`,
    `تم روز/شب: ${sideButtons.theme ? "روشن" : "خاموش"}`,
    `علاقه‌مندی‌ها: ${sideButtons.favorites ? "روشن" : "خاموش"}`,
  ].join(" · ");

  const moveTop = (i: number, dir: -1 | 1) => {
    const t = i + dir;
    if (t < 0 || t >= list.length) return;
    const next = [...list];
    [next[i], next[t]] = [next[t], next[i]];
    onChange(next);
  };

  const moveChild = (parentId: string, i: number, dir: -1 | 1) => {
    const p = list.findIndex((m) => m.id === parentId);
    if (p < 0) return;
    const kids = [...(list[p].children ?? [])];
    const t = i + dir;
    if (t < 0 || t >= kids.length) return;
    [kids[i], kids[t]] = [kids[t], kids[i]];
    const next = [...list];
    next[p] = { ...next[p], children: kids };
    onChange(next);
  };

  const saveEditing = (saved: SiteMenuItem | SiteMenuChild) => {
    if (!editing) return;
    if (editing.parentId === null) {
      const item = saved as SiteMenuItem;
      // آیتم تازه (id ناشناس) به انتهای فهرست اضافه می‌شود
      const exists = list.some((m) => m.id === item.id);
      onChange(exists ? list.map((m) => (m.id === item.id ? item : m)) : [...list, item]);
    } else {
      const kid = saved as SiteMenuChild;
      onChange(
        list.map((m) => {
          if (m.id !== editing.parentId) return m;
          const kids = [...(m.children ?? [])];
          const at = kids.findIndex((k) => k.id === kid.id);
          if (at < 0) kids.push(kid);
          else kids[at] = kid;
          return { ...m, children: kids };
        })
      );
    }
    setEditing(null);
  };

  return (
    <>
      <SectionCard
        title="منوی سایت"
        desc="آیتم‌های منوی اصلی بالای سایت — حذف، ویرایش، جابه‌جایی و زیرمنو. تغییرها با «ذخیره تغییرات» پایین صفحه در سایت اعمال می‌شوند."
        icon={ListTree}
        onHeaderToggle={() => setOpen((v) => !v)}
        headerExpanded={open}
      >
        <div className={cn("grid transition-all duration-300", open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")}>
          <div className="overflow-hidden">
        <div className="mb-2 flex justify-end">
          <Button
            type="button"
            size="sm"
            className="gap-1.5"
            onClick={() => setEditing({ item: blankItem(), parentId: null, create: true })}
          >
            <Plus className="size-4" />
            افزودن آیتم منو
          </Button>
        </div>
        {list.length === 0 ? (
          <EmptyHint icon={ListTree} title="منو خالی است." desc="با دکمهٔ «افزودن آیتم منو» اولین آیتم را بسازید." />
        ) : (
          <div className="space-y-2">
            {/* باکس ثابت «دکمه‌های کنار منو» — بالای آیتم «صفحه اصلی»؛ جابه‌جایی/حذف ندارد (خواستهٔ کاربر) */}
            <div className="rounded-xl border border-line bg-card p-2.5">
              <div className="flex items-center gap-2">
                <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-[#0060B2]/10 text-[#0060B2]">
                  <MousePointerClick className="size-4" />
                </span>
                <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
                  <p className="shrink-0 text-sm font-bold text-forest-ink">
                    دکمه‌های کنار منو
                    <span className="mr-2 inline-flex items-center gap-1 rounded-full bg-sand px-2 py-0.5 text-[10px] font-bold text-smoke">
                      <Lock className="size-2.5" />
                      جایگاه ثابت
                    </span>
                  </p>
                  <p className="truncate text-[11px] text-smoke">{sideSummary}</p>
                </div>
                <div className="flex shrink-0 items-center gap-0.5">
                  <MiniIconBtn icon={Pencil} title="ویرایش دکمه‌های کنار منو" onClick={() => setSideEditing(true)} />
                </div>
              </div>
            </div>
            {list.map((m, i) => (
              <div key={m.id} className={cn("rounded-xl border bg-card p-2.5", m.enabled ? "border-line" : "border-dashed opacity-70")}>
                <div className="flex items-center gap-2">
                  <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-forest-tint text-[11px] font-extrabold text-forest-ink">
                    {i + 1}
                  </span>
                  <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
                    <p className={cn("shrink-0 text-sm font-bold", m.enabled ? "text-forest-ink" : "text-smoke line-through")}>
                      {m.label}
                      {!m.enabled && (
                        <span className="mr-2 rounded-full bg-sand px-2 py-0.5 text-[10px] font-bold text-smoke no-underline">
                          غیرفعال
                        </span>
                      )}
                    </p>
                    <p className="min-w-0 flex-1 truncate text-[11px] text-smoke" dir="auto">{m.href}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <DeleteButton
                      title="حذف آیتم منو"
                      message={`آیتم «${m.label}» با همهٔ زیرمنوهایش حذف می‌شود. مطمئنید؟`}
                      onConfirm={() => onChange(list.filter((_, j) => j !== i))}
                    />
                    <MiniIconBtn icon={Pencil} title="ویرایش" onClick={() => setEditing({ item: { ...m, children: (m.children ?? []).map((c) => ({ ...c })) }, parentId: null, create: false })} />
                    <MiniIconBtn icon={ChevronUp} title="انتقال به بالا" disabled={i === 0} onClick={() => moveTop(i, -1)} />
                    <MiniIconBtn icon={ChevronDown} title="انتقال به پایین" disabled={i === list.length - 1} onClick={() => moveTop(i, 1)} />
                    <MiniIconBtn icon={Plus} title="افزودن زیرمنو" tone="accent" onClick={() => setEditing({ item: blankChild(), parentId: m.id, create: true })} />
                  </div>
                </div>
                {(m.children ?? []).length > 0 && (
                  <div className="mt-2 space-y-1.5 border-r-2 border-forest/25 pr-3">
                    {(m.children ?? []).map((k, j) => (
                      <div key={k.id} className="flex items-center gap-2 rounded-lg border border-line bg-sand/50 p-2">
                        <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-forest-tint text-[10px] font-extrabold text-forest-ink">
                          {i + 1}.{j + 1}
                        </span>
                        <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
                          <p className={cn("shrink-0 truncate text-[13px] font-bold", k.enabled ? "text-forest-ink" : "text-smoke line-through")}>
                            {k.label}
                            {!k.enabled && (
                              <span className="mr-2 rounded-full bg-sand px-2 py-0.5 text-[10px] font-bold text-smoke">
                                غیرفعال
                              </span>
                            )}
                          </p>
                          <p className="min-w-0 flex-1 truncate text-[11px] text-smoke" dir="auto">{k.href}</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-0.5">
                          <DeleteButton
                            title="حذف زیرمنو"
                            message={`زیرمنوی «${k.label}» حذف می‌شود. مطمئنید؟`}
                            onConfirm={() => {
                              onChange(
                                list.map((x) =>
                                  x.id === m.id ? { ...x, children: (x.children ?? []).filter((_, q) => q !== j) } : x
                                )
                              );
                            }}
                          />
                          <MiniIconBtn icon={Pencil} title="ویرایش زیرمنو" onClick={() => setEditing({ item: { ...k }, parentId: m.id, create: false })} />
                          <MiniIconBtn
                            icon={ChevronUp}
                            title="انتقال به بالا"
                            disabled={j === 0}
                            onClick={() => moveChild(m.id, j, -1)}
                          />
                          <MiniIconBtn
                            icon={ChevronDown}
                            title="انتقال به پایین"
                            disabled={j === (m.children ?? []).length - 1}
                            onClick={() => moveChild(m.id, j, 1)}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
          </div>
        </div>
      </SectionCard>

      {editing && (
        <MenuItemDialog
          initial={editing.item}
          isChild={editing.parentId !== null}
          create={editing.create}
          pages={pages}
          onClose={() => setEditing(null)}
          onSave={saveEditing}
        />
      )}

      {sideEditing && (
        <MenuSideButtonsDialog
          initial={sideButtons}
          onClose={() => setSideEditing(false)}
          onSave={(next) => {
            onSideButtonsChange(next);
            setSideEditing(false);
          }}
        />
      )}
    </>
  );
}
