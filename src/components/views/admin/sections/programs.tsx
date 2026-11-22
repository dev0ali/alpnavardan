"use client";

import { useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Backpack,
  BedDouble,
  Ban,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  CircleHelp,
  Coins,
  Copy,
  Image as ImageIcon,
  Info,
  Lightbulb,
  Loader2,
  Mountain,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Route,
  Search,
  SearchCheck,
  TriangleAlert,
  UserRound,
  UtensilsCrossed,
  Wand2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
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
  AdminLoading,
} from "@/components/admin/admin-ui";
import { JalaliDateField } from "@/components/admin/jalali-date-field";
import { RichTextEditor } from "@/components/admin/rich-text-editor";
import { TabbedEditorDialog, type EditorTabDef } from "@/components/admin/tabbed-editor";
import { SeoTab, useSeoRecord } from "@/components/admin/seo-tab";
import { EMPTY_SEO, type SeoData } from "@/lib/seo";
import { PresetLibraryButton, type FaqDraft, type GearDraft } from "@/components/admin/preset-library";
import { MediaPicker } from "@/components/admin/media-picker";
import { TrackLinkSelect } from "@/components/views/admin/sections/tracks";
import { adminApi } from "@/components/admin/api";
import { legacyToHtml } from "@/lib/legacy-content";
import { faDateParts, faPrice, statusColor, toEnDigits, toFa } from "@/lib/fa";
import { slugifyFa } from "@/lib/slug";
import { todayISO, DEPARTURE_TIME_TBD } from "@/lib/status";
import { MAX_PINNED_PROGRAMS, parsePinnedPrograms } from "@/lib/site-settings";
import { cn } from "@/lib/utils";
import type { FaqItem, GearGroup, GuideInfo, ItineraryDay, MealRow } from "@/lib/types";
import { PROVINCES as PROVINCE_LIST } from "@/lib/provinces";
import { thumbSrc } from "@/lib/media-preview";
import { capacityStats } from "@/lib/admin-ui-helpers";
import { HeroFocusPicker } from "@/components/admin/hero-focus-picker";
import { PAGE_HERO_FOCUS_DEFAULT, PAGE_HERO_FRAME } from "@/lib/hero-crop";

/* ── Options ── */

const DIFFICULTIES = ["آسان", "متوسط", "دشوار", "دشوار-فنی"] as const;
/* هر ۳۱ استان کشور — منبع مشترک در lib/provinces */
const PROVINCES = PROVINCE_LIST;
const STATUSES = ["در حال ثبت‌نام", "تکمیل ظرفیت", "در حال اجرا", "به‌زودی", "پایان یافته", "لغو شده"] as const;

/** سمت پیش‌فرض سرپرست و مسئولین — هنگام انتخاب عضو پر می‌شود و قابل ویرایش است */
const GUIDE_ROLE_DEFAULT = "سرپرست برنامه";
const CREW_ROLE_DEFAULT = "مسئول برنامه";

/** برچسب شب‌های اقامت — ستون اول جدول اقامت (حداکثر ۸ شب) */
const NIGHT_LABELS = ["شب اول", "شب دوم", "شب سوم", "شب چهارم", "شب پنجم", "شب ششم", "شب هفتم", "شب هشتم"] as const;
/** سقف شب‌مانی و ردیف‌های جدول اقامت */
const MAX_NIGHTS = 8;
/** متن راهنمای فیلد «خدمات و برنامه‌ها» */
const SERVICES_PLACEHOLDER = "صبحانه، حرکت با لندرور تا گوسفندسرا";

function nightLabel(i: number): string {
  return NIGHT_LABELS[i] ?? `شب ${toFa(i + 1)}`;
}

interface ProgramRow {
  id: string;
  slug: string;
  title: string;
  peakName: string;
  category: string;
  province: string;
  cityRegion: string;
  difficulty: string;
  status: string;
  durationDays: number;
  nights: number;
  maxAlt: number;
  price: number;
  isFree: boolean;
  startDateLabel: string;
  endDateLabel: string;
  startISO: string;
  endISO: string;
  regDeadlineLabel: string;
  capacity: number;
  booked: number;
  image: string;
  imageFocus?: string;
  summary: string;
  description: string;
  itinerary: ItineraryDay[];
  meals: MealRow[];
  gear: GearGroup[];
  faq: FaqItem[];
  includes: string[];
  excludes: string[];
  guide: GuideInfo;
  departureTime?: string;
  returnTime?: string;
  trackSlug?: string;
  forecastUrl?: string;
  forecastCacheHours?: number;
  /** وضعیت انتشار — خاموش = پیش‌نویس */
  published: boolean;
}

interface ProgramForm {
  id: string | null;
  slug: string;
  title: string;
  peakName: string;
  province: string;
  cityRegion: string;
  category: string;
  difficulty: string;
  status: string;
  startISO: string;
  endISO: string;
  durationDays: number;
  nights: number;
  regDeadlineLabel: string;
  /** تاریخ ماشین‌خوان مهلت ثبت‌نام (فقط فرم — برچسب نمایشی از همین ساخته می‌شود) */
  regDeadlineISO: string;
  capacity: number;
  departureTime: string;
  /** ساعت بازشدن (از فیلد ساعت کنار تاریخ بازگشت می‌آید) */
  returnTime: string;
  /** ساعت حرکت در گروه اعلام می‌شود — ورودی ساعت قفل و در صفحه برنامه «در گروه اعلام می‌شود» نمایش داده می‌شود */
  timeTBD: boolean;
  /** تاریخ شروع/بازگشت ذخیره‌شده — مبنای هشدار «تغییر تاریخ با ثبت‌نام فعال» (فقط فرم) */
  origStartISO: string;
  origEndISO: string;
  /** تعداد ثبت‌نام فعلی — برای هشدار اطلاع‌رسانی تغییر تاریخ (فقط فرم) */
  bookedCount: number;
  price: number;
  isFree: boolean;
  maxAlt: number;
  image: string;
  imageFocus: string;
  summary: string;
  description: string;
  itinerary: ItineraryDay[];
  meals: MealRow[];
  gear: GearGroup[];
  faq: FaqItem[];
  includes: string[];
  excludes: string[];
  /** سرپرست برنامه — شناسهٔ عضو گروه از لیست اعضا؛ خالی = هنوز انتخاب نشده */
  guideId: string;
  /** سمت سرپرست در این برنامه — پیش‌فرض «سرپرست برنامه»، قابل ویرایش */
  guideRole: string;
  /** نام سرپرستِ ثبت‌شدهٔ قبلی (دادهٔ قدیمی) — برای پیش‌انتخاب و نمایش تا وقتی عضو متناظر انتخاب شود */
  guideLegacyName: string;
  /** مسئولین دوم تا چهارم — شناسهٔ اعضای گروه */
  crewIds: string[];
  /** سمت هر مسئول در این برنامه — هم‌موقعیت با crewIds، پیش‌فرض «مسئول برنامه» */
  crewRoles: string[];
  trackSlug: string;
  /** لینک هواشناسی دقیق mountain-forecast — تب ویرایش حذف شده؛ فقط برای حفظ مقدار قدیمی در ذخیرهٔ مجدد (جدیدها خالی = ارث‌بری از قلهٔ هم‌نام) */
  forecastUrl: string;
  /** بازهٔ کش پیش‌بینی دقیق به ساعت — همانند بالا فقط برای حفظ مقدار قبلی در round-trip ذخیره */
  forecastCacheHours: number;
  /** وضعیت انتشار — پیش‌فرض روشن (منتشرشده) */
  published: boolean;
}

function emptyForm(): ProgramForm {
  return {
    id: null,
    slug: "",
    title: "",
    peakName: "",
    province: "",
    cityRegion: "",
    category: "کوهنوردی",
    difficulty: "متوسط",
    status: "در حال ثبت‌نام",
    startISO: "",
    endISO: "",
    durationDays: 2,
    nights: 1,
    regDeadlineLabel: "",
    regDeadlineISO: "",
    capacity: 12,
    departureTime: "",
    returnTime: "",
    timeTBD: false,
    origStartISO: "",
    origEndISO: "",
    bookedCount: 0,
    price: 0,
    isFree: false,
    maxAlt: 0,
    image: "",
    imageFocus: "",
    summary: "",
    description: "",
    itinerary: [],
    meals: [],
    gear: [],
    faq: [],
    includes: [],
    excludes: [],
    guideId: "",
    guideRole: GUIDE_ROLE_DEFAULT,
    guideLegacyName: "",
    crewIds: [],
    crewRoles: [CREW_ROLE_DEFAULT, CREW_ROLE_DEFAULT, CREW_ROLE_DEFAULT],
    trackSlug: "",
    forecastUrl: "",
    forecastCacheHours: 6,
    published: true,
  };
}

function toForm(p: ProgramRow): ProgramForm {
  return {
    id: p.id,
    slug: p.slug,
    title: p.title,
    peakName: p.peakName,
    province: p.province,
    cityRegion: p.cityRegion ?? "",
    category: p.category,
    difficulty: p.difficulty,
    status: p.status,
    // ساعت حرکت قدیمی (فیلد جدا) به فیلد ساعت کنار تاریخ شروع منتقل می‌شود
    startISO: withLegacyDepartureTime(p.startISO, p.departureTime),
    endISO: withLegacyDepartureTime(p.endISO ?? "", p.returnTime),
    durationDays: p.durationDays,
    nights: p.nights,
    regDeadlineLabel: p.regDeadlineLabel,
    // برچسب‌های قدیمی متنی‌اند و ISO ندارند — انتخاب مجدد، برچسب را بازتولید می‌کند
    regDeadlineISO: "",
    capacity: p.capacity,
    departureTime: p.departureTime ?? "",
    returnTime: p.returnTime ?? "",
    timeTBD: (p.departureTime ?? "") === DEPARTURE_TIME_TBD,
    origStartISO: p.startISO ?? "",
    origEndISO: p.endISO ?? "",
    bookedCount: p.booked ?? 0,
    price: p.price ?? 0,
    isFree: p.isFree ?? false,
    maxAlt: p.maxAlt,
    image: p.image,
    imageFocus: p.imageFocus ?? "",
    summary: p.summary,
    // 8-d — متن legacy («##»، «[TIP]»…) → HTML نمایشی برای WYSIWYG؛ HTML دست‌نخورده می‌ماند
    description: legacyToHtml(p.description ?? ""),
    itinerary: Array.isArray(p.itinerary) ? p.itinerary : [],
    // نرمال‌سازی ردیف‌های قدیمی اقامت (سوییچ‌های صبحانه/ناهار/شام → فیلد خدمات)
    meals: Array.isArray(p.meals)
      ? p.meals.map((m, i) => ({
          day: typeof m.day === "number" && m.day > 0 ? m.day : i + 1,
          stay: typeof m.stay === "string" ? m.stay : "",
          services: typeof m.services === "string" ? m.services : "",
        }))
      : [],
    gear: Array.isArray(p.gear) ? p.gear : [],
    faq: Array.isArray(p.faq) ? p.faq : [],
    includes: Array.isArray(p.includes) ? p.includes : [],
    excludes: Array.isArray(p.excludes) ? p.excludes : [],
    guideId: p.guide?.id ?? "",
    guideRole: p.guide?.role?.trim() || GUIDE_ROLE_DEFAULT,
    guideLegacyName: p.guide?.name ?? "",
    crewIds: (p.guide?.crew ?? []).map((c) => c.id).filter(Boolean),
    crewRoles: [0, 1, 2].map((i) => p.guide?.crew?.[i]?.label?.trim() || CREW_ROLE_DEFAULT),
    trackSlug: p.trackSlug ?? "",
    forecastUrl: p.forecastUrl ?? "",
    forecastCacheHours: p.forecastCacheHours ?? 6,
    published: p.published ?? true,
  };
}

function initialsFrom(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  return parts.slice(0, 2).map((p) => p.charAt(0)).join("·");
}

function addDaysIso(iso: string, days: number): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return "";
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** تفاضل روزِ تقویمی بین تاریخ شروع و بازگشت (فقط بخش تاریخ، بدون ساعت) — null یعنی یکی از تاریخ‌ها نامعتبر است. */
function calendarDayDiff(startISO: string, endISO: string): number | null {
  const s = startISO.slice(0, 10);
  const e = endISO.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || !/^\d{4}-\d{2}-\d{2}$/.test(e)) return null;
  const ms = new Date(`${e}T00:00:00`).getTime() - new Date(`${s}T00:00:00`).getTime();
  if (Number.isNaN(ms)) return null;
  return Math.round(ms / 86400000);
}

/** ساعت حرکت نمایشی (ارقام فارسی) از بخش ساعتِ startISO — «2027-07-09T04:30» → «۰۴:۳۰» */
function departureTimeFromIso(iso: string): string {
  const t = (iso ?? "").split("T")[1]?.slice(0, 5) ?? "";
  return /^\d{2}:\d{2}$/.test(t) ? toFa(t) : "";
}

/** ردیف‌های قدیمی «ساعت حرکت» جدا ذخیره می‌شد — اگر startISO ساعت ندارد، ساعت قدیمی (ارقام فارسی) به آن منتقل می‌شود. */
function withLegacyDepartureTime(startISO: string, departureTime?: string): string {
  const iso = startISO ?? "";
  if (!iso || iso.includes("T")) return iso;
  const t = toEnDigits((departureTime ?? "").trim()).slice(0, 5);
  return /^\d{2}:\d{2}$/.test(t) ? `${iso}T${t}` : iso;
}

/** ترک سبک برای تولید اسلاگ — همان کوئری TrackLinkSelect (کلید کش یکسان) */
interface TrackLite {
  id: string;
  name: string;
  peakName: string;
}

/**
 * استخراج «نام مسیر» از نام ترک: «دماوند — مسیر جنوبی (جبههٔ جنوب)» → «جنوبی (جبههٔ جنوب)».
 * پیشوند نام قله و خط جداکننده و واژهٔ «مسیر» حذف می‌شود چون الگو خودش «از مسیر» دارد.
 */
function routeNameFromTrack(trackName: string, peakName: string): string {
  let s = (trackName ?? "").trim();
  const peak = (peakName ?? "").trim();
  if (peak && s.startsWith(peak)) s = s.slice(peak.length).trim();
  s = s.replace(/^[\s—–\-:؛،,]+/, "").trim();
  s = s.replace(/^مسیر\s+/, "").trim();
  return s;
}

/**
 * متن پیشنهادی اسلاگ برنامه:
 * - کوهنوردی: قله‌ای با بیش از یک مسیر ثبت‌شده → «صعود به قله X از مسیر Y»؛ تک‌مسیره → «صعود به قله X»
 * - بقیه دسته‌ها: «برنامه سفر به {شهر/منطقه} - {استان}»
 * خالی یعنی دادهٔ کافی نیست (پیام خطای مناسب را صداکننده نشان می‌دهد).
 */
function suggestProgramSlugText(opts: {
  category: string;
  peakName: string;
  trackName: string;
  trackPeakName: string;
  samePeakTrackCount: number;
  cityRegion: string;
  province: string;
}): string {
  if (opts.category === "کوهنوردی") {
    const peak = opts.peakName.trim() || opts.trackPeakName.trim();
    if (!peak) return "";
    if (opts.samePeakTrackCount > 1) {
      const route = routeNameFromTrack(opts.trackName, peak);
      if (route) return `صعود به قله ${peak} از مسیر ${route}`;
    }
    return `صعود به قله ${peak}`;
  }
  const city = opts.cityRegion.trim();
  const prov = opts.province.trim();
  if (!city || !prov) return "";
  return `برنامه سفر به ${city} - ${prov}`;
}

/** Generic editable string list (هزینه‌های شامل / شامل نمی‌شود). */
function StringListEditor({
  title,
  icon,
  items,
  onChange,
  placeholder,
  addLabel,
  library,
}: {
  title: string;
  icon: ComponentType<{ className?: string }>;
  items: string[];
  onChange: (next: string[]) => void;
  placeholder: string;
  addLabel: string;
  /** دکمهٔ «الگوهای آماده» کنار تیتر — کتابخانهٔ الگوهای همین بخش */
  library?: ReactNode;
}) {
  return (
    <SectionCard title={title} icon={icon} action={library}>
      <div className="space-y-2">
        {items.map((it, i) => (
          <div key={i} className="flex items-center gap-2">
            <Input
              value={it}
              placeholder={placeholder}
              aria-label={`${title} ${toFa(i + 1)}`}
              onChange={(e) => onChange(items.map((v, j) => (j === i ? e.target.value : v)))}
            />
            <MiniIconBtn
              icon={X}
              title="حذف ردیف"
              tone="danger"
              onClick={() => onChange(items.filter((_, j) => j !== i))}
            />
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => onChange([...items, ""])}>
          <Plus className="size-4" />
          {addLabel}
        </Button>
      </div>
    </SectionCard>
  );
}

/* ── Editor dialog (tabbed, wide) ── */

const EDITOR_TABS: EditorTabDef[] = [
  { key: "basic", label: "اطلاعات پایه", icon: Info },
  { key: "schedule", label: "تاریخ و ظرفیت", icon: CalendarClock },
  { key: "media", label: "تصویر و معرفی", icon: ImageIcon },
  // تب «اطلاعات آب و هوا» حذف شد — آب‌وهوا فقط از قلهٔ هم‌نام برنامه ارث می‌برد و یک‌بار در مدیریت قله‌ها ثبت می‌شود
  { key: "route", label: "روزشمار و مسیر", icon: Route },
  { key: "stay", label: "اقامت و تجهیزات", icon: Backpack },
  { key: "costs", label: "هزینه و سوالات", icon: Coins },
  { key: "seo", label: "SEO", icon: SearchCheck },
];

function ProgramEditor({
  form,
  onClose,
  onSaved,
}: {
  form: ProgramForm;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [f, setF] = useState<ProgramForm>(form);
  const [busy, setBusy] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [confirmPublish, setConfirmPublish] = useState(false);
  /* تنظیمات سئو (تب SEO) — مدل مشترک همهٔ محتواها (contentType=program؛ contentId = id برنامه) */
  const [seo, setSeo] = useState<SeoData>(EMPTY_SEO);
  const seoRecord = useSeoRecord("program", form.id ?? null);
  // الگوی رسمی React «تنظیم state هنگام رسیدن دادهٔ جدید» — بدون افکت
  const [lastSeo, setLastSeo] = useState<SeoData | null>(null);
  if (seoRecord.seo && seoRecord.seo !== lastSeo) {
    setLastSeo(seoRecord.seo);
    setSeo(seoRecord.seo);
  }
  /** تأییدیهٔ انتشار یک‌بار صادر شده — جلوگیری از حلقهٔ بازشدن مجدد دیالوگ */
  const publishArmed = useRef(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  /* اعضای گروه — سرپرست و مسئولین برنامه از همین لیست انتخاب می‌شوند */
  const { data: membersData } = useQuery({
    queryKey: ["admin-members", "program-crew"],
    queryFn: () =>
      adminApi<{ items: { id: string; fullName: string; avatar: string }[] }>("/api/admin/users"),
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
  /* دادهٔ قدیمی: سرپرستِ ثبت‌شدهٔ قدیمی فقط نام دارد — با ورود لیست اعضا، عضوِ هم‌نام خودکار پیش‌انتخاب می‌شود.
     مقدار اولیه ‎-1‎ (نه طول فعلی) تا وقتی لیست اعضا از کش react-query هم‌زمان با رندر اول آماده است،
     پیش‌انتخاب حتماً یک‌بار اجرا شود — وگرنه فیلد سرپرست در باز کردن دوم ادیتور خالی می‌ماند.
     تنظیم state حین رندر (الگوی رسمی React) به‌جای setState داخل افکت */
  const [lastMembersLen, setLastMembersLen] = useState(-1);
  // گارد «لیست غیرخالی»: با لیست خالی، فیلتر crewIds همهٔ مسئولین را قبل از بارگذاری اعضا پاک می‌کند
  if (memberOptions.length > 0 && memberOptions.length !== lastMembersLen) {
    setLastMembersLen(memberOptions.length);
    setF((prev) => {
      let guideId = prev.guideId;
      // ۱) id ذخیره‌شدهٔ سرپرست معتبر است → همان می‌ماند
      // ۲) عضوِ هم‌نامِ نامِ legacy (دادهٔ قدیمی بدون id یا عضو حذف‌شده از گروه) → پیش‌انتخاب با نام
      if ((!guideId || !memberById.get(guideId)) && prev.guideLegacyName) {
        guideId = memberOptions.find((m) => m.name === prev.guideLegacyName)?.id ?? guideId;
      }
      const crewIds = prev.crewIds.filter((id) => memberById.has(id));
      if (guideId === prev.guideId && crewIds.length === prev.crewIds.length) return prev;
      return { ...prev, guideId, crewIds };
    });
  }
  /* دسته‌های مدیریت‌شده — همان رجیستری یکپارچه‌ای که گزارش‌ها و صفحهٔ عمومی از آن می‌خوانند */
  const { data: catRows } = useQuery({
    queryKey: ["admin-categories", "programs"],
    queryFn: () => adminApi<{ categories: ManagedCategoryRow[] }>("/api/admin/categories/programs"),
  });
  const catOptions: string[] = (() => {
    const names = (catRows?.categories ?? []).map((c) => c.name).filter(Boolean);
    // رجیستری یکپارچه ∪ پیش‌فرض‌های مشترک — دقیقاً همان فهرست هر دو بخش
    const base = [...new Set([...names, ...SHARED_CATEGORY_DEFAULTS.map((c) => c.name)])];
    if (f.category && !base.includes(f.category)) return [...base, f.category];
    return base;
  })();
  /* ترک‌های ثبت‌شده — برای شمارش مسیرهای هم‌قله در تولید خودکار اسلاگ (همان کوئری TrackLinkSelect) */
  const { data: tracksData } = useQuery({
    queryKey: ["admin-tracks"],
    queryFn: () => adminApi<{ items: TrackLite[] }>("/api/admin/tracks").then((d) => d?.items ?? []),
  });
  const tracks = tracksData ?? [];
  /* ترک مسیر و نشان سیمرغی فقط برای دستهٔ «کوهنوردی» معنا دارد */
  const isKoohnavardi = f.category === "کوهنوردی";
  const provinceOptions: string[] = (() => {
    const base = [...PROVINCES] as string[];
    if (f.province && !base.includes(f.province)) return [...base, f.province];
    return base;
  })();

  const set = <K extends keyof ProgramForm>(key: K, value: ProgramForm[K]) =>
    setF((prev) => ({ ...prev, [key]: value }));

  /** مدت (روز) و شب‌مانی از تفاضل تاریخ بازگشت و شروع خودکار پر می‌شود — فیلدها همچنان قابل اصلاح دستی‌اند. */
  const autoFillDuration = (startISO: string, endISO: string) => {
    const diff = calendarDayDiff(startISO, endISO);
    // تاریخ نامعتبر یا بازگشتِ قبل از اعزام: چیزی ننویس تا عدد منفی در فیلدها نیاید — اعتبارسنجی ذخیره خطا می‌دهد
    if (diff === null || diff < 0) return;
    const days = diff + 1;
    const nights = Math.min(diff, MAX_NIGHTS);
    setF((prev) => ({
      ...prev,
      durationDays: days,
      nights,
      // فقط رشد خودکار — ردیف‌های پرشده هرگز خودکار حذف نمی‌شوند (کاهش با دکمهٔ همگام‌سازی یا حذف دستی)
      itinerary: prev.itinerary.length < days
        ? [...prev.itinerary, ...Array.from({ length: days - prev.itinerary.length }, (_, k) => ({ day: prev.itinerary.length + k + 1, title: "", desc: "", alt: 0 }))]
        : prev.itinerary,
      meals: prev.meals.length < nights
        ? [...prev.meals, ...Array.from({ length: nights - prev.meals.length }, (_, k) => ({ day: prev.meals.length + k + 1, stay: "", services: "" }))]
        : prev.meals,
    }));
  };

  /** همگام‌سازی تعداد ردیف‌های روزشمار با مدت سفر (حفظ ردیف‌های پرشده، برش/افزودن خالی) */
  const syncItinerary = () => {
    const n = Math.max(1, Math.floor(f.durationDays) || 1);
    setF((prev) => {
      if (prev.itinerary.length === n) return prev;
      const next = prev.itinerary.slice(0, n);
      while (next.length < n) next.push({ day: next.length + 1, title: "", desc: "", alt: 0 });
      return { ...prev, itinerary: next.map((r, i) => ({ ...r, day: i + 1 })) };
    });
  };

  /** همگام‌سازی تعداد ردیف‌های اقامت با شب‌مانی (سقف ۸ شب) */
  const syncMeals = () => {
    const n = Math.min(MAX_NIGHTS, Math.max(0, Math.floor(f.nights) || 0));
    setF((prev) => {
      if (prev.meals.length === n) return prev;
      const next = prev.meals.slice(0, n);
      while (next.length < n) next.push({ day: next.length + 1, stay: "", services: "" });
      return { ...prev, meals: next.map((r, i) => ({ ...r, day: i + 1 })) };
    });
  };

  /**
   * مهلت ثبت‌نام خودکار: یک روز قبل از تاریخ رفت، ساعت ۲۲:۰۰.
   * فقط تا وقتی بازنویسی می‌شود که کاربر دستی وارد نکرده باشد (یا مقدار فعلی همان خودکار قبلی باشد).
   */
  const deadlineTouched = useRef(false);
  const autoDeadlineISO = useRef<string>("");
  const autoFillRegDeadline = (startISO: string) => {
    // دستیِ کاربر (تایپ‌شده در همین نشست، یا برچسب ذخیره‌شدهٔ قبلی) هرگز بازنویسی نمی‌شود؛
    // فقط حالت خالی یا مقدار خودکار قبلی به‌روز می‌شود
    const hasManualDeadline =
      deadlineTouched.current ||
      (f.regDeadlineISO !== "" && f.regDeadlineISO !== autoDeadlineISO.current) ||
      (f.regDeadlineISO === "" && f.regDeadlineLabel.trim() !== "" && autoDeadlineISO.current === "");
    if (hasManualDeadline) return;
    const day = startISO.split("T")[0];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day ?? "")) return;
    const prev = addDaysIso(day, -1);
    if (!prev) return;
    const iso = `${prev}T22:00`;
    autoDeadlineISO.current = iso;
    setF((p) => ({ ...p, regDeadlineISO: iso, regDeadlineLabel: faDateParts(iso)?.yearLabel ?? "" }));
  };

  /** سوییچ «ساعت حرکت در گروه اعلام می‌شود» — ساعت از تاریخ شروع پاک می‌شود، خود تاریخ می‌ماند */
  const toggleTimeTBD = (v: boolean) => {
    setF((prev) => ({
      ...prev,
      timeTBD: v,
      startISO: v ? prev.startISO.split("T")[0] : prev.startISO,
    }));
  };

  const moveRow = (i: number, dir: -1 | 1, key: "itinerary" | "meals") => {
    setF((prev) => {
      const arr = [...prev[key]];
      const j = i + dir;
      if (j < 0 || j >= arr.length) return prev;
      [arr[i], arr[j]] = [arr[j], arr[i]];
      return { ...prev, [key]: arr };
    });
  };

  const endPreview = f.startISO && f.durationDays > 0 ? faDateParts(addDaysIso(f.startISO, f.durationDays - 1)) : null;
  // تاریخ بازگشت الزامی است؛ endPreview فقط برای نمایش تخمینی پیش از انتخاب تاریخ است
  const endActual = f.endISO ? faDateParts(f.endISO) : null;

  const save = async () => {
    if (!f.title.trim() || !f.slug.trim()) {
      toast.error("عنوان و اسلاگ برنامه الزامی است.");
      return;
    }
    if (!f.province.trim()) {
      toast.error("استان برنامه الزامی است — از فهرست انتخاب کنید.");
      return;
    }
    if (!f.cityRegion.trim()) {
      toast.error("شهر / منطقه الزامی است.");
      return;
    }
    const isSoon = f.status === "به‌زودی";
    // «پایان یافته» تاریخ‌ها را نگه می‌دارد (حذف/قفل نمی‌شود) — فقط به‌زودی و لغوشده بدون زمان‌بندی‌اند
    const isNoSchedule = f.status === "به‌زودی" || f.status === "لغو شده";
    if (!isNoSchedule && !f.startISO.split("T")[0]) {
      toast.error("تاریخ شروع سفر الزامی است (ساعت اختیاری است).");
      return;
    }
    if (!isNoSchedule && !f.endISO.trim()) {
      toast.error("تاریخ بازگشت الزامی است.");
      return;
    }
    if (f.durationDays < 1) {
      toast.error("مدت سفر (روز) باید حداقل ۱ باشد.");
      return;
    }
    if (f.nights < 0) {
      toast.error("شب‌مانی نمی‌تواند منفی باشد.");
      return;
    }
    if (f.nights > MAX_NIGHTS) {
      toast.error(`شب‌مانی حداکثر ${toFa(MAX_NIGHTS)} شب است.`);
      return;
    }
    if (f.capacity < 1) {
      toast.error("ظرفیت باید حداقل ۱ نفر باشد.");
      return;
    }
    // وضعیت‌های ثبت‌نام باز بدون قیمت یا سوییچ رایگان مجاز نیستند (سند بند ۱)
    if ((f.status === "در حال ثبت‌نام" || f.status === "تکمیل ظرفیت") && !f.isFree && !(f.price > 0)) {
      toast.error("برای وضعیت «در حال ثبت‌نام» یا «تکمیل ظرفیت»، قیمت برنامه را وارد کنید یا سوییچ «برنامهٔ رایگان» را فعال کنید.");
      return;
    }
    // روزشمار برنامه — تعداد روزها باید دقیقاً برابر مدت سفر باشد و هر روز عنوان و توضیح داشته باشد
    if (f.itinerary.length !== f.durationDays) {
      toast.error(`تعداد روزهای روزشمار (${toFa(f.itinerary.length)}) باید برابر مدت سفر (${toFa(f.durationDays)} روز) باشد — با دکمهٔ «همگام‌سازی با مدت سفر» تنظیم کنید.`);
      return;
    }
    const emptyDay = f.itinerary.findIndex((d) => !d.title.trim() || !d.desc.trim());
    if (emptyDay >= 0) {
      toast.error(`روز ${toFa(emptyDay + 1)} روزشمار ناقص است — عنوان و توضیح هر روز الزامی است.`);
      return;
    }
    // اقامت و وعده‌ها — تعداد ردیف‌ها باید دقیقاً برابر شب‌مانی باشد و اقامتگاه هر شب پر شده باشد
    if (f.meals.length !== f.nights) {
      toast.error(`تعداد ردیف‌های اقامت (${toFa(f.meals.length)}) باید برابر شب‌مانی (${toFa(f.nights)} شب) باشد — با دکمهٔ «همگام‌سازی با شب‌مانی» تنظیم کنید.`);
      return;
    }
    const emptyStay = f.meals.findIndex((m) => !m.stay.trim());
    if (emptyStay >= 0) {
      toast.error(`اقامتگاه ${nightLabel(emptyStay)} خالی است — اقامتگاه هر شب الزامی است.`);
      return;
    }
    // تجهیزات — همیشه الزامی است (حداقل یک گروه با حداقل یک قلم پرشده)
    const hasGear = f.gear.some((g) => g.group.trim() && g.items.some((it) => it.trim()));
    if (!hasGear) {
      toast.error("پر کردن «تجهیزات» الزامی است — حداقل یک گروه با حداقل یک قلم.");
      return;
    }
    // توصیه‌ها / خط قرمزها / سوالات متداول — هر کدام حداقل یک ردیف پرشده
    if (!f.includes.some((it) => it.trim())) {
      toast.error("پر کردن «توصیه‌ها» الزامی است — حداقل یک ردیف.");
      return;
    }
    if (!f.excludes.some((it) => it.trim())) {
      toast.error("پر کردن «خط قرمزها» الزامی است — حداقل یک ردیف.");
      return;
    }
    if (!f.faq.some((r) => r.q.trim() && r.a.trim())) {
      toast.error("پر کردن «سوالات متداول» الزامی است — حداقل یک پرسش با پاسخ.");
      return;
    }
    // خلاصه — حداقل ۳۰ کاراکتر
    if (f.summary.trim().length < 30) {
      toast.error("خلاصه باید حداقل ۳۰ کاراکتر باشد.");
      return;
    }
    // سرپرست — الزامی است و باید از لیست اعضای گروه انتخاب شده باشد
    // (فقط اگر لیست اعضا به هر دلیل بارگذاری نشد، نامِ ثبت‌شدهٔ قبلی پذیرفته می‌شود)
    if (!memberById.get(f.guideId) && (memberOptions.length > 0 || !f.guideLegacyName.trim())) {
      toast.error("انتخاب سرپرست برنامه از لیست اعضای گروه الزامی است.");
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
    if (!isNoSchedule && !f.regDeadlineLabel.trim()) {
      toast.error("مهلت ثبت‌نام الزامی است.");
      return;
    }
    // ترک مسیر فقط وقتی دسته «کوهنوردی» است الزامی است
    if (isKoohnavardi && !f.trackSlug.trim()) {
      toast.error("برای دستهٔ «کوهنوردی» انتخاب ترک مسیر الزامی است.");
      return;
    }
    if (f.endISO && f.startISO && f.endISO.slice(0, 10) < f.startISO.slice(0, 10)) {
      toast.error("تاریخ بازگشت نمی‌تواند قبل از تاریخ اعزام باشد.");
      return;
    }
    // قوانین تاریخ فقط برای وضعیت‌های دارای ثبت‌نام باز (پایان‌یافته/در حال اجرا تاریخ گذشته دارند)
    const schedOpen = f.status === "در حال ثبت‌نام" || f.status === "تکمیل ظرفیت";
    // تاریخ شروع نمی‌تواند قبل از امروز باشد
    if (!isNoSchedule && schedOpen && f.startISO.slice(0, 10) < todayISO()) {
      toast.error("تاریخ شروع سفر نمی‌تواند قبل از امروز باشد.");
      return;
    }
    // پایان‌یافتهٔ دستی: تاریخ بازگشت نباید از امروز جلوتر باشد
    if (f.status === "پایان یافته" && f.endISO.trim() && f.endISO.slice(0, 10) > todayISO()) {
      toast.error("تاریخ بازگشت هنوز نرسیده است — تا پایان سفر نمی‌توان وضعیت را «پایان یافته» کرد. تاریخ را اصلاح کنید یا وضعیت دیگری انتخاب کنید.");
      return;
    }
    // مهلت ثبت‌نام باید بین امروز و تاریخ شروع باشد
    if (!isNoSchedule && schedOpen && f.regDeadlineISO) {
      const dlDay = f.regDeadlineISO.slice(0, 10);
      const stDay = f.startISO.slice(0, 10);
      if (dlDay < todayISO()) {
        toast.error("مهلت ثبت‌نام نمی‌تواند قبل از امروز باشد.");
        return;
      }
      if (dlDay > stDay) {
        toast.error("مهلت ثبت‌نام نمی‌تواند بعد از تاریخ شروع سفر باشد.");
        return;
      }
      const dlT = f.regDeadlineISO.split("T")[1]?.slice(0, 5) ?? "";
      const stT = f.startISO.split("T")[1]?.slice(0, 5) ?? "";
      if (dlDay === stDay && /^\d{2}:\d{2}$/.test(dlT) && /^\d{2}:\d{2}$/.test(stT) && dlT > stT) {
        toast.error("ساعت مهلت ثبت‌نام نمی‌تواند بعد از ساعت شروع سفر باشد.");
        return;
      }
    }
    // ساعت شروع الزامی است، مگر در حالت «اعلام در گروه» (تایمر تقویم از همین ساعت ست می‌شود)
    if (!isNoSchedule) {
      const stT = f.startISO.split("T")[1]?.slice(0, 5) ?? "";
      if (!f.timeTBD && !/^\d{2}:\d{2}$/.test(stT)) {
        toast.error("ساعت شروع سفر الزامی است — ساعت را وارد کنید یا گزینه «اعلام در گروه» را فعال کنید.");
        return;
      }
    }
    // ساعت مهلت ثبت‌نام الزامی است — هر وقت مهلت (مجدد) تعیین می‌شود
    // (برچسب‌های قدیمیِ بدون ISO دست‌نخورده می‌مانند تا ویرایش‌های غیرمرتبط قفل نشود)
    if (!isNoSchedule && f.regDeadlineISO) {
      const dlT = f.regDeadlineISO.split("T")[1]?.slice(0, 5) ?? "";
      if (!/^\d{2}:\d{2}$/.test(dlT)) {
        toast.error("ساعت مهلت ثبت‌نام الزامی است.");
        return;
      }
    }
    // انتشار در اولین ایجاد — تأییدیهٔ نهایی پس از همهٔ اعتبارسنجی‌ها، پیش از ذخیره
    if (!f.id && f.published && !publishArmed.current) {
      setConfirmPublish(true);
      return;
    }
    setBusy(true);
    const noScheduleSave = f.status === "به‌زودی" || f.status === "لغو شده";
    const payload = {
      ...f,
      id: f.id ?? undefined,
      // شمارهٔ روز/شب همیشه ترتیبی ذخیره می‌شود تا جابه‌جایی با فلش‌ها به‌هم نریزد؛ فیلد خدمات جایگزین سوییچ‌های قدیمی است
      itinerary: f.itinerary.map((d, i) => ({ ...d, day: i + 1 })),
      meals: f.meals.map((m, i) => ({ day: i + 1, stay: m.stay, services: m.services ?? "" })),
      // وضعیت‌های بدون زمان‌بندی (به‌زودی/لغو شده): تاریخ‌ها و مهلت ثبت‌نام ذخیره نمی‌شوند.
      // «پایان یافته» تاریخ رفت/برگشت را نگه می‌دارد تا در تقویم و صفحه برنامه دیده شود.
      startISO: noScheduleSave ? "" : f.timeTBD ? f.startISO.split("T")[0] : f.startISO,
      endISO: noScheduleSave ? "" : f.endISO,
      regDeadlineISO: noScheduleSave ? "" : f.regDeadlineISO,
      regDeadlineLabel: noScheduleSave ? "" : f.regDeadlineLabel,
      // ساعت حرکت از فیلد ساعت کنار تاریخ شروع می‌آید؛ در حالت «اعلام در گروه» نگه‌دار TBD ذخیره می‌شود
      departureTime: noScheduleSave ? "" : f.timeTBD ? DEPARTURE_TIME_TBD : departureTimeFromIso(f.startISO),
      returnTime: noScheduleSave ? "" : departureTimeFromIso(f.endISO),
      // سرپرست از لیست اعضای گروه + سمت قابل ویرایش هر نفر در همین برنامه؛
      // مسئولین (نفر دوم به بعد) با آواتار و سمت ذخیره می‌شوند
      guide: {
        // id عضو سرپرست ذخیره می‌شود تا در ویرایش مجدد، فیلد بدون اتکا به تطبیق نام بازیابی شود
        id: f.guideId,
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
      startDateLabel: noScheduleSave ? "" : (faDateParts(f.startISO)?.yearLabel ?? ""),
      // تاریخ بازگشت فقط برای وضعیت‌های زمان‌دار؛ در غیر این صورت خالی
      endDateLabel: noScheduleSave ? "" : ((f.endISO ? faDateParts(f.endISO)?.yearLabel : endPreview?.yearLabel) ?? ""),
    };
    const res = await adminApi("/api/admin/programs", { method: f.id ? "PUT" : "POST", body: payload });
    if (!res) {
      setBusy(false);
      return;
    }
    // 8-d — اتصال Track انتخاب‌شده به این برنامه (best-effort — صفحهٔ قله و «برنامهٔ مرتبط»)
    if (f.trackSlug) {
      await adminApi(`/api/admin/tracks?id=${encodeURIComponent(f.trackSlug)}`, {
        method: "PUT",
        body: { programSlug: f.slug.trim() },
      });
    }
    // اگر Track عوض شده، اتصال Track قبلی را خالی کن (best-effort)
    if (form.trackSlug && form.trackSlug !== f.trackSlug) {
      await adminApi(`/api/admin/tracks?id=${encodeURIComponent(form.trackSlug)}`, {
        method: "PUT",
        body: { programSlug: "" },
      });
    }
    // تنظیمات سئو (تب SEO) — برنامهٔ جدید id خود را از پاسخ POST می‌گیرد
    const createdId = (res as { item?: { id?: string } } | null)?.item?.id ?? f.id;
    const seoRes = await adminApi("/api/admin/seo", {
      method: "PUT",
      body: { contentType: "program", contentId: createdId ?? f.slug.trim(), ...seo },
    });
    setBusy(false);
    if (!seoRes) return;
    toast.success(f.id ? "برنامه با موفقیت به‌روزرسانی شد." : "برنامه جدید با موفقیت ثبت شد.");
    onSaved();
  };

  const renderTab = (activeKey: string) => {
    if (activeKey === "seo") {
      /* ── تب SEO — همان کامپوننت مشترک مقالات/گزارش‌ها/صفحات ──
       * قوانین اختصاصی برنامه‌ها در خود SeoTab و سمت سرور اعمال می‌شود:
       * برنامه‌های اجراشده فقط به‌خاطر پایان تاریخ Noindex نمی‌شوند و آرشیو
       * ارزشمند می‌مانند؛ «به‌زودی» و لغوشده بدون زمان‌بندی‌اند و مثل همیشه
       * فقط محتوای منتشرشدهٔ معتبر ایندکس می‌شود. */
      return (
        <SeoTab
          contentType="program"
          contentId={form.id ?? null}
          value={seo}
          onChange={setSeo}
          fallbackTitle={f.title}
          fallbackDesc={f.summary}
          fallbackImage={f.image}
          slug={f.slug}
          contentHtml={f.description}
          published={f.published}
          pathPrefix="/programs"
        />
      );
    }
    if (activeKey === "schedule") {
      /* ── تب ۲: تاریخ و ظرفیت ── */
      const noSchedule = f.status === "به‌زودی" || f.status === "لغو شده";
      const diff = calendarDayDiff(f.startISO, f.endISO);
      const calcDays = diff === null ? f.durationDays : diff + 1;
      const calcNights = diff === null ? f.nights : diff;
      const manualOverride = diff !== null && (f.durationDays !== calcDays || f.nights !== calcNights);
      return (
        <SectionCard title="تاریخ و ظرفیت" desc="تاریخ شمسی حرکت، مدت سفر و ظرفیت ثبت‌نام" icon={CalendarClock}>
          <div className="space-y-3">
            {noSchedule ? (
              <p className="rounded-lg bg-sand px-3 py-2 text-[11px] font-bold leading-5 text-smoke">
                در وضعیت «{f.status}» تاریخ رفت/برگشت و مهلت ثبت‌نام ذخیره نمی‌شود — ثبت‌نام بسته است و در صفحهٔ برنامه توضیح مربوطه نمایش داده می‌شود.
              </p>
            ) : f.status === "پایان یافته" ? (
              <p className="rounded-lg bg-forest-tint px-3 py-2 text-[11px] font-bold leading-5 text-forest-ink">
                برنامهٔ پایان‌یافته: تاریخ رفت/برگشت حفظ می‌شود و در تقویم و صفحهٔ برنامه نمایش داده می‌شود. پایان‌یافته کردن برنامه‌ای که تاریخ بازگشتش هنوز نرسیده مجاز نیست.
              </p>
            ) : null}
            {f.bookedCount > 0 && !noSchedule &&
             ((f.startISO.slice(0, 10) && f.startISO.slice(0, 10) !== f.origStartISO.slice(0, 10)) ||
              (f.endISO.slice(0, 10) && f.endISO.slice(0, 10) !== f.origEndISO.slice(0, 10))) ? (
              <p className="flex items-start gap-1.5 rounded-lg bg-warn-tint px-3 py-2 text-[11px] font-bold leading-5 text-warn">
                <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
                <span>
                  این برنامه {toFa(f.bookedCount)} ثبت‌نام فعال دارد و تاریخ آن نسبت به نسخهٔ ذخیره‌شده تغییر کرده — پس از ذخیره، تاریخ جدید به‌صورت خودکار در صندوق اعلانات ثبت‌نام‌شده‌ها اعلام می‌شود.
                </span>
              </p>
            ) : null}
            <JalaliDateField
              label="تاریخ شروع سفر"
              withTime
              disabled={noSchedule}
              timeDisabled={f.timeTBD}
              value={noSchedule ? "" : f.startISO}
              onChange={(iso) => {
                set("startISO", iso);
                autoFillDuration(iso, f.endISO);
                autoFillRegDeadline(iso);
              }}
              timeAddon={
                !noSchedule ? (
                  <span
                    className="inline-flex h-10 items-center gap-1.5 rounded-md border border-line bg-sand/60 px-2.5 text-[11px] font-bold text-smoke"
                    title="ساعت حرکت در گروه اعلام می‌شود"
                  >
                    <Switch checked={f.timeTBD} onCheckedChange={(v) => toggleTimeTBD(v)} aria-label="ساعت حرکت در گروه اعلام می‌شود" className="scale-[0.85]" />
                    اعلام در گروه
                  </span>
                ) : undefined
              }
              hint={
                noSchedule
                  ? "در این وضعیت تاریخ شروع ذخیره نمی‌شود."
                  : f.timeTBD
                    ? "ساعت حرکت در گروه اعلام می‌شود — ورودی ساعت قفل است."
                    : "تاریخ و ساعت شمسی الزامی است (تایمر تقویم از همین ساعت ست می‌شود) — اگر ساعت نامشخص است، گزینه «اعلام در گروه» کنار ساعت را فعال کنید."
              }
            />
            <JalaliDateField
              label="تاریخ بازگشت"
              value={noSchedule ? "" : f.endISO}
              withTime
              disabled={noSchedule}
              onChange={(iso) => {
                set("endISO", iso);
                autoFillDuration(f.startISO, iso);
              }}
              hint={noSchedule ? "در این وضعیت تاریخ بازگشت ذخیره نمی‌شود." : "تاریخ بازگشت شمسی الزامی است — ساعت بازگشت را در همان ردیف تنظیم کنید — مدت (روز) و شب‌مانی از تفاضل همین تاریخ با تاریخ شروع خودکار پر می‌شود."}
            />
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <NumField label="مدت (روز)" value={f.durationDays} onChange={(v) => set("durationDays", v)} hint={`روزشمار باید دقیقاً ${toFa(f.durationDays)} روز داشته باشد`} />
              <NumField label="شب‌مانی" value={f.nights} onChange={(v) => set("nights", v)} hint={`جدول اقامت باید دقیقاً ${toFa(f.nights)} شب داشته باشد (حداکثر ${toFa(MAX_NIGHTS)} شب)`} />
              <NumField label="ظرفیت (نفر)" value={f.capacity} onChange={(v) => set("capacity", v)} />
            </div>
            <JalaliDateField
              label="مهلت ثبت‌نام"
              withTime
              disabled={noSchedule}
              value={noSchedule ? "" : f.regDeadlineISO}
              onChange={(iso) => {
                deadlineTouched.current = true;
                set("regDeadlineISO", iso);
                set("regDeadlineLabel", faDateParts(iso)?.yearLabel ?? "");
              }}
              hint={
                noSchedule
                  ? "در این وضعیت مهلت ثبت‌نام ذخیره نمی‌شود — ثبت‌نام بسته است."
                  : !f.regDeadlineISO && f.regDeadlineLabel.trim()
                    ? `مهلت ذخیره‌شده: ${f.regDeadlineLabel} — برای تغییر، تاریخ جدید انتخاب کنید.`
                    : "با انتخاب تاریخ رفت، خودکار یک روز قبل ساعت ۲۲:۰۰ پر می‌شود؛ دستی هم قابل تغییر است."
              }
            />
            {calcDays > 0 ? (
              <p className="rounded-lg bg-forest-tint px-3 py-2 text-[11px] font-bold leading-5 text-forest-ink">
                مدت سفر: {toFa(calcDays)} روز و {toFa(calcNights)} شب
                {endActual
                  ? ` — بازگشت: ${endActual.yearLabel}`
                  : endPreview
                    ? ` — تاریخ پایان (تخمینی): ${endPreview.yearLabel}`
                    : ""}
                {manualOverride
                  ? ` — مقدار دستی فیلدها: ${toFa(f.durationDays)} روز و ${toFa(f.nights)} شب`
                  : ""}
              </p>
            ) : null}
          </div>
        </SectionCard>
      );
    }

    if (activeKey === "media") {
      /* ── تب ۳: تصویر و معرفی ── */
      return (
        <div className="space-y-4">
          <SectionCard title="تصویر شاخص" desc="کاور برنامه در کارت‌ها و صفحه جزئیات" icon={ImageIcon}>
            <div className="space-y-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <TextField label="آدرس تصویر" value={f.image} onChange={(v) => set("image", v)} placeholder="https://…" className="flex-1" />
                <div className="flex items-end gap-2">
                  {f.image ? (
                    <img src={thumbSrc(f.image)} alt="پیش‌نمایش تصویر برنامه" className="size-14 rounded-xl border border-line object-cover" />
                  ) : null}
                  <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setPickerOpen(true)}>
                    <ImageIcon className="size-4" />
                    انتخاب از رسانه‌ها
                  </Button>
                </div>
              </div>
              {f.image ? (
                <HeroFocusPicker
                  image={f.image}
                  frameW={PAGE_HERO_FRAME.w}
                  frameH={PAGE_HERO_FRAME.h}
                  focus={f.imageFocus}
                  defaultFocus={PAGE_HERO_FOCUS_DEFAULT}
                  onChange={(v) => set("imageFocus", v)}
                />
              ) : null}
            </div>
          </SectionCard>

          <SectionCard title="خلاصه و معرفی" desc="متنی که در کارت برنامه و ابتدای صفحه جزئیات دیده می‌شود" icon={Mountain}>
            <div className="space-y-3">
              <Field label="خلاصه (یک تا دو جمله)" hint="الزامی — حداقل ۳۰ کاراکتر؛ در کارت برنامه و ابتدای صفحه جزئیات دیده می‌شود.">
                <Input value={f.summary} onChange={(e) => set("summary", e.target.value)} placeholder="صعود قله ۵۶۱۰ متری با…" />
              </Field>
              <Field label="معرفی کامل" hint="می‌توانید متن را قالب‌بندی کنید (تیتر، لیست، جدول، تصویر…)">
                <RichTextEditor
                  key={f.id ?? "new"}
                  value={f.description}
                  onChange={(html) => set("description", html)}
                  minHeight={280}
                  placeholder="معرفی کامل برنامه را بنویسید…"
                />
              </Field>
            </div>
          </SectionCard>
        </div>
      );
    }

    if (activeKey === "route") {
      /* ── تب ۴: روزشمار و مسیر ── */
      const daysOk = f.itinerary.length === f.durationDays;
      return (
        <SectionCard title="روزشمار برنامه" desc={`برنامه روزبه‌روز سفر — تعداد روزها باید دقیقاً برابر مدت سفر (${toFa(f.durationDays)} روز) باشد؛ ترتیب روزها با فلش‌ها قابل جابه‌جایی است`} icon={Route}>
          <div className="space-y-2.5">
            <div className="space-y-1.5">
              <TrackLinkSelect value={f.trackSlug} onChange={(v) => set("trackSlug", v)} />
              {isKoohnavardi && !f.trackSlug.trim() ? (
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
                    <MiniIconBtn icon={ChevronUp} title="انتقال به بالا" onClick={() => moveRow(i, -1, "itinerary")} disabled={i === 0} />
                    <MiniIconBtn icon={ChevronDown} title="انتقال به پایین" onClick={() => moveRow(i, 1, "itinerary")} disabled={i === f.itinerary.length - 1} />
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

    if (activeKey === "stay") {
      /* ── تب ۵: اقامت و تجهیزات ── */
      const nightsOk = f.meals.length === f.nights;
      const canAddNight = f.meals.length < MAX_NIGHTS;
      return (
        <div className="space-y-4">
          {/* Meals editor — full-width rows with stay + services */}
          <SectionCard title="اقامت و وعده‌ها" desc={`اقامتگاه و خدمات هر شب — تعداد ردیف‌ها باید دقیقاً برابر شب‌مانی (${toFa(f.nights)} شب، حداکثر ${toFa(MAX_NIGHTS)} شب) باشد`} icon={UtensilsCrossed}>
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <p className={`rounded-lg px-3 py-2 text-[11px] font-bold leading-5 ${nightsOk ? "bg-forest-tint text-forest-ink" : "bg-warn-tint text-warn"}`}>
                  {toFa(f.meals.length)} شب ثبت شده از {toFa(f.nights)} شب‌مانی
                  {!nightsOk ? " — ذخیره تا برابر شدن تعداد شب‌ها انجام نمی‌شود" : ""}
                </p>
                {!nightsOk ? (
                  <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={syncMeals}>
                    <Wand2 className="size-4" />
                    همگام‌سازی با شب‌مانی
                  </Button>
                ) : null}
              </div>
              {f.meals.map((row, i) => (
                <RowShell key={i}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="flex h-9 shrink-0 items-center justify-center rounded-lg bg-forest px-2.5 text-xs font-extrabold whitespace-nowrap text-white">
                      {nightLabel(i)}
                    </span>
                    <Input
                      value={row.stay}
                      placeholder="اقامتگاه — مثلاً پناهگاه بارگاه سوم"
                      aria-label={`اقامت ${nightLabel(i)}`}
                      className="min-w-40 flex-1"
                      onChange={(e) =>
                        set("meals", f.meals.map((r, j) => (j === i ? { ...r, stay: e.target.value } : r)))
                      }
                    />
                    <Input
                      value={row.services ?? ""}
                      placeholder={SERVICES_PLACEHOLDER}
                      aria-label={`خدمات و برنامه‌های ${nightLabel(i)}`}
                      className="min-w-40 flex-1"
                      onChange={(e) =>
                        set("meals", f.meals.map((r, j) => (j === i ? { ...r, services: e.target.value } : r)))
                      }
                    />
                    <MiniIconBtn icon={X} title="حذف ردیف" tone="danger" onClick={() => set("meals", f.meals.filter((_, j) => j !== i))} />
                  </div>
                </RowShell>
              ))}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5"
                disabled={!canAddNight}
                title={canAddNight ? undefined : `حداکثر ${toFa(MAX_NIGHTS)} شب`}
                onClick={() =>
                  set("meals", [...f.meals, { day: f.meals.length + 1, stay: "", services: "" }])
                }
              >
                <BedDouble className="size-4" />
                افزودن شب اقامت
              </Button>
            </div>
          </SectionCard>

          {/* تجهیزات */}
          <SectionCard
            title="تجهیزات"
            desc="گروه‌بندی فهرست تجهیزات مورد نیاز"
            icon={Backpack}
            action={
              <PresetLibraryButton
                section="gear"
                currentItems={f.gear}
                onApply={(items) => {
                  const incoming = (items as GearDraft[]).filter((g) => g.group.trim() && g.items.some((it) => it.trim()));
                  if (incoming.length === 0) {
                    toast.info("الگوی انتخاب‌شده گروه معتبری ندارد.");
                    return;
                  }
                  const merged = f.gear.map((g) => ({ ...g, items: [...g.items] }));
                  let addedGroups = 0;
                  let addedItems = 0;
                  for (const inc of incoming) {
                    const name = inc.group.trim();
                    const freshItems = inc.items.map((it) => it.trim()).filter(Boolean);
                    const existing = merged.find((g) => g.group.trim() === name);
                    if (!existing) {
                      merged.push({ group: name, items: freshItems });
                      addedGroups += 1;
                      addedItems += freshItems.length;
                      continue;
                    }
                    for (const it of freshItems) {
                      if (!existing.items.includes(it)) {
                        existing.items.push(it);
                        addedItems += 1;
                      }
                    }
                  }
                  if (addedGroups === 0 && addedItems === 0) {
                    toast.info("همهٔ گروه‌ها و اقلام این الگو از قبل در لیست هست.");
                    return;
                  }
                  set("gear", merged);
                  toast.success(
                    `الگو اعمال شد${addedGroups > 0 ? ` — ${toFa(addedGroups)} گروه جدید` : ""}${addedItems > 0 ? `، ${toFa(addedItems)} قلم` : ""} — با «ذخیره» ثبت می‌شود.`
                  );
                }}
              />
            }
          >
            <div className="space-y-3">
              {f.gear.map((g, gi) => (
                <RowShell key={gi}>
                  <div className="flex items-center gap-2">
                    <Input
                      value={g.group}
                      placeholder="نام گروه — مثلاً پوشاک"
                      aria-label={`نام گروه ${toFa(gi + 1)}`}
                      onChange={(e) => set("gear", f.gear.map((x, j) => (j === gi ? { ...x, group: e.target.value } : x)))}
                    />
                    <MiniIconBtn icon={X} title="حذف گروه" tone="danger" onClick={() => set("gear", f.gear.filter((_, j) => j !== gi))} />
                  </div>
                  <div className="mt-2 space-y-1.5 border-r-2 border-forest-tint pr-3">
                    {g.items.map((item, ii) => (
                      <div key={ii} className="flex items-center gap-2">
                        <Input
                          value={item}
                          placeholder="قلم تجهیزات"
                          aria-label={`قلم ${toFa(ii + 1)} گروه ${toFa(gi + 1)}`}
                          onChange={(e) =>
                            set(
                              "gear",
                              f.gear.map((x, j) =>
                                j === gi ? { ...x, items: x.items.map((v, k) => (k === ii ? e.target.value : v)) } : x
                              )
                            )
                          }
                        />
                        <MiniIconBtn
                          icon={X}
                          title="حذف قلم"
                          tone="danger"
                          onClick={() =>
                            set(
                              "gear",
                              f.gear.map((x, j) => (j === gi ? { ...x, items: x.items.filter((_, k) => k !== ii) } : x))
                            )
                          }
                        />
                      </div>
                    ))}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="gap-1.5 text-forest-ink"
                      onClick={() =>
                        set("gear", f.gear.map((x, j) => (j === gi ? { ...x, items: [...x.items, ""] } : x)))
                      }
                    >
                      <Plus className="size-3.5" />
                      افزودن قلم
                    </Button>
                  </div>
                </RowShell>
              ))}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => set("gear", [...f.gear, { group: "", items: [""] }])}
              >
                <Plus className="size-4" />
                افزودن گروه
              </Button>
            </div>
          </SectionCard>
        </div>
      );
    }

    if (activeKey === "costs") {
      /* ── تب ۶: هزینه و سوالات ── */
      return (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <StringListEditor
              title="توصیه‌ها"
              icon={Lightbulb}
              items={f.includes}
              onChange={(v) => set("includes", v)}
              placeholder="مثلاً استفاده از باتوم و پوشاک لایه‌ای"
              addLabel="افزودن ردیف"
              library={
                <PresetLibraryButton
                  section="includes"
                  currentItems={f.includes}
                  onApply={(items) => {
                    const fresh = (items as string[]).filter((it) => it.trim() && !f.includes.includes(it));
                    if (fresh.length === 0) {
                      toast.info("همهٔ ردیف‌های این الگو از قبل در لیست هست.");
                      return;
                    }
                    set("includes", [...f.includes, ...fresh]);
                    toast.success(`${toFa(fresh.length)} ردیف از الگو اضافه شد — با «ذخیره» ثبت می‌شود.`);
                  }}
                />
              }
            />
            <StringListEditor
              title="خط قرمزها"
              icon={Ban}
              items={f.excludes}
              onChange={(v) => set("excludes", v)}
              placeholder="مثلاً ترک گروه بدون اطلاع سرپرست"
              addLabel="افزودن ردیف"
              library={
                <PresetLibraryButton
                  section="excludes"
                  currentItems={f.excludes}
                  onApply={(items) => {
                    const fresh = (items as string[]).filter((it) => it.trim() && !f.excludes.includes(it));
                    if (fresh.length === 0) {
                      toast.info("همهٔ ردیف‌های این الگو از قبل در لیست هست.");
                      return;
                    }
                    set("excludes", [...f.excludes, ...fresh]);
                    toast.success(`${toFa(fresh.length)} ردیف از الگو اضافه شد — با «ذخیره» ثبت می‌شود.`);
                  }}
                />
              }
            />
          </div>

          <SectionCard
            title="سوالات متداول"
            desc="پرسش و پاسخ‌های پرتکرار این برنامه"
            icon={CircleHelp}
            action={
              <PresetLibraryButton
                section="faq"
                currentItems={f.faq}
                onApply={(items) => {
                  const known = new Set(f.faq.map((r) => r.q.trim()));
                  const fresh = (items as FaqDraft[]).filter((r) => r.q.trim() && !known.has(r.q.trim()));
                  if (fresh.length === 0) {
                    toast.info("همهٔ پرسش‌های این الگو از قبل در لیست هست.");
                    return;
                  }
                  set("faq", [...f.faq, ...fresh.map((r) => ({ q: r.q, a: r.a }))]);
                  toast.success(`${toFa(fresh.length)} پرسش از الگو اضافه شد — با «ذخیره» ثبت می‌شود.`);
                }}
              />
            }
          >
            <div className="space-y-2.5">
              {f.faq.map((row, i) => (
                <RowShell key={i}>
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <Input
                        value={row.q}
                        placeholder={`پرسش ${toFa(i + 1)}`}
                        aria-label={`پرسش ${toFa(i + 1)}`}
                        onChange={(e) => set("faq", f.faq.map((r, j) => (j === i ? { ...r, q: e.target.value } : r)))}
                      />
                      <MiniIconBtn icon={X} title="حذف پرسش" tone="danger" onClick={() => set("faq", f.faq.filter((_, j) => j !== i))} />
                    </div>
                    <Textarea
                      rows={2}
                      value={row.a}
                      placeholder="پاسخ"
                      aria-label={`پاسخ پرسش ${toFa(i + 1)}`}
                      onChange={(e) => set("faq", f.faq.map((r, j) => (j === i ? { ...r, a: e.target.value } : r)))}
                    />
                  </div>
                </RowShell>
              ))}
              <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => set("faq", [...f.faq, { q: "", a: "" }])}>
                <Plus className="size-4" />
                افزودن پرسش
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
                // سمت هر نفر در همین برنامه — با انتخاب عضو، پیش‌فرض می‌نشیند و قابل ویرایش است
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
                              // پاک‌کردن یک حلقه، حلقه‌های بعدی را هم خالی می‌کند تا زنجیره بی‌شکاف بماند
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
                      aria-label={`سمت ${slot.label} در این برنامه`}
                      title={`سمت ${slot.label} در این برنامه — قابل ویرایش`}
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
    }

    /* ── تب ۱: اطلاعات پایه (پیش‌فرض) ── */
    return (
      <SectionCard title="اطلاعات پایه" desc="نام، مقصد و دسته‌بندی برنامه" icon={Info}>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="عنوان برنامه" value={f.title} onChange={(v) => set("title", v)} placeholder="صعود قله دماوند — جنوبی" className="sm:col-span-2" />
          <Field
            label="اسلاگ (نشانی)"
            hint="فارسی یا لاتین، بدون فاصله — با دکمهٔ کنارش از دسته‌بندی، ترک مسیر و مقصد تولید می‌شود"
          >
            <div className="flex gap-2">
              <Input
                value={f.slug}
                onChange={(e) => set("slug", e.target.value)}
                placeholder="damavand-south"
                dir="ltr"
                className="flex-1 text-left"
                aria-label="اسلاگ (نشانی)"
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                title="تولید خودکار اسلاگ از دسته‌بندی، ترک مسیر و مقصد"
                aria-label="تولید خودکار اسلاگ"
                className="size-9 shrink-0"
                onClick={() => {
                  if (f.category === "کوهنوردی" && !f.trackSlug.trim()) {
                    toast.error("ابتدا ترک مسیر را انتخاب کنید — الگوی اسلاگ کوهنوردی از نام مسیر ساخته می‌شود.");
                    return;
                  }
                  const track = tracks.find((t) => t.id === f.trackSlug) ?? null;
                  const peakKey = f.peakName.trim() || track?.peakName.trim() || "";
                  const samePeakCount = peakKey ? tracks.filter((t) => t.peakName === peakKey).length : 0;
                  const suggested = suggestProgramSlugText({
                    category: f.category,
                    peakName: f.peakName,
                    trackName: track?.name ?? "",
                    trackPeakName: track?.peakName ?? "",
                    samePeakTrackCount: samePeakCount,
                    cityRegion: f.cityRegion,
                    province: f.province,
                  });
                  if (!suggested) {
                    toast.error(
                      f.category === "کوهنوردی"
                        ? "نام قله مشخص نیست — نام قله یا ترک مسیر را کامل کنید."
                        : "برای تولید اسلاگ، شهر/منطقه و استان را پر کنید."
                    );
                    return;
                  }
                  const slug = slugifyFa(suggested);
                  if (!slug) {
                    toast.error("اسلاگی تولید نشد.");
                    return;
                  }
                  set("slug", slug);
                  // عنوان پیشنهادی پیش‌فرض — فقط وقتی عنوان خالی است (عین گزارش‌ها)
                  if (!f.title.trim()) set("title", suggested);
                  toast.success(`اسلاگ تولید شد: ${slug}`);
                }}
              >
                <Wand2 className="size-4" />
              </Button>
            </div>
          </Field>
          <SelectField label="استان" value={f.province} onChange={(v) => set("province", v)} options={provinceOptions} />
          <TextField label="شهر / منطقه" value={f.cityRegion} onChange={(v) => set("cityRegion", v)} placeholder="مثلاً کلاردشت" />
          <div className="flex items-start gap-2">
            <SelectField label="دسته‌بندی" value={f.category} onChange={(v) => set("category", v)} options={catOptions} className="flex-1" />
            <div className="pt-[26px]">
              <CategoryManagerButton kind="programs" label="دسته‌بندی" />
            </div>
          </div>
          <SelectField label="سطح دشواری" value={f.difficulty} onChange={(v) => set("difficulty", v)} options={DIFFICULTIES} />
          <SelectField
            label="وضعیت"
            value={f.status}
            onChange={(v) => {
              // لغو برنامه اثر جدی دارد (لغو ثبت‌نام‌ها + پیامک) — حتماً تأیید گرفته شود
              if (v === "لغو شده" && f.status !== "لغو شده") {
                setConfirmCancel(true);
                return;
              }
              // «به‌زودی / لغو شده» = بدون زمان‌بندی؛ تاریخ‌ها و مهلت ثبت‌نام ذخیره نمی‌شوند.
              // «پایان یافته» تاریخ‌ها را نگه می‌دارد — چیزی پاک نمی‌شود.
              if (v === "به‌زودی" || v === "لغو شده") {
                setF((prev) => ({ ...prev, status: v, startISO: "", endISO: "", departureTime: "", returnTime: "", timeTBD: false, regDeadlineISO: "", regDeadlineLabel: "" }));
              } else {
                set("status", v);
              }
            }}
            options={STATUSES}
          />
          <NumField
            label="قیمت برنامه (تومان)"
            value={f.isFree ? 0 : f.price}
            onChange={(v) => set("price", v)}
            hint={f.isFree ? "برنامهٔ رایگان — فیلد قیمت قفل است" : faPrice(f.price)}
            disabled={f.isFree}
          />
          <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-card px-3.5 py-2.5">
            <div>
              <p className="text-xs font-bold text-forest-ink">برنامهٔ رایگان است</p>
              <p className="text-[11px] leading-4 text-smoke">روشن = بدون هزینه؛ به‌جای مبلغ «رایگان» نمایش داده می‌شود و فیلد قیمت قفل می‌شود.</p>
            </div>
            <Switch
              checked={f.isFree}
              onCheckedChange={(v) => set("isFree", v)}
              aria-label="برنامهٔ رایگان است"
            />
          </div>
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
  };

  return (
    <>
      <TabbedEditorDialog
        open
        onOpenChange={(o) => {
          if (!o) onClose();
        }}
        title={f.id ? "ویرایش برنامه" : "برنامه جدید"}
        description="اطلاعات برنامه را در تب‌های زیر تکمیل کنید — همهٔ تغییرها با «ذخیره برنامه» ثبت می‌شوند."
        tabs={EDITOR_TABS}
        footer={
          <>
            <Button type="button" onClick={save} disabled={busy} className="min-w-36 gap-2">
              {busy ? <Loader2 className="size-4 animate-spin" /> : null}
              ذخیره برنامه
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
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        onPick={(url) => {
          if (typeof url === "string") set("image", url);
        }}
        title="انتخاب تصویر برنامه"
      />

      <AlertDialog open={confirmPublish} onOpenChange={setConfirmPublish}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-forest-ink">انتشار برنامه؟</AlertDialogTitle>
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

      <AlertDialog open={confirmCancel} onOpenChange={setConfirmCancel}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-forest-ink">لغو برنامه؟</AlertDialogTitle>
            <AlertDialogDescription>
              آیا از لغو برنامه اطمینان دارید؟ با ذخیره، همهٔ ثبت‌نام‌های فعال این برنامه لغو و برای ثبت‌نام‌کنندگان پیامک ارسال می‌شود.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>انصراف</AlertDialogCancel>
            <AlertDialogAction
              className="bg-bad text-white hover:bg-bad/90 focus-visible:ring-bad/40"
              onClick={(e) => {
                e.preventDefault();
                setConfirmCancel(false);
                setF((prev) => ({ ...prev, status: "لغو شده", startISO: "", endISO: "", departureTime: "", returnTime: "", regDeadlineISO: "", regDeadlineLabel: "" }));
              }}
            >
              بله، لغو کن
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/* ── List section ── */

export function ProgramsSection() {
  const [editorOpen, setEditorOpen] = useState(false);
  const [form, setForm] = useState<ProgramForm>(emptyForm);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const qc = useQueryClient();

  const { data: items, isPending, refetch } = useQuery({
    queryKey: ["admin-programs"],
    queryFn: () => adminApi<{ items: ProgramRow[] }>("/api/admin/programs").then((d) => d?.items ?? []),
  });

  const { data: settingsData } = useQuery({
    queryKey: ["admin-settings"],
    queryFn: () => adminApi<{ settings: { pinnedPrograms?: string } }>("/api/admin/settings").then((d) => d?.settings ?? {}),
  });
  const pinnedSlugs = parsePinnedPrograms(settingsData?.pinnedPrograms);

  /** پین/آنپین برنامه — چک‌باکس؛ حداکثر ۳ برنامه؛ ذخیره در تنظیمات سایت */
  const savePinned = async (slugs: string[]) => {
    const res = await adminApi("/api/admin/settings", {
      method: "PUT",
      body: { pinnedPrograms: JSON.stringify(slugs.slice(0, MAX_PINNED_PROGRAMS)) },
    });
    if (!res) return;
    toast.success(slugs.length > pinnedSlugs.length ? "برنامه پین شد." : "پین برنامه برداشته شد.");
    void qc.invalidateQueries({ queryKey: ["admin-settings"] });
  };

  const togglePin = (p: ProgramRow, next: boolean) => {
    if (next) {
      if (p.published === false) {
        toast.error("برنامهٔ منتشرنشده را نمی‌توان پین کرد — ابتدا آن را منتشر کنید.");
        return;
      }
      if (pinnedSlugs.length >= MAX_PINNED_PROGRAMS) {
        toast.error(`حداکثر ${toFa(MAX_PINNED_PROGRAMS)} برنامه را می‌توان پین کرد — ابتدا پین یکی را بردارید.`);
        return;
      }
      if (pinnedSlugs.includes(p.slug)) return;
      void savePinned([...pinnedSlugs, p.slug]);
    } else {
      void savePinned(pinnedSlugs.filter((s) => s !== p.slug));
    }
  };

  const openNew = () => {
    setForm(emptyForm());
    setEditorOpen(true);
  };
  const openEdit = (p: ProgramRow) => {
    setForm(toForm(p));
    setEditorOpen(true);
  };
  /** کلون — رونوشت با عنوان «(کپی)»، بدون انتشار و بدون اسلاگ؛ ظرفیت/امتیاز صفر می‌شود */
  const openClone = (p: ProgramRow) => {
    const base = toForm(p);
    setForm({
      ...base,
      id: null,
      slug: "",
      title: `${p.title} (کپی)`,
      published: false,
      trackSlug: "",
    });
    setEditorOpen(true);
  };

  const remove = async (p: ProgramRow) => {
    const res = await adminApi(`/api/admin/programs?id=${encodeURIComponent(p.id)}`, { method: "DELETE" });
    if (!res) return;
    // رکورد سئوی برنامه هم پاک شود (مدل مشترک SeoMeta)
    void adminApi(`/api/admin/seo?contentType=program&contentId=${encodeURIComponent(p.id)}`, { method: "DELETE" });
    toast.success(`برنامه «${p.title}» حذف شد.`);
    void refetch();
  };

  /* جستجو + صفحه‌بندی سمت کلاینت — عین بخش مقالات (هوک‌ها همیشه قبل از return زودهنگام) */
  const needle = query.trim();
  const filtered = useMemo(
    () =>
      (items ?? []).filter((p) =>
        !needle
          ? true
          : [p.title, p.slug, p.peakName, p.category].some((v) => String(v).includes(needle))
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
        <p className="text-sm font-extrabold text-forest-ink">
          {toFa(filtered.length)} برنامه ثبت شده
        </p>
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
              aria-label="جستجوی برنامه‌ها"
              className="h-9 w-52 pr-9 text-xs"
            />
          </div>
          <CategoryManagerButton kind="programs" label="دسته‌بندی" />
          <Button size="sm" className="gap-1.5" onClick={openNew}>
            <Plus className="size-4" />
            برنامه جدید
          </Button>
        </div>
      </div>

      {items.length === 0 ? (
        <EmptyHint icon={Mountain} title="هنوز برنامه‌ای ثبت نشده است." desc="با دکمه «برنامه جدید» اولین برنامه صعود را بسازید." />
      ) : filtered.length === 0 ? (
        <EmptyHint icon={Mountain} title="برنامه‌ای با این جستجو یافت نشد." desc="عبارت دیگری را امتحان کنید." />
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
                <TableHead className="text-right">شروع</TableHead>
                <TableHead className="text-right">وضعیت</TableHead>
                <TableHead className="text-right">ظرفیت</TableHead>
                <TableHead className="text-center">عملیات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pageRows.map((p) => (
                <TableRow key={p.id} className="border-line">
                  <TableCell className="px-2 text-center">
                    <input
                      type="checkbox"
                      checked={pinnedSlugs.includes(p.slug)}
                      disabled={p.published === false && !pinnedSlugs.includes(p.slug)}
                      onChange={(e) => togglePin(p, e.target.checked)}
                      title={
                        p.published === false
                          ? "برنامهٔ منتشرنشده امکان پین‌شدن ندارد"
                          : pinnedSlugs.includes(p.slug)
                            ? "برداشتن پین این برنامه"
                            : pinnedSlugs.length >= MAX_PINNED_PROGRAMS
                              ? `سقف پین (${toFa(MAX_PINNED_PROGRAMS)} برنامه) پر است`
                              : "پین کردن این برنامه"
                      }
                      aria-label={`پین کردن «${p.title}»`}
                      className="size-4 cursor-pointer accent-forest disabled:cursor-not-allowed disabled:opacity-40"
                    />
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2.5">
                      {p.image ? (
                        <img
                          src={thumbSrc(p.image)}
                          alt=""
                          loading="lazy"
                          className="size-10 shrink-0 rounded-lg border border-line object-cover"
                        />
                      ) : (
                        <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-line bg-forest-tint text-forest">
                          <Mountain className="size-4" />
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="text-[13px] font-semibold leading-6 text-forest-ink">
                          {p.title}
                          {pinnedSlugs.includes(p.slug) ? (
                            <span className="mr-2 inline-flex items-center gap-1 rounded-full bg-sun-tint px-2 py-0.5 text-[10px] font-bold text-sun-deep">
                              <Pin className="size-3" />
                              پین شده
                            </span>
                          ) : null}
                        </p>
                        <p className="text-[11px] text-smoke">
                          {p.peakName}
                        </p>
                        {p.published === false && (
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
                        p.category === "طبیعت‌گردی" ? "bg-lake-tint text-lake" : "bg-forest-tint text-forest-ink"
                      }`}
                    >
                      {p.category}
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-smoke">
                    {faDateParts(p.startISO)?.yearLabel || (p.startISO ? toFa(p.startISO) : "—")}
                  </TableCell>
                  <TableCell>
                    <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold ${statusColor(p.status)}`}>
                      {p.status}
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs">
                    {(() => {
                      const cap = capacityStats(p.booked, p.capacity);
                      const barColor =
                        cap.tone === "full" ? "bg-bad" : cap.tone === "warn" ? "bg-sun" : "bg-forest";
                      return (
                        <div className="min-w-[84px]">
                          <div className="flex items-center justify-between gap-2">
                            <span>
                              <span className="tabular-fa font-bold text-forest-ink">{toFa(p.booked)}</span>
                              <span className="text-smoke"> / {toFa(p.capacity)}</span>
                            </span>
                            <span className="tabular-fa text-[10px] text-smoke">{toFa(cap.pct)}٪</span>
                          </div>
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-sand">
                            <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${cap.pct}%` }} />
                          </div>
                        </div>
                      );
                    })()}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-center gap-0.5">
                      <MiniIconBtn icon={Pencil} title="ویرایش" onClick={() => openEdit(p)} />
                      <MiniIconBtn icon={Copy} title="کلون (کپی) برنامه" onClick={() => openClone(p)} />
                      {pinnedSlugs.includes(p.slug) ? (
                        <MiniIconBtn icon={PinOff} tone="danger" title="حذف پین" onClick={() => togglePin(p, false)} />
                      ) : null}
                      <DeleteButton
                        onConfirm={() => void remove(p)}
                        message={`برنامه «${p.title}» برای همیشه حذف می‌شود. مطمئنید؟`}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <AdminPager page={safePage} pageCount={pageCount} total={filtered.length} unit="برنامه" onPage={setPage} />

      {editorOpen ? (
        <ProgramEditor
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
