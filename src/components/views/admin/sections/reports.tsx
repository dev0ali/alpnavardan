"use client";

import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpen,
  CalendarDays,
  Coins,
  Copy,
  FileText,
  Image as ImageIcon,
  Images,
  Info,
  Loader2,
  Newspaper,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  TriangleAlert,
  Wand2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { CategoryManagerButton, type ManagedCategoryRow } from "@/components/admin/categories-admin";
import { SHARED_CATEGORY_DEFAULTS } from "@/lib/category-registry";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AdminLoading,
  AdminPager,
  DeleteButton,
  EmptyHint,
  Field,
  MiniIconBtn,
  NumField,
  SelectField,
  SectionCard,
  TextField,
  LockedAuthorFields,
  useAuthorFromSession,
} from "@/components/admin/admin-ui";
import { TabbedEditorDialog, type EditorTabDef } from "@/components/admin/tabbed-editor";
import { RichTextEditor } from "@/components/admin/rich-text-editor";
import { JalaliDateField } from "@/components/admin/jalali-date-field";
import { MediaPicker } from "@/components/admin/media-picker";
import { TrackLinkSelect } from "@/components/views/admin/sections/tracks";
import { adminApi } from "@/components/admin/api";
import { faDateParts, toFa } from "@/lib/fa";
import { PROVINCES } from "@/lib/provinces";
import { slugifyFa } from "@/lib/slug";
import { looksLikeHtml } from "@/lib/sanitize";
import { legacyToHtml } from "@/lib/legacy-content";

const DIFFICULTIES = ["آسان", "متوسط", "دشوار", "فنی"] as const;
const PROVINCE_OPTIONS: string[] = [...PROVINCES];

interface ReportStats {
  /** زمان حرکت از مبدا */
  startTime: string;
  /** زمان رسیدن به قله */
  summitTime: string;
  /** زمان رسیدن به مبدا */
  returnTime: string;
  /** مجموع پیمایش رفت و برگشت */
  distance: string;
  /** ارتفاع نقطه شروع */
  startAltitude: string;
  /** ارتفاع قله */
  altitude: string;
}

const EMPTY_STATS: ReportStats = {
  startTime: "",
  summitTime: "",
  returnTime: "",
  distance: "",
  startAltitude: "",
  altitude: "",
};

interface ReportRow {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  excerpt: string;
  cover: string;
  author: string;
  authorRole: string;
  dateLabel: string;
  dateISO: string;
  programTitle: string;
  difficulty: string;
  durationLabel: string;
  durationDays: number;
  nights: number;
  province: string;
  cityRegion: string;
  content: string;
  stats: ReportStats;
  images: string[];
  type: string;
  trackSlug?: string;
  likes: number;
  /** وضعیت انتشار — خاموش = پیش‌نویس */
  published: boolean;
}

interface ReportForm {
  id: string | null;
  slug: string;
  title: string;
  subtitle: string;
  excerpt: string;
  cover: string;
  author: string;
  authorRole: string;
  dateISO: string;
  programTitle: string;
  difficulty: string;
  durationLabel: string;
  durationDays: number;
  nights: number;
  province: string;
  cityRegion: string;
  content: string;
  stats: ReportStats;
  images: string[];
  type: string;
  trackSlug: string;
  /** وضعیت انتشار — پیش‌فرض روشن (منتشرشده) */
  published: boolean;
}

function emptyForm(): ReportForm {
  return {
    id: null,
    slug: "",
    title: "",
    subtitle: "",
    excerpt: "",
    cover: "",
    author: "",
    authorRole: "",
    dateISO: "",
    programTitle: "",
    difficulty: "متوسط",
    durationLabel: "",
    durationDays: 0,
    nights: 0,
    province: "",
    cityRegion: "",
    content: "",
    stats: { startTime: "", summitTime: "", returnTime: "", distance: "", startAltitude: "", altitude: "" },
    images: [],
    type: "کوهنوردی",
    trackSlug: "",
    published: true,
  };
}

/**
 * متن قدیمی (نشانه‌های ##، >، [TIP]/[WARN]/[CHECK]…) را قبل از ورود به ادیتور
 * به HTML نمایشی تبدیل می‌کند تا WYSIWYG دقیقاً همان چیزی را نشان دهد که در
 * صفحهٔ عمومی رندر می‌شود. محتوای HTML از قبل دست‌نخورده برمی‌گردد.
 */
function toEditorContent(raw: string): string {
  if (!raw || looksLikeHtml(raw)) return raw;
  try {
    return legacyToHtml(raw);
  } catch {
    return raw; // محافظت در برابر خطای غیرمنتظره — هرگز ادیتور را نمی‌شکند
  }
}

/** تاریخ امروز به ISO محلی — برای «تاریخ ایجاد» گزارش جدید */
function todayISO(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * مقدار پیشنهادی اسلاگ/عنوان گزارش بر اساس الگوی:
 * «گزارش صعود به قله [نام قله] در تاریخ [تاریخ ایجاد گزارش]»
 *
 * نام قله به‌صورت خودکار از اطلاعات گزارش استخراج می‌شود: اول مطابقت با
 * فهرست قله‌های سایت داخل «برنامه مرتبط»/عنوان، سپس الگوی متنی «قله …».
 * تاریخ: گزارش جدید = امروز (تاریخ ایجاد)؛ گزارش موجود = تاریخ سفر ثبت‌شده
 * (مدل Report ستون createdAt ندارد) و در نبود آن امروز.
 */
function suggestReportText(opts: {
  programTitle: string;
  title: string;
  dateISO: string;
  isNew: boolean;
  peakNames: string[];
}): string {
  const src = `${opts.programTitle} ${opts.title}`.trim();
  const peak =
    opts.peakNames.find((n) => n && src.includes(n)) ??
    /قله\s+([^\s،؛،—–\-()«»"'.:]+)/.exec(src)?.[1] ??
    "";
  const iso = opts.isNew || !opts.dateISO ? todayISO() : opts.dateISO;
  const date = faDateParts(iso)?.yearLabel ?? "";
  return `گزارش صعود به قله ${peak} در تاریخ ${date}`.replace(/\s+/g, " ").trim();
}

function toForm(r: ReportRow): ReportForm {
  return {
    id: r.id,
    slug: r.slug,
    title: r.title,
    subtitle: r.subtitle ?? "",
    excerpt: r.excerpt,
    cover: r.cover,
    author: r.author,
    authorRole: r.authorRole,
    dateISO: r.dateISO,
    programTitle: r.programTitle,
    difficulty: r.difficulty,
    durationLabel: r.durationLabel,
    durationDays: r.durationDays ?? 0,
    nights: r.nights ?? 0,
    province: r.province ?? "",
    cityRegion: r.cityRegion ?? "",
    content: toEditorContent(r.content),
    stats: {
      startTime: r.stats?.startTime ?? "",
      summitTime: r.stats?.summitTime ?? "",
      returnTime: r.stats?.returnTime ?? "",
      distance: r.stats?.distance ?? "",
      startAltitude: r.stats?.startAltitude ?? "",
      altitude: r.stats?.altitude ?? "",
    },
    images: Array.isArray(r.images) ? r.images : [],
    type: r.type,
    trackSlug: r.trackSlug ?? "",
    published: r.published ?? true,
  };
}

/* ── Wide tabbed editor (5-d) — اطلاعات پایه / جزئیات گزارش / متن / تصاویر و آمار ── */

const EDITOR_TABS: EditorTabDef[] = [
  { key: "basic", label: "اطلاعات پایه", icon: Info },
  { key: "meta", label: "جزئیات گزارش", icon: CalendarDays },
  { key: "content", label: "متن گزارش", icon: FileText },
  { key: "media", label: "تصاویر و آمار", icon: Images },
];

function ReportEditor({
  form,
  onClose,
  onSaved,
}: {
  form: ReportForm;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [f, setF] = useState<ReportForm>(form);
  const [busy, setBusy] = useState(false);
  const [coverPicker, setCoverPicker] = useState(false);
  const [galleryPicker, setGalleryPicker] = useState(false);
  const [confirmPublish, setConfirmPublish] = useState(false);
  /** تأییدیهٔ انتشار یک‌بار صادر شده — جلوگیری از حلقهٔ بازشدن مجدد دیالوگ */
  const publishArmed = useRef(false);
  const authorLock = useAuthorFromSession();
  // فهرست قله‌ها برای استخراج خودکار نام قله در اسلاگ پیشنهادی
  const { data: peaksData } = useQuery({
    queryKey: ["peaks", "admin-slug"],
    queryFn: () => fetch("/api/peaks").then((r) => r.json() as Promise<{ items: { name: string }[] }>),
  });
  /* دسته‌های مدیریت‌شدهٔ گزارش — همان رجیستری که فیلترهای صفحهٔ عمومی /reports از آن می‌خواند */
  const { data: typeCats } = useQuery({
    queryKey: ["admin-categories", "reports"],
    queryFn: () => adminApi<{ categories: ManagedCategoryRow[] }>("/api/admin/categories/reports"),
  });
  const typeOptions: string[] = (() => {
    const names = (typeCats?.categories ?? []).map((c) => c.name).filter(Boolean);
    // رجیستری یکپارچه ∪ پیش‌فرض‌های مشترک — دقیقاً همان فهرست هر دو بخش
    const base = [...new Set([...names, ...SHARED_CATEGORY_DEFAULTS.map((c) => c.name)])];
    if (f.type && !base.includes(f.type)) return [...base, f.type];
    return base;
  })();

  const set = <K extends keyof ReportForm>(key: K, value: ReportForm[K]) =>
    setF((prev) => ({ ...prev, [key]: value }));

  const setStat = (key: keyof ReportStats, value: string) =>
    setF((prev) => ({ ...prev, stats: { ...prev.stats, [key]: value } }));

  const save = async () => {
    if (!f.title.trim() || !f.slug.trim()) {
      toast.error("عنوان و اسلاگ گزارش الزامی است.");
      return;
    }
    // زیرعنوان گزارش الزامی است — زیر تیتر در هیرو نمایش داده می‌شود
    if (!f.subtitle.trim()) {
      toast.error("زیرعنوان گزارش الزامی است.");
      return;
    }
    // لوکیشن سفر — درج استان و شهر/منطقه الزامی است (مثل برنامه‌ها)
    if (!f.province.trim()) {
      toast.error("استان گزارش الزامی است — از فهرست انتخاب کنید.");
      return;
    }
    if (!f.cityRegion.trim()) {
      toast.error("شهر / منطقه گزارش الزامی است.");
      return;
    }
    // 8-d — ترک مسیر فقط برای دستهٔ «کوهنوردی» (پیش‌فرض) الزامی است
    if (f.type === "کوهنوردی" && !f.trackSlug.trim()) {
      toast.error("برای دستهٔ کوهنوردی، انتخاب ترک مسیر الزامی است.");
      return;
    }
    // انتشار در اولین ایجاد — تأییدیهٔ نهایی پس از همهٔ اعتبارسنجی‌ها، پیش از ذخیره
    if (!f.id && f.published && !publishArmed.current) {
      setConfirmPublish(true);
      return;
    }
    setBusy(true);
    // برچسب مدت سفر از فیلدهای روز/شب ساخته می‌شود (مثل برنامه‌ها)؛
    // گزارش‌های قدیمیِ بدون روز/شب، برچسب قبلی‌شان را نگه می‌دارند
    const days = Math.max(0, Math.round(Number(f.durationDays) || 0));
    const nights = Math.max(0, Math.round(Number(f.nights) || 0));
    const durationLabel =
      days > 0 ? (nights > 0 ? `${days} روز و ${nights} شب` : `${days} روز`) : f.durationLabel;
    const payload = {
      ...f,
      durationDays: days,
      nights,
      durationLabel,
      dateLabel: faDateParts(f.dateISO)?.yearLabel ?? "",
      author: authorLock.name,
      authorRole: authorLock.role,
    };
    const res = await adminApi("/api/admin/reports", { method: f.id ? "PUT" : "POST", body: payload });
    if (!res) {
      setBusy(false);
      return;
    }
    // 8-d — اتصال Track انتخاب‌شده به این گزارش (best-effort — صفحهٔ گزارش از trackSlug می‌خواند)
    if (f.trackSlug) {
      await adminApi(`/api/admin/tracks?id=${encodeURIComponent(f.trackSlug)}`, {
        method: "PUT",
        body: { reportSlug: f.slug.trim() },
      });
    }
    // اگر Track عوض شده، اتصال Track قبلی را خالی کن (best-effort)
    if (form.trackSlug && form.trackSlug !== f.trackSlug) {
      await adminApi(`/api/admin/tracks?id=${encodeURIComponent(form.trackSlug)}`, {
        method: "PUT",
        body: { reportSlug: "" },
      });
    }
    setBusy(false);
    toast.success(f.id ? "گزارش سفر به‌روزرسانی شد." : "گزارش سفر جدید ثبت شد.");
    onSaved();
  };

  const renderTab = (active: string) => {
    switch (active) {
      case "meta":
        return (
          <div className="space-y-4">
            <SectionCard title="زمان‌بندی و مشخصات سفر" desc="لوکیشن، تاریخ شروع سفر شمسی و سطح دشواری" icon={CalendarDays}>
              <div className="grid gap-3 sm:grid-cols-2">
                <SelectField label="استان" value={f.province} onChange={(v) => set("province", v)} options={PROVINCE_OPTIONS} />
                <TextField label="شهر / منطقه" value={f.cityRegion} onChange={(v) => set("cityRegion", v)} placeholder="مثلاً کلاردشت" />
                <JalaliDateField
                  label="تاریخ شروع سفر"
                  value={f.dateISO}
                  onChange={(iso) => set("dateISO", iso)}
                  hint="تاریخ شمسی شروع سفر را انتخاب کنید؛ برچسب نمایشی خودکار ساخته می‌شود."
                />
                <SelectField label="سطح دشواری" value={f.difficulty} onChange={(v) => set("difficulty", v)} options={DIFFICULTIES} />
                <NumField label="مدت سفر (روز)" value={f.durationDays} onChange={(v) => set("durationDays", v)} placeholder="۳" />
                <NumField label="مدت سفر (شب)" value={f.nights} onChange={(v) => set("nights", v)} placeholder="۲" />
                <div className="space-y-1.5">
                  <TrackLinkSelect value={f.trackSlug} onChange={(v) => set("trackSlug", v)} />
                  {/* 8-d — ترک مسیر فقط برای کوهنوردی الزامی است؛ در سایر دسته‌ها اختیاری */}
                  {f.type === "کوهنوردی" && !f.trackSlug.trim() && (
                    <p className="flex items-center gap-1.5 text-[11.5px] font-bold text-warn">
                      <TriangleAlert className="size-3.5 shrink-0" />
                      ترک مسیری انتخاب نشده است
                    </p>
                  )}
                </div>
              </div>
            </SectionCard>

            <SectionCard title="تصویر کاور" desc="کاور گزارش در فهرست و صفحه جزئیات" icon={ImageIcon}>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <TextField label="آدرس کاور" value={f.cover} onChange={(v) => set("cover", v)} placeholder="https://…" className="flex-1" />
                <div className="flex items-end gap-2">
                  {f.cover ? (
                    <img src={f.cover} alt="پیش‌نمایش کاور گزارش" className="size-14 rounded-xl border border-line object-cover" />
                  ) : null}
                  <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setCoverPicker(true)}>
                    <ImageIcon className="size-4" />
                    انتخاب از رسانه‌ها
                  </Button>
                </div>
              </div>
            </SectionCard>
          </div>
        );

      case "content":
        return (
          <SectionCard title="چکیده و متن گزارش" desc="روایت سفر — قالب‌بندی کامل از نوار ابزار" icon={FileText}>
            <div className="space-y-3">
              <Field label="چکیده">
                <Textarea rows={2} value={f.excerpt} onChange={(e) => set("excerpt", e.target.value)} placeholder="چکیده‌ای کوتاه از سفر…" />
              </Field>
              <Field label="متن کامل" hint="تیتر، بولد، لیست، جدول و تصویر را از نوار ابزار بالای ویرایشگر اضافه کنید.">
                <RichTextEditor
                  key={f.id ?? "new"}
                  value={f.content}
                  onChange={(html) => set("content", html)}
                  minHeight={340}
                  placeholder="روایت کامل سفر را اینجا بنویسید…"
                />
              </Field>
            </div>
          </SectionCard>
        );

      case "media":
        return (
          <div className="space-y-4">
            <SectionCard title="آمار صعود" desc="شاخص‌های کلیدی سفر — دقیقاً همان‌طور که در صفحه گزارش نمایش داده می‌شود" icon={Coins}>
              <div className="grid gap-3 sm:grid-cols-3">
                <TextField label="زمان حرکت از مبدا" value={f.stats.startTime} onChange={(v) => setStat("startTime", v)} placeholder="۰۴:۳۰" />
                <TextField label="زمان رسیدن به قله" value={f.stats.summitTime} onChange={(v) => setStat("summitTime", v)} placeholder="۱۱:۱۵" />
                <TextField label="زمان رسیدن به مبدا" value={f.stats.returnTime} onChange={(v) => setStat("returnTime", v)} placeholder="۱۸:۴۵" />
                <TextField label="مجموع پیمایش رفت و برگشت" value={f.stats.distance} onChange={(v) => setStat("distance", v)} placeholder="۴۲ کیلومتر" />
                <TextField label="ارتفاع نقطه شروع" value={f.stats.startAltitude} onChange={(v) => setStat("startAltitude", v)} placeholder="۲٬۲۰۰ متر" />
                <TextField label="ارتفاع قله" value={f.stats.altitude} onChange={(v) => setStat("altitude", v)} placeholder="۴٬۸۱۱ متر" />
              </div>
            </SectionCard>

            <SectionCard title="گالری تصاویر گزارش" desc="چندتصویر انتخابی از کتابخانه رسانه — ترتیب همان ترتیب نمایش است" icon={Images}>
              <div className="flex flex-wrap gap-2">
                {f.images.map((url) => (
                  <span key={url} className="group relative flex items-center gap-2 rounded-full border border-line bg-card py-1 pl-4 pr-1">
                    <img src={url} alt="تصویر گزارش" className="size-7 rounded-full object-cover" />
                    <span className="max-w-44 truncate text-[11px] text-smoke" dir="ltr">
                      {url.split("/").pop() || url}
                    </span>
                    <button
                      type="button"
                      aria-label="حذف تصویر از گزارش"
                      onClick={() => set("images", f.images.filter((u) => u !== url))}
                      className="text-bad transition-colors hover:text-bad/70"
                    >
                      <X className="size-3.5" />
                    </button>
                  </span>
                ))}
                <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setGalleryPicker(true)}>
                  <Plus className="size-4" />
                  افزودن تصاویر
                </Button>
              </div>
            </SectionCard>
          </div>
        );

      /* basic */
      default:
        return (
          <SectionCard title="اطلاعات سفر" desc="مشخصات اصلی گزارش" icon={Newspaper}>
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField label="عنوان گزارش" value={f.title} onChange={(v) => set("title", v)} placeholder="سه روز در دامنه سبلان" className="sm:col-span-2" />
              <TextField
                label="زیرعنوان گزارش (الزامی)"
                value={f.subtitle}
                onChange={(v) => set("subtitle", v)}
                placeholder="سه روز در میان برف، سکوت و شکوه قله‌ها"
                hint="زیر تیتر در هیرو صفحه گزارش نمایش داده می‌شود."
                className="sm:col-span-2"
              />
              <Field label="اسلاگ (نشانی)" hint="فارسی یا لاتین، بدون فاصله — با دکمهٔ کنارش از اطلاعات گزارش (نام قله و تاریخ) تولید می‌شود">
                <div className="flex gap-2">
                  <Input
                    value={f.slug}
                    onChange={(e) => set("slug", e.target.value)}
                    placeholder="گزارش-صعود-به-قله-دماوند"
                    dir="auto"
                    className="flex-1"
                    aria-label="اسلاگ (نشانی)"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    title="تولید خودکار اسلاگ از اطلاعات گزارش (نام قله و تاریخ ایجاد)"
                    aria-label="تولید خودکار اسلاگ"
                    className="size-9 shrink-0"
                    onClick={() => {
                      if (!f.title.trim()) {
                        toast.error("برای تولید اسلاگ، ابتدا عنوان گزارش را پر کنید تا نام قله استخراج شود.");
                        return;
                      }
                      const suggested = suggestReportText({
                        programTitle: f.programTitle,
                        title: f.title,
                        dateISO: f.dateISO,
                        isNew: !f.id,
                        peakNames: (peaksData?.items ?? []).map((p) => p.name),
                      });
                      const slug = slugifyFa(suggested);
                      if (!slug) {
                        toast.error("اسلاگی تولید نشد — عنوان گزارش را کامل کنید.");
                        return;
                      }
                      set("slug", slug);
                      // عنوان پیشنهادی پیش‌فرض — فقط وقتی عنوان خالی است
                      if (!f.title.trim()) set("title", suggested);
                      toast.success(`اسلاگ تولید شد: ${slug}`);
                    }}
                  >
                    <Wand2 className="size-4" />
                  </Button>
                </div>
              </Field>
              <div className="flex items-start gap-2">
                <SelectField
                  label="دسته‌بندی"
                  value={f.type}
                  onChange={(v) => set("type", v)}
                  options={typeOptions}
                  className="flex-1"
                />
                <div className="pt-[26px]">
                  <CategoryManagerButton kind="reports" label="دسته‌بندی" />
                </div>
              </div>
              <LockedAuthorFields author={authorLock.name} authorRole={authorLock.role} />
              <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-card px-3.5 py-2.5 sm:col-span-2">
                <div>
                  <p className="text-xs font-bold text-forest-ink">وضعیت انتشار</p>
                  <p className="text-[11px] leading-4 text-smoke">خاموش = پیش‌نویس؛ در سایت عمومی نمایش داده نمی‌شود.</p>
                </div>
                <Switch checked={f.published} onCheckedChange={(v) => set("published", v)} aria-label="وضعیت انتشار" />
              </div>
            </div>
          </SectionCard>
        );
    }
  };

  return (
    <>
      <TabbedEditorDialog
        open
        onOpenChange={(o) => {
          if (!o) onClose();
        }}
        title={f.id ? "ویرایش گزارش سفر" : "گزارش سفر جدید"}
        description="اطلاعات سفر را در تب‌ها کامل کنید — تغییرها با «ذخیره گزارش» ثبت می‌شود."
        tabs={EDITOR_TABS}
        footer={
          <>
            <Button type="button" onClick={save} disabled={busy} className="min-w-36 gap-2">
              {busy ? <Loader2 className="size-4 animate-spin" /> : null}
              ذخیره گزارش
            </Button>
            <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
              انصراف
            </Button>
          </>
        }
      >
        {renderTab}
      </TabbedEditorDialog>

      <MediaPicker
        open={coverPicker}
        onOpenChange={setCoverPicker}
        onPick={(url) => {
          if (typeof url === "string") set("cover", url);
        }}
        title="انتخاب کاور گزارش"
      />
      <MediaPicker
        open={galleryPicker}
        onOpenChange={setGalleryPicker}
        multi
        onPick={(urls) => {
          if (Array.isArray(urls)) {
            set("images", [...f.images, ...urls.filter((u) => !f.images.includes(u))]);
          }
        }}
        title="افزودن تصاویر به گزارش"
      />

      <AlertDialog open={confirmPublish} onOpenChange={setConfirmPublish}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-forest-ink">انتشار گزارش؟</AlertDialogTitle>
            <AlertDialogDescription>آیا از انتشار این محتوا اطمینان دارید؟</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>انصراف</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                publishArmed.current = true;
                setConfirmPublish(false);
                void save();
              }}
            >
              بله، منتشر کن
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export function ReportsSection() {
  const [editorOpen, setEditorOpen] = useState(false);
  const [form, setForm] = useState<ReportForm>(emptyForm);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const qc = useQueryClient();

  const { data: items, isPending, refetch } = useQuery({
    queryKey: ["admin-reports"],
    queryFn: () => adminApi<{ items: ReportRow[] }>("/api/admin/reports").then((d) => d?.items ?? []),
  });

  const { data: settingsData } = useQuery({
    queryKey: ["admin-settings"],
    queryFn: () => adminApi<{ settings: { reportHeader?: string } }>("/api/admin/settings").then((d) => d?.settings ?? {}),
  });
  const headerSlug = settingsData?.reportHeader ?? "";

  const remove = async (r: ReportRow) => {
    const res = await adminApi(`/api/admin/reports?id=${encodeURIComponent(r.id)}`, { method: "DELETE" });
    if (!res) return;
    toast.success(`گزارش «${r.title}» حذف شد.`);
    void refetch();
  };

  /** گزارش پین‌شده — فقط یک گزارش می‌تواند پین باشد؛ انتخاب در Settings ذخیره می‌شود */
  const setHeader = async (r: ReportRow) => {
    // گزارش منتشرنشده امکان پین‌شدن ندارد
    if (r.published === false) {
      toast.error("گزارش منتشرنشده را نمی‌توان پین کرد — ابتدا آن را منتشر کنید.");
      return;
    }
    const res = await adminApi("/api/admin/settings", { method: "PUT", body: { reportHeader: r.slug } });
    if (!res) return;
    toast.success("وضعیت پین گزارش به‌روزرسانی شد.");
    void qc.invalidateQueries({ queryKey: ["admin-settings"] });
  };

  /** برداشتن پین گزارش */
  const clearHeader = async () => {
    const res = await adminApi("/api/admin/settings", { method: "PUT", body: { reportHeader: "" } });
    if (!res) return;
    toast.success("پین گزارش برداشته شد.");
    void qc.invalidateQueries({ queryKey: ["admin-settings"] });
  };

  /** کلون — رونوشت با عنوان «(کپی)»، بدون انتشار و بدون اسلاگ (پس از باز کردن و ذخیره ساخته می‌شود) */
  const openClone = (r: ReportRow) => {
    const base = toForm(r);
    setForm({
      ...base,
      id: null,
      slug: "",
      title: `${r.title} (کپی)`,
      published: false,
      trackSlug: "",
    });
    setEditorOpen(true);
  };

  /* جستجو + صفحه‌بندی سمت کلاینت — عین بخش مقالات (هوک‌ها همیشه قبل از return زودهنگام) */
  const needle = query.trim();
  const filtered = useMemo(
    () =>
      (items ?? []).filter((r) =>
        !needle
          ? true
          : [r.title, r.slug, r.type, r.programTitle].some((v) => String(v).includes(needle))
      ),
    [items, needle]
  );

  if (isPending || !items) return <AdminLoading />;

  const PAGE_SIZE = 15;
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageRows = filtered.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  return (
    <div className="rounded-2xl border border-line bg-card shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5">
        <p className="text-sm font-extrabold text-forest-ink">{toFa(filtered.length)} گزارش ثبت شده</p>
        <div className="flex flex-wrap items-center gap-2">
          {/* جستجو */}
          <div className="relative">
            <Search className="absolute right-3 top-1/2 size-4 -translate-y-1/2 text-smoke" />
            <Input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
              placeholder="جستجوی عنوان، نشانی یا دسته…"
              aria-label="جستجوی گزارش‌ها"
              className="h-9 w-52 pr-9 text-xs"
            />
          </div>
          <CategoryManagerButton kind="reports" label="دسته‌بندی" />
          <Button size="sm" className="gap-1.5" onClick={() => { setForm(emptyForm()); setEditorOpen(true); }}>
            <Plus className="size-4" />
            گزارش جدید
          </Button>
        </div>
      </div>

      {items.length === 0 ? (
        <EmptyHint icon={BookOpen} title="هنوز گزارشی ثبت نشده است." desc="اولین روایت سفر را منتشر کنید." />
      ) : filtered.length === 0 ? (
        <EmptyHint icon={BookOpen} title="گزارشی با این جستجو یافت نشد." desc="عبارت دیگری را امتحان کنید." />
      ) : (
        <div className="scrollbar-slim overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="border-line bg-sand/50 hover:bg-transparent">
                <TableHead className="w-10 px-2 text-center" title="پین کردن">
                  <Pin className="mx-auto size-4 text-smoke" aria-label="پین کردن" />
                </TableHead>
                <TableHead className="text-right">عنوان</TableHead>
                <TableHead className="text-right">دسته‌بندی</TableHead>
                <TableHead className="text-right">تاریخ شروع سفر</TableHead>
                <TableHead className="text-right">پسندها</TableHead>
                <TableHead className="text-center">عملیات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pageRows.map((r) => (
                <TableRow key={r.id} className="border-line">
                  <TableCell className="px-2 text-center">
                    <input
                      type="radio"
                      name="report-header"
                      checked={headerSlug === r.slug}
                      disabled={r.published === false}
                      onChange={() => void setHeader(r)}
                      title={r.published === false ? "گزارش منتشرنشده امکان پین‌شدن ندارد" : "پین کردن این گزارش"}
                      aria-label={`پین کردن «${r.title}»`}
                      className="size-4 cursor-pointer accent-forest disabled:cursor-not-allowed disabled:opacity-40"
                    />
                  </TableCell>
                  <TableCell>
                    <p className="text-[13px] font-bold leading-6 text-forest-ink">
                      {r.title}
                      {headerSlug === r.slug ? (
                        <span className="mr-2 inline-flex items-center gap-1 rounded-full bg-sun-tint px-2 py-0.5 text-[10px] font-bold text-sun-deep">
                          <Pin className="size-3" />
                          پین شده
                        </span>
                      ) : null}
                    </p>
                    <p className="text-[11px] text-smoke">/{r.slug}</p>
                    {r.published === false && (
                      <span className="mt-1 inline-block whitespace-nowrap rounded-full bg-ink/8 px-2 py-0.5 text-[10px] font-bold text-smoke">
                        پیش‌نویس
                      </span>
                    )}
                  </TableCell>
                  <TableCell>
                    <span
                      className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        r.type === "طبیعت‌گردی" ? "bg-lake-tint text-lake" : "bg-forest-tint text-forest-ink"
                      }`}
                    >
                      {r.type}
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-smoke">{r.dateLabel || toFa(r.dateISO)}</TableCell>
                  <TableCell className="tabular-fa text-[11px] text-smoke">{toFa(r.likes)}</TableCell>
                  <TableCell>
                    <div className="flex items-center justify-center gap-0.5">
                      <MiniIconBtn icon={Pencil} title="ویرایش" onClick={() => { setForm(toForm(r)); setEditorOpen(true); }} />
                      <MiniIconBtn icon={Copy} title="کلون (کپی) گزارش" onClick={() => openClone(r)} />
                      {headerSlug === r.slug ? (
                        <MiniIconBtn icon={PinOff} tone="danger" title="حذف پین" onClick={() => void clearHeader()} />
                      ) : null}
                      <DeleteButton onConfirm={() => void remove(r)} message={`گزارش «${r.title}» برای همیشه حذف می‌شود. مطمئنید؟`} />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <AdminPager page={safePage} pageCount={pageCount} total={filtered.length} unit="گزارش" onPage={setPage} />

      {editorOpen ? (
        <ReportEditor
          key={form.id ?? "new"}
          form={form}
          onClose={() => setEditorOpen(false)}
          onSaved={() => {
            setEditorOpen(false);
            void refetch();
          }}
        />
      ) : null}
    </div>
  );
}
