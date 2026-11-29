"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpen,
  CalendarClock,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Cloud,
  Coins,
  Copy,
  FileText,  Image as ImageIcon,
  Images,
  Info,
  Loader2,
  Newspaper,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Route,
  Search,
  SearchCheck,
  TriangleAlert,
  ThumbsDown,
  ThumbsUp,
  UserRound,
  Wand2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
  RowShell,
  SelectField,
  SectionCard,
  TextField,
} from "@/components/admin/admin-ui";
import { AuthorPicker, useAuthorPicker } from "@/components/admin/author-picker";
import { TabbedEditorDialog, type EditorTabDef } from "@/components/admin/tabbed-editor";
import { SeoTab, useSeoRecord } from "@/components/admin/seo-tab";
import { EMPTY_SEO, type SeoData } from "@/lib/seo";
import { RichTextEditor } from "@/components/admin/rich-text-editor";
import { JalaliDateField } from "@/components/admin/jalali-date-field";
import { MediaPicker } from "@/components/admin/media-picker";
import { TrackLinkSelect } from "@/components/views/admin/sections/tracks";
import { adminApi } from "@/components/admin/api";
import { faDateParts, normalizeTripDifficulty, toFa, TRIP_DIFFICULTIES } from "@/lib/fa";
import { PROVINCES } from "@/lib/provinces";
import { slugifyFa } from "@/lib/slug";
import { looksLikeHtml } from "@/lib/sanitize";
import { legacyToHtml } from "@/lib/legacy-content";
import { cn } from "@/lib/utils";
import type { GuideInfo, ItineraryDay } from "@/lib/types";
import {
  MAX_WEATHER_LEN,
  weatherConditionsWithDefaults,
} from "@/lib/weather-conditions";
import { thumbSrc } from "@/lib/media-preview";
import { HeroFocusPicker } from "@/components/admin/hero-focus-picker";
import { PAGE_HERO_FOCUS_DEFAULT, PAGE_HERO_FRAME } from "@/lib/hero-crop";

const PROVINCE_OPTIONS: string[] = [...PROVINCES];

/** سمت پیش‌فرض سرپرست و مسئولین — عین کادر برنامه‌ها */
const GUIDE_ROLE_DEFAULT = "سرپرست برنامه";
const CREW_ROLE_DEFAULT = "مسئول برنامه";
/** سقف شب‌مانی — مثل برنامه‌ها */
const MAX_NIGHTS = 8;

/** گزینه‌های «منبع آب در مسیر» — پیش‌فرض نامشخص */
const WATER_SOURCE_OPTIONS = ["دارد", "ندارد", "نامشخص"] as const;

/** کلید رجیستری شرایط جوی صعود — lib/weather-conditions */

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
  /** تعداد اعضای گروه */
  people: string;
}

interface ReportRow {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  excerpt: string;
  cover: string;
  imageFocus?: string;
  author: string;
  authorRole: string;
  dateLabel: string;
  dateISO: string;
  /** تاریخ بازگشت (ISO) — خالی = دادهٔ قدیمی */
  endISO?: string;
  weather?: string;
  waterSource?: string;
  guide?: GuideInfo;
  itinerary?: ItineraryDay[];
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
  /** شمارش رأی مثبت بازخورد («آیا این گزارش برای شما مفید بود؟») */
  feedbackUp: number;
  /** شمارش رأی منفی بازخورد */
  feedbackDown: number;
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
  imageFocus: string;
  author: string;
  authorRole: string;
  /** تاریخ/ساعت شروع سفر (ISO) — ممکن است «Tساعت» داشته باشد */
  dateISO: string;
  /** تاریخ/ساعت بازگشت (ISO) — سقف دادهٔ قدیمی خالی است */
  endISO: string;
  /** شرایط جوی صعود */
  weather: string;
  /** منبع آب در مسیر */
  waterSource: string;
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
  /** روزشمار و مسیر — عین روزشمار برنامه‌ها */
  itinerary: ItineraryDay[];
  type: string;
  trackSlug: string;
  /** سرپرست و مسئولین — عین کادر برنامه‌ها */
  guideId: string;
  guideRole: string;
  /** نام سرپرستِ ثبت‌شدهٔ قبلی (دادهٔ قدیمی) — برای پیش‌انتخاب تا انتخاب عضو */
  guideLegacyName: string;
  crewIds: string[];
  crewRoles: string[];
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
    imageFocus: "",
    author: "",
    authorRole: "",
    dateISO: "",
    endISO: "",
    weather: "",
    waterSource: "نامشخص",
    programTitle: "",
    difficulty: "",
    durationLabel: "",
    durationDays: 0,
    nights: 0,
    province: "",
    cityRegion: "",
    content: "",
    stats: { startTime: "", summitTime: "", returnTime: "", distance: "", startAltitude: "", altitude: "", people: "" },
    images: [],
    itinerary: [],
    type: "کوهنوردی",
    trackSlug: "",
    guideId: "",
    guideRole: GUIDE_ROLE_DEFAULT,
    guideLegacyName: "",
    crewIds: [],
    crewRoles: [CREW_ROLE_DEFAULT, CREW_ROLE_DEFAULT, CREW_ROLE_DEFAULT],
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
    imageFocus: r.imageFocus ?? "",
    author: r.author,
    authorRole: r.authorRole,
    // گزارش‌های قدیمی: ساعتِ آمار به تاریخ شروع منتقل می‌شود (عین انتقال دادهٔ برنامه‌ها)
    dateISO: withLegacyDepartureTime(r.dateISO ?? "", r.stats?.startTime),
    endISO: withLegacyDepartureTime((r.endISO ?? "").trim(), r.stats?.returnTime),
    weather: r.weather ?? "",
    waterSource: (r.waterSource ?? "نامشخص") as string,
    programTitle: r.programTitle,
    difficulty: normalizeTripDifficulty(r.difficulty),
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
      people: r.stats?.people ?? "",
    },
    images: Array.isArray(r.images) ? r.images : [],
    itinerary: Array.isArray(r.itinerary) ? r.itinerary : [],
    type: r.type,
    trackSlug: r.trackSlug ?? "",
    guideId: "",
    guideRole: r.guide?.role?.trim() || GUIDE_ROLE_DEFAULT,
    guideLegacyName: r.guide?.name ?? "",
    crewIds: (r.guide?.crew ?? []).map((c) => c.id).filter(Boolean),
    crewRoles: [0, 1, 2].map((i) => r.guide?.crew?.[i]?.label?.trim() || CREW_ROLE_DEFAULT),
    published: r.published ?? true,
  };
}

function initialsFrom(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  return parts.slice(0, 2).map((p) => p.charAt(0)).join("·");
}

/** تفاضل روزِ تقویمی بین تاریخ شروع و بازگشت — null یعنی یکی از تاریخ‌ها نامعتبر است. */
function calendarDayDiff(startISO: string, endISO: string): number | null {
  const s = startISO.slice(0, 10);
  const e = endISO.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || !/^\d{4}-\d{2}-\d{2}$/.test(e)) return null;
  const ms = new Date(`${e}T00:00:00`).getTime() - new Date(`${s}T00:00:00`).getTime();
  if (Number.isNaN(ms)) return null;
  return Math.round(ms / 86400000);
}

/** ساعت نمایشی (ارقام فارسی) از بخش ساعتِ ISO — «2027-07-09T04:30» → «۰۴:۳۰» */
function timeFromIso(iso: string): string {
  const t = (iso ?? "").split("T")[1]?.slice(0, 5) ?? "";
  return /^\d{2}:\d{2}$/.test(t) ? toFa(t) : "";
}

/** ساعت قدیمی فیلدهای متنی آمار را به ISO بدون ساعت منتقل می‌کند. */
function withLegacyDepartureTime(iso: string, legacyTime?: string): string {
  const base = (iso ?? "").trim();
  if (!base || base.includes("T")) return base;
  const digits = (legacyTime ?? "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).trim().slice(0, 5);
  return /^\d{2}:\d{2}$/.test(digits) ? `${base}T${digits}` : base;
}

/** ردیف‌های روزشمار را با مدت سفر هم‌عرض می‌کند (فقط رشد خودکار؛ حفظ ردیف‌های پرشده) */
function growItinerary(prev: ItineraryDay[], days: number): ItineraryDay[] {
  return prev.length < days
    ? [...prev, ...Array.from({ length: days - prev.length }, (_, k) => ({ day: prev.length + k + 1, title: "", desc: "", alt: 0 }))]
    : prev;
}

/* ── تنظیمات شرایط جوی صعود — دیالوگ ادیت فهرست (بدون آیکون، عین الگوی دسته‌بندی) ── */

function WeatherConditionManager({
  open,
  onOpenChange,
  current,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  current: string[];
  onSaved?: (items: string[]) => void;
}) {
  const qc = useQueryClient();
  const [items, setItems] = useState<string[]>(current);
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);

  // بازگشایی دیالوگ با آخرین فهرست
  const [lastOpen, setLastOpen] = useState(open);
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) setItems(current);
  }

  const save = async () => {
    const clean = items.map((v) => v.trim()).filter(Boolean);
    if (clean.length === 0) {
      toast.error("حداقل یک شرط جوی لازم است.");
      return;
    }
    setBusy(true);
    const res = await adminApi("/api/admin/weather-conditions", { method: "POST", body: { items: clean } });
    setBusy(false);
    if (!res) return;
    toast.success("فهرست شرایط جوی صعود ذخیره شد.");
    void qc.invalidateQueries({ queryKey: ["admin-weather-conditions"] });
    onSaved?.(clean);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-[calc(100%-2rem)] min-[32rem]:max-w-md overflow-y-auto" dir="rtl">
        <DialogHeader className="text-right">
          <DialogTitle className="flex items-center gap-2 font-display text-xl text-forest-ink">
            <Cloud className="size-5 text-forest" />
            شرایط جوی صعود
          </DialogTitle>
          <DialogDescription>
            فهرست گزینه‌های «شرایط جوی صعود» — افزودن، تغییر نام و حذف گزینه‌ها دستی است.
          </DialogDescription>
        </DialogHeader>

        <div className="flex gap-2 rounded-xl border border-dashed border-line bg-sand/50 p-2.5">
          <Input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="شرط جدید — مثل آفتابی"
            aria-label="شرط جوی جدید"
            className="flex-1"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                const v = newName.trim().slice(0, MAX_WEATHER_LEN);
                if (!v) return;
                if (items.includes(v)) {
                  toast.error("این شرط از قبل وجود دارد.");
                  return;
                }
                setItems((prev) => [...prev, v]);
                setNewName("");
              }
            }}
          />
          <Button
            type="button"
            size="sm"
            className="shrink-0 gap-1.5"
            disabled={busy}
            onClick={() => {
              const v = newName.trim().slice(0, MAX_WEATHER_LEN);
              if (!v) {
                toast.error("نام شرط را وارد کنید.");
                return;
              }
              if (items.includes(v)) {
                toast.error("این شرط از قبل وجود دارد.");
                return;
              }
              setItems((prev) => [...prev, v]);
              setNewName("");
            }}
          >
            <Plus className="size-4" />
            ایجاد
          </Button>
        </div>

        <div className="scrollbar-slim max-h-[46vh] space-y-2 overflow-y-auto pl-1">
          {items.map((it, i) => (
            <div key={`${it}-${i}`} className="rounded-xl border border-line bg-card p-2 shadow-card">
              <div className="flex items-center gap-2">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-sand text-smoke">
                  <Cloud className="size-4" />
                </span>
                <Input
                  value={it}
                  aria-label={`شرط جوی ${toFa(i + 1)}`}
                  className="flex-1"
                  onChange={(e) =>
                    setItems((prev) => prev.map((v, j) => (j === i ? e.target.value.slice(0, MAX_WEATHER_LEN) : v)))
                  }
                />
                <MiniIconBtn
                  icon={X}
                  title="حذف ردیف"
                  tone="danger"
                  onClick={() => setItems((prev) => prev.filter((_, j) => j !== i))}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <Button type="button" size="sm" disabled={busy} onClick={() => void save()}>
            ذخیره فهرست
          </Button>
          <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => onOpenChange(false)}>
            انصراف
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ── Wide tabbed editor — اطلاعات پایه / زمانبندی گزارش / جزئیات گزارش / متن / روزشمار و مسیر / تصاویر و آمار ── */

const EDITOR_TABS: EditorTabDef[] = [
  { key: "basic", label: "اطلاعات پایه", icon: Info },
  { key: "schedule", label: "زمانبندی گزارش", icon: CalendarClock },
  { key: "meta", label: "جزئیات گزارش", icon: CalendarDays },
  { key: "content", label: "متن گزارش", icon: FileText },
  { key: "route", label: "روزشمار و مسیر", icon: Route },
  /* تب «تصاویر و آمار» حذف شد — همهٔ اطلاعاتش (آمار صعود + گالری تصاویر) به تب «جزئیات گزارش» منتقل شده است */
  { key: "seo", label: "SEO", icon: SearchCheck },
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
  /* تنظیمات سئو (تب SEO) — مدل مشترک مقالات (SeoMeta، contentType=report؛ contentId = id گزارش) */
  const [seo, setSeo] = useState<SeoData>(EMPTY_SEO);
  const seoRecord = useSeoRecord("report", form.id);
  // الگوی رسمی React «تنظیم state هنگام رسیدن دادهٔ جدید» — بدون افکت
  const [lastSeo, setLastSeo] = useState<SeoData | null>(null);
  if (seoRecord.seo && seoRecord.seo !== lastSeo) {
    setLastSeo(seoRecord.seo);
    setSeo(seoRecord.seo);
  }
  const [confirmPublish, setConfirmPublish] = useState(false);
  /** تأییدیهٔ انتشار یک‌بار صادر شده — جلوگیری از حلقهٔ بازشدن مجدد دیالوگ */
  const publishArmed = useRef(false);
  const { me, isAdmin, myRole, authors } = useAuthorPicker();
  /** دیالوگ مدیریت شرایط جوی صعود */
  const [weatherManagerOpen, setWeatherManagerOpen] = useState(false);

  /* اعضای گروه — سرپرست و مسئولین سفر از همین لیست انتخاب می‌شوند */
  const { data: membersData } = useQuery({
    queryKey: ["admin-members", "report-crew"],
    queryFn: () => adminApi<{ items: { id: string; fullName: string; avatar: string }[] }>("/api/admin/users"),
  });
  interface MemberOption {
    id: string;
    name: string;
    avatar: string;
  }
  const memberOptions: MemberOption[] = (membersData?.items ?? [])
    .filter((m) => m.fullName?.trim())
    .map((m) => ({ id: m.id, name: m.fullName, avatar: m.avatar ?? "" }));
  const memberById = new Map(memberOptions.map((m) => [m.id, m]));
  /* دادهٔ قدیمی: سرپرستِ ثبت‌شده فقط نام دارد — با ورود لیست اعضا، عضوِ هم‌نام خودکار پیش‌انتخاب می‌شود. */
  const [lastMembersLen, setLastMembersLen] = useState(memberOptions.length);
  if (memberOptions.length !== lastMembersLen) {
    setLastMembersLen(memberOptions.length);
    setF((prev) => {
      let guideId = prev.guideId;
      if (!guideId && prev.guideLegacyName) {
        guideId = memberOptions.find((m) => m.name === prev.guideLegacyName)?.id ?? "";
      }
      const crewIds = prev.crewIds.filter((id) => memberById.has(id));
      if (guideId === prev.guideId && crewIds.length === prev.crewIds.length) return prev;
      return { ...prev, guideId, crewIds };
    });
  }

  // فهرست قله‌ها برای استخراج خودکار نام قله در اسلاگ پیشنهادی
  const { data: peaksData } = useQuery({
    queryKey: ["peaks", "admin-slug"],
    queryFn: () => fetch("/api/peaks?view=picker").then((r) => r.json() as Promise<{ items: { name: string }[] }>),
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

  /* شرایط جوی صعود — رجیستری قابل ادیت (∪ پیش‌فرض‌ها) */
  const { data: weatherData } = useQuery({
    queryKey: ["admin-weather-conditions"],
    queryFn: () =>
      adminApi<{ conditions: string[] }>("/api/admin/weather-conditions").then((d) => d?.conditions ?? []),
  });
  const weatherOptions: string[] = useMemo(() => {
    const stored = weatherData ?? [];
    const base = (stored.length > 0 ? stored : weatherConditionsWithDefaults(stored)).slice();
    if (f.weather && !base.includes(f.weather)) base.push(f.weather);
    return base;
  }, [weatherData, f.weather]);

  const set = <K extends keyof ReportForm>(key: K, value: ReportForm[K]) =>
    setF((prev) => ({ ...prev, [key]: value }));

  const setStat = (key: keyof ReportStats, value: string) =>
    setF((prev) => ({ ...prev, stats: { ...prev.stats, [key]: value } }));

  /** مدت (روز) و شب‌مانی از تفاضل تاریخ بازگشت و شروع خودکار پر می‌شود — عین مکانیزم برنامه‌ها */
  const autoFillDuration = (startISO: string, endISO: string) => {
    const diff = calendarDayDiff(startISO, endISO);
    // تاریخ نامعتبر یا بازگشتِ قبل از اعزام: چیزی ننویس تا عدد منفی در فیلدها نیاید
    if (diff === null || diff < 0) return;
    const days = diff + 1;
    const nights = Math.min(diff, MAX_NIGHTS);
    setF((prev) => ({ ...prev, durationDays: days, nights, itinerary: growItinerary(prev.itinerary, days) }));
  };

  /** همگام‌سازی تعداد ردیف‌های روزشمار با مدت سفر (حفظ ردیف‌های پرشده) */
  const syncItinerary = () => {
    const n = Math.max(1, Math.floor(f.durationDays) || 1);
    setF((prev) => {
      if (prev.itinerary.length === n) return prev;
      const next = prev.itinerary.slice(0, n);
      while (next.length < n) next.push({ day: next.length + 1, title: "", desc: "", alt: 0 });
      return { ...prev, itinerary: next.map((r, i) => ({ ...r, day: i + 1 })) };
    });
  };

  const moveRow = (i: number, dir: -1 | 1) => {
    setF((prev) => {
      const arr = [...prev.itinerary];
      const j = i + dir;
      if (j < 0 || j >= arr.length) return prev;
      [arr[i], arr[j]] = [arr[j], arr[i]];
      return { ...prev, itinerary: arr };
    });
  };

  /** روزها/شب‌ها ثبت‌شده با تفاضل تاریخ — برای پیام وضعیت تب زمانبندی */
  const scheduleDiff = calendarDayDiff(f.dateISO, f.endISO);
  const scheduleCalcDays = scheduleDiff === null ? f.durationDays : scheduleDiff + 1;
  const scheduleCalcNights = scheduleDiff === null ? f.nights : scheduleDiff;
  const scheduleOverride = scheduleDiff !== null && (f.durationDays !== scheduleCalcDays || f.nights !== scheduleCalcNights);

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
    /* تب زمانبندی — تاریخ رفت/برگشت (تاریخ و ساعت) الزامی است؛ سوییچ «اعلام در گروه» ندارد */
    if (!f.dateISO.split("T")[0] || !/^\d{4}-\d{2}-\d{2}$/.test(f.dateISO.split("T")[0])) {
      toast.error("تاریخ شروع سفر الزامی است.");
      return;
    }
    if (!/^\d{2}:\d{2}$/.test(f.dateISO.split("T")[1]?.slice(0, 5) ?? "")) {
      toast.error("ساعت شروع سفر الزامی است.");
      return;
    }
    if (!f.endISO.split("T")[0] || !/^\d{4}-\d{2}-\d{2}$/.test(f.endISO.split("T")[0])) {
      toast.error("تاریخ بازگشت الزامی است.");
      return;
    }
    if (!/^\d{2}:\d{2}$/.test(f.endISO.split("T")[1]?.slice(0, 5) ?? "")) {
      toast.error("ساعت بازگشت الزامی است.");
      return;
    }
    if (f.endISO.slice(0, 10) < f.dateISO.slice(0, 10)) {
      toast.error("تاریخ بازگشت نمی‌تواند قبل از تاریخ شروع سفر باشد.");
      return;
    }
    if (Number.isNaN(Number(f.durationDays)) || Number(f.durationDays) < 1) {
      toast.error("مدت سفر (روز) باید حداقل ۱ باشد.");
      return;
    }
    if (Number(f.nights) < 0) {
      toast.error("شب‌مانی نمی‌تواند منفی باشد.");
      return;
    }
    if (Number(f.nights) > MAX_NIGHTS) {
      toast.error(`شب‌مانی حداکثر ${toFa(MAX_NIGHTS)} شب است.`);
      return;
    }
    // تعداد اعضای گروه — الزامی (جای «ظرفیت» برنامه‌های اجراشده)
    const membersCount = Number(f.stats.people);
    if (!Number.isFinite(membersCount) || membersCount < 1) {
      toast.error("تعداد اعضای گروه باید حداقل ۱ نفر باشد.");
      return;
    }
    // سرپرست — الزامی است و باید از لیست اعضای گروه انتخاب شده باشد
    // (فقط اگر لیست اعضا به هر دلیل بارگذاری نشد، نامِ ثبت‌شدهٔ قبلی پذیرفته می‌شود)
    if (!memberById.get(f.guideId) && (memberOptions.length > 0 || !f.guideLegacyName.trim())) {
      toast.error("انتخاب سرپرست سفر از لیست اعضای گروه الزامی است.");
      return;
    }
    // مسئولین — هر عضو حداکثر یک‌بار (تکراری‌ها در ذخیره صرف‌نظر می‌شوند)
    {
      const unique = [...new Set(f.crewIds.filter(Boolean))];
      if (unique.length !== f.crewIds.filter(Boolean).length) {
        toast.error("هر عضو فقط یک‌بار قابل انتخاب است — انتخاب‌های تکراری را حذف کنید.");
        return;
      }
    }
    // روزشمار — تعداد روزها باید برابر مدت سفر باشد و هر روز عنوان و توضیح داشته باشد (حداقل یک روز)
    if (f.itinerary.length !== f.durationDays) {
      toast.error(`تعداد روزهای روزشمار (${toFa(f.itinerary.length)}) باید برابر مدت سفر (${toFa(f.durationDays)} روز) باشد — با دکمهٔ «همگام‌سازی با مدت سفر» تنظیم کنید.`);
      return;
    }
    const emptyDay = f.itinerary.findIndex((d) => !d.title.trim() || !d.desc.trim());
    if (emptyDay >= 0) {
      toast.error(`روز ${toFa(emptyDay + 1)} روزشمار ناقص است — عنوان و توضیح هر روز الزامی است.`);
      return;
    }
    // ترک مسیر فقط وقتی دسته «کوهنوردی» است الزامی است (انتخاب در تب روزشمار و مسیر)
    if (f.type === "کوهنوردی" && !f.trackSlug.trim()) {
      toast.error("برای دستهٔ کوهنوردی، انتخاب ترک مسیر الزامی است.");
      return;
    }
    // شرایط جوی — اختیاری اما اگر انتخاب شد باید از فهرست معتبر باشد
    if (f.weather && !weatherOptions.includes(f.weather)) {
      toast.error("شرایط جوی انتخابی معتبر نیست — از فهرست انتخاب کنید.");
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
      // ساعت رفت/برگشت داخل خود تاریخ‌ها ذخیره می‌شود + در آمار منعکس است تا دادهٔ عمومی (که از stats می‌خواند) سازگار بماند
      stats: {
        ...f.stats,
        startTime: timeFromIso(f.dateISO) || f.stats.startTime,
        returnTime: timeFromIso(f.endISO) || f.stats.returnTime,
      },
      dateLabel: faDateParts(f.dateISO)?.yearLabel ?? "",
      // روزشمار — شمارهٔ روز همیشه ترتیبی ذخیره می‌شود تا جابه‌جایی با فلش‌ها به‌هم نریزد
      itinerary: f.itinerary.map((d, i) => ({ ...d, day: i + 1 })),
      // سرپرست از لیست اعضای گروه + سمت قابل ویرایش؛ مسئولین دوم به بعد با آواتار
      guide: {
        name: memberById.get(f.guideId)?.name ?? f.guideLegacyName ?? "",
        role: f.guideRole.trim() || GUIDE_ROLE_DEFAULT,
        initials: initialsFrom(memberById.get(f.guideId)?.name ?? f.guideLegacyName ?? ""),
        avatar: memberById.get(f.guideId)?.avatar ?? "",
        crew: [...new Set(f.crewIds)]
          .filter((id) => id && id !== f.guideId)
          .map((id) => {
            const idx = f.crewIds.indexOf(id);
            return {
              id,
              name: memberById.get(id)?.name ?? "",
              avatar: memberById.get(id)?.avatar ?? "",
              label: (f.crewRoles[idx] ?? "").trim() || CREW_ROLE_DEFAULT,
            };
          })
          .filter((c) => c.name),
      },
      // نویسنده — مدیر: انتخابی از لیست کاربران؛ ویرایشگر: حساب خودش (قفل)
      author: isAdmin ? f.author : (me?.fullName ?? f.author),
      authorRole: isAdmin ? f.authorRole : myRole,
    };
    const res = await adminApi("/api/admin/reports", { method: f.id ? "PUT" : "POST", body: payload });
    if (!res) {
      setBusy(false);
      return;
    }
    // اتصال Track انتخاب‌شده به این گزارش (best-effort — صفحهٔ گزارش از trackSlug می‌خواند)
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
    // تنظیمات سئو (تب SEO) — گزارش جدید id خود را از پاسخ POST می‌گیرد
    const createdId = (res as { item?: { id?: string } } | null)?.item?.id ?? f.id;
    const seoRes = await adminApi("/api/admin/seo", {
      method: "PUT",
      body: { contentType: "report", contentId: createdId ?? f.slug.trim(), ...seo },
    });
    setBusy(false);
    if (!seoRes) return;
    toast.success(f.id ? "گزارش سفر به‌روزرسانی شد." : "گزارش سفر جدید ثبت شد.");
    onSaved();
  };

  const renderTab = (active: string) => {
    switch (active) {
      case "schedule":
        /* ── زمانبندی گزارش — تاریخ رفت/برگشت با ساعت (بدون سوییچ «اعلام در گروه») ── */
        return (
          <SectionCard title="زمانبندی گزارش" desc="تاریخ و ساعت رفت و برگشت، زمان رسیدن به قله و اعضای گروه" icon={CalendarClock}>
            <div className="space-y-3">
              <JalaliDateField
                label="تاریخ شروع سفر"
                withTime
                value={f.dateISO}
                onChange={(iso) => {
                  set("dateISO", iso);
                  autoFillDuration(iso, f.endISO);
                }}
                hint="تاریخ و ساعت شمسی شروع سفر الزامی است — ساعت حرکت گروه را در همان ردیف وارد کنید."
              />
              <TextField
                label="زمان رسیدن به قله"
                value={f.stats.summitTime}
                onChange={(v) => setStat("summitTime", v)}
                placeholder="۱۱:۱۵"
                hint="ساعت رسیدن به قله — بین زمان رفت و برگشت؛ خالی هم پذیرفته می‌شود."
              />
              <JalaliDateField
                label="تاریخ بازگشت"
                withTime
                value={f.endISO}
                onChange={(iso) => {
                  set("endISO", iso);
                  autoFillDuration(f.dateISO, iso);
                }}
                hint="تاریخ و ساعت بازگشت الزامی است — «مدت (روز)» و «شب‌مانی» از تفاضل همین تاریخ با تاریخ شروع خودکار پر می‌شود."
              />
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <NumField
                  label="مدت (روز)"
                  value={f.durationDays}
                  onChange={(v) => {
                    set("durationDays", v);
                    setF((prev) => ({ ...prev, itinerary: growItinerary(prev.itinerary, Math.max(1, Math.floor(Number(v)) || 1)) }));
                  }}
                  hint={`روزشمار باید دقیقاً ${toFa(f.durationDays)} روز داشته باشد`}
                />
                <NumField label="شب‌مانی" value={f.nights} onChange={(v) => set("nights", v)} hint={`حداکثر ${toFa(MAX_NIGHTS)} شب`} />
                <NumField
                  label="تعداد اعضای گروه (نفر)"
                  value={Number(f.stats.people) || 0}
                  onChange={(v) => setStat("people", String(v ?? ""))}
                  hint="جای «ظرفیت» برنامه‌های اجراشده — الزامی"
                />
              </div>
              {scheduleCalcDays > 0 ? (
                <p className="rounded-lg bg-forest-tint px-3 py-2 text-[11px] font-bold leading-5 text-forest-ink">
                  مدت سفر: {toFa(scheduleCalcDays)} روز و {toFa(scheduleCalcNights)} شب
                  {scheduleOverride
                    ? ` — مقدار دستی فیلدها: ${toFa(f.durationDays)} روز و ${toFa(f.nights)} شب`
                    : ""}
                </p>
              ) : null}
            </div>
          </SectionCard>
        );

      case "meta":
        return (
          <div className="space-y-4">
            <SectionCard title="مشخصات و جزئیات سفر" desc="لوکیشن، سطح دشواری، شرایط جوی و منبع آب در مسیر" icon={CalendarDays}>
              <div className="grid gap-3 sm:grid-cols-2">
                <SelectField label="استان" value={f.province} onChange={(v) => set("province", v)} options={PROVINCE_OPTIONS} />
                <TextField label="شهر / منطقه" value={f.cityRegion} onChange={(v) => set("cityRegion", v)} placeholder="مثلاً کلاردشت" />
                <Field label="سطح دشواری">
                  <Select
                    dir="rtl"
                    value={f.difficulty || "__none__"}
                    onValueChange={(v) => set("difficulty", v === "__none__" ? "" : v)}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="انتخاب کنید" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">— بدون انتخاب —</SelectItem>
                      {TRIP_DIFFICULTIES.map((o) => (
                        <SelectItem key={o} value={o}>
                          {o}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <div className="flex items-start gap-2 sm:col-span-2">
                  <Field label="شرایط جوی صعود" className="flex-1">
                    <Select
                      dir="rtl"
                      value={f.weather || "__none__"}
                      onValueChange={(v) => set("weather", v === "__none__" ? "" : v)}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="انتخاب کنید" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none__">— بدون انتخاب —</SelectItem>
                        {weatherOptions.map((o) => (
                          <SelectItem key={o} value={o}>
                            {o}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                  <div className="pt-[26px]">
                    <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setWeatherManagerOpen(true)}>
                      <Cloud className="size-4" />
                      ویرایش فهرست
                    </Button>
                  </div>
                </div>
                <SelectField
                  label="منبع آب در مسیر"
                  value={f.waterSource}
                  onChange={(v) => set("waterSource", v)}
                  options={[...WATER_SOURCE_OPTIONS]}
                  hint="پیش‌فرض: نامشخص"
                />
              </div>
            </SectionCard>

            {/* تصویر کاور + محدودهٔ نمایش هیرو — بالای آمار صعود */}
            <SectionCard title="تصویر کاور" desc="کاور گزارش در فهرست و صفحه جزئیات" icon={ImageIcon}>
              <div className="space-y-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <TextField label="آدرس کاور" value={f.cover} onChange={(v) => set("cover", v)} placeholder="https://…" className="flex-1" />
                  <div className="flex items-end gap-2">
                    {f.cover ? (
                      <img src={thumbSrc(f.cover)} alt="پیش‌نمایش کاور گزارش" className="size-14 rounded-xl border border-line object-cover" />
                    ) : null}
                    <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setCoverPicker(true)}>
                      <ImageIcon className="size-4" />
                      انتخاب از رسانه‌ها
                    </Button>
                  </div>
                </div>
                {f.cover ? (
                  <HeroFocusPicker
                    image={f.cover}
                    frameW={PAGE_HERO_FRAME.w}
                    frameH={PAGE_HERO_FRAME.h}
                    focus={f.imageFocus}
                    defaultFocus={PAGE_HERO_FOCUS_DEFAULT}
                    onChange={(v) => set("imageFocus", v)}
                  />
                ) : null}
              </div>
            </SectionCard>

            {/* آمار صعود + گالری تصاویر */}
            <SectionCard title="آمار صعود" desc="شاخص‌های کلیدی سفر — دقیقاً همان‌طور که در صفحه گزارش نمایش داده می‌شود" icon={Coins}>
              <div className="grid gap-3 sm:grid-cols-3">
                <TextField label="مجموع پیمایش رفت و برگشت" value={f.stats.distance} onChange={(v) => setStat("distance", v)} placeholder="۴۲ کیلومتر" />
                <TextField label="ارتفاع نقطه شروع" value={f.stats.startAltitude} onChange={(v) => setStat("startAltitude", v)} placeholder="۲٬۲۰۰ متر" />
                <TextField label="ارتفاع قله" value={f.stats.altitude} onChange={(v) => setStat("altitude", v)} placeholder="۴٬۸۱۱ متر" />
              </div>
            </SectionCard>

            <SectionCard title="گالری تصاویر گزارش" desc="چندتصویر انتخابی از کتابخانه رسانه — ترتیب همان ترتیب نمایش است" icon={Images}>
              <div className="flex flex-wrap gap-2">
                {f.images.map((url) => (
                  <span key={url} className="group relative flex items-center gap-2 rounded-full border border-line bg-card py-1 pl-4 pr-1">
                    <img src={thumbSrc(url)} alt="تصویر گزارش" className="size-7 rounded-full object-cover" />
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

            <SectionCard title="سرپرست و مسئولین" desc="سرپرست الزامی است؛ مسئولین (نفر دوم تا چهارم) به‌ترتیب و بعد از سرپرست فعال می‌شوند" icon={UserRound}>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {(
                  [
                    { key: "guide", label: "سرپرست برنامه", value: f.guideId },
                    { key: "crew0", label: "مسئول دوم", value: f.crewIds[0] ?? "" },
                    { key: "crew1", label: "مسئول سوم", value: f.crewIds[1] ?? "" },
                    { key: "crew2", label: "مسئول چهارم", value: f.crewIds[2] ?? "" },
                  ] as const
                ).map((slot) => {
                  const sel = memberById.get(slot.value);
                  const crewIndex = slot.key === "crew0" ? 0 : slot.key === "crew1" ? 1 : slot.key === "crew2" ? 2 : -1;
                  // قفل زنجیره‌ای: مسئول دوم بعد از سرپرست، سوم بعد از دوم و…
                  const locked =
                    crewIndex === 0 ? !f.guideId : crewIndex === 1 ? !f.crewIds[0] : crewIndex === 2 ? !f.crewIds[1] : false;
                  // هر عضو فقط یک‌بار در کل کادر — گزینه‌های انتخاب‌شده در اسلات‌های دیگر غیرفعال‌اند
                  const usedElsewhere = new Set<string>(
                    [
                      ...(crewIndex === -1 ? [] : [f.guideId]),
                      ...f.crewIds.filter((_, i) => i !== crewIndex),
                    ].filter(Boolean)
                  );
                  const placeholder = locked
                    ? crewIndex === 0
                      ? "ابتدا سرپرست را انتخاب کنید"
                      : `ابتدا ${crewIndex === 1 ? "مسئول دوم" : "مسئول سوم"} را انتخاب کنید`
                    : "از لیست اعضا…";
                  // سمت هر نفر در همین سفر — با انتخاب عضو، پیش‌فرض می‌نشیند و قابل ویرایش است
                  const isGuideSlot = crewIndex === -1;
                  const roleDefault = isGuideSlot ? GUIDE_ROLE_DEFAULT : CREW_ROLE_DEFAULT;
                  const roleValue = isGuideSlot ? f.guideRole : (f.crewRoles[crewIndex] ?? CREW_ROLE_DEFAULT);
                  const setRole = (v: string) => {
                    if (isGuideSlot) set("guideRole", v);
                    else {
                      setF((prev) => {
                        const roles = [...prev.crewRoles];
                        while (roles.length < 3) roles.push(CREW_ROLE_DEFAULT);
                        roles[crewIndex] = v;
                        return { ...prev, crewRoles: roles };
                      });
                    }
                  };
                  return (
                    <Field key={slot.key} label={slot.label}>
                      <div className="flex items-center gap-2">
                        {sel ? (
                          sel.avatar ? (
                            <img src={thumbSrc(sel.avatar)} alt={sel.name} className="size-9 shrink-0 rounded-full border border-line object-cover" />
                          ) : (
                            /* عضو بدون عکس پروفایل — آیکون کاربر */
                            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-forest text-white">
                              <UserRound className="size-4.5" />
                            </span>
                          )
                        ) : (
                          <span className={cn("grid size-9 shrink-0 place-items-center rounded-full border border-dashed border-line", locked ? "text-smoke/50" : "text-smoke")}>
                            <UserRound className="size-4" />
                          </span>
                        )}
                        <Select
                          dir="rtl"
                          value={slot.value || "__none__"}
                          disabled={locked}
                          onValueChange={(v) => {
                            const id = v === "__none__" ? "" : v;
                            if (crewIndex === -1) {
                              setF((prev) => ({
                                ...prev,
                                guideId: id,
                                guideRole: id && id !== prev.guideId ? GUIDE_ROLE_DEFAULT : prev.guideRole,
                              }));
                            } else {
                              setF((prev) => {
                                const ids = [...prev.crewIds];
                                while (ids.length < 3) ids.push("");
                                const prevId = ids[crewIndex] ?? "";
                                ids[crewIndex] = id;
                                if (!id) for (let k = crewIndex + 1; k < ids.length; k++) ids[k] = "";
                                const roles = [...prev.crewRoles];
                                while (roles.length < 3) roles.push(CREW_ROLE_DEFAULT);
                                if (id && id !== prevId) roles[crewIndex] = CREW_ROLE_DEFAULT;
                                return { ...prev, crewIds: ids, crewRoles: roles };
                              });
                            }
                          }}
                        >
                          <SelectTrigger className={cn("h-10 flex-1 bg-card", locked && "opacity-60")}>
                            <SelectValue placeholder={placeholder} />
                          </SelectTrigger>
                          <SelectContent className="max-h-64">
                            {slot.key !== "guide" && <SelectItem value="__none__">— بدون انتخاب —</SelectItem>}
                            {memberOptions.map((m) => (
                              <SelectItem
                                key={m.id}
                                value={m.id}
                                disabled={m.id !== slot.value && usedElsewhere.has(m.id)}
                              >
                                {m.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <Input
                        value={roleValue}
                        onChange={(e) => setRole(e.target.value)}
                        placeholder={roleDefault}
                        aria-label={`سمت ${slot.label} در این سفر`}
                        title={`سمت ${slot.label} در این سفر — قابل ویرایش`}
                        disabled={locked || !slot.value}
                        maxLength={60}
                        className="mt-2 h-9 text-xs"
                      />
                    </Field>
                  );
                })}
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

      case "route":
        /* ── روزشمار و مسیر — عین روزشمار برنامه‌ها + ترک مسیر (انتقال از تب جزئیات) ── */
        {
          const daysOk = f.itinerary.length === f.durationDays;
          return (
            <SectionCard title="روزشمار سفر" desc={`برنامه روزبه‌روز سفر — تعداد روزها باید برابر مدت سفر (${toFa(f.durationDays)} روز) باشد؛ ترتیب روزها با فلش‌ها قابل جابه‌جایی است`} icon={Route}>
              <div className="space-y-2.5">
                <div className="space-y-1.5">
                  <TrackLinkSelect value={f.trackSlug} onChange={(v) => set("trackSlug", v)} />
                  {/* ترک مسیر فقط برای کوهنوردی الزامی است؛ در سایر دسته‌ها اختیاری */}
                  {f.type === "کوهنوردی" && !f.trackSlug.trim() ? (
                    <p className="flex items-center gap-1.5 text-[11.5px] font-bold text-warn">
                      <TriangleAlert className="size-3.5 shrink-0" />
                      برای دستهٔ «کوهنوردی» ترک مسیری انتخاب نشده است
                    </p>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className={`rounded-lg px-3 py-2 text-[11px] font-bold leading-5 ${daysOk ? "bg-forest-tint text-forest-ink" : "bg-warn-tint text-warn"}`}>
                    {toFa(f.itinerary.length)} روز ثبت شده از {toFa(f.durationDays)} روز مدت سفر
                    {!daysOk ? " — ذخیره تا برابر شدن تعداد روزها انجام نمی‌شود" : ""}
                  </p>
                  {!daysOk ? (
                    <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={syncItinerary}>
                      <Wand2 className="size-4" />
                      همگام‌سازی با مدت سفر
                    </Button>
                  ) : null}
                </div>
                {f.itinerary.map((row, i) => (
                  <RowShell key={i}>
                    <div className="flex items-start gap-2">
                      <span className="mt-1 flex size-9 shrink-0 flex-col items-center justify-center rounded-lg bg-forest text-white">
                        <span className="text-[9px] leading-3">روز</span>
                        <span className="text-xs font-extrabold leading-3">{toFa(i + 1)}</span>
                      </span>
                      <div className="min-w-0 flex-1 space-y-2">
                        <Input
                          value={row.title}
                          placeholder={`عنوان روز ${toFa(i + 1)} — مثلاً حرکت از تهران`}
                          aria-label={`عنوان روز ${toFa(i + 1)}`}
                          onChange={(e) =>
                            set("itinerary", f.itinerary.map((r, j) => (j === i ? { ...r, title: e.target.value } : r)))
                          }
                        />
                        <Textarea
                          rows={1}
                          value={row.desc}
                          placeholder="توضیح مسیر و برنامه روز"
                          aria-label={`توضیح روز ${toFa(i + 1)}`}
                          onChange={(e) =>
                            set("itinerary", f.itinerary.map((r, j) => (j === i ? { ...r, desc: e.target.value } : r)))
                          }
                        />
                        <div className="flex items-center gap-2">
                          <Input
                            type="number"
                            dir="ltr"
                            className="w-28 text-left"
                            value={row.alt}
                            aria-label={`ارتفاع روز ${toFa(i + 1)}`}
                            onChange={(e) =>
                              set("itinerary", f.itinerary.map((r, j) => (j === i ? { ...r, alt: Number(e.target.value) || 0 } : r)))
                            }
                          />
                          <span className="text-[11px] text-smoke">ارتفاع (متر)</span>
                        </div>
                      </div>
                      <div className="flex flex-col gap-0.5">
                        <MiniIconBtn icon={ChevronUp} title="انتقال به بالا" onClick={() => moveRow(i, -1)} disabled={i === 0} />
                        <MiniIconBtn icon={ChevronDown} title="انتقال به پایین" onClick={() => moveRow(i, 1)} disabled={i === f.itinerary.length - 1} />
                        <MiniIconBtn icon={X} title="حذف روز" tone="danger" onClick={() => set("itinerary", f.itinerary.filter((_, j) => j !== i))} />
                      </div>
                    </div>
                  </RowShell>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  onClick={() => set("itinerary", [...f.itinerary, { day: f.itinerary.length + 1, title: "", desc: "", alt: 0 }])}
                >
                  <Plus className="size-4" />
                  افزودن روز
                </Button>
              </div>
            </SectionCard>
          );
        }

      case "seo":
        /* ── تب SEO — دقیقاً همان کامپوننت و مدل مشترک مقالات (هیچ تفاوتی در ساختار فیلدها نیست) ── */
        return (
          <SeoTab
            contentType="report"
            contentId={form.id}
            value={seo}
            onChange={setSeo}
            fallbackTitle={f.title}
            fallbackDesc={f.subtitle || f.excerpt}
            fallbackImage={f.cover}
            slug={f.slug}
            contentHtml={f.content}
            published={f.published}
            pathPrefix="/reports"
          />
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
              {/* نویسنده — مدیر از لیست کاربران انتخاب می‌کند؛ ویرایشگر روی خودش قفل است */}
              <AuthorPicker
                value={f.author}
                authors={authors}
                lockedName={isAdmin ? undefined : (me?.fullName ?? "")}
                lockedRole={isAdmin ? undefined : myRole}
                onChange={(name, role) => {
                  set("author", name);
                  set("authorRole", role);
                }}
              />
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

      <WeatherConditionManager
        open={weatherManagerOpen}
        onOpenChange={setWeatherManagerOpen}
        current={weatherOptions}
      />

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
  /* نویسندهٔ پیش‌فرض گزارش جدید — کاربر واردشده (مدیر بعداً می‌تواند تغییرش دهد) */
  const { me, myRole } = useAuthorPicker();
  const openNew = () => {
    const f = emptyForm();
    f.author = me?.fullName ?? "";
    f.authorRole = myRole;
    setForm(f);
    setEditorOpen(true);
  };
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
    if (res) {
      // رکورد سئوی گزارش هم پاک شود (مدل مشترک SeoMeta — همان مقالات)
      void adminApi(`/api/admin/seo?contentType=report&contentId=${encodeURIComponent(r.id)}`, { method: "DELETE" });
    }
    if (!res) return;
    toast.success(`گزارش «${r.title}» حذف شد.`);
    void refetch();
  };

  /** گزارش پین‌شده — فقط یک گزارش می‌تواند پین باشد؛ انتخاب در Settings ذخیره می‌شود */
  const setHeader = async (r: ReportRow) => {
    // گزارش منتشرنشده امکان پین‌شدن ندارد
    if (r.published === false) {
      toast.error("گزارش منتشرنشده امکان پین‌شدن ندارد.");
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
          <Button size="sm" className="gap-1.5" onClick={() => openNew()}>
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
                <TableHead className="text-center">بازخورد</TableHead>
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
                    <div className="flex items-center gap-2.5">
                      {r.cover ? (
                        <img
                          src={thumbSrc(r.cover)}
                          alt=""
                          loading="lazy"
                          className="size-10 shrink-0 rounded-lg border border-line object-cover"
                        />
                      ) : (
                        <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-line bg-forest-tint text-forest">
                          <BookOpen className="size-4" />
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="text-[13px] font-semibold leading-6 text-forest-ink">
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
                      </div>
                    </div>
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
                  <TableCell>
                    <div
                      className="flex items-center justify-center gap-2 text-xs"
                      title={`بازخورد: ${toFa(r.feedbackUp ?? 0)} رأی مثبت و ${toFa(r.feedbackDown ?? 0)} رأی منفی`}
                    >
                      <span className="inline-flex items-center gap-1 rounded-full bg-ok-tint px-2 py-0.5 font-bold text-ok">
                        <ThumbsUp className="size-3.5" aria-hidden="true" />
                        {toFa(r.feedbackUp ?? 0)}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-bad-tint px-2 py-0.5 font-bold text-bad">
                        <ThumbsDown className="size-3.5" aria-hidden="true" />
                        {toFa(r.feedbackDown ?? 0)}
                      </span>
                    </div>
                  </TableCell>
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
