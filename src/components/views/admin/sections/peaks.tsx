"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  CalendarClock,
  CircleCheck,
  CloudSun,
  Image as ImageIcon,
  ImagePlus,
  Info,
  Loader2,
  MapPin,
  MountainSnow,
  Pencil,
  Plus,
  Route,
  Search,
  Star,
  X,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
  SectionCard,
  SelectField,
  TextField,
} from "@/components/admin/admin-ui";
import { TabbedEditorDialog, type EditorTabDef } from "@/components/admin/tabbed-editor";
import { MediaPicker } from "@/components/admin/media-picker";
import { adminApi } from "@/components/admin/api";
import { isValidMountainForecastUrl } from "@/lib/mountain-forecast-shared";
import { toFa } from "@/lib/fa";
import {
  PEAK_SORT_OPTIONS,
  filterAndSortPeaks,
  isPeakDraft,
  peakProvinces,
  peakStats,
  peakStatusLabel,
  type PeakSortKey,
} from "@/lib/peaks-list";
import { cn } from "@/lib/utils";
import { thumbSrc } from "@/lib/media-preview";
import { HeroFocusPicker } from "@/components/admin/hero-focus-picker";
import { PAGE_HERO_FOCUS_DEFAULT, PAGE_HERO_FRAME } from "@/lib/hero-crop";

interface PeakRow {
  id: string;
  name: string;
  height: number;
  province: string;
  range: string;
  status: string;
  bestSeason: string;
  image: string;
  imageFocus?: string;
  description: string;
  mapX: number;
  mapY: number;
  lat: number;
  lng: number;
  programsCount: number;
  trackSlug: string;
  forecastUrl: string;
  forecastCacheHours: number;
  simorgh: boolean;
}

interface PeakForm {
  id: string | null;
  name: string;
  height: number;
  province: string;
  range: string;
  status: string;
  bestSeason: string;
  image: string;
  imageFocus: string;
  description: string;
  mapX: number;
  mapY: number;
  lat: number;
  lng: number;
  trackSlug: string;
  forecastUrl: string;
  /** بازهٔ کش پیش‌بینی دقیق به ساعت — آپشن زیر لینک؛ پیش‌فرض ۶ */
  forecastCacheHours: number;
  simorgh: boolean;
  programsCount: number;
}

const STATUS_OPTIONS = ["منتشرشده", "پیش‌نویس"] as const;

/** تب‌های ادیتور قله — هم‌الگو با ادیتور برنامه‌ها/گزارش‌ها/مقالات (B9) */
const PEAK_TABS: EditorTabDef[] = [
  { key: "basic", label: "اطلاعات پایه", icon: Info },
  { key: "media", label: "توضیحات و تصویر", icon: ImageIcon },
  { key: "weather", label: "اطلاعات آب و هوا", icon: CloudSun },
  { key: "map", label: "موقعیت روی نقشه", icon: MapPin },
  { key: "tracks", label: "مسیرهای GPS", icon: Route },
];

/** «۴٫۶» — ارقام فارسی با ممیز فارسی (همسان با faDecimal داخل peak-detail) */
function faDecimal(n: number): string {
  return toFa(n.toFixed(1).replace(/\.0$/, "").replace(".", "٫"));
}

/** ردیف سبک مسیر GPS از GET /api/admin/tracks (بدون points/waypoints سنگین). */
interface AdminTrackRow {
  id: string;
  name: string;
  peakName: string;
  distanceKm: number;
  maxElevation: number;
  published: boolean;
}

const emptyForm = (): PeakForm => ({
  id: null,
  name: "",
  height: 0,
  province: "",
  range: "",
  status: "منتشرشده",
  bestSeason: "",
  image: "",
  imageFocus: "",
  description: "",
  mapX: 50,
  mapY: 32,
  lat: 0,
  lng: 0,
  trackSlug: "",
  forecastUrl: "",
  forecastCacheHours: 6,
  simorgh: false,
  programsCount: 0,
});

const formOf = (p: PeakRow): PeakForm => ({
  id: p.id,
  name: p.name,
  height: p.height,
  province: p.province,
  range: p.range,
  // وضعیتِ قدیمیِ دیتابیس (مثل «برنامه فعال دارد») هنگام ویرایش به «منتشرشده»
  // نگاشت می‌شود؛ پیش‌نویس (با یا بدون نیم‌فاصله) دست‌نخورده می‌ماند.
  status: isPeakDraft(p.status) ? STATUS_OPTIONS[1] : STATUS_OPTIONS[0],
  bestSeason: p.bestSeason,
  image: p.image,
  imageFocus: p.imageFocus ?? "",
  description: p.description,
  mapX: p.mapX,
  mapY: p.mapY,
  lat: p.lat ?? 0,
  lng: p.lng ?? 0,
  trackSlug: p.trackSlug,
  forecastUrl: p.forecastUrl ?? "",
  forecastCacheHours: p.forecastCacheHours ?? 6,
  simorgh: p.simorgh ?? false,
  programsCount: p.programsCount,
});

function statusTone(status: string): string {
  // «منتشرشده» یعنی پیش‌نویس نبوده — شمارِ «برنامه فعال» جداست
  if (isPeakDraft(status)) return "bg-sand text-smoke border-line";
  return "bg-ok-tint text-ok border-ok/20";
}

/**
 * پس از ذخیرهٔ قله، پوشهٔ رسانهٔ اختصاصی «قله‌ها/<نام قله» تضمین می‌شود (6-b) —
 * با کوکی نشست و بدون toast؛ خطاها/تکراری‌بودن (4xx) بی‌صدا نادیده گرفته
 * می‌شود چون وجود پوشه مانع ذخیرهٔ قله نیست.
 */
async function ensurePeakFolder(name: string): Promise<void> {
  try {
    await fetch("/api/admin/media/folders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: `قله‌ها/${name}` }),
    });
  } catch {
    /* سکوت — شبکه/۴xx مهم نیست */
  }
}

/* ── تب ۴: مسیرهای GPS — اتصال چندمسیره (8-b) ── */

/**
 * فهرست و اتصال فوری مسیرهای GPS به قله. نام‌ها از رکورد خود مسیر می‌آید
 * (بخش «مسیرها و Trackها») و اینجا هیچ نام‌گذاری مجددی انجام نمی‌شود.
 * اتصال/جدا کردن = به‌روزرسانی فوری Track.peakName با PUT نیمه‌دستی
 * /api/admin/tracks?id= — مستقل از ذخیرهٔ خود قله؛ با UI خوش‌بینانه.
 */
function PeakTracksTab({ peakName, peakId }: { peakName: string; peakId: string | null }) {
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [picked, setPicked] = useState("");

  const { data: tracks, isPending } = useQuery({
    queryKey: ["admin-tracks-for-peak"],
    queryFn: () => adminApi<{ items: AdminTrackRow[] }>("/api/admin/tracks").then((d) => d?.items ?? []),
  });

  const all = tracks ?? [];
  const effectivePeak = (t: AdminTrackRow) => (t.id in overrides ? overrides[t.id] : t.peakName);
  const attached = all.filter((t) => effectivePeak(t) === peakName);
  const available = all.filter((t) => effectivePeak(t) !== peakName);
  const canAttach = Boolean(peakId && peakName.trim());

  const reattach = async (t: AdminTrackRow, nextPeak: string) => {
    if (busyId || !peakId) return;
    setBusyId(t.id);
    setOverrides((prev) => ({ ...prev, [t.id]: nextPeak })); // خوش‌بینانه
    const res = await adminApi(`/api/admin/tracks?id=${encodeURIComponent(t.id)}`, {
      method: "PUT",
      body: { peakName: nextPeak },
    });
    setBusyId(null);
    if (!res) {
      // rollback — adminApi خودش خطای فارسی را toast کرده است
      setOverrides((prev) => {
        const next = { ...prev };
        delete next[t.id];
        return next;
      });
      return;
    }
    toast.success(nextPeak ? `مسیر «${t.name}» به این قله متصل شد.` : `مسیر «${t.name}» از این قله جدا شد.`);
  };

  if (!canAttach) {
    return (
      <SectionCard title="مسیرهای GPS" desc="اتصال چندمسیرهٔ GPS به قله" icon={Route}>
        <p className="rounded-xl bg-sand px-3 py-2.5 text-xs leading-6 text-smoke">
          برای اتصال مسیر GPS، ابتدا قله را با «ذخیره» ثبت کنید تا در بانک قله‌ها ساخته شود؛ سپس دوباره ادیتور را باز کنید.
        </p>
      </SectionCard>
    );
  }

  return (
    <div className="space-y-4">
      <SectionCard
        title="مسیرهای GPS متصل به این قله"
        desc="نام مسیرها از بخش «مسیرها و Trackها» می‌آید — برای تغییر نام، همان بخش را ویرایش کنید."
        icon={Route}
      >
        <Field
          label="افزودن ترک مسیر…"
          hint="انتخاب هر مسیر، همان لحظه آن را به این قله متصل می‌کند — نیازی به ذخیرهٔ فرم نیست."
        >
          <Select
            value={picked}
            onValueChange={(id) => {
              setPicked("");
              const t = available.find((x) => x.id === id);
              if (t) void reattach(t, peakName);
            }}
            disabled={isPending || busyId !== null || available.length === 0}
          >
            <SelectTrigger className="w-full bg-card">
              <SelectValue
                placeholder={
                  available.length === 0 ? "همهٔ مسیرها به این قله متصل‌اند" : "افزودن ترک مسیر…"
                }
              />
            </SelectTrigger>
            <SelectContent>
              {available.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.name}
                  {" — "}≈ {faDecimal(t.distanceKm)} کیلومتر
                  {effectivePeak(t) ? ` · متصل به قله ${effectivePeak(t)}` : " · بدون قله"}
                  {!t.published ? " · پیش‌نویس" : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <div className="mt-3 space-y-2">
          {isPending ? (
            <div className="flex items-center gap-2 py-4 text-sm text-smoke" role="status">
              <Loader2 className="size-4 animate-spin" />
              در حال بارگذاری مسیرها…
            </div>
          ) : attached.length === 0 ? (
            <p className="rounded-xl bg-sand px-3 py-2.5 text-xs leading-6 text-smoke">
              هنوز مسیری به این قله متصل نشده است — از فهرست بالا یکی را انتخاب کنید.
            </p>
          ) : (
            attached.map((t) => (
              <div
                key={t.id}
                className="flex flex-wrap items-center gap-2.5 rounded-xl border border-line bg-card px-3 py-2.5"
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-forest-tint text-forest-ink">
                  <Route className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-forest-ink">{t.name}</p>
                  <p className="text-[11px] text-smoke tabular-fa">
                    ≈ {faDecimal(t.distanceKm)} کیلومتر · بیشینه {toFa(t.maxElevation)} متر
                    {!t.published ? " · پیش‌نویس" : ""}
                  </p>
                </div>
                {busyId === t.id ? (
                  <Loader2 className="size-4 shrink-0 animate-spin text-smoke" aria-label="در حال ثبت" />
                ) : (
                  <DeleteButton
                    title="جدا کردن"
                    onConfirm={() => void reattach(t, "")}
                    message={`مسیر «${t.name}» از این قله جدا می‌شود (خود مسیر حذف نمی‌شود). مطمئنید؟`}
                  />
                )}
              </div>
            ))
          )}
        </div>
      </SectionCard>
    </div>
  );
}

/* ── Editor dialog ── */

function PeakEditor({
  form,
  onClose,
  onSaved,
}: {
  form: PeakForm;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [f, setF] = useState<PeakForm>(form);
  const [busy, setBusy] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  const set = <K extends keyof PeakForm>(key: K, value: PeakForm[K]) =>
    setF((prev) => ({ ...prev, [key]: value }));

  const save = async () => {
    if (!f.name.trim() || !(f.height > 0)) {
      toast.error("نام و ارتفاع قله الزامی است.");
      return;
    }
    if (f.forecastUrl.trim() && !isValidMountainForecastUrl(f.forecastUrl)) {
      toast.error("لینک هواشناسی دقیق باید یک نشانی معتبر mountain-forecast.com/peaks/… باشد.");
      return;
    }
    setBusy(true);
    const payload = {
      id: f.id,
      name: f.name.trim(),
      height: f.height,
      province: f.province.trim(),
      range: f.range.trim(),
      status: f.status,
      bestSeason: f.bestSeason.trim(),
      image: f.image,
      imageFocus: f.imageFocus,
      description: f.description,
      mapX: f.mapX,
      mapY: f.mapY,
      lat: Number(f.lat) || 0,
      lng: Number(f.lng) || 0,
      trackSlug: f.trackSlug.trim(),
      forecastUrl: f.forecastUrl.trim(),
      forecastCacheHours: Math.min(168, Math.max(1, Math.round(f.forecastCacheHours || 6))),
      simorgh: f.simorgh,
      programsCount: f.programsCount,
    };
    const res = await adminApi("/api/admin/peaks", { method: f.id ? "PUT" : "POST", body: payload });
    setBusy(false);
    if (!res) return;
    toast.success(f.id ? "اطلاعات قله به‌روزرسانی شد." : "قله جدید ثبت شد.");
    void ensurePeakFolder(f.name.trim());
    onSaved();
  };

  const renderTab = (activeKey: string) => {
    if (activeKey === "media") {
      /* ── تب ۲: توضیحات و تصویر ── */
      return (
        <div className="space-y-4">
          <SectionCard title="تصویر قله" desc="کاور قله در کارت‌ها، نقشه و صفحه جزئیات" icon={ImageIcon}>
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                {f.image ? (
                  <div className="relative">
                    <img src={thumbSrc(f.image)} alt={`تصویر ${f.name || "قله"}`} className="h-24 w-36 rounded-xl border border-line object-cover" />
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
                  <span className="grid h-24 w-36 place-items-center rounded-xl border border-dashed border-line bg-sand text-xs text-smoke">
                    بدون تصویر
                  </span>
                )}
                <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setPickerOpen(true)}>
                  <ImagePlus className="size-4" />
                  انتخاب از کتابخانه رسانه
                </Button>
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

          <SectionCard title="معرفی قله" desc="متنی که در صفحهٔ جزئیات قله نمایش داده می‌شود" icon={MountainSnow}>
            <Field label="توضیحات">
              <Textarea
                rows={8}
                value={f.description}
                onChange={(e) => set("description", e.target.value)}
                placeholder="معرفی کوتاه قله، ویژگی‌های مسیر و نکات مهم…"
              />
            </Field>
          </SectionCard>
        </div>
      );
    }

    if (activeKey === "weather") {
      /* ── تب ۳: اطلاعات آب و هوا — لینک هواشناسی دقیق کوهستان ── */
      const url = f.forecastUrl.trim();
      const urlBad = url !== "" && !isValidMountainForecastUrl(url);
      return (
        <SectionCard
          title="هواشناسی دقیق کوهستان"
          desc="لینک پیش‌بینی ۶ روزهٔ mountain-forecast برای این قله"
          icon={CloudSun}
        >
          <Field
            label="لینک صفحهٔ قله در mountain-forecast.com"
            hint="مثال: https://www.mountain-forecast.com/peaks/Alvand/forecasts/latest — جدول ارتفاعِ قله (بالاترین ارتفاع) نمایش داده می‌شود."
          >
            <Input
              value={f.forecastUrl}
              onChange={(e) => set("forecastUrl", e.target.value)}
              placeholder="https://www.mountain-forecast.com/peaks/Alvand/forecasts/latest"
              dir="ltr"
              className="text-left text-[13px]"
              aria-label="لینک mountain-forecast قله"
            />
          </Field>
          <div className="mt-3 max-w-56">
            <NumField
              label="بازهٔ به‌روزرسانی کش (ساعت)"
              value={f.forecastCacheHours || 6}
              onChange={(v) => set("forecastCacheHours", v)}
              hint="جدول دقیق تا این چند ساعت از کش خوانده می‌شود (۱ تا ۱۶۸؛ پیش‌فرض ۶)."
            />
          </div>
          <div className="mt-2 space-y-2">
            {urlBad ? (
              <p className="rounded-xl border border-bad/30 bg-bad/10 px-3 py-2.5 text-xs leading-6 text-bad">
                نشانی واردشده معتبر نیست — لینک باید به شکل mountain-forecast.com/peaks/…/forecasts/… باشد.
              </p>
            ) : null}
            <p className="rounded-xl bg-sand px-3 py-2.5 text-xs leading-6 text-smoke">
              با ثبت لینک، تب «هواشناسی دقیق کوهستان» در صفحهٔ قله فعال می‌شود و فقط اعضای واردشده جدول ۶ روزه
              (وضعیت، باد، بارش و دماها) را می‌بینند؛ میهمان پیام ورود می‌بیند. اگر خالی بماند آن تب اصلاً نمایش داده نمی‌شود.
              داده‌ها فقط با درخواست کاربرِ عضو و پس از انقضای بازهٔ کشِ انتخابی (پیش‌فرض هر ۶ ساعت یک‌بار) از سایت منبع گرفته می‌شود.
            </p>
          </div>
        </SectionCard>
      );
    }

    if (activeKey === "map") {
      /* ── تب ۴: موقعیت روی نقشه ── */
      return (
        <SectionCard title="جای نشان روی نقشه" desc="مختصات قله روی نقشه گوگل و نقشهٔ تعاملی قله‌ها" icon={MapPin}>
          <div className="grid gap-3 sm:grid-cols-2">
            <NumField
              label="عرض جغرافیایی (lat)"
              value={f.lat}
              onChange={(v) => set("lat", v)}
              placeholder="35.955"
              hint="مختصات واقعی برای نقشه گوگل و نقشهٔ قله‌های ایران"
            />
            <NumField
              label="طول جغرافیایی (lng)"
              value={f.lng}
              onChange={(v) => set("lng", v)}
              placeholder="52.1094"
              hint="مختصات واقعی برای نقشه گوگل و نقشهٔ قله‌های ایران"
            />
            <NumField label="مختصات X" value={f.mapX} onChange={(v) => set("mapX", v)} />
            <NumField label="مختصات Y" value={f.mapY} onChange={(v) => set("mapY", v)} />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
            <p className="text-[11px] leading-5 text-smoke">
              X/Y (۰ تا ۱۰۰) فقط جای نشان قدیمی نقشهٔ داخلی است — وقتی lat/lng ثبت شده باشد نادیده گرفته می‌شود.
            </p>
            {Number(f.lat) !== 0 || Number(f.lng) !== 0 ? (
              <a
                href={`https://www.google.com/maps?q=${f.lat},${f.lng}`}
                target="_blank"
                rel="noreferrer"
                className="text-[11px] font-bold text-forest-ink hover:text-forest-ink-strong underline underline-offset-4 transition-colors"
              >
                مشاهده در گوگل‌مپ ↗
              </a>
            ) : null}
          </div>
        </SectionCard>
      );
    }

    if (activeKey === "tracks") {
      /* ── تب ۵: مسیرهای GPS (اتصال چندمسیره) + پیوند legacy ── */
      return (
        <div className="space-y-4">
          <PeakTracksTab peakName={form.name} peakId={form.id} />
          <SectionCard
            title="پیوند قدیمی تک‌مسیره (legacy)"
            desc="اسلاگ مسیر در فیلد trackSlug قله — روش قدیمی؛ ترجیحاً از تب مسیرهای GPS استفاده کنید."
            icon={Route}
          >
            <TextField
              label="مسیر متصل (Track)"
              value={f.trackSlug}
              onChange={(v) => set("trackSlug", v)}
              placeholder="damavand-south-route"
              hint="اسلاگ مسیر ثبت‌شده در بخش «مسیرها و Trackها» — اختیاری."
              className="[&_input]:text-left"
            />
          </SectionCard>
        </div>
      );
    }

    /* ── تب ۱: اطلاعات پایه (پیش‌فرض) ── */
    return (
      <SectionCard title="اطلاعات پایه" desc="مشخصات اصلی قله و نشان سیمرغی" icon={Info}>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="نام قله" value={f.name} onChange={(v) => set("name", v)} placeholder="مثلاً دماوند" />
          <NumField label="ارتفاع (متر)" value={f.height} onChange={(v) => set("height", v)} hint="مثلاً ۵۶۱۰ — عدد مثبت الزامی است." />
          <TextField label="استان" value={f.province} onChange={(v) => set("province", v)} placeholder="مثلاً مازندران" />
          <TextField label="رشته‌کوه" value={f.range} onChange={(v) => set("range", v)} placeholder="مثلاً البرز مرکزی" />
          <TextField label="بهترین فصل صعود" value={f.bestSeason} onChange={(v) => set("bestSeason", v)} placeholder="مثلاً تیر تا شهریور" />
          <SelectField
            label="وضعیت"
            value={f.status}
            onChange={(v) => set("status", v)}
            options={STATUS_OPTIONS}
            hint="«پیش‌نویس» در سایت عمومی نمایش داده نمی‌شود."
          />
          <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-card px-3.5 py-2.5 sm:col-span-2">
            <div>
              <p className="text-xs font-bold text-forest-ink">قله سیمرغی</p>
              <p className="text-[11px] text-smoke">این قله در برنامهٔ سیمرغ گروه قرار دارد.</p>
            </div>
            <Switch checked={f.simorgh} onCheckedChange={(v) => set("simorgh", v)} aria-label="قله سیمرغی" />
          </div>
          <p className="rounded-xl bg-sand px-3 py-2 text-[11px] leading-5 text-smoke sm:col-span-2">
            تعداد برنامه‌های متصل به این قله: <b className="text-forest-ink">{toFa(f.programsCount)}</b>
            <span className="ms-1">— این مقدار به‌صورت خودکار از برنامه‌های سایت محاسبه می‌شود و فقط نمایشی است.</span>
          </p>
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
        title={form.id ? `ویرایش قله: ${form.name}` : "ثبت قله جدید"}
        description="اطلاعات قله را در تب‌های زیر تکمیل کنید — همهٔ تغییرها با «ذخیره» ثبت می‌شوند."
        tabs={PEAK_TABS}
        footer={
          <>
            <Button type="button" onClick={save} disabled={busy} className="min-w-32 gap-2">
              {busy ? <Loader2 className="size-4 animate-spin" /> : null}
              ذخیره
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
        title="انتخاب تصویر قله"
      />
    </>
  );
}

/* ── Section ── */

/** کارتِ آماریِ بالای لیست — مثل مرجع: آیکن + عددِ درشت + برچسب. */
function PeakStatCard({
  icon: Icon,
  label,
  value,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-forest-tint p-4">
      <Icon className="size-5 shrink-0 text-forest" aria-hidden />
      <div className="min-w-0">
        <div className="text-xl font-extrabold text-foreground">{value}</div>
        <div className="text-xs text-muted-foreground">{label}</div>
      </div>
    </div>
  );
}

export function PeaksSection() {
  const [q, setQ] = useState("");
  const [province, setProvince] = useState("all");
  const [sort, setSort] = useState<PeakSortKey>("suggested");
  const [page, setPage] = useState(0);
  const [editorOpen, setEditorOpen] = useState(false);
  const [form, setForm] = useState<PeakForm>(emptyForm);
  const [deleting, setDeleting] = useState<string | null>(null);

  const { data: items, isPending, refetch } = useQuery({
    queryKey: ["admin-peaks"],
    queryFn: () => adminApi<{ items: PeakRow[] }>("/api/admin/peaks").then((d) => d?.items ?? []),
  });

  const peaks = items ?? [];
  const needle = q.trim();

  /** فهرستِ استان‌ها — از همهٔ قله‌ها (بدون فیلتر) تا گزینه‌ها کم نشوند. */
  const provinces = useMemo(() => peakProvinces(peaks), [peaks]);

  /** جستجو (نام قله) + فیلترِ استان + مرتب‌سازی — همه روی دادهٔ واقعی. */
  const filtered = useMemo(
    () => filterAndSortPeaks(peaks, needle, province, sort),
    [peaks, needle, province, sort]
  );

  /** آمارِ بالای لیست — از همین دادهٔ واقعی محاسبه می‌شود. */
  const stats = useMemo(() => peakStats(peaks, provinces.length), [peaks, provinces.length]);

  const PAGE_SIZE = 15;
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageRows = filtered.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  const remove = async (p: PeakRow) => {
    setDeleting(p.id);
    const res = await adminApi(`/api/admin/peaks?id=${encodeURIComponent(p.id)}`, { method: "DELETE" });
    setDeleting(null);
    if (!res) return;
    toast.success(`قله «${p.name}» حذف شد.`);
    void refetch();
  };

  if (isPending) return <AdminLoading />;

  return (
    <div className="space-y-4">
      {/* سربرگ و آمار — داخل یک کارتِ سفیدِ واحد (مثل مرجع) */}
      <section className="rounded-3xl border border-line bg-card p-5 shadow-card sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-semibold text-foreground">
            {toFa(stats.total)} قله ثبت شده
            {filtered.length !== stats.total ? ` — ${toFa(filtered.length)} نتیجه` : ""}
          </p>
          <Button
            size="sm"
            className="gap-1.5"
            onClick={() => {
              setForm(emptyForm());
              setEditorOpen(true);
            }}
          >
            <Plus className="size-4" />
            قله جدید
          </Button>
        </div>

        {/* کارت‌های آماری — از همین دادهٔ واقعی */}
        <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
          <PeakStatCard icon={MountainSnow} label="قله ثبت‌شده" value={toFa(stats.total)} />
          <PeakStatCard icon={MapPin} label="استان" value={toFa(stats.provinces)} />
          <PeakStatCard icon={CircleCheck} label="منتشرشده" value={toFa(stats.published)} />
          <PeakStatCard icon={CalendarClock} label="برنامه فعال" value={toFa(stats.withProgram)} />
        </div>
      </section>

      {/* فیلترها: جستجو + استان + مرتب‌سازی */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-card p-3 shadow-card">
        <div className="relative min-w-[220px] flex-1 md:max-w-sm">
          <Search
            className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={q}
            onChange={(e) => { setQ(e.target.value); setPage(0); }}
            placeholder="جستجوی نام قله…"
            className="h-10 w-full rounded-xl border-line bg-card pr-10 pl-3 text-sm"
            aria-label="جستجوی قله"
          />
        </div>
        <div className="ms-auto flex gap-2">
          <Select
            dir="rtl"
            value={province}
            onValueChange={(v) => {
              setProvince(v);
              setPage(0);
            }}
          >
            <SelectTrigger className="h-10 rounded-xl border-line bg-card px-3 text-sm" aria-label="فیلتر استان">
              <SelectValue placeholder="همهٔ استان‌ها" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">همهٔ استان‌ها</SelectItem>
              {provinces.map((p) => (
                <SelectItem key={p} value={p}>
                  {p}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            dir="rtl"
            value={sort}
            onValueChange={(v) => {
              setSort(v as PeakSortKey);
              setPage(0);
            }}
          >
            <SelectTrigger className="h-10 rounded-xl border-line bg-card px-3 text-sm" aria-label="مرتب‌سازی">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PEAK_SORT_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* List */}
      {peaks.length === 0 ? (
        <div className="rounded-2xl border border-line bg-card shadow-card">
          <EmptyHint
            icon={MountainSnow}
            title="هنوز قله‌ای ثبت نشده است."
            desc="اولین قله را با دکمهٔ «قله جدید» بیفزایید تا در نقشه و فهرست قله‌های سایت نمایش داده شود."
          />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-line bg-card shadow-card">
          <EmptyHint icon={MountainSnow} title="قله‌ای با این نام پیدا نشد." desc="عبارت جستجو را تغییر دهید." />
        </div>
      ) : (
        /* جدول قله‌ها — هدر و صفحه‌بندی چسبیده زیر جدول، عین جدول گزارش سفر (خواستهٔ کاربر) */
        <div className="rounded-2xl border border-line bg-card shadow-card">
          <div className="scrollbar-slim overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-line bg-sand/50 hover:bg-transparent">
                  <TableHead className="text-right">نام قله</TableHead>
                  <TableHead className="text-center">وضعیت</TableHead>
                  <TableHead className="text-center">عملیات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pageRows.map((p) => (
                  <TableRow key={p.id} className="border-line">
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        {p.image ? (
                          <img
                            src={thumbSrc(p.image)}
                            alt={`تصویر ${p.name}`}
                            loading="lazy"
                            className="size-10 shrink-0 rounded-lg border border-line object-cover"
                          />
                        ) : (
                          <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-line bg-forest-tint text-forest">
                            <MountainSnow className="size-4" />
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="flex flex-wrap items-center gap-2 text-[13px] font-semibold leading-6 text-forest-ink">
                            {p.name}
                            <span
                              className="shrink-0 rounded-md bg-forest-tint px-1.5 py-0.5 text-[10px] font-bold text-forest"
                              title="ارتفاع"
                            >
                              {faDecimal(p.height)} متر
                            </span>
                            {p.simorgh ? (
                              <span
                                className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-sun px-1.5 py-0.5 text-[10px] font-bold text-ink-on-sun"
                                title="قله سیمرغی"
                              >
                                <Star className="size-3" />
                                سیمرغی
                              </span>
                            ) : null}
                          </p>
                          <p className="flex items-center gap-1 truncate text-[11px] text-smoke">
                            <MapPin className="size-3 shrink-0" aria-hidden />
                            {p.range ? `${p.range} · ` : ""}استان {p.province || "—"}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center justify-center gap-1">
                        {p.programsCount > 0 ? (
                          <span
                            className="rounded-full bg-warn-tint px-2.5 py-1 text-[11px] font-bold text-warn"
                            title={`${toFa(p.programsCount)} برنامهٔ متصل به این قله`}
                          >
                            برنامه فعال دارد
                          </span>
                        ) : null}
                        <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold", statusTone(p.status))}>
                          {peakStatusLabel(p.status)}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-center gap-0.5">
                        <MiniIconBtn
                          icon={Pencil}
                          title="ویرایش"
                          onClick={() => {
                            setForm(formOf(p));
                            setEditorOpen(true);
                          }}
                        />
                        {deleting === p.id ? (
                          <Loader2 className="size-4 animate-spin text-bad" aria-label="در حال حذف" />
                        ) : (
                          <DeleteButton
                            onConfirm={() => void remove(p)}
                            message={`قله «${p.name}» برای همیشه از بانک قله‌ها حذف می‌شود و در سایت نمایش داده نخواهد شد. این عمل قابل بازگشت نیست. مطمئنید؟`}
                          />
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {/* شمارهٔ صفحه — چسبیده زیر جدول، دقیقا مثل گزارش سفر (خواستهٔ کاربر) */}
          <AdminPager page={safePage} pageCount={pageCount} total={filtered.length} unit="قله" onPage={setPage} />
        </div>
      )}

      {editorOpen ? (
        <PeakEditor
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
