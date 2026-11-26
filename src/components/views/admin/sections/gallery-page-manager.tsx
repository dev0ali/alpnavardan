"use client";

/**
 * GalleryPageManager — بخش «صفحه گالری تصاویر» در پنل ادمین
 * («سفارشی‌سازی سایت» ← دقیقاً زیر «گالری تصاویر صفحه اصلی»).
 *
 * امکانات:
 *  - مدیریت دسته‌بندی‌های گالری (دقیقاً با همان کامپوننت CategoryManagerButton گزارش سفرها)
 *  - انتخاب دستهٔ پیش‌فرض، فیلتر دسته‌های قابل نمایش، نمایش نوار جست‌وجو و تب‌ها
 *  - تنظیم اسلایدر برگزیده بالای صفحهٔ /gallery (عنوان، زیرعنوان، انتخاب و ترتیب تصاویر)
 *  - تنظیم حالت نمایش شبکه (هوشمند با احترام به Tall / شبکهٔ یک‌دست ۴:۳ / دسته‌بندی‌شده) و تعداد ستون
 *  - انتخاب تصاویر صفحهٔ /gallery از کتابخانهٔ رسانه («انتخاب از رسانه»)، ترتیب‌دهی، حذف از صفحه
 *    (بدون حذف از رسانه)، اختصاص دسته‌بندی و تیک «کشیده (Tall)» با پیش‌نمایش thumb=2
 */

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Camera,
  ChevronDown,
  ChevronUp,
  ImagePlus,
  Images,
  Loader2,
  Pencil,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  EmptyHint,
  Field,
  MiniIconBtn,
  SectionCard,
  SelectField,
  TextField,
  useExclusiveOpen,
} from "@/components/admin/admin-ui";
import { CategoryManagerButton, type ManagedCategoryRow } from "@/components/admin/categories-admin";
import { MediaPicker } from "@/components/admin/media-picker";
import { adminApi } from "@/components/admin/api";
import {
  MediaEditDialog,
  type CategoryInfo,
  type FolderInfo,
} from "@/components/views/admin/sections/media";
import {
  DEFAULT_GALLERY_PAGE_CONFIG,
  type GalleryCardTitleMode,
  type GalleryLayoutMode,
  type GalleryPageConfig,
} from "@/lib/gallery-config";
import { thumbSrc } from "@/lib/media-preview";
import { toFa } from "@/lib/fa";
import { cn } from "@/lib/utils";

interface MediaQuickItem {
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
}

const LAYOUT_OPTIONS: { value: GalleryLayoutMode; label: string }[] = [
  { value: "masonry", label: "هوشمند بنتو (نمایش تصاویر کشیده Tall)" },
  { value: "grid", label: "شبکهٔ یک‌دست ۴:۳ (کاشی‌های هم‌اندازه)" },
  { value: "categorized", label: "بخش‌بندی‌شده به تفکیک دسته‌بندی" },
];

const COLUMN_OPTIONS: { value: string; label: string }[] = [
  { value: "4", label: "۴ ستونه (استاندارد)" },
  { value: "3", label: "۳ ستونه (بزرگ‌تر)" },
];

const CARD_TITLE_OPTIONS: { value: GalleryCardTitleMode; label: string }[] = [
  { value: "hover", label: "نمایش عنوان هنگام هاور" },
  { value: "always", label: "نمایش همیشگی عنوان پایین تصویر" },
  { value: "hidden", label: "مخفی (فقط داخل لایت‌باکس)" },
];

export function GalleryPageManager({
  value,
  onChange,
}: {
  value: GalleryPageConfig;
  onChange: (next: GalleryPageConfig) => void;
}) {
  const [open, setOpen] = useExclusiveOpen("site-customize");
  const [sliderPickerOpen, setSliderPickerOpen] = useState(false);
  const [galleryPickerOpen, setGalleryPickerOpen] = useState(false);
  const [photoSearch, setPhotoSearch] = useState("");
  const [photoCatFilter, setPhotoCatFilter] = useState("همه");
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [editItem, setEditItem] = useState<MediaQuickItem | null>(null);
  const qc = useQueryClient();

  const { data: catData } = useQuery({
    queryKey: ["admin-categories", "gallery"],
    queryFn: () =>
      adminApi<{ categories: ManagedCategoryRow[] }>("/api/admin/categories/gallery"),
  });
  const categories = useMemo(() => catData?.categories ?? [], [catData?.categories]);
  const categoryNames = useMemo(
    () => categories.map((c) => c.name).filter(Boolean),
    [categories]
  );

  const foldersQuery = useQuery({
    queryKey: ["admin-media-folders"],
    queryFn: () => adminApi<{ folders: FolderInfo[] }>("/api/admin/media/folders"),
  });
  const mediaCatsQuery = useQuery({
    queryKey: ["admin-media-categories"],
    queryFn: () => adminApi<{ categories: CategoryInfo[] }>("/api/admin/media/categories"),
  });

  const photosQuery = useQuery({
    queryKey: ["gallery", "admin-quick"],
    queryFn: () =>
      fetch("/api/gallery?all=1&pageSize=200").then(
        (r) => r.json() as Promise<{ items?: MediaQuickItem[] }>
      ),
  });
  const allPhotos = useMemo(() => {
    const raw = photosQuery.data?.items ?? [];
    return raw.map((it) => {
      let tags: string[] = [];
      if (Array.isArray(it.tags)) {
        tags = it.tags.map(String);
      } else if (typeof (it.tags as unknown) === "string") {
        try {
          const parsed = JSON.parse(it.tags as unknown as string) as unknown;
          if (Array.isArray(parsed)) tags = parsed.map(String);
        } catch {
          tags = [];
        }
      }
      return { ...it, tags };
    });
  }, [photosQuery.data?.items]);

  const setField = <K extends keyof GalleryPageConfig>(key: K, nextVal: GalleryPageConfig[K]) => {
    onChange({ ...value, [key]: nextVal });
  };

  const toggleHiddenCategory = (name: string) => {
    const exists = value.hiddenCategories.includes(name);
    const next = exists
      ? value.hiddenCategories.filter((c) => c !== name)
      : [...value.hiddenCategories, name];
    setField("hiddenCategories", next);
  };

  const addSliderUrls = (picked: string | string[]) => {
    const list = (Array.isArray(picked) ? picked : [picked]).map((u) => u.trim()).filter(Boolean);
    if (list.length === 0) return;
    const next = [...value.sliderUrls];
    let added = 0;
    for (const url of list) {
      if (next.includes(url)) continue;
      next.push(url);
      added += 1;
    }
    if (added === 0) {
      toast.info("این تصاویر از قبل در اسلایدر صفحهٔ گالری هستند.");
      return;
    }
    setField("sliderUrls", next.slice(0, 24));
  };

  const moveSlide = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= value.sliderUrls.length) return;
    const next = [...value.sliderUrls];
    [next[index], next[target]] = [next[target], next[index]];
    setField("sliderUrls", next);
  };

  const removeSlide = (url: string) => {
    setField(
      "sliderUrls",
      value.sliderUrls.filter((u) => u !== url)
    );
  };

  const addSelectedUrls = (picked: string | string[]) => {
    const list = (Array.isArray(picked) ? picked : [picked]).map((u) => u.trim()).filter(Boolean);
    if (list.length === 0) return;
    const next = [...value.selectedUrls];
    let added = 0;
    for (const url of list) {
      if (next.includes(url)) continue;
      next.push(url);
      added += 1;
    }
    if (added === 0) {
      toast.info("این تصویرها از قبل در صفحهٔ گالری هستند.");
      return;
    }
    onChange({ ...value, selectedUrls: next.slice(0, 60), curatedSelection: true });
    toast.success(`${toFa(added)} تصویر به صفحهٔ گالری افزوده شد — برای ثبت نهایی دکمهٔ «ذخیره تغییرات» را بزنید.`);
  };

  const moveSelected = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= value.selectedUrls.length) return;
    const next = [...value.selectedUrls];
    [next[index], next[target]] = [next[target], next[index]];
    onChange({ ...value, selectedUrls: next, curatedSelection: true });
  };

  const removeSelected = (url: string) => {
    onChange({
      ...value,
      selectedUrls: value.selectedUrls.filter((u) => u !== url),
      curatedSelection: true,
    });
    toast.success("تصویر از صفحهٔ گالری حذف شد — در کتابخانه رسانه باقی می‌ماند.");
  };

  const updatePhotoMeta = async (
    item: MediaQuickItem,
    patch: Partial<{ category: string; tall: boolean }>
  ) => {
    setUpdatingId(item.id);
    const res = await adminApi(`/api/admin/media?id=${encodeURIComponent(item.id)}`, {
      method: "PUT",
      body: patch,
    });
    setUpdatingId(null);
    if (!res) return;
    toast.success("اطلاعات تصویر در گالری به‌روزرسانی شد.");
    void photosQuery.refetch();
    void qc.invalidateQueries({ queryKey: ["gallery"] });
    void qc.invalidateQueries({ queryKey: ["admin-categories", "gallery"] });
    void qc.invalidateQueries({ queryKey: ["admin-media-categories"] });
    void qc.invalidateQueries({ queryKey: ["admin-home-gallery"] });
  };

  const photoByUrl = useMemo(
    () => new Map(allPhotos.map((p) => [p.url, p])),
    [allPhotos]
  );

  // فهرست مرتب‌شدهٔ تصاویر منتخب صفحهٔ /gallery
  const curatedPhotos = useMemo(() => {
    return value.selectedUrls.map((url, index) => {
      const match = photoByUrl.get(url);
      return {
        url,
        index,
        item: match ?? null,
      };
    });
  }, [value.selectedUrls, photoByUrl]);

  const filteredCuratedPhotos = useMemo(() => {
    const q = photoSearch.trim().toLowerCase();
    return curatedPhotos.filter(({ url, item }) => {
      const cat = (item?.category || "سایر").trim();
      if (photoCatFilter !== "همه" && cat !== photoCatFilter) return false;
      if (!q) return true;
      return [item?.title, item?.peak, item?.location, item?.category, item?.caption, url]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [curatedPhotos, photoSearch, photoCatFilter]);

  const defaultCatOptions = useMemo(() => {
    const set = new Set<string>(["همه", ...categoryNames]);
    if (value.defaultCategory) set.add(value.defaultCategory);
    return [...set];
  }, [categoryNames, value.defaultCategory]);

  return (
    <SectionCard
      title="صفحه گالری تصاویر"
      desc="تنظیم دسته‌بندی تصاویر، اسلایدر برگزیده، حالت چیدمان شبکه و تصاویر صفحهٔ عمومی /gallery"
      icon={Camera}
      onHeaderToggle={() => setOpen((v) => !v)}
      headerExpanded={open}
    >
      <div
        className={cn(
          "grid transition-all duration-300",
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        )}
      >
        <div className="overflow-hidden space-y-5">
          {/* ── ۱) مدیریت دسته‌بندی تصاویر (الگوی یکسان با گزارش سفر) ── */}
          <div className="rounded-xl border border-line bg-sand/40 p-3.5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-extrabold text-forest-ink">دسته‌بندی‌های صفحهٔ گالری</p>
                <p className="mt-0.5 text-[11px] text-smoke">
                  ساخت، تغییر نام، حذف و انتخاب آیکون برای دسته‌های موضوعی گالری تصاویر
                </p>
              </div>
              <CategoryManagerButton kind="gallery" label="دسته‌بندی" />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <SelectField
                label="دسته‌بندی پیش‌فرض هنگام باز شدن صفحه"
                value={value.defaultCategory}
                onChange={(v) => setField("defaultCategory", v)}
                options={defaultCatOptions}
                hint="با باز کردن /gallery این تب به‌طور پیش‌فرض فعال است."
              />

              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-card px-3 py-2">
                  <div>
                    <p className="text-xs font-bold text-forest-ink">نمایش تب‌های دسته‌بندی</p>
                    <p className="text-[10.5px] text-smoke">نوار انتخاب موضوع بالای گالری</p>
                  </div>
                  <Switch
                    checked={value.showCategoryTabs}
                    onCheckedChange={(v) => setField("showCategoryTabs", v)}
                    aria-label="نمایش تب‌های دسته‌بندی"
                  />
                </div>
                <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-card px-3 py-2">
                  <div>
                    <p className="text-xs font-bold text-forest-ink">نمایش نوار جست‌وجو</p>
                    <p className="text-[10.5px] text-smoke">جست‌وجو بر اساس عنوان، قله و توضیح</p>
                  </div>
                  <Switch
                    checked={value.showSearch}
                    onCheckedChange={(v) => setField("showSearch", v)}
                    aria-label="نمایش نوار جست‌وجو"
                  />
                </div>
              </div>
            </div>

            {categories.length > 0 ? (
              <Field
                label="دسته‌های قابل نمایش در فیلتر عمومی"
                hint="تیک هر دسته‌ای را بردارید در تب‌های صفحهٔ /gallery مخفی می‌شود."
              >
                <div className="flex flex-wrap gap-2">
                  {categories.map((cat) => {
                    const visible = !value.hiddenCategories.includes(cat.name);
                    return (
                      <label
                        key={cat.name}
                        className={cn(
                          "inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors",
                          visible
                            ? "border-forest/40 bg-forest-tint/50 text-forest-ink"
                            : "border-line bg-card text-smoke opacity-70"
                        )}
                      >
                        <Checkbox
                          checked={visible}
                          onCheckedChange={() => toggleHiddenCategory(cat.name)}
                        />
                        <span>{cat.name}</span>
                        <span className="text-[10px] text-smoke tabular-fa">
                          ({toFa(cat.count)})
                        </span>
                      </label>
                    );
                  })}
                </div>
              </Field>
            ) : null}
          </div>

          {/* ── ۲) چیدمان شبکه و ظاهر کارت‌ها ── */}
          <div className="rounded-xl border border-line bg-sand/40 p-3.5 space-y-3.5">
            <div>
              <p className="text-xs font-extrabold text-forest-ink">چیدمان و نمایش شبکهٔ تصاویر</p>
              <p className="mt-0.5 text-[11px] text-smoke">
                نحوهٔ قرارگیری کارت‌ها در صفحهٔ /gallery و اعمال گزینهٔ «تصویر کشیده (Tall)»
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="حالت نمایش پیش‌فرض">
                <Select
                  dir="rtl"
                  value={value.layoutMode}
                  onValueChange={(v) => setField("layoutMode", v as GalleryLayoutMode)}
                >
                  <SelectTrigger className="w-full bg-card">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LAYOUT_OPTIONS.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field label="تعداد ستون دسکتاپ">
                <Select
                  dir="rtl"
                  value={String(value.columns)}
                  onValueChange={(v) => setField("columns", Number(v) === 3 ? 3 : 4)}
                >
                  <SelectTrigger className="w-full bg-card">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {COLUMN_OPTIONS.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field label="عنوان روی کارت‌ها">
                <Select
                  dir="rtl"
                  value={value.cardTitleMode}
                  onValueChange={(v) => setField("cardTitleMode", v as GalleryCardTitleMode)}
                >
                  <SelectTrigger className="w-full bg-card">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CARD_TITLE_OPTIONS.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-card px-3.5 py-2.5">
              <div>
                <p className="text-xs font-bold text-forest-ink">
                  اعمال گزینهٔ «تصویر کشیده (Tall)» در صفحهٔ گالری
                </p>
                <p className="text-[11px] leading-4 text-smoke">
                  تصاویری که تیک «کشیده (Tall)» دارند در نمای هوشمند و دسته‌بندی‌شده با ارتفاع دو برابر دیده می‌شوند.
                </p>
              </div>
              <Switch
                checked={value.respectTall}
                onCheckedChange={(v) => setField("respectTall", v)}
                aria-label="اعمال تصویر کشیده در گالری"
              />
            </div>
          </div>

          {/* ── ۳) اسلایدر برگزیده بالای صفحهٔ گالری ── */}
          <div className="rounded-xl border border-line bg-sand/40 p-3.5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Sparkles className="size-4 text-sun-deep" />
                <div>
                  <p className="text-xs font-extrabold text-forest-ink">اسلایدر برگزیده (اسلایدشو)</p>
                  <p className="text-[11px] text-smoke">
                    نمایش اسلایدر تمام‌عرض در بالای گالری — با کلیک هر اسلاید لایت‌باکس مشترک باز می‌شود
                  </p>
                </div>
              </div>
              <Switch
                checked={value.showSlider}
                onCheckedChange={(v) => setField("showSlider", v)}
                aria-label="فعال‌سازی اسلایدر گالری"
              />
            </div>

            {value.showSlider ? (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <TextField
                    label="عنوان بخش اسلایدر"
                    value={value.sliderTitle}
                    onChange={(v) => setField("sliderTitle", v)}
                    placeholder={DEFAULT_GALLERY_PAGE_CONFIG.sliderTitle}
                  />
                  <TextField
                    label="زیرعنوان اسلایدر"
                    value={value.sliderSubtitle}
                    onChange={(v) => setField("sliderSubtitle", v)}
                    placeholder={DEFAULT_GALLERY_PAGE_CONFIG.sliderSubtitle}
                  />
                </div>

                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11.5px] font-bold text-forest-ink">
                      تصاویر منتخب اسلایدر ({toFa(value.sliderUrls.length)} انتخاب‌شده)
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="gap-1.5"
                      onClick={() => setSliderPickerOpen(true)}
                    >
                      <ImagePlus className="size-4" />
                      انتخاب از رسانه
                    </Button>
                  </div>

                  {value.sliderUrls.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-line bg-card px-3 py-2.5 text-[11px] text-smoke">
                      تصویری دستی انتخاب نشده است — حداکثر ۶ تصویر شاخص و تازه به‌صورت خودکار در اسلایدر نمایش داده می‌شوند.
                    </p>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      {value.sliderUrls.map((url, idx) => {
                        const info = photoByUrl.get(url);
                        return (
                          <div
                            key={url}
                            className="overflow-hidden rounded-xl border border-line bg-card"
                          >
                            <div className="relative">
                              <img
                                src={thumbSrc(url)}
                                alt={info?.title || "اسلاید"}
                                className="aspect-[16/10] w-full object-cover"
                                loading="lazy"
                              />
                              <span className="absolute right-1.5 top-1.5 grid size-5 place-items-center rounded-full bg-forest text-[10px] font-extrabold text-white">
                                {toFa(idx + 1)}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-1 p-1.5">
                              <span className="min-w-0 flex-1 truncate text-[11px] font-semibold text-forest-ink">
                                {info?.title || "بدون عنوان"}
                              </span>
                              <div className="flex shrink-0 items-center">
                                <MiniIconBtn
                                  icon={ChevronUp}
                                  title="اسلاید قبل"
                                  disabled={idx === 0}
                                  onClick={() => moveSlide(idx, -1)}
                                />
                                <MiniIconBtn
                                  icon={ChevronDown}
                                  title="اسلاید بعد"
                                  disabled={idx === value.sliderUrls.length - 1}
                                  onClick={() => moveSlide(idx, 1)}
                                />
                                <MiniIconBtn
                                  icon={Trash2}
                                  title="حذف از اسلایدر"
                                  tone="danger"
                                  onClick={() => removeSlide(url)}
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            ) : null}
          </div>

          {/* ── ۴) انتخاب، ترتیب‌دهی و مدیریت تصاویر صفحهٔ /gallery ── */}
          <div className="rounded-xl border border-line bg-sand/40 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-extrabold text-forest-ink">
                  تصاویر صفحهٔ گالری ({toFa(value.selectedUrls.length)} تصویر انتخاب‌شده)
                </p>
                <p className="mt-0.5 text-[11px] text-smoke">
                  تصویرها را از کتابخانه رسانه اضافه کنید، ترتیب و دستهٔ هر تصویر را مشخص کنید یا از صفحه گالری بردارید (در رسانه باقی می‌ماند).
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                className="gap-1.5"
                onClick={() => setGalleryPickerOpen(true)}
              >
                <ImagePlus className="size-4" />
                انتخاب از رسانه
              </Button>
            </div>

            {!value.curatedSelection && value.selectedUrls.length > 0 ? (
              <p className="rounded-xl border border-dashed border-forest/35 bg-forest-tint/40 px-3 py-2 text-[11px] leading-5 text-forest-ink">
                این فهرست به‌صورت خودکار با تصاویر کنونی صفحهٔ گالری همگام شده است — با افزودن، حذف یا جابه‌جایی و زدن «ذخیره تغییرات»، فهرست اختصاصی شما جایگزین می‌شود.
              </p>
            ) : null}

            {value.selectedUrls.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-44">
                  <Search className="absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-smoke" />
                  <Input
                    value={photoSearch}
                    onChange={(e) => setPhotoSearch(e.target.value)}
                    placeholder="جست‌وجو در تصاویر منتخب گالری…"
                    aria-label="جست‌وجو در تصاویر گالری"
                    className="h-8 bg-card pr-8 text-xs"
                  />
                </div>
                <Select dir="rtl" value={photoCatFilter} onValueChange={setPhotoCatFilter}>
                  <SelectTrigger className="h-8 w-40 bg-card text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="همه">همه دسته‌ها</SelectItem>
                    {categoryNames.map((n) => (
                      <SelectItem key={n} value={n}>
                        {n}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            {photosQuery.isPending ? (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-16 rounded-xl skeleton-fa" />
                ))}
              </div>
            ) : value.selectedUrls.length === 0 ? (
              <EmptyHint
                icon={Images}
                title="تصویری برای صفحهٔ گالری انتخاب نشده است."
                desc="با دکمهٔ «انتخاب از رسانه» تصاویر مورد نظر خود را از کتابخانه رسانه اضافه کنید تا در صفحهٔ /gallery نمایش داده شوند."
              />
            ) : filteredCuratedPhotos.length === 0 ? (
              <EmptyHint
                icon={Images}
                title="تصویری با این فیلتر یافت نشد."
                desc="فیلتر دسته یا عبارت جست‌وجو را تغییر دهید."
              />
            ) : (
              <div className="scrollbar-slim max-h-96 space-y-2 overflow-y-auto pl-1">
                {filteredCuratedPhotos.map(({ url, index, item }) => {
                  const busy = item ? updatingId === item.id : false;
                  const currentCat = (item?.category || categoryNames[0] || "کوهنوردی").trim();
                  const selectOptions = categoryNames.includes(currentCat)
                    ? categoryNames
                    : [...categoryNames, currentCat];
                  const isFiltered = Boolean(photoSearch.trim()) || photoCatFilter !== "همه";
                  return (
                    <div
                      key={url}
                      className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-line bg-card p-2"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-sand text-[11px] font-extrabold text-forest-ink tabular-fa">
                          {toFa(index + 1)}
                        </span>
                        <img
                          src={thumbSrc(url)}
                          alt={item?.title || "تصویر گالری"}
                          className="size-12 shrink-0 rounded-lg border border-line object-cover"
                          loading="lazy"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold text-forest-ink">
                            {item?.title || "بدون عنوان"}
                          </p>
                          <p className="truncate text-[10.5px] text-smoke">
                            {item?.peak || item?.location || "پوشه: " + (item?.folder || "عمومی")}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {item ? (
                          <>
                            <Select
                              dir="rtl"
                              value={currentCat}
                              disabled={busy}
                              onValueChange={(v) => void updatePhotoMeta(item, { category: v })}
                            >
                              <SelectTrigger
                                aria-label={`دسته‌بندی ${item.title || "تصویر"}`}
                                className="h-8 w-36 bg-sand/60 text-xs"
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {selectOptions.map((c) => (
                                  <SelectItem key={c} value={c}>
                                    {c}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>

                            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-sand/40 px-2.5 py-1 text-[11px] font-semibold text-forest-ink">
                              <Switch
                                checked={Boolean(item.tall)}
                                disabled={busy}
                                onCheckedChange={(v) => void updatePhotoMeta(item, { tall: v })}
                                aria-label={`کشیده (Tall) برای ${item.title || "تصویر"}`}
                              />
                              <span>کشیده</span>
                            </label>
                          </>
                        ) : null}

                        {!isFiltered ? (
                          <>
                            <MiniIconBtn
                              icon={ChevronUp}
                              title="انتقال به بالا"
                              disabled={index === 0}
                              onClick={() => moveSelected(index, -1)}
                            />
                            <MiniIconBtn
                              icon={ChevronDown}
                              title="انتقال به پایین"
                              disabled={index === value.selectedUrls.length - 1}
                              onClick={() => moveSelected(index, 1)}
                            />
                          </>
                        ) : null}

                        {busy ? (
                          <Loader2 className="size-4 animate-spin text-forest" />
                        ) : item ? (
                          <MiniIconBtn
                            icon={Pencil}
                            title="ویرایش کامل اطلاعات تصویر"
                            onClick={() => setEditItem(item)}
                          />
                        ) : null}

                        <MiniIconBtn
                          icon={Trash2}
                          title="حذف از صفحه گالری (تصویر از رسانه حذف نمی‌شود)"
                          tone="danger"
                          onClick={() => removeSelected(url)}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <MediaPicker
        open={sliderPickerOpen}
        onOpenChange={setSliderPickerOpen}
        multi
        title="انتخاب تصاویر اسلایدر صفحهٔ گالری"
        onPick={addSliderUrls}
      />

      <MediaPicker
        open={galleryPickerOpen}
        onOpenChange={setGalleryPickerOpen}
        multi
        title="انتخاب تصاویر صفحهٔ گالری"
        onPick={addSelectedUrls}
      />

      {editItem ? (
        <MediaEditDialog
          key={editItem.id}
          item={editItem}
          folders={foldersQuery.data?.folders ?? []}
          categories={mediaCatsQuery.data?.categories ?? []}
          onClose={() => setEditItem(null)}
          onSaved={() => {
            setEditItem(null);
            void photosQuery.refetch();
            void qc.invalidateQueries({ queryKey: ["gallery"] });
            void qc.invalidateQueries({ queryKey: ["admin-home-gallery"] });
          }}
        />
      ) : null}
    </SectionCard>
  );
}
