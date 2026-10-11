"use client";

import { useState, type ComponentType } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Backpack,
  BedDouble,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  CircleHelp,
  Coins,
  Image as ImageIcon,
  Info,
  Loader2,
  Mountain,
  Pencil,
  Plus,
  Route,
  TriangleAlert,
  UserRound,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CategoryManagerButton, type ManagedCategoryRow } from "@/components/admin/categories-admin";
import { SHARED_CATEGORY_DEFAULTS } from "@/lib/category-registry";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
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
  LockedAuthorFields,
  useAuthorFromSession,
} from "@/components/admin/admin-ui";
import { JalaliDateField } from "@/components/admin/jalali-date-field";
import { RichTextEditor } from "@/components/admin/rich-text-editor";
import { TabbedEditorDialog, type EditorTabDef } from "@/components/admin/tabbed-editor";
import { MediaPicker } from "@/components/admin/media-picker";
import { TrackLinkSelect } from "@/components/views/admin/sections/tracks";
import { adminApi } from "@/components/admin/api";
import { legacyToHtml } from "@/lib/legacy-content";
import { faDateParts, faPrice, statusColor, toFa } from "@/lib/fa";
import type { FaqItem, GearGroup, GuideInfo, ItineraryDay, MealRow } from "@/lib/types";
import { PROVINCES as PROVINCE_LIST } from "@/lib/provinces";

/* ── Options ── */

const DIFFICULTIES = ["آسان", "متوسط", "دشوار", "فنی"] as const;
/* هر ۳۱ استان کشور — منبع مشترک در lib/provinces */
const PROVINCES = PROVINCE_LIST;
const STATUSES = ["در حال ثبت‌نام", "تکمیل ظرفیت", "در حال اجرا", "به‌زودی", "پایان یافته", "لغو شده"] as const;
const DEPARTURE_TIMES = [
  "۰۴:۰۰",
  "۰۴:۳۰",
  "۰۵:۰۰",
  "۰۵:۳۰",
  "۰۶:۰۰",
  "۰۶:۳۰",
  "۰۷:۰۰",
  "۰۷:۳۰",
  "۰۸:۰۰",
  "۱۴:۰۰",
  "۱۷:۰۰",
  "۲۰:۰۰",
] as const;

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
  priceMember: number;
  priceGuest: number;
  startDateLabel: string;
  endDateLabel: string;
  startISO: string;
  endISO: string;
  regDeadlineLabel: string;
  capacity: number;
  booked: number;
  rating: number;
  reviewsCount: number;
  image: string;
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
  trackSlug?: string;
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
  priceMember: number;
  priceGuest: number;
  maxAlt: number;
  rating: number;
  reviewsCount: number;
  image: string;
  summary: string;
  description: string;
  itinerary: ItineraryDay[];
  meals: MealRow[];
  gear: GearGroup[];
  faq: FaqItem[];
  includes: string[];
  excludes: string[];
  guideName: string;
  guideRole: string;
  trackSlug: string;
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
    departureTime: "۰۵:۰۰",
    priceMember: 0,
    priceGuest: 0,
    maxAlt: 0,
    rating: 4.5,
    reviewsCount: 0,
    image: "",
    summary: "",
    description: "",
    itinerary: [],
    meals: [],
    gear: [],
    faq: [],
    includes: [],
    excludes: [],
    guideName: "",
    guideRole: "",
    trackSlug: "",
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
    startISO: p.startISO,
    endISO: p.endISO ?? "",
    durationDays: p.durationDays,
    nights: p.nights,
    regDeadlineLabel: p.regDeadlineLabel,
    // برچسب‌های قدیمی متنی‌اند و ISO ندارند — انتخاب مجدد، برچسب را بازتولید می‌کند
    regDeadlineISO: "",
    capacity: p.capacity,
    departureTime: p.departureTime ?? "",
    priceMember: p.priceMember,
    priceGuest: p.priceGuest,
    maxAlt: p.maxAlt,
    rating: p.rating,
    reviewsCount: p.reviewsCount,
    image: p.image,
    summary: p.summary,
    // 8-d — متن legacy («##»، «[TIP]»…) → HTML نمایشی برای WYSIWYG؛ HTML دست‌نخورده می‌ماند
    description: legacyToHtml(p.description ?? ""),
    itinerary: Array.isArray(p.itinerary) ? p.itinerary : [],
    meals: Array.isArray(p.meals) ? p.meals : [],
    gear: Array.isArray(p.gear) ? p.gear : [],
    faq: Array.isArray(p.faq) ? p.faq : [],
    includes: Array.isArray(p.includes) ? p.includes : [],
    excludes: Array.isArray(p.excludes) ? p.excludes : [],
    guideName: p.guide?.name ?? "",
    guideRole: p.guide?.role ?? "",
    trackSlug: p.trackSlug ?? "",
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

/** Generic editable string list (هزینه‌های شامل / شامل نمی‌شود). */
function StringListEditor({
  title,
  icon,
  items,
  onChange,
  placeholder,
  addLabel,
}: {
  title: string;
  icon: ComponentType<{ className?: string }>;
  items: string[];
  onChange: (next: string[]) => void;
  placeholder: string;
  addLabel: string;
}) {
  return (
    <SectionCard title={title} icon={icon}>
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
  { key: "route", label: "روزشمار و مسیر", icon: Route },
  { key: "stay", label: "اقامت و تجهیزات", icon: Backpack },
  { key: "costs", label: "هزینه و سوالات", icon: Coins },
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
  const authorLock = useAuthorFromSession();
  const [pickerOpen, setPickerOpen] = useState(false);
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
  /* ترک مسیر و نشان سیمرغی فقط برای دستهٔ «کوهنوردی» معنا دارد */
  const isKoohnavardi = f.category === "کوهنوردی";
  const provinceOptions: string[] = (() => {
    const base = [...PROVINCES] as string[];
    if (f.province && !base.includes(f.province)) return [...base, f.province];
    return base;
  })();

  const set = <K extends keyof ProgramForm>(key: K, value: ProgramForm[K]) =>
    setF((prev) => ({ ...prev, [key]: value }));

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
    if (!f.startISO.split("T")[0]) {
      toast.error("تاریخ شروع سفر الزامی است (ساعت اختیاری است).");
      return;
    }
    if (!f.endISO.trim()) {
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
    if (f.capacity < 1) {
      toast.error("ظرفیت باید حداقل ۱ نفر باشد.");
      return;
    }
    if (!f.regDeadlineLabel.trim()) {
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
    setBusy(true);
    const payload = {
      ...f,
      id: f.id ?? undefined,
      guide: {
        name: authorLock.name,
        role: authorLock.role,
        initials: initialsFrom(authorLock.name),
      },
      startDateLabel: faDateParts(f.startISO)?.yearLabel ?? "",
      // تاریخ بازگشت الزامی است و برچسب آن از همان ساخته می‌شود
      endDateLabel: (f.endISO ? faDateParts(f.endISO)?.yearLabel : endPreview?.yearLabel) ?? "",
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
    setBusy(false);
    toast.success(f.id ? "برنامه با موفقیت به‌روزرسانی شد." : "برنامه جدید با موفقیت ثبت شد.");
    onSaved();
  };

  const renderTab = (activeKey: string) => {
    if (activeKey === "schedule") {
      /* ── تب ۲: تاریخ و ظرفیت ── */
      return (
        <SectionCard title="تاریخ و ظرفیت" desc="تاریخ شمسی حرکت، مدت سفر و ظرفیت ثبت‌نام" icon={CalendarClock}>
          <div className="space-y-3">
            <JalaliDateField
              label="تاریخ شروع سفر"
              withTime
              value={f.startISO}
              onChange={(iso) => set("startISO", iso)}
              hint="تاریخ شمسی الزامی است؛ ساعت حرکت اختیاری است و می‌توانید در همان ردیف یا از فهرست پایین تنظیم کنید."
            />
            <JalaliDateField
              label="تاریخ بازگشت"
              value={f.endISO}
              onChange={(iso) => set("endISO", iso)}
              hint="تاریخ بازگشت شمسی الزامی است — نباید قبل از تاریخ اعزام باشد."
            />
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <NumField label="مدت (روز)" value={f.durationDays} onChange={(v) => set("durationDays", v)} />
              <NumField label="شب‌مانی" value={f.nights} onChange={(v) => set("nights", v)} />
              <NumField label="ظرفیت (نفر)" value={f.capacity} onChange={(v) => set("capacity", v)} />
              <SelectField label="ساعت حرکت" value={f.departureTime} onChange={(v) => set("departureTime", v)} options={DEPARTURE_TIMES} />
            </div>
            <JalaliDateField
              label="مهلت ثبت‌نام"
              withTime
              value={f.regDeadlineISO}
              onChange={(iso) => {
                set("regDeadlineISO", iso);
                set("regDeadlineLabel", faDateParts(iso)?.yearLabel ?? "");
              }}
              hint="روز و ساعت پایان ثبت‌نام را از تقویم شمسی انتخاب کنید — همین تاریخ در صفحه برنامه نمایش داده می‌شود."
            />
            {f.durationDays > 0 ? (
              <p className="rounded-lg bg-forest-tint px-3 py-2 text-[11px] font-bold leading-5 text-forest-ink">
                مدت سفر: {toFa(f.durationDays)} روز و {toFa(f.nights)} شب
                {endActual
                  ? ` — بازگشت: ${endActual.yearLabel}`
                  : endPreview
                    ? ` — تاریخ پایان (تخمینی): ${endPreview.yearLabel}`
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
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <TextField label="آدرس تصویر" value={f.image} onChange={(v) => set("image", v)} placeholder="https://…" className="flex-1" />
              <div className="flex items-end gap-2">
                {f.image ? (
                  <img src={f.image} alt="پیش‌نمایش تصویر برنامه" className="size-14 rounded-xl border border-line object-cover" />
                ) : null}
                <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setPickerOpen(true)}>
                  <ImageIcon className="size-4" />
                  انتخاب از رسانه‌ها
                </Button>
              </div>
            </div>
          </SectionCard>

          <SectionCard title="خلاصه و معرفی" desc="متنی که در کارت برنامه و ابتدای صفحه جزئیات دیده می‌شود" icon={Mountain}>
            <div className="space-y-3">
              <Field label="خلاصه (یک تا دو جمله)">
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
      return (
        <SectionCard title="مسیر روزشمار" desc="برنامه روزبه‌روز صعود — ترتیب روزها با فلش‌ها قابل جابه‌جایی است" icon={Route}>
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
      return (
        <div className="space-y-4">
          {/* Meals editor — full-width rows with stay + switches */}
          <SectionCard title="اقامت و وعده‌ها" desc="اقامتگاه و وعده‌های غذایی هر روز" icon={UtensilsCrossed}>
            <div className="space-y-2.5">
              {f.meals.map((row, i) => (
                <RowShell key={i}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-forest text-xs font-extrabold text-white">
                      {toFa(i + 1)}
                    </span>
                    <Input
                      value={row.stay}
                      placeholder="اقامتگاه — مثلاً پناهگاه بارگاه سوم"
                      aria-label={`اقامت روز ${toFa(i + 1)}`}
                      className="min-w-40 flex-1"
                      onChange={(e) =>
                        set("meals", f.meals.map((r, j) => (j === i ? { ...r, stay: e.target.value } : r)))
                      }
                    />
                    {(
                      [
                        ["breakfast", "صبحانه"],
                        ["lunch", "ناهار"],
                        ["dinner", "شام"],
                      ] as const
                    ).map(([key, label]) => (
                      <label key={key} className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-sand px-2.5 py-1.5">
                        <Switch
                          checked={row[key]}
                          onCheckedChange={(v) =>
                            set("meals", f.meals.map((r, j) => (j === i ? { ...r, [key]: v } : r)))
                          }
                          aria-label={`${label} روز ${toFa(i + 1)}`}
                          className="scale-90"
                        />
                        <span className="text-[11px] font-bold text-forest-ink">{label}</span>
                      </label>
                    ))}
                    <MiniIconBtn icon={X} title="حذف ردیف" tone="danger" onClick={() => set("meals", f.meals.filter((_, j) => j !== i))} />
                  </div>
                </RowShell>
              ))}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() =>
                  set("meals", [...f.meals, { day: f.meals.length + 1, stay: "", breakfast: true, lunch: true, dinner: false }])
                }
              >
                <BedDouble className="size-4" />
                افزودن روز اقامت
              </Button>
            </div>
          </SectionCard>

          {/* تجهیزات */}
          <SectionCard title="تجهیزات" desc="گروه‌بندی فهرست تجهیزات مورد نیاز" icon={Backpack}>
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
          <SectionCard title="قیمت و ارتفاع" desc="هزینه اعضا و مهمان‌ها، نقطه اوج و امتیاز" icon={Coins}>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <NumField label="هزینه عضو (تومان)" value={f.priceMember} onChange={(v) => set("priceMember", v)} hint={f.priceMember > 0 ? faPrice(f.priceMember) : undefined} />
              <NumField label="هزینه مهمان (تومان)" value={f.priceGuest} onChange={(v) => set("priceGuest", v)} />
              <NumField label="بالاترین ارتفاع (متر)" value={f.maxAlt} onChange={(v) => set("maxAlt", v)} />
              <NumField label="امتیاز (۰ تا ۵)" value={f.rating} onChange={(v) => set("rating", v)} />
              <NumField label="تعداد دیدگاه‌ها" value={f.reviewsCount} onChange={(v) => set("reviewsCount", v)} />
            </div>
          </SectionCard>

          <div className="grid gap-4 lg:grid-cols-2">
            <StringListEditor
              title="شامل هزینه"
              icon={Coins}
              items={f.includes}
              onChange={(v) => set("includes", v)}
              placeholder="مثلاً وسیله نقلیه رفت و برگشت"
              addLabel="افزودن ردیف"
            />
            <StringListEditor
              title="هزینه‌ها — شامل نمی‌شود"
              icon={X}
              items={f.excludes}
              onChange={(v) => set("excludes", v)}
              placeholder="مثلاً اجاره کوله و باتوم"
              addLabel="افزودن ردیف"
            />
          </div>

          <SectionCard title="سوالات متداول" desc="پرسش و پاسخ‌های پرتکرار این برنامه" icon={CircleHelp}>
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

          <SectionCard title="سرپرست برنامه" desc="نام و نقش سرپرست — از حساب کاربر واردشده قفل می‌شود" icon={UserRound}>
            <div className="grid gap-3 sm:grid-cols-2">
              <LockedAuthorFields
                author={authorLock.name}
                authorRole={authorLock.role}
                nameLabel="نام سرپرست (از حساب کاربری شما)"
                roleLabel="نقش سرپرست (خودکار)"
              />
            </div>
            {authorLock.name.trim() ? (
              <p className="mt-2 text-[11px] text-smoke">حروف اول نمایشی: «{initialsFrom(authorLock.name)}»</p>
            ) : null}
          </SectionCard>
        </div>
      );
    }

    /* ── تب ۱: اطلاعات پایه (پیش‌فرض) ── */
    return (
      <SectionCard title="اطلاعات پایه" desc="نام، مقصد و دسته‌بندی برنامه" icon={Info}>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="عنوان برنامه" value={f.title} onChange={(v) => set("title", v)} placeholder="صعود قله دماوند — جنوبی" className="sm:col-span-2" />
          <TextField label="اسلاگ (نشانی)" value={f.slug} onChange={(v) => set("slug", v)} placeholder="damavand-south" hint="لاتین و بدون فاصله — یکتا" />
          <SelectField label="استان" value={f.province} onChange={(v) => set("province", v)} options={provinceOptions} />
          <TextField label="شهر / منطقه" value={f.cityRegion} onChange={(v) => set("cityRegion", v)} placeholder="مثلاً کلاردشت" />
          <div className="flex items-start gap-2">
            <SelectField label="دسته‌بندی" value={f.category} onChange={(v) => set("category", v)} options={catOptions} className="flex-1" />
            <div className="pt-[26px]">
              <CategoryManagerButton kind="programs" label="دسته‌بندی" />
            </div>
          </div>
          <SelectField label="سطح دشواری" value={f.difficulty} onChange={(v) => set("difficulty", v)} options={DIFFICULTIES} />
          <SelectField label="وضعیت" value={f.status} onChange={(v) => set("status", v)} options={STATUSES} />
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
    </>
  );
}

/* ── List section ── */

export function ProgramsSection() {
  const [editorOpen, setEditorOpen] = useState(false);
  const [form, setForm] = useState<ProgramForm>(emptyForm);

  const { data: items, isPending, refetch } = useQuery({
    queryKey: ["admin-programs"],
    queryFn: () => adminApi<{ items: ProgramRow[] }>("/api/admin/programs").then((d) => d?.items ?? []),
  });

  const openNew = () => {
    setForm(emptyForm());
    setEditorOpen(true);
  };
  const openEdit = (p: ProgramRow) => {
    setForm(toForm(p));
    setEditorOpen(true);
  };

  const remove = async (p: ProgramRow) => {
    const res = await adminApi(`/api/admin/programs?id=${encodeURIComponent(p.id)}`, { method: "DELETE" });
    if (!res) return;
    toast.success(`برنامه «${p.title}» حذف شد.`);
    void refetch();
  };

  if (isPending || !items) return <AdminLoading />;

  return (
    <div className="rounded-2xl border border-line bg-card shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5">
        <p className="text-sm font-extrabold text-forest-ink">
          {toFa(items.length)} برنامه ثبت شده
        </p>
        <div className="flex items-center gap-2">
          <CategoryManagerButton kind="programs" label="دسته‌بندی" />
          <Button size="sm" className="gap-1.5" onClick={openNew}>
            <Plus className="size-4" />
            برنامه جدید
          </Button>
        </div>
      </div>

      {items.length === 0 ? (
        <EmptyHint icon={Mountain} title="هنوز برنامه‌ای ثبت نشده است." desc="با دکمه «برنامه جدید» اولین برنامه صعود را بسازید." />
      ) : (
        <div className="scrollbar-slim overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="border-line bg-sand/50 hover:bg-transparent">
                <TableHead className="text-right">عنوان</TableHead>
                <TableHead className="text-right">دسته‌بندی</TableHead>
                <TableHead className="text-right">شروع</TableHead>
                <TableHead className="text-right">وضعیت</TableHead>
                <TableHead className="text-right">ظرفیت</TableHead>
                <TableHead className="text-right">عملیات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((p) => (
                <TableRow key={p.id} className="border-line">
                  <TableCell>
                    <p className="font-bold text-forest-ink">{p.title}</p>
                    <p className="text-[11px] text-smoke">
                      {p.peakName}
                    </p>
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
                  <TableCell className="whitespace-nowrap text-xs">
                    {faDateParts(p.startISO)?.yearLabel ?? toFa(p.startISO)}
                  </TableCell>
                  <TableCell>
                    <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold ${statusColor(p.status)}`}>
                      {p.status}
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs">
                    <span className="tabular-fa font-bold">{toFa(p.booked)}</span>
                    <span className="text-smoke"> / {toFa(p.capacity)}</span>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1">
                      <Button variant="outline" size="sm" className="gap-1.5" onClick={() => openEdit(p)}>
                        <Pencil className="size-3.5" />
                        ویرایش
                      </Button>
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
