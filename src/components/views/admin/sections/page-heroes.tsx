"use client";

import { useState } from "react";
import { ImageIcon, Images, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyHint, Field, MiniIconBtn, SectionCard, TextField, useExclusiveOpen } from "@/components/admin/admin-ui";
import { MediaPicker } from "@/components/admin/media-picker";
import { cn } from "@/lib/utils";
import {
  type CustomPage,
  PAGE_HERO_ICON_KEYS,
  PAGE_HERO_ICON_LABELS,
  pageHeroIconKey,
  type PageHeroDef,
  type PageHeroItem,
} from "@/lib/site-settings";

/* ── هیرو صفحات — پنل یکدست‌سازی هیرو همهٔ صفحات (خواستهٔ کاربر):
      «در بخش پنل ادمین / سفارشی‌سازی سایت / زیر باکس هیرو صفحه اصلی یک بخش
      جدید اضافه بشه به نام هیرو صفحات» — تصویر، عنوان، زیرعنوان و آیکون بالای
      عنوان برای برنامه‌ها، تقویم، گزارش‌ها، قله‌ها، درباره ما، تماس و همهٔ
      صفحات بخش «صفحات» (شرایط/حریم خصوصی + صفحات دستی). ساختار رندر عین
      هیرو «تقویم برنامه سفر» است و رنگ آیکون/خط از رنگ تاکیدی هیرو صفحه
      اصلی می‌آید. ── */

/** آیکون‌های lucide برای پیش‌نمایش ردیف‌ها — نگاشت کلید → کامپوننت. */
import {
  BookOpen,
  CalendarDays,
  Compass,
  FileText,
  Flag,
  Footprints,
  Images as ImagesIcon,
  Info,
  Mountain,
  MountainSnow,
  Newspaper,
  Phone,
  ShieldCheck,
  Sunrise,
  Tent,
  Users,
  type LucideIcon,
} from "lucide-react";
import { previewSrc } from "@/lib/media-preview";
import { HeroFocusPicker } from "@/components/admin/hero-focus-picker";
import { PAGE_HERO_FOCUS_DEFAULT, PAGE_HERO_FRAME } from "@/lib/hero-crop";

const ICON_MAP: Record<string, LucideIcon> = {
  mountain: Mountain,
  "mountain-snow": MountainSnow,
  calendar: CalendarDays,
  "book-open": BookOpen,
  newspaper: Newspaper,
  images: ImagesIcon,
  info: Info,
  phone: Phone,
  "file-text": FileText,
  "shield-check": ShieldCheck,
  flag: Flag,
  compass: Compass,
  tent: Tent,
  sunrise: Sunrise,
  footprints: Footprints,
  users: Users,
};

function HeroIconChip({ iconKey, size = "size-10" }: { iconKey: string; size?: string }) {
  const Icon = ICON_MAP[pageHeroIconKey(iconKey)] ?? Mountain;
  return (
    <span className={cn("grid shrink-0 place-items-center rounded-xl bg-forest-tint text-forest-ink", size)}>
      <Icon className="size-4.5" />
    </span>
  );
}

/** دیالوگ ویرایش هیرو یک صفحه — هر فیلد خالی یعنی «پیش‌فرض». */
function PageHeroDialog({
  def,
  initial,
  isCustom,
  onClose,
  onSave,
}: {
  /** تعریف صفحه (برچسب/پیش‌فرض‌ها) — برای صفحات دستی ساخته می‌شود */
  def: PageHeroDef;
  /** پیکربندی ذخیره‌شدهٔ فعلی — خالی = همه‌چیز پیش‌فرض */
  initial: PageHeroItem | undefined;
  isCustom: boolean;
  onClose: () => void;
  onSave: (page: string, item: PageHeroItem) => void;
}) {
  const [eyebrow, setEyebrow] = useState(initial?.eyebrow ?? "");
  const [icon, setIcon] = useState(initial?.icon ?? "");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [subtitle, setSubtitle] = useState(initial?.subtitle ?? "");
  const [image, setImage] = useState(initial?.image ?? "");
  const [imageFocus, setImageFocus] = useState(initial?.imageFocus ?? "");
  const [imageAlt, setImageAlt] = useState(initial?.imageAlt ?? "");
  const [pickerOpen, setPickerOpen] = useState(false);
  /** تصویر اثرگذار هیرو — انتخاب پنل یا پیش‌فرض همین صفحه */
  const effectiveImage = image.trim() || def.image;

  const save = () => {
    onSave(def.key, { eyebrow: eyebrow.trim(), icon: icon.trim(), title: title.trim(), subtitle: subtitle.trim(), image: image.trim(), imageAlt: imageAlt.trim(), imageFocus: imageFocus.trim() });
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-[calc(100%-2rem)] min-[72rem]:max-w-2xl overflow-y-auto" dir="rtl">
        <DialogHeader className="text-right">
          <DialogTitle className="flex items-center gap-2 font-display text-xl text-forest-ink">
            <Images className="size-5 text-forest" />
            ویرایش هیرو «{def.label}»
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <p className="rounded-xl bg-sand/60 px-3.5 py-2.5 text-[11px] leading-5 text-smoke">
            هر فیلد را خالی بگذارید تا همان مقدار پیشفرض صفحه نمایش داده شود. هیروی همهٔ صفحات یکدست است: لیبل نیمهشفاف (متن بالای عنوان + آیکون)، عنوان، زیرعنوان، breadcrumb تیره روی تصویر و گرادیانت محو در پایین عکس.
          </p>
          <Field label="آیکون بالای عنوان">
            <Select dir="rtl" value={icon || "default"} onValueChange={(v) => setIcon(v === "default" ? "" : v)}>
              <SelectTrigger className="h-10 bg-card">
                <span className="flex items-center gap-2">
                  <HeroIconChip iconKey={icon || "mountain"} size="size-6" />
                  <SelectValue placeholder="انتخاب آیکون" />
                </span>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="default">
                  پیش‌فرض {isCustom ? "(کوه)" : `(${PAGE_HERO_ICON_LABELS[pageHeroIconKey(def.icon)]})`}
                </SelectItem>
                {PAGE_HERO_ICON_KEYS.map((k) => (
                  <SelectItem key={k} value={k}>
                    <span className="flex items-center gap-2">
                      <HeroIconChip iconKey={k} size="size-6" />
                      {PAGE_HERO_ICON_LABELS[k]}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <TextField
            label="متن بالای عنوان"
            value={eyebrow}
            onChange={setEyebrow}
            placeholder={def.eyebrow}
            hint="متن کوتاه داخل لیبل نیمه‌شفاف بالای عنوان — خالی = متن پیشفرض صفحه."
          />
          <TextField
            label="عنوان"
            value={title}
            onChange={setTitle}
            placeholder={def.title}
            hint="عنوان بزرگ هیرو — خالی = عنوان پیش‌فرض صفحه. عنوان تب مرورگر هم با همین متن ساخته می‌شود."
          />
          <TextField label="زیرعنوان" value={subtitle} onChange={setSubtitle} placeholder={def.subtitle} hint="جملهٔ کوتاه زیر عنوان — خالی = زیرعنوان پیش‌فرض." />
          <Field label="تصویر پس‌زمینه" hint={isCustom ? "برای صفحهٔ دستی، تصویر پیش‌فرض کوهستانی گروه" : "خالی = تصویر پیش‌فرض همین صفحه."}>
            <div className="flex flex-wrap items-center gap-2">
              {image ? (
                <div className="relative">
                  <img src={previewSrc(image)} alt="تصویر فعلی هیرو" className="h-16 w-28 rounded-lg border border-line object-cover" />
                  <button
                    type="button"
                    onClick={() => setImage("")}
                    title="حذف تصویر (بازگشت به پیش‌فرض)"
                    aria-label="حذف تصویر"
                    className="absolute -left-2 -top-2 grid size-6 place-items-center rounded-full bg-bad text-white shadow-card hover:bg-bad/90"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              ) : def.image ? (
                /* تصویر پیش‌فرض صفحه — دیده می‌شود تا وضعیت فعلی هیرو معلوم باشد (خواستهٔ کاربر) */
                <div className="relative">
                  <img src={previewSrc(def.image)} alt="تصویر پیش‌فرض این صفحه" className="h-16 w-28 rounded-lg border border-line object-cover" />
                  <span className="absolute bottom-1 right-1 rounded-full bg-ink/70 px-1.5 py-0.5 text-[9px] font-bold text-white backdrop-blur-sm">
                    پیش‌فرض
                  </span>
                </div>
              ) : (
                <span className="grid h-16 w-28 place-items-center rounded-lg border border-dashed border-line bg-sand text-[11px] text-smoke">
                  <ImageIcon className="size-4 text-smoke/70" />
                </span>
              )}
              <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setPickerOpen(true)}>
                انتخاب تصویر
              </Button>
            </div>
          </Field>
          {/* کادر برداشت هم‌مقیاس هیرو — روی تصویر اثرگذار (انتخابی یا پیش‌فرض) */}
          {effectiveImage ? (
            <div className="pt-1">
              <HeroFocusPicker
                image={effectiveImage}
                frameW={PAGE_HERO_FRAME.w}
                frameH={PAGE_HERO_FRAME.h}
                focus={imageFocus}
                defaultFocus={PAGE_HERO_FOCUS_DEFAULT}
                onChange={setImageFocus}
              />
            </div>
          ) : null}
          <TextField label="متن جایگزین تصویر (Alt)" value={imageAlt} onChange={setImageAlt} placeholder={def.imageAlt} hint="توضیح کوتاه تصویر برای موتورهای جستجو — خالی = عنوان صفحه." />
          <p className="rounded-xl bg-card px-3.5 py-2.5 text-[11px] leading-5 text-smoke">
            رنگ آیکون داخل لیبل بالای عنوان، خودکار از «رنگ تاکیدی هیرو» در باکس «هیرو صفحه اصلی» گرفته میشود تا همهٔ صفحات همرنگ بمانند.
          </p>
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

      <MediaPicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        onPick={(url) => {
          if (typeof url === "string") setImage(url);
        }}
        title={`تصویر هیرو «${def.label}»`}
      />
    </Dialog>
  );
}

/** پیش‌نمایش کوچک — خلاصهٔ مقادیر مؤثر (ذخیره‌شده یا پیش‌فرض). */
function HeroRowSummary({ def, item }: { def: PageHeroDef; item?: PageHeroItem }) {
  const title = item?.title || def.title;
  const eyebrow = item?.eyebrow || def.eyebrow;
  const subtitle = item?.subtitle || def.subtitle;
  const image = item?.image || def.image;
  return (
    <div className="min-w-0 flex-1">
      <p className="flex items-center gap-2 text-sm font-bold text-forest-ink">
        {def.label}
        <span className="rounded-full bg-sand px-2 py-0.5 text-[10px] font-bold text-smoke" dir="ltr">
          {def.href}
        </span>
      </p>
      {eyebrow ? <p className="mt-0.5 truncate text-[11px] text-smoke/80">بالای عنوان: {eyebrow}</p> : null}
      <p className="mt-0.5 truncate text-[11.5px] text-smoke">عنوان: {title}</p>
      <p className="truncate text-[11px] text-smoke/80">زیرعنوان: {subtitle || "—"}</p>
      <p className="mt-0.5 flex items-center gap-1 text-[10.5px] text-smoke/70">
        <ImageIcon className="size-3" />
        {image ? <span className="truncate" dir="ltr">{image}</span> : "تصویر پیش‌فرض"}
      </p>
    </div>
  );
}

export function PageHeroesEditor({
  defs,
  customPages,
  value,
  onChange,
}: {
  /** تعریف صفحات ثابت — از تنظیمات (اسلاگ‌های زنده) ساخته می‌شود */
  defs: PageHeroDef[];
  /** صفحات دستی «مقالات/صفحات» — هرکدام یک ردیف هیرو هم دارند */
  customPages: CustomPage[];
  value: Record<string, PageHeroItem>;
  onChange: (next: Record<string, PageHeroItem>) => void;
}) {
  const [open, setOpen] = useExclusiveOpen("site-customize");
  const [editing, setEditing] = useState<PageHeroDef | null>(null);

  const rows: PageHeroDef[] = [
    ...defs,
    ...customPages.map((p) => ({
      key: `custom:${p.id}`,
      label: p.title,
      href: `/${p.slug}`,
      title: p.title,
      eyebrow: "",
      subtitle: "",
      icon: "file-text",
      image: "",
      imageAlt: "",
    })),
  ];

  const saveRow = (page: string, item: PageHeroItem) => {
    const empty = !item.eyebrow && !item.icon && !item.title && !item.subtitle && !item.image && !item.imageAlt && !item.imageFocus;
    const next = { ...value };
    if (empty) delete next[page];
    else next[page] = item;
    onChange(next);
    setEditing(null);
    toast.success("هیرو صفحه به‌روزرسانی شد — برای اعمال در سایت، «ذخیره تغییرات» را بزنید.");
  };

  return (
    <>
      <SectionCard
        title="هیرو صفحات"
        desc="متن بالای عنوان، آیکون، عنوان، زیرعنوان و تصویر هیروی همهٔ صفحات (بهجز صفحه اصلی) — ساختار و گرادیانت با هیروی قلهها یکدست است."
        icon={Images}
        onHeaderToggle={() => setOpen((v) => !v)}
        headerExpanded={open}
      >
        <div className={cn("grid transition-all duration-300", open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")}>
          <div className="overflow-hidden">
            {customPages.length === 0 ? null : (
              <p className="mb-2 rounded-xl border border-dashed border-line bg-sand/50 px-3.5 py-2.5 text-[11px] leading-5 text-smoke">
                صفحات ساخته‌شده در «مقالات و صفحات ← صفحات» هم در همین فهرست ظاهر می‌شوند و هیرویشان از همین‌جا تنظیم می‌شود.
              </p>
            )}
            <div className="space-y-2">
              {rows.map((def) => (
                <div key={def.key} className="flex items-center gap-3 rounded-xl border border-line bg-card p-2.5">
                  <HeroIconChip iconKey={value[def.key]?.icon || def.icon} />
                  <HeroRowSummary def={def} item={value[def.key]} />
                  <MiniIconBtn icon={Pencil} title="ویرایش" onClick={() => setEditing(def)} />
                </div>
              ))}
            </div>
            {rows.length === 0 ? (
              <EmptyHint icon={Images} title="صفحه‌ای ثبت نشده است." desc="اول یک صفحه از «مقالات و صفحات» بسازید." />
            ) : null}
          </div>
        </div>
      </SectionCard>

      {editing ? (
        <PageHeroDialog
          key={editing.key}
          def={editing}
          initial={value[editing.key]}
          isCustom={editing.key.startsWith("custom:")}
          onClose={() => setEditing(null)}
          onSave={saveRow}
        />
      ) : null}
    </>
  );
}
