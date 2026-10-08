"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ChevronDown,
  ChevronUp,
  Eye,
  ImageMinus,
  ImagePlus,
  Images,
  LayoutList,
  Loader2,
  Mountain,
  Pencil,
  Save,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  AdminLoading,
  EmptyHint,
  Field,
  MiniIconBtn,
  SectionCard,
  TextField,
} from "@/components/admin/admin-ui";
import { adminApi } from "@/components/admin/api";
import { MediaPicker } from "@/components/admin/media-picker";
import {
  MediaEditDialog,
  type CategoryInfo,
  type FolderInfo,
} from "@/components/views/admin/sections/media";
import {
  sanitizeHero,
  sanitizeSections,
  type HomeHeroConfig,
  type HomeSectionItem,
} from "@/lib/home-config";
import { cn } from "@/lib/utils";

/* ── Hero editor ── */

function HeroPreview({ hero }: { hero: HomeHeroConfig }) {
  return (
    <div className="relative h-44 w-full overflow-hidden rounded-2xl border border-line shadow-card">
      {hero.image ? (
        <img src={hero.image} alt={hero.imageAlt || "پیش‌نمایش هیرو"} className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <div className="absolute inset-0 bg-forest-tint" />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/40 to-transparent" />
      <div className="relative flex h-full flex-col justify-end p-4">
        {hero.description ? (
          <span className="w-fit rounded-full border border-white/25 bg-white/12 px-2.5 py-0.5 text-[10px] text-white backdrop-blur">
            {hero.description}
          </span>
        ) : null}
        <p className="mt-1.5 font-display text-lg leading-7 text-white">{hero.title || "عنوان هیرو"}</p>
        {hero.subtitle ? <p className="text-[11px] leading-5 text-white/85">{hero.subtitle}</p> : null}
        <div className="mt-2 flex flex-wrap gap-1.5">
          {hero.primaryLabel ? (
            <span className="rounded-lg bg-sun px-3 py-1 text-[11px] font-bold text-ink-on-sun">{hero.primaryLabel}</span>
          ) : null}
          {hero.secondaryLabel ? (
            <span className="rounded-lg border border-white/60 px-3 py-1 text-[11px] font-bold text-white">{hero.secondaryLabel}</span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function HeroEditor({
  hero,
  onChange,
}: {
  hero: HomeHeroConfig;
  onChange: (h: HomeHeroConfig) => void;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const set = <K extends keyof HomeHeroConfig>(key: K, value: string) =>
    onChange({ ...hero, [key]: value });

  return (
    <SectionCard title="هیرو صفحه اصلی" desc="بخش بالای صفحه اصلی — تصویر، متن‌ها و دکمه‌ها" icon={Mountain}>
      <div className="grid gap-3 lg:grid-cols-[1fr_320px]">
        <div className="space-y-3">
          <TextField label="عنوان اصلی" value={hero.title} onChange={(v) => set("title", v)} placeholder="به بلندای آرزوها صعود کن" />
          <TextField label="زیرعنوان" value={hero.subtitle} onChange={(v) => set("subtitle", v)} placeholder="جملهٔ کوتاه زیر عنوان" />
          <TextField
            label="متن نشان بالای عنوان"
            value={hero.description}
            onChange={(v) => set("description", v)}
            placeholder="گروه کوهنوردی و طبیعت‌گردی، از ۱۳۸۸"
            hint="برای مخفی‌کردن نشان، خالی بگذارید."
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField label="متن دکمهٔ اصلی" value={hero.primaryLabel} onChange={(v) => set("primaryLabel", v)} placeholder="مشاهده برنامه‌ها" />
            <TextField
              label="پیوند دکمهٔ اصلی"
              value={hero.primaryHref}
              onChange={(v) => set("primaryHref", v)}
              placeholder="/programs"
              hint="مسیر داخلی مثل /programs یا /peaks"
            />
            <TextField label="متن دکمهٔ دوم" value={hero.secondaryLabel} onChange={(v) => set("secondaryLabel", v)} placeholder="گزارش‌های صعود" />
            <TextField
              label="پیوند دکمهٔ دوم"
              value={hero.secondaryHref}
              onChange={(v) => set("secondaryHref", v)}
              placeholder="/reports"
              hint="مسیر داخلی مثل /reports"
            />
          </div>
          <div className="space-y-1.5">
            <Field label="تصویر پس‌زمینه" hint="از کتابخانه رسانه انتخاب کنید یا با آدرس اضافه کنید.">
              <div className="flex flex-wrap items-center gap-2">
                {hero.image ? (
                  <div className="relative">
                    <img src={hero.image} alt="تصویر فعلی هیرو" className="h-16 w-28 rounded-lg border border-line object-cover" />
                    <button
                      type="button"
                      onClick={() => set("image", "")}
                      title="حذف تصویر"
                      aria-label="حذف تصویر"
                      className="absolute -left-2 -top-2 grid size-6 place-items-center rounded-full bg-bad text-white shadow-card hover:bg-bad/90"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                ) : (
                  <span className="grid h-16 w-28 place-items-center rounded-lg border border-dashed border-line bg-sand text-[11px] text-smoke">
                    پیش‌فرض گروه
                  </span>
                )}
                <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setPickerOpen(true)}>
                  <ImagePlus className="size-4" />
                  انتخاب تصویر
                </Button>
              </div>
            </Field>
            <TextField label="متن جایگزین تصویر (Alt)" value={hero.imageAlt} onChange={(v) => set("imageAlt", v)} placeholder="توضیح کوتاه تصویر برای موتورهای جستجو" />
          </div>
        </div>

        {/* Live mini-preview */}
        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-xs font-bold text-forest-ink">
            <Eye className="size-4 text-forest" />
            پیش‌نمایش زنده
          </p>
          <HeroPreview hero={hero} />
        </div>
      </div>

      <MediaPicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        onPick={(url) => {
          if (typeof url === "string") set("image", url);
        }}
        title="تصویر هیرو صفحه اصلی"
      />
    </SectionCard>
  );
}

/* ── Sections manager ── */

function SectionsManager({
  sections,
  onChange,
}: {
  sections: HomeSectionItem[];
  onChange: (s: HomeSectionItem[]) => void;
}) {
  const move = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= sections.length) return;
    const next = [...sections];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };

  const toggle = (index: number, enabled: boolean) => {
    const next = [...sections];
    next[index] = { ...next[index], enabled };
    onChange(next);
  };

  return (
    <SectionCard
      title="بخش‌های صفحه اصلی"
      desc="نمایش/پنهان‌سازی و ترتیب بخش‌ها — ترتیب این فهرست همان ترتیب نمایش در صفحه اصلی است"
      icon={LayoutList}
    >
      <div className="space-y-2">
        {sections.map((s, i) => (
          <div
            key={s.key}
            className={cn(
              "flex items-center gap-2 rounded-xl border bg-card p-2.5 ps-3 transition-opacity",
              s.enabled ? "border-line" : "border-dashed border-line opacity-60"
            )}
          >
            <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-forest-tint text-[11px] font-extrabold text-forest-ink">
              {i + 1}
            </span>
            <p className={cn("flex-1 text-sm font-bold", s.enabled ? "text-forest-ink" : "text-smoke line-through")}>
              {s.label}
            </p>
            <div className="flex shrink-0 items-center gap-0.5">
              <MiniIconBtn
                icon={ChevronUp}
                title="انتقال به بالا"
                disabled={i === 0}
                onClick={() => move(i, -1)}
              />
              <MiniIconBtn
                icon={ChevronDown}
                title="انتقال به پایین"
                disabled={i === sections.length - 1}
                onClick={() => move(i, 1)}
              />
            </div>
            <Switch
              checked={s.enabled}
              onCheckedChange={(v) => toggle(i, v)}
              aria-label={`نمایش بخش ${s.label}`}
            />
          </div>
        ))}
      </div>
      <p className="mt-3 text-[11px] leading-5 text-smoke">
        با فلش‌ها ترتیب را جابه‌جا کنید و با کلید نمایش، هر بخش را روشن یا خاموش کنید؛ تغییرها پس از زدن «ذخیره» در صفحه اصلی اعمال می‌شوند.
      </p>
    </SectionCard>
  );
}

/* ── Home gallery manager — انتخاب تصاویر «گالری تصاویر» صفحه اصلی از کتابخانه رسانه.
      حذف فقط یعنی خروج از انتخابِ گالری صفحه اصلی؛ تصویر در رسانه دست‌نخورده می‌ماند. ── */

interface HomeGalleryAdminItem {
  id: string;
  url: string;
  title: string;
  dateLabel: string;
  location: string;
  peak: string;
  photographer: string;
  category: string;
  tall: boolean;
  alt: string;
  caption: string;
  description: string;
  folder: string;
  tags: string[];
  /** false = آدرس دستی خارج از کتابخانه — ویرایش متادیتا ندارد */
  inLibrary: boolean;
}

function HomeGalleryManager() {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editItem, setEditItem] = useState<HomeGalleryAdminItem | null>(null);

  const galleryQuery = useQuery({
    queryKey: ["admin-home-gallery"],
    queryFn: () =>
      adminApi<{ curated: boolean; items: HomeGalleryAdminItem[] }>("/api/admin/home-gallery"),
  });
  const items = galleryQuery.data?.items ?? [];
  const curated = galleryQuery.data?.curated ?? true;

  const foldersQuery = useQuery({
    queryKey: ["admin-media-folders"],
    queryFn: () => adminApi<{ folders: FolderInfo[] }>("/api/admin/media/folders"),
  });
  const categoriesQuery = useQuery({
    queryKey: ["admin-media-categories"],
    queryFn: () => adminApi<{ categories: CategoryInfo[] }>("/api/admin/media/categories"),
  });

  /** ذخیرهٔ فهرست کامل مرتب — هر عملیات (افزودن/حذف/جابجایی) همین را صدا می‌زند. */
  const persist = async (urls: string[], successMsg?: string) => {
    setSaving(true);
    const res = await adminApi<{ ok: boolean }>("/api/admin/home-gallery", {
      method: "PUT",
      body: { urls },
    });
    setSaving(false);
    if (!res) return;
    if (successMsg) toast.success(successMsg);
    void galleryQuery.refetch();
  };

  const addToGallery = (picked: string | string[]) => {
    const list = (Array.isArray(picked) ? picked : [picked]).map((u) => u.trim()).filter(Boolean);
    if (list.length === 0) return;
    const next = items.map((m) => m.url);
    let added = 0;
    for (const url of list) {
      if (next.includes(url)) continue;
      next.push(url);
      added += 1;
    }
    if (added === 0) {
      toast.info("این تصویرها از قبل در گالری صفحه اصلی هستند.");
      return;
    }
    void persist(next, `${added.toLocaleString("fa-IR")} تصویر به گالری صفحه اصلی اضافه شد.`);
  };

  const removeFromGallery = (m: HomeGalleryAdminItem) => {
    const next = items.filter((it) => it.url !== m.url).map((it) => it.url);
    void persist(
      next,
      `تصویر «${m.title || "بدون عنوان"}» از گالری صفحه اصلی حذف شد — در رسانه باقی ماند.`
    );
  };

  const move = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    [next[index], next[target]] = [next[target], next[index]];
    void persist(next.map((it) => it.url));
  };

  return (
    <SectionCard
      title="گالری تصاویر صفحه اصلی"
      desc="انتخاب تصاویر بخش «گالری تصاویر» از کتابخانه رسانه — ترتیب این فهرست همان ترتیب نمایش در صفحه اصلی است. حذف فقط تصویر را از گالری صفحه اصلی خارج می‌کند و از رسانه پاک نمی‌شود."
      icon={Images}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-smoke">
          {galleryQuery.isPending
            ? "در حال بارگذاری گالری…"
            : items.length > 0
              ? `${items.length.toLocaleString("fa-IR")} تصویر در گالری صفحه اصلی انتخاب شده است.`
              : "هنوز تصویری انتخاب نشده است."}
        </p>
        <Button type="button" size="sm" className="gap-1.5" onClick={() => setPickerOpen(true)} disabled={saving}>
          {saving ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
          انتخاب از رسانه
        </Button>
      </div>

      {/* حالت سازگاری — پیش از اولین ذخیرهٔ انتخاب دستی، رفتار قدیمی (پوشهٔ «گالری») */}
      {!galleryQuery.isPending && !curated && items.length > 0 ? (
        <p className="rounded-xl border border-dashed border-line bg-sand/60 px-3 py-2 text-[11px] leading-5 text-smoke">
          فعلاً ۶ تصویر تازهٔ پوشهٔ «گالری» نمایش داده می‌شود. با اولین تغییر (افزودن، حذف یا جابه‌جایی) همین
          فهرست به‌عنوان انتخاب دستی شما ذخیره می‌شود.
        </p>
      ) : null}

      {galleryQuery.isPending ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="skeleton-fa aspect-[4/3] rounded-xl" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyHint
          icon={Images}
          title="گالری صفحه اصلی خالی است."
          desc="با دکمهٔ «انتخاب از رسانه» تصاویر را از کتابخانه رسانه برگزینید — آپلود مستقیم انجام نمی‌شود؛ می‌توانید از داخل همان پنجره هم تصویر تازه به رسانه بیفزایید."
        />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {items.map((m, i) => (
            <div key={m.id} className="overflow-hidden rounded-xl border border-line bg-card">
              <div className="relative">
                <img
                  src={m.url}
                  alt={m.alt || m.title || "تصویر گالری"}
                  className="aspect-[4/3] w-full object-cover"
                  loading="lazy"
                />
                {curated ? (
                  <span className="absolute right-2 top-2 grid size-6 place-items-center rounded-full bg-forest text-[11px] font-extrabold text-white">
                    {(i + 1).toLocaleString("fa-IR")}
                  </span>
                ) : i < 6 ? (
                  <span className="absolute right-2 top-2 rounded-full bg-forest px-2 py-0.5 text-[10px] font-bold text-white">
                    در صفحه اصلی
                  </span>
                ) : null}
              </div>
              <div className="space-y-1.5 p-2">
                <p className="truncate text-[11.5px] font-bold text-forest-ink" title={m.title}>
                  {m.title || "بدون عنوان"}
                </p>
                <div className="flex items-center gap-1">
                  <MiniIconBtn
                    icon={ChevronUp}
                    title="جابه‌جایی به بالا"
                    disabled={saving || i === 0}
                    onClick={() => move(i, -1)}
                  />
                  <MiniIconBtn
                    icon={ChevronDown}
                    title="جابه‌جایی به پایین"
                    disabled={saving || i === items.length - 1}
                    onClick={() => move(i, 1)}
                  />
                  {m.inLibrary ? (
                    <MiniIconBtn icon={Pencil} title="ویرایش اطلاعات تصویر در رسانه" onClick={() => setEditItem(m)} />
                  ) : null}
                  <MiniIconBtn
                    icon={ImageMinus}
                    title="حذف از گالری صفحه اصلی (تصویر از رسانه حذف نمی‌شود)"
                    tone="danger"
                    disabled={saving}
                    onClick={() => void removeFromGallery(m)}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <MediaPicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        multi
        title="انتخاب تصاویر گالری صفحه اصلی"
        onPick={(urls) => addToGallery(urls)}
      />

      {editItem ? (
        <MediaEditDialog
          key={editItem.id}
          item={editItem}
          folders={foldersQuery.data?.folders ?? []}
          categories={categoriesQuery.data?.categories ?? []}
          onClose={() => setEditItem(null)}
          onSaved={() => {
            setEditItem(null);
            void galleryQuery.refetch();
          }}
        />
      ) : null}
    </SectionCard>
  );
}

/* ── Editor shell — mounts only after the config is loaded, so local state
    initializes straight from the server (no setState-in-effect adoption). ── */

function HomeEditor({
  initialHero,
  initialSections,
}: {
  initialHero: HomeHeroConfig;
  initialSections: HomeSectionItem[];
}) {
  const [hero, setHero] = useState<HomeHeroConfig>(initialHero);
  const [sections, setSections] = useState<HomeSectionItem[]>(initialSections);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);

  const save = async () => {
    if (!hero.title.trim()) {
      toast.error("عنوان هیرو الزامی است.");
      return;
    }
    setBusy(true);
    const res = await adminApi<{ ok: boolean }>("/api/admin/home", {
      method: "PUT",
      body: { hero, sections },
    });
    setBusy(false);
    if (!res) return;
    toast.success("صفحه اصلی بروزرسانی شد.");
    setDirty(false);
  };

  return (
    <div className="space-y-4">
      <HeroEditor
        hero={hero}
        onChange={(h) => {
          setHero(h);
          setDirty(true);
        }}
      />
      <HomeGalleryManager />
      <SectionsManager
        sections={sections}
        onChange={(s) => {
          setSections(s);
          setDirty(true);
        }}
      />

      {/* Sticky save bar */}
      <div className="sticky bottom-4 z-10 flex items-center justify-between gap-3 rounded-2xl border border-line bg-card px-4 py-3 shadow-card-hover">
        <p className="text-xs text-smoke">
          {dirty ? "تغییرهای ذخیره‌نشده دارید." : "همهٔ تغییرها ذخیره شده‌اند."}
        </p>
        <Button onClick={() => void save()} disabled={busy} className="min-w-36 gap-2">
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
          ذخیرهٔ صفحه اصلی
        </Button>
      </div>
    </div>
  );
}

/* ── Section ── */

export function HomeSection() {
  const { data, isPending, refetch } = useQuery({
    queryKey: ["admin-home"],
    queryFn: () => adminApi<{ hero: HomeHeroConfig; sections: HomeSectionItem[] }>("/api/admin/home"),
  });

  if (isPending) return <AdminLoading />;

  if (!data) {
    // adminApi already toasted the failure — offer a retry.
    return (
      <div className="rounded-2xl border border-line bg-card shadow-card">
        <EmptyHint
          icon={Mountain}
          title="بارگذاری تنظیمات صفحه اصلی ناموفق بود."
          desc="اتصال را بررسی کنید و دوباره تلاش کنید."
        />
        <div className="flex justify-center pb-8">
          <Button variant="outline" size="sm" onClick={() => void refetch()} className="gap-1.5">
            <Loader2 className="size-4" />
            تلاش دوباره
          </Button>
        </div>
      </div>
    );
  }

  return (
    <HomeEditor
      initialHero={sanitizeHero(data.hero)}
      initialSections={sanitizeSections(data.sections)}
    />
  );
}
