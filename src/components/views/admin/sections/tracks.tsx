"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpDown,
  Check,
  ChevronsUpDown,
  Download,
  FileText,
  FileWarning,
  Flag,
  Loader2,
  MapPin,
  MapPinned,
  Mountain,
  Pencil,
  Play,
  Plus,
  Route as RouteIcon,
  Scissors,
  Search,
  Tag,
  TrendingUp,
  UploadCloud,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { finglishFileBase } from "@/lib/finglish";
import {
  AdminLoading,
  AdminPager,
  DeleteButton,
  EmptyHint,
  Field,
  MiniIconBtn,
  NumField,
  TextField,
} from "@/components/admin/admin-ui";
import { TabbedEditorDialog, type EditorTabDef } from "@/components/admin/tabbed-editor";
import { adminApi } from "@/components/admin/api";
import { useAuth } from "@/lib/admin-auth-client";
import { useUi } from "@/lib/store";
import { TrackMapView, cumulativeKm, haversineM, type TrackMapClickInfo } from "@/components/site/track-map";
import { buildGpx } from "@/lib/gpx";
import { faNumber, toEnDigits, toFa } from "@/lib/fa";
import type { ParkingLocation } from "@/lib/types";

/* ── Vocabulary & palette ── */

/** Persian waypoint-type vocabulary (admin + public tooltips). */
export const WAYPOINT_TYPES = ["شروع", "توقف", "کمپ", "آب", "پناهگاه", "قله", "خطر", "نقطه مهم", "پایان"] as const;

const TRACK_COLORS = [
  { label: "قرمز", value: "#d9364c" },
  { label: "آبی", value: "#2563eb" },
  { label: "سبز", value: "#16a34a" },
  { label: "نارنجی", value: "#ea580c" },
  { label: "بنفش", value: "#7c3aed" },
] as const;

interface TrackWaypoint {
  lat: number;
  lng: number;
  name: string;
  type?: string;
  ele?: number;
  /** متن دلخواه بالای نشانگر روی نقشه */
  label?: string;
}

interface TrackRow {
  id: string;
  name: string;
  description: string;
  color: string;
  width: number;
  opacity: number;
  distanceKm: number;
  minElevation: number;
  maxElevation: number;
  elevationGain: number;
  elevationLoss: number;
  distanceToSummitKm: number;
  returnDistanceKm: number;
  summitElevation: number;
  elevationFromStart: number;
  pointsCount: number;
  /** پروفایلِ ارتفاعِ نمونه‌شده (متر) — از سرور برای نمودارِ کارت می‌آید */
  profile?: number[];
  originalName: string;
  fileType: string;
  fileUrl: string;
  /** آیا فایل اصلی روی دیسک هست؟ (undefined = قدیمی/نامشخص) */
  fileExists?: boolean;
  peakName: string;
  programSlug: string;
  reportSlug: string;
  published: boolean;
  featured: boolean;
  /** آیا مختصات محل پارک خودرو ثبت شده است */
  hasParkingLocation?: boolean;
}

interface TrackRowFull extends TrackRow {
  points: { lat: number; lng: number; ele?: number }[];
  waypoints: TrackWaypoint[];
  parkingLocation: ParkingLocation | null;
}

interface SummitStats {
  distanceToSummitKm: number;
  returnDistanceKm: number;
  summitElevation: number;
  elevationFromStart: number;
}

interface MetaForm extends SummitStats {
  name: string;
  description: string;
  peakName: string;
  color: string;
  width: number;
  opacity: number;
}

/** آمار اوج را از نقاط مسیر (نقشه) می‌خواند — مبنای مقداردهی خودکار فیلدها. */
function statsFromPoints(points: { lat: number; lng: number; ele?: number }[]): SummitStats {
  const finite = points.filter((p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lng));
  const cum = cumulativeKm(finite);
  const totalKm = cum[cum.length - 1] ?? 0;
  let summitIdx = -1;
  for (let i = 0; i < finite.length; i++) {
    const e = finite[i].ele;
    if (typeof e === "number" && (summitIdx < 0 || e > (finite[summitIdx].ele as number))) summitIdx = i;
  }
  const toSummitKm = summitIdx >= 0 ? (cum[summitIdx] ?? 0) : 0;
  const summitEle = summitIdx >= 0 ? Math.round(finite[summitIdx].ele as number) : 0;
  const startEle = typeof finite[0]?.ele === "number" ? Math.round(finite[0].ele as number) : 0;
  return {
    distanceToSummitKm: Math.round(toSummitKm * 100) / 100,
    returnDistanceKm: Math.round((totalKm - toSummitKm) * 100) / 100,
    summitElevation: summitEle,
    elevationFromStart: Math.max(0, summitEle - startEle),
  };
}

/** مقدار ذخیره‌شده یا (اگر صفر است) مقدار خودکار از نقشه. */
const storedOrAuto = (stored: number, auto: number) => (stored ? stored : auto);

/* ── Shared metadata fields (upload step 2 + edit dialog) ── */

function MetaFields({ f, set }: { f: MetaForm; set: <K extends keyof MetaForm>(k: K, v: MetaForm[K]) => void }) {
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label="نام مسیر" value={f.name} onChange={(v) => set("name", v)} placeholder="مسیر جنوبی دماوند" className="sm:col-span-2" />
        <TextField label="قله مرتبط" value={f.peakName} onChange={(v) => set("peakName", v)} placeholder="دماوند" />
        <Field label="رنگ مسیر">
          <div className="flex h-10 items-center gap-2">
            {TRACK_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                aria-label={`رنگ ${c.label}`}
                title={c.label}
                onClick={() => set("color", c.value)}
                className={`size-7 rounded-full border-2 transition-transform ${
                  f.color === c.value ? "scale-110 border-forest-ink" : "border-transparent hover:scale-105"
                }`}
                style={{ backgroundColor: c.value }}
              />
            ))}
            <span className="mr-1 text-[11px] text-smoke" dir="ltr">{f.color}</span>
          </div>
        </Field>
        <NumField label="ضخامت خط (۲ تا ۸)" value={f.width} onChange={(v) => set("width", Math.min(8, Math.max(2, Math.round(v))))} />
        <Field label="شفافیت" hint={`${toFa(Math.round(f.opacity * 100))}٪`}>
          <input
            type="range"
            min="0.3"
            max="1"
            step="0.05"
            value={f.opacity}
            onChange={(e) => set("opacity", Number(e.target.value))}
            className="mt-2 h-2 w-full accent-[var(--forest,#2f6f4f)]"
            aria-label="شفافیت خط مسیر"
          />
        </Field>
        <Field label="توضیحات" className="sm:col-span-2">
          <Input value={f.description} onChange={(e) => set("description", e.target.value)} placeholder="یادداشت کوتاه دربارهٔ این مسیر…" />
        </Field>
      </div>

      {/* پارامترهای اوج — خودکار از نقشه خوانده می‌شوند و قابل ویرایش‌اند */}
      <div className="rounded-2xl border border-forest/25 bg-forest-tint/40 p-3.5">
        <p className="mb-2.5 flex items-center gap-1.5 text-xs font-bold text-forest-ink">
          <Mountain className="size-4" />
          پارامترهای قله — به‌صورت خودکار از روی نقشه خوانده شده‌اند
        </p>
        <div className="grid gap-3 sm:grid-cols-4">
          <NumField
            label="مسافت تا قله (km)"
            value={f.distanceToSummitKm}
            onChange={(v) => set("distanceToSummitKm", Math.max(0, Math.round(v * 100) / 100))}
          />
          <NumField
            label="مسافت برگشت (km)"
            value={f.returnDistanceKm}
            onChange={(v) => set("returnDistanceKm", Math.max(0, Math.round(v * 100) / 100))}
          />
          <NumField
            label="ارتفاع قله (متر)"
            value={f.summitElevation}
            onChange={(v) => set("summitElevation", Math.max(0, Math.round(v)))}
          />
          <NumField
            label="ارتفاع از نقطهٔ شروع (متر)"
            value={f.elevationFromStart}
            onChange={(v) => set("elevationFromStart", Math.max(0, Math.round(v)))}
          />
        </div>
        <p className="mt-2 text-[10.5px] leading-5 text-smoke">
          این چهار مقدار هنگام بارگذاری از فایل GPS محاسبه می‌شوند؛ در صورت نیاز همین‌جا دستی تصحیح کنید.
        </p>
      </div>
    </div>
  );
}

/* ── Waypoint manager (edit dialog) — افزودن با کلیک روی نقشه ── */

/** رأس قابل‌ویرایش مسیر — همان نقاط GPX (مبدأ/مقصد و همهٔ رأس‌ها) */
interface EditPoint {
  lat: number;
  lng: number;
  ele?: number;
  t?: string;
}

/** نشانگرهای دورتر از این فاصله نسبت به خط جدید، یتیم‌مانده حساب می‌شوند */
const ORPHAN_WAYPOINT_M = 300;

/** حذف نشانگرهایی که بعد از برش/حذف نقاط، از مسیر جدید دور افتاده‌اند */
function dropFarWaypoints(
  nextPts: EditPoint[],
  list: TrackWaypoint[]
): { list: TrackWaypoint[]; dropped: number } {
  const finite = nextPts.filter((p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lng));
  if (finite.length === 0) return { list, dropped: 0 };
  const kept = list.filter((w) => {
    let bd = Infinity;
    for (const p of finite) {
      const d = haversineM(p, w);
      if (d < bd) bd = d;
      if (bd <= ORPHAN_WAYPOINT_M) break;
    }
    return bd <= ORPHAN_WAYPOINT_M;
  });
  return { list: kept, dropped: list.length - kept.length };
}

/** «۲٫۴» — Persian digits with the Persian decimal separator. */
function faKm(n: number): string {
  return toFa(n.toFixed(1).replace(/\.0$/, "").replace(".", "٫"));
}

function WaypointManager({
  waypoints,
  points,
  color,
  onChange,
  addMode,
  onToggleAddMode,
  selected,
  onSelect,
  autoFocusIndex,
}: {
  waypoints: TrackWaypoint[];
  points: { lat: number; lng: number; ele?: number }[];
  color: string;
  onChange: (next: TrackWaypoint[]) => void;
  addMode: boolean;
  onToggleAddMode: (v: boolean) => void;
  selected: number | null;
  onSelect: (i: number | null) => void;
  autoFocusIndex: number | null;
}) {
  const nameRefs = useRef<(HTMLInputElement | null)[]>([]);

  /* فاصله از مبدأ (km) — نزدیک‌ترین رأس مسیر به هر نشانگر */
  const cum = useMemo(() => cumulativeKm(points.filter((p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lng))), [points]);
  const kmOf = useMemo(() => {
    const finite = points.filter((p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lng));
    return waypoints.map((w) => {
      let best = 0;
      let bd = Infinity;
      for (let i = 0; i < finite.length; i++) {
        const d = haversineM(finite[i], w);
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
      return cum[best] ?? 0;
    });
  }, [waypoints, points, cum]);

  /* فوکوس فوری روی نام نشانگر تازه‌افزوده/انتخاب‌شده — تغییر نام در همان لحظه */
  useEffect(() => {
    if (autoFocusIndex != null && nameRefs.current[autoFocusIndex]) {
      nameRefs.current[autoFocusIndex]?.focus();
      nameRefs.current[autoFocusIndex]?.select();
    }
  }, [autoFocusIndex, waypoints.length]);

  const patch = (i: number, part: Partial<TrackWaypoint>) =>
    onChange(waypoints.map((w, j) => (j === i ? { ...w, ...part } : w)));

  const setTypeAll = (i: number, type: string) =>
    onChange(waypoints.map((w, j) => (j === i ? { ...w, type } : w)));

  return (
    <div className="space-y-3">
      {/* toolbar — افزودن نشانگر با کلیک روی نقشه (بدون ورود مختصات) */}
      <div className="rounded-xl border border-line bg-sand/60 p-3">
        <Button
          type="button"
          size="sm"
          variant={addMode ? "default" : "outline"}
          className={`w-full gap-1.5 ${addMode ? "bg-forest hover:bg-forest-deep" : ""}`}
          aria-pressed={addMode}
          onClick={() => onToggleAddMode(!addMode)}
        >
          <MapPin className="size-4" />
          {addMode ? "حالت افزودن فعال است — روی نقشه کلیک کنید" : "افزودن نشانگر روی مسیر"}
        </Button>
        <p className="mt-2 text-[10.5px] leading-5 text-smoke">
          هر جای نقشه کلیک کنید؛ نشانگر به نزدیک‌ترین نقطهٔ خط مسیر می‌چسبد. پس از افزودن، نام و «متن بالای نقطه» را
          همین‌جا بنویسید تا روی خود نقشه نمایش داده شود.
        </p>
      </div>

      {waypoints.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line bg-card p-4 text-center text-xs text-smoke">
          هنوز نقطهٔ راهنما (Waypoint) ثبت نشده است — با کلیک روی نقشه اضافه کنید.
        </p>
      ) : (
        <div className="scrollbar-slim max-h-72 space-y-2 overflow-y-auto pl-1">
          {waypoints.map((w, i) => (
            <div
              key={i}
              className={`cursor-pointer rounded-xl border p-2.5 transition-colors ${
                selected === i ? "border-[#E8A838] bg-[#E8A838]/8" : "border-line bg-card hover:border-forest/40"
              }`}
              onClick={() => onSelect(i)}
            >
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-32 flex-1 space-y-1">
                  <Label className="text-[10px] font-bold text-smoke">نام نقطه</Label>
                  <Input
                    ref={(el) => {
                      nameRefs.current[i] = el;
                    }}
                    value={w.name}
                    onChange={(e) => patch(i, { name: e.target.value })}
                    onClick={(e) => e.stopPropagation()}
                    className="h-9"
                    aria-label={`نام نقطه ${toFa(i + 1)}`}
                  />
                </div>
                <div className="w-28 space-y-1">
                  <Label className="text-[10px] font-bold text-smoke">نوع</Label>
                  <Select value={w.type ?? "نقطه مهم"} onValueChange={(v) => setTypeAll(i, v)} dir="rtl">
                    <SelectTrigger className="h-9 w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {WAYPOINT_TYPES.map((t) => (
                        <SelectItem key={t} value={t}>{t}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="w-20 space-y-1">
                  <Label className="text-[10px] font-bold text-smoke">ارتفاع</Label>
                  <Input
                    type="number"
                    dir="ltr"
                    className="h-9 text-left text-xs"
                    value={w.ele ?? ""}
                    onChange={(e) => patch(i, { ele: e.target.value === "" ? undefined : Number(e.target.value) })}
                    aria-label="ارتفاع نقطه"
                  />
                </div>
                <div className="flex items-center gap-1 pb-0.5">
                  <MiniIconBtn icon={Play} title="تعیین به‌عنوان شروع" onClick={() => setTypeAll(i, "شروع")} tone="accent" />
                  <MiniIconBtn icon={Flag} title="تعیین به‌عنوان پایان" onClick={() => setTypeAll(i, "پایان")} tone="accent" />
                  <MiniIconBtn icon={X} title="حذف نقطه" tone="danger" onClick={() => onChange(waypoints.filter((_, j) => j !== i))} />
                </div>
              </div>

              {/* متن بالای نقطه — روی خود نقشه بالای نشانگر نمایش داده می‌شود */}
              <div className="mt-2 space-y-1">
                <Label className="flex items-center gap-1 text-[10px] font-bold text-smoke">
                  <Tag className="size-3" />
                  متن بالای نقطه (روی نقشه نمایش داده می‌شود)
                </Label>
                <Input
                  value={w.label ?? ""}
                  onChange={(e) => patch(i, { label: e.target.value })}
                  onClick={(e) => e.stopPropagation()}
                  placeholder="مثلاً: آبشار یا بارگاه سوم"
                  className="h-9 text-xs"
                  aria-label={`متن بالای نقطه ${toFa(i + 1)}`}
                />
              </div>

              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10.5px] text-smoke">
                <span className="inline-flex items-center gap-1 rounded-full bg-card px-2 py-0.5 ring-1 ring-line" dir="ltr">
                  <span className="size-2 rounded-full" style={{ backgroundColor: color }} />
                  {w.lat.toFixed(5)}, {w.lng.toFixed(5)}
                </span>
                <span className="rounded-full bg-forest-tint px-2 py-0.5 font-bold text-forest-ink">
                  {faKm(kmOf[i] ?? 0)} کیلومتر از مبدأ
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Upload dialog (2 tabs: file → metadata) — هم‌قاب ادیتورهای برنامه/گزارش ── */

const UPLOAD_TABS: EditorTabDef[] = [
  { key: "file", label: "۱. بارگذاری فایل", icon: UploadCloud },
  { key: "meta", label: "۲. مشخصات مسیر", icon: RouteIcon },
];

function UploadDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [peakName, setPeakName] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploaded, setUploaded] = useState<TrackRow | null>(null);
  const [f, setF] = useState<MetaForm>({
    name: "",
    description: "",
    peakName: "",
    color: "#d9364c",
    width: 4,
    opacity: 0.9,
    distanceToSummitKm: 0,
    returnDistanceKm: 0,
    summitElevation: 0,
    elevationFromStart: 0,
  });
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof MetaForm>(k: K, v: MetaForm[K]) => setF((prev) => ({ ...prev, [k]: v }));

  const upload = async () => {
    if (!file) {
      toast.error("ابتدا فایل مسیر (GPX/KML/KMZ) را انتخاب کنید.");
      return;
    }
    if (!name.trim()) {
      toast.error("نام مسیر الزامی است.");
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("name", name.trim());
      if (peakName.trim()) fd.append("peakName", peakName.trim());
      const res = await fetch("/api/admin/tracks", {
        method: "POST",
        body: fd,
      });
      if (res.status === 401) {
        useAuth.getState().clear();
        useUi.getState().setUser(null);
        toast.error("نشست مدیریت منقضی شده است — دوباره وارد شوید.");
        return;
      }
      const out = (await res.json().catch(() => null)) as { ok?: boolean; error?: string; item?: TrackRow } | null;
      if (!res.ok || !out?.ok || !out.item) {
        toast.error(out?.error ?? "بارگذاری فایل انجام نشد.");
        return;
      }
      const item = out.item;
      setUploaded(item);
      setF((prev) => ({
        ...prev,
        name: item.name,
        peakName: item.peakName || prev.peakName,
        distanceToSummitKm: item.distanceToSummitKm,
        returnDistanceKm: item.returnDistanceKm,
        summitElevation: item.summitElevation,
        elevationFromStart: item.elevationFromStart,
      }));
      toast.success(`فایل مسیر خوانده شد — ${toFa(item.pointsCount)} نقطه و ${faNumber(item.elevationGain)} متر صعود. اکنون تب «مشخصات مسیر» را تکمیل کنید.`);
    } catch {
      toast.error("ارتباط با سرور برقرار نشد.");
    } finally {
      setUploading(false);
    }
  };

  const saveMeta = async () => {
    if (!uploaded) return;
    if (!f.name.trim()) {
      toast.error("نام مسیر الزامی است.");
      return;
    }
    setSaving(true);
    const res = await adminApi(`/api/admin/tracks?id=${encodeURIComponent(uploaded.id)}`, { method: "PUT", body: f });
    setSaving(false);
    if (!res) return;
    toast.success("مسیر با موفقیت ثبت شد.");
    onSaved();
  };

  return (
    <TabbedEditorDialog
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title="بارگذاری مسیر جدید"
      description="ابتدا فایل GPX/KML/KMZ را بارگذاری کنید، سپس در تب دوم مشخصات را تکمیل نمایید."
      tabs={UPLOAD_TABS}
      footer={
        <>
          {!uploaded ? (
            <Button type="button" onClick={upload} disabled={uploading} className="min-w-36 gap-2">
              {uploading ? <Loader2 className="size-4 animate-spin" /> : <UploadCloud className="size-4" />}
              بارگذاری و بررسی
            </Button>
          ) : (
            <Button type="button" onClick={saveMeta} disabled={saving} className="min-w-36 gap-2">
              {saving ? <Loader2 className="size-4 animate-spin" /> : null}
              ذخیره مسیر
            </Button>
          )}
          <Button type="button" variant="ghost" onClick={onClose} disabled={uploading || saving}>
            انصراف
          </Button>
        </>
      }
    >
      {(active) => (
        <div className="space-y-4">
          {active === "file" ? (
            <>
              <Field label="فایل مسیر" hint="فرمت‌های GPX، KML و KMZ پشتیبانی می‌شوند — حداکثر چند مگابایت.">
                <Input
                  type="file"
                  accept=".gpx,.kml,.kmz"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  className="h-11 bg-sand/60 file:ml-3 file:rounded-lg file:border-0 file:bg-forest file:px-3 file:text-white"
                  aria-label="انتخاب فایل مسیر"
                />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <TextField label="نام مسیر" value={name} onChange={setName} placeholder="مسیر جنوبی دماوند" />
                <TextField label="قله مرتبط (اختیاری)" value={peakName} onChange={setPeakName} placeholder="دماوند" />
              </div>
              <div className="flex items-center gap-2 rounded-xl bg-forest-tint px-3.5 py-2.5 text-[11px] leading-5 text-forest-ink">
                <UploadCloud className="size-4 shrink-0" />
                پس از بارگذاری، نقاط مسیر استخراج و آمار مسافت/ارتفاع به‌صورت خودکار محاسبه می‌شود.
              </div>
            </>
          ) : uploaded ? (
            <>
              {/* parsed preview */}
              <div className="grid grid-cols-2 gap-3 rounded-2xl border border-line bg-forest-tint/50 p-4 sm:grid-cols-4">
                {[
                  { label: "تعداد نقاط", value: toFa(uploaded.pointsCount) },
                  { label: "مسافت", value: `${toFa(uploaded.distanceKm)} کیلومتر` },
                  { label: "مجموع صعود", value: `+${faNumber(uploaded.elevationGain)} متر` },
                  { label: "حداکثر ارتفاع", value: `${faNumber(uploaded.maxElevation)} متر` },
                ].map((s) => (
                  <div key={s.label} className="text-center">
                    <div className="font-display text-lg font-extrabold text-forest-ink">{s.value}</div>
                    <div className="mt-0.5 text-[11px] text-smoke">{s.label}</div>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-smoke" dir="ltr">
                {uploaded.originalName} — {uploaded.fileType.toUpperCase()}
              </p>
              <MetaFields f={f} set={set} />
            </>
          ) : (
            <div className="rounded-2xl border border-dashed border-line bg-card p-10 text-center">
              <UploadCloud className="mx-auto size-8 text-smoke/60" aria-hidden />
              <p className="mt-3 text-sm font-bold text-forest-ink">ابتدا فایل مسیر را بارگذاری کنید</p>
              <p className="mt-1 text-xs leading-6 text-smoke">
                پس از بارگذاری موفق در تب «۱. بارگذاری فایل»، آمار مسیر به‌صورت خودکار این‌جا پر می‌شود تا ویرایش کنید.
              </p>
            </div>
          )}
        </div>
      )}
    </TabbedEditorDialog>
  );
}

/* ── ویرایش رأس‌های مسیر — مبدأ/مقصد و تک‌تک نقاط GPX (اثر مستقیم روی نمودار ارتفاع) ── */

function PointVertexPanel({
  pts,
  edited,
  pointEdit,
  onTogglePointEdit,
  selVertex,
  addEnd,
  onArmAdd,
  newEle,
  onNewEle,
  onTrimStart,
  onTrimEnd,
  onDelete,
  onPatch,
  onReset,
}: {
  pts: EditPoint[];
  edited: boolean;
  pointEdit: boolean;
  onTogglePointEdit: (v: boolean) => void;
  selVertex: number | null;
  addEnd: null | "start" | "end";
  onArmAdd: (w: "start" | "end") => void;
  newEle: string;
  onNewEle: (v: string) => void;
  onTrimStart: () => void;
  onTrimEnd: () => void;
  onDelete: () => void;
  onPatch: (part: Partial<EditPoint>) => void;
  onReset: () => void;
}) {
  const totalKm = useMemo(() => {
    try {
      const cum = cumulativeKm(pts);
      const v = cum[cum.length - 1] ?? 0;
      return Number.isFinite(v) ? v : 0;
    } catch {
      return 0;
    }
  }, [pts]);
  const selKm = useMemo(() => {
    try {
      if (selVertex == null) return 0;
      const v = cumulativeKm(pts)[selVertex] ?? 0;
      return Number.isFinite(v) ? v : 0;
    } catch {
      return 0;
    }
  }, [pts, selVertex]);
  const sel = selVertex != null ? pts[selVertex] : undefined;
  /** عدد فارسی/لاتین ورودی → number یا null (نامعتبر) */
  const num = (raw: string): number | null => {
    if (raw.trim() === "") return null;
    const v = Number(toEnDigits(raw.trim()));
    return Number.isFinite(v) ? v : null;
  };
  return (
    <div className="space-y-2.5 rounded-xl border border-line bg-sand/60 p-3">
      <Button
        type="button"
        size="sm"
        variant={pointEdit ? "default" : "outline"}
        className={`w-full gap-1.5 ${pointEdit ? "bg-forest hover:bg-forest-deep" : ""}`}
        aria-pressed={pointEdit}
        onClick={() => onTogglePointEdit(!pointEdit)}
      >
        <Scissors className="size-4" />
        {pointEdit ? "حالت ویرایش نقاط فعال است — روی خط کلیک کنید" : "ویرایش نقاط مسیر (مبدأ/مقصد)"}
      </Button>
      {pointEdit && (
        <>
          <p className="text-[10.5px] leading-5 text-smoke">
            {toFa(pts.length)} نقطه{edited ? " (ویرایش‌شده)" : ""} · ≈ {faKm(totalKm)} کیلومتر — هر تغییری مستقیم روی
            نمودار ارتفاع اثر می‌گذارد و با «ذخیره تغییرات» ثبت می‌شود.
          </p>
          {sel === undefined || selVertex === null ? (
            <p className="rounded-lg border border-dashed border-line bg-card p-3 text-center text-[11px] text-smoke">
              روی خط مسیر کلیک کنید تا یک رأس انتخاب شود (نقطهٔ طلایی روی نقشه).
            </p>
          ) : (
            <div className="space-y-2 rounded-lg border border-forest/30 bg-card p-2.5">
              <p className="text-[11px] font-bold text-forest-ink">
                نقطهٔ {toFa(selVertex + 1)} از {toFa(pts.length)}
                <span className="font-normal text-smoke"> · {faKm(selKm)} کیلومتر از مبدأ</span>
              </p>
              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <Label className="text-[10px] font-bold text-smoke">عرض جغرافیایی</Label>
                  <Input
                    type="number"
                    dir="ltr"
                    step="0.000001"
                    className="h-9 text-left text-xs"
                    value={sel.lat}
                    onChange={(e) => {
                      const v = num(e.target.value);
                      if (v !== null && Math.abs(v) <= 90) onPatch({ lat: v });
                    }}
                    aria-label="عرض جغرافیایی نقطه"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-bold text-smoke">طول جغرافیایی</Label>
                  <Input
                    type="number"
                    dir="ltr"
                    step="0.000001"
                    className="h-9 text-left text-xs"
                    value={sel.lng}
                    onChange={(e) => {
                      const v = num(e.target.value);
                      if (v !== null && Math.abs(v) <= 180) onPatch({ lng: v });
                    }}
                    aria-label="طول جغرافیایی نقطه"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-bold text-smoke">ارتفاع</Label>
                  <Input
                    type="number"
                    dir="ltr"
                    className="h-9 text-left text-xs"
                    value={sel.ele ?? ""}
                    onChange={(e) => {
                      if (e.target.value.trim() === "") {
                        onPatch({ ele: undefined });
                        return;
                      }
                      const v = num(e.target.value);
                      if (v !== null) onPatch({ ele: Math.round(v * 10) / 10 });
                    }}
                    aria-label="ارتفاع نقطه"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Button type="button" size="sm" variant="outline" disabled={selVertex === 0} onClick={onTrimStart}>
                  مبدأ از اینجا
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={selVertex === pts.length - 1}
                  onClick={onTrimEnd}
                >
                  مقصد تا اینجا
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={pts.length <= 2}
                  onClick={onDelete}
                  className="text-bad hover:bg-bad-tint hover:text-bad"
                >
                  حذف نقطه
                </Button>
              </div>
            </div>
          )}
          <div className="space-y-2 rounded-lg border border-line bg-card p-2.5">
            <p className="text-[11px] font-bold text-forest-ink">مبدأ/مقصد تازه</p>
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-24 flex-1 space-y-1">
                <Label className="text-[10px] font-bold text-smoke">ارتفاع (متر)</Label>
                <Input
                  type="number"
                  dir="ltr"
                  className="h-9 text-left text-xs"
                  value={newEle}
                  onChange={(e) => onNewEle(e.target.value)}
                  placeholder="خالی = ارتفاع سر خط"
                  aria-label="ارتفاع نقطه تازه"
                />
              </div>
              <Button
                type="button"
                size="sm"
                variant={addEnd === "start" ? "default" : "outline"}
                className={addEnd === "start" ? "bg-forest hover:bg-forest-deep" : ""}
                onClick={() => onArmAdd("start")}
              >
                + مبدأ
              </Button>
              <Button
                type="button"
                size="sm"
                variant={addEnd === "end" ? "default" : "outline"}
                className={addEnd === "end" ? "bg-forest hover:bg-forest-deep" : ""}
                onClick={() => onArmAdd("end")}
              >
                + مقصد
              </Button>
            </div>
            {addEnd ? (
              <p className="text-[10.5px] leading-5 text-smoke">
                کلیک بعدی روی نقشه، {addEnd === "start" ? "مبدأ" : "مقصد"} تازه می‌سازد.
              </p>
            ) : null}
          </div>
          {edited ? (
            <Button type="button" size="sm" variant="ghost" className="w-full text-smoke" onClick={onReset}>
              بازنشانی نقاط فایل
            </Button>
          ) : null}
        </>
      )}
    </div>
  );
}

/* ── Parking/navigation destination editor — محل پارک خودرو برای مسیریابی ── */

function ParkingNavEditor({
  pts,
  park,
  color,
  width,
  opacity,
  name,
  onChange,
}: {
  pts: EditPoint[];
  park: ParkingLocation | null;
  color: string;
  width: number;
  opacity: number;
  name: string;
  onChange: (v: ParkingLocation | null) => void;
}) {
  const displayWp = park
    ? [
        {
          lat: park.lat,
          lng: park.lng,
          name: park.name || "محل پارک خودرو",
          type: "پارکینگ",
          label: "محل پارک خودرو",
        },
      ]
    : [];
  const num = (raw: string): number | null => {
    if (raw.trim() === "") return null;
    const v = Number(toEnDigits(raw.trim()));
    return Number.isFinite(v) ? v : null;
  };
  const patch = (part: Partial<ParkingLocation>) => {
    if (!park) return;
    onChange({ ...park, ...part });
  };
  return (
    <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_330px]">
      <div className="min-w-0 space-y-2">
        <TrackMapView
          points={pts}
          waypoints={displayWp}
          color={color}
          lineWidth={width * 1.4}
          opacity={opacity}
          name={`انتخاب محل پارک — ${name}`}
          height={460}
          showWaypointLabels
          onMapClick={(info) =>
            onChange({
              ...park,
              lat: info.lat,
              lng: info.lng,
              name: park?.name || "محل پارک خودرو",
            })
          }
        />
        <p className="text-[11px] leading-5 text-smoke">
          روی نقشه کلیک کنید تا محل پارک خودرو ثبت شود. این نقطه در همهٔ دکمه‌های مسیریابی زیر نمودار ارتفاع صفحهٔ برنامه
          استفاده می‌شود.
        </p>
      </div>
      <div className="min-w-0 space-y-3">
        <div className="space-y-2.5 rounded-xl border border-line bg-sand/60 p-3">
          <p className="text-[11px] font-bold text-forest-ink">مختصات محل پارک خودرو (الزامی)</p>
          {!park ? (
            <p className="rounded-lg border border-dashed border-line bg-card p-3 text-center text-[11px] text-smoke">
              هنوز نقطه‌ای انتخاب نشده است — روی نقشه کلیک کنید.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-[10px] font-bold text-smoke">عرض جغرافیایی</Label>
                  <Input
                    type="number"
                    dir="ltr"
                    step="0.000001"
                    className="h-9 text-left text-xs"
                    value={park.lat}
                    onChange={(e) => {
                      const v = num(e.target.value);
                      if (v !== null && Math.abs(v) <= 90) patch({ lat: v });
                    }}
                    aria-label="عرض جغرافیایی محل پارک"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-bold text-smoke">طول جغرافیایی</Label>
                  <Input
                    type="number"
                    dir="ltr"
                    step="0.000001"
                    className="h-9 text-left text-xs"
                    value={park.lng}
                    onChange={(e) => {
                      const v = num(e.target.value);
                      if (v !== null && Math.abs(v) <= 180) patch({ lng: v });
                    }}
                    aria-label="طول جغرافیایی محل پارک"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-bold text-smoke">ارتفاع (متر)</Label>
                  <Input
                    type="number"
                    dir="ltr"
                    className="h-9 text-left text-xs"
                    value={park.ele ?? ""}
                    onChange={(e) => {
                      if (e.target.value.trim() === "") {
                        patch({ ele: undefined });
                        return;
                      }
                      const v = num(e.target.value);
                      if (v !== null) patch({ ele: Math.round(v) });
                    }}
                    aria-label="ارتفاع محل پارک"
                  />
                </div>
                <div className="col-span-2 space-y-1">
                  <Label className="text-[10px] font-bold text-smoke">نام نمایشی</Label>
                  <Input
                    className="h-9 text-xs"
                    value={park.name ?? ""}
                    onChange={(e) => patch({ name: e.target.value.trimStart() })}
                    placeholder="محل پارک خودرو"
                    aria-label="نام محل پارک"
                  />
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="w-full text-bad hover:bg-bad-tint hover:text-bad"
                onClick={() => onChange(null)}
              >
                حذف نقطه پارک
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ── Edit dialog: big tabbed frame (اطلاعات مسیر · نقشه و نشانگرها) ── */

const EDITOR_TABS: EditorTabDef[] = [
  { key: "meta", label: "اطلاعات مسیر", icon: RouteIcon },
  { key: "map", label: "نقشه و نشانگرها", icon: MapPin },
  { key: "nav", label: "ناوبری مقصد", icon: MapPinned },
];

function TrackEditor({ trackId, onClose, onSaved }: { trackId: string; onClose: () => void; onSaved: () => void }) {
  const { data, isPending, isError } = useQuery({
    queryKey: ["admin-track", trackId],
    queryFn: () => adminApi<{ item: TrackRowFull }>(`/api/admin/tracks?id=${encodeURIComponent(trackId)}`),
  });

  const [f, setF] = useState<MetaForm | null>(null);
  const [waypoints, setWaypoints] = useState<TrackWaypoint[] | null>(null);
  /* نقاط مسیر — null یعنی دست‌نخورده (فایل اصلی)؛ هر برش/حذف/افزودن اینجا می‌نشیند و با ذخیره ثبت می‌شود */
  const [points, setPoints] = useState<EditPoint[] | null>(null);
  /* حالت ویرایش رأس‌ها — کلیک روی خط، نزدیک‌ترین رأس را انتخاب می‌کند (انحصاری با حالت افزودن نشانگر) */
  const [pointEdit, setPointEdit] = useState(false);
  const [selVertex, setSelVertex] = useState<number | null>(null);
  /* افزودن مبدأ/مقصد تازه — کلیک بعدی روی نقشه نقطه می‌سازد */
  const [addEnd, setAddEnd] = useState<null | "start" | "end">(null);
  const [newEle, setNewEle] = useState("");
  const [saving, setSaving] = useState(false);
  const [addMode, setAddMode] = useState(false);
  const [selectedWp, setSelectedWp] = useState<number | null>(null);
  /* مختصات محل پارک خودرو — null یعنی دست‌نخورده، undefined یعنی حذف‌شده */
  const [parking, setParking] = useState<ParkingLocation | null | undefined>(undefined);
  /* نام فایل ذخیره‌شده — null یعنی دست‌نخورده؛ با ذخیره، فایل روی سرور هم rename می‌شود */
  const [fileName, setFileName] = useState<string | null>(null);

  /* آمار خودکار از نقاط فعلی (پس از برش، زنده به‌روز می‌شود) — مبنای پیش‌فرض فیلدهای قابل ویرایش */
  const autoStats = useMemo(
    () => statsFromPoints(points ?? data?.item?.points ?? []),
    [points, data?.item]
  );

  if (isPending) return <AdminLoading label="در حال خواندن مسیر…" />;
  if (isError || !data?.item || !autoStats) {
    return (
      <Dialog open onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-forest-ink">خطا در خواندن مسیر</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-smoke">مسیر مورد نظر خوانده نشد — دوباره تلاش کنید.</p>
          <DialogFooter className="sm:justify-start">
            <Button variant="ghost" onClick={onClose}>بستن</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  const item = data.item;
  const meta: MetaForm = f ?? {
    name: item.name,
    description: item.description,
    peakName: item.peakName,
    color: item.color,
    width: item.width,
    opacity: item.opacity,
    distanceToSummitKm: storedOrAuto(item.distanceToSummitKm, autoStats.distanceToSummitKm),
    returnDistanceKm: storedOrAuto(item.returnDistanceKm, autoStats.returnDistanceKm),
    summitElevation: storedOrAuto(item.summitElevation, autoStats.summitElevation),
    elevationFromStart: storedOrAuto(item.elevationFromStart, autoStats.elevationFromStart),
  };
  const wps = waypoints ?? item.waypoints ?? [];
  /* نقاط فعلی — ویرایش‌شده یا فایل اصلی؛ همین به نقشه، نشانگرها و آمار می‌رود */
  const pts: EditPoint[] = points ?? item.points ?? [];
  /* مختصات پارکینگ — undefined یعنی هیچ تغییری نکرده و null یعنی پاک شده */
  const park: ParkingLocation | null | undefined =
    parking !== undefined ? parking : item.parkingLocation ?? undefined;
  const set = <K extends keyof MetaForm>(k: K, v: MetaForm[K]) => setF({ ...meta, [k]: v });
  /* نام فایل ذخیره‌شدهٔ مسیر (قابل ویرایش در تب «اطلاعات مسیر») */
  const fileBase = item.fileUrl ? decodeURIComponent(item.fileUrl.split("/").pop() ?? "") : "";
  const fileDot = fileBase.lastIndexOf(".");
  const curStem = fileDot > 0 ? fileBase.slice(0, fileDot) : fileBase;
  const fileExt = fileDot > 0 ? fileBase.slice(fileDot + 1) : "";
  const nameVal = fileName ?? curStem;

  /* اعمال آرایهٔ نقاط تازه + پاک‌سازی نشانگرهای دورافتاده از مسیر جدید */
  const applyPoints = (next: EditPoint[], select: number | null = null) => {
    const { list, dropped } = dropFarWaypoints(next, wps);
    if (dropped > 0) {
      toast.info(`${toFa(dropped)} نشانگر خارج از مسیر جدید حذف شد.`);
      setWaypoints(list);
    }
    setPoints(next);
    setSelVertex(select);
  };

  /* کلیک روی نقشه — بر اساس حالت فعال: افزودن مبدأ/مقصد (دقیقاً همان‌جای کلیک، برای
   * امتداد ابتدا/انتهای مسیر)، انتخاب رأس، یا ساخت نشانگر (چسبیده به نزدیک‌ترین رأس خط). */
  const handleMapClick = (info: TrackMapClickInfo) => {
    if (addEnd) {
      const rawEle = toEnDigits(newEle.trim());
      const fallbackEle = addEnd === "start" ? pts[0]?.ele : pts[pts.length - 1]?.ele;
      const eleNum = rawEle === "" ? fallbackEle : Number(rawEle);
      const np: EditPoint = {
        lat: info.lat,
        lng: info.lng,
        ...(typeof eleNum === "number" && Number.isFinite(eleNum) ? { ele: Math.round(eleNum * 10) / 10 } : {}),
      };
      const next = addEnd === "start" ? [np, ...pts] : [...pts, np];
      setPoints(next);
      setSelVertex(addEnd === "start" ? 0 : next.length - 1);
      setAddEnd(null);
      toast.success(addEnd === "start" ? "مبدأ تازه به ابتدای مسیر اضافه شد." : "مقصد تازه به انتهای مسیر اضافه شد.");
      return;
    }
    if (pointEdit) {
      setSelVertex(info.index);
      return;
    }
    const src = pts[info.index];
    const next: TrackWaypoint = {
      lat: src?.lat ?? info.lat,
      lng: src?.lng ?? info.lng,
      name: `نشانگر ${toFa(wps.length + 1)}`,
      ...(src && typeof src.ele === "number" ? { ele: Math.round(src.ele) } : {}),
    };
    setWaypoints([...wps, next]);
    setSelectedWp(wps.length); // فوراً قابل تغییر نام
  };

  /** مبدأ تازه از رأس انتخاب‌شده — همهٔ نقاط قبلش حذف می‌شوند */
  const trimStartHere = () => {
    if (selVertex == null || selVertex <= 0 || pts.length < 2) return;
    applyPoints(pts.slice(selVertex));
    toast.success("نقاط قبل از رأس انتخاب‌شده حذف شد — مبدأ تازه ثبت شد.");
  };

  /** مقصد تازه تا رأس انتخاب‌شده — همهٔ نقاط بعدش حذف می‌شوند */
  const trimEndHere = () => {
    if (selVertex == null || selVertex >= pts.length - 1 || pts.length < 2) return;
    applyPoints(pts.slice(0, selVertex + 1));
    toast.success("نقاط بعد از رأس انتخاب‌شده حذف شد — مقصد تازه ثبت شد.");
  };

  /** حذف همین یک رأس (حداقل ۲ نقطه می‌ماند) */
  const deleteVertex = () => {
    if (selVertex == null) return;
    if (pts.length <= 2) {
      toast.error("مسیر باید حداقل ۲ نقطه داشته باشد.");
      return;
    }
    applyPoints(pts.filter((_, j) => j !== selVertex));
  };

  /** ویرایش مختصات/ارتفاع رأس انتخاب‌شده */
  const patchVertex = (part: Partial<EditPoint>) => {
    if (selVertex == null) return;
    setPoints(pts.map((p, j) => (j === selVertex ? { ...p, ...part } : p)));
  };

  /** دانلود GPX از نقاط فعلی (ویرایش‌شده یا فایل اصلی) + نشانگرها */
  const downloadGpx = () => {
    if (pts.length < 2) {
      toast.error("مسیر باید حداقل ۲ نقطه داشته باشد.");
      return;
    }
    const xml = buildGpx(meta.name.trim() || item.name, pts, wps);
    const blob = new Blob([xml], { type: "application/gpx+xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    // نام فایل خروجی = نام فایل ذخیره‌شدهٔ فینگلیش (نه نام فارسی مسیر) — پچ ۲۰۲۶-۱۱-۰۸:
    // دکمهٔ دانلود داخل دیالوگ و دکمهٔ زیر کارت هم‌نام می‌شوند تا کاربر سردرگم نشود.
    const exportStem =
      curStem ||
      finglishFileBase(`${meta.name.trim() || item.name || "track"}.gpx`, "track", 60);
    a.download = `${exportStem}.gpx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast.success("فایل GPX ویرایش‌شده دانلود شد.");
  };

  const save = async () => {
    if (!meta.name.trim()) {
      toast.error("نام مسیر الزامی است.");
      return;
    }
    if (points !== null && pts.length < 2) {
      toast.error("مسیر باید حداقل ۲ نقطه داشته باشد.");
      return;
    }
    // مختصات محل پارک خودرو الزامی است — تب «ناوبری مقصد»
    if (!park || !Number.isFinite(park.lat) || !Number.isFinite(park.lng)) {
      toast.error("مختصات محل پارک خودرو الزامی است — در تب «ناوبری مقصد» روی نقشه کلیک کنید.");
      return;
    }
    setSaving(true);
    const body: Record<string, unknown> = { ...meta, waypoints: wps };
    if (fileBase && nameVal.trim() && nameVal.trim() !== curStem) body.fileName = nameVal.trim();
    if (points !== null) body.points = pts;
    if (park !== undefined) body.parkingLocation = park;
    const res = await adminApi(`/api/admin/tracks?id=${encodeURIComponent(item.id)}`, {
      method: "PUT",
      body,
    });
    setSaving(false);
    if (!res) return;
    toast.success(body.fileName ? "تغییرات مسیر ذخیره شد — نام فایل هم به‌روز شد." : "تغییرات مسیر ذخیره شد.");
    onSaved();
  };

  return (
    <TabbedEditorDialog
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={`ویرایش مسیر — ${item.name}`}
      description="مشخصات و پارامترهای قله در تب اول؛ نقشهٔ بزرگ و نشانگرها در تب دوم؛ ناوبری مقصد (محل پارک خودرو) در تب سوم. همهٔ تغییرها با «ذخیره تغییرات» ثبت می‌شوند."
      tabs={EDITOR_TABS}
      footer={
        <>
          <Button type="button" variant="outline" onClick={downloadGpx} className="gap-1.5">
            <Download className="size-4" />
            دانلود GPX
          </Button>
          <Button type="button" onClick={save} disabled={saving} className="min-w-36 gap-2">
            {saving ? <Loader2 className="size-4 animate-spin" /> : null}
            ذخیره تغییرات
          </Button>
          <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>
            انصراف
          </Button>
        </>
      }
    >
      {(active) => (
        <div className="space-y-4">
          {active === "meta" ? (
            <>
              <div className="grid grid-cols-2 gap-3 rounded-2xl border border-line bg-forest-tint/50 p-4 sm:grid-cols-4">
                {[
                  { label: "تعداد نقاط", value: toFa(item.pointsCount) },
                  { label: "مسافت", value: `${toFa(item.distanceKm)} کیلومتر` },
                  { label: "مجموع صعود", value: `+${faNumber(item.elevationGain)} متر` },
                  { label: "حداکثر ارتفاع", value: `${faNumber(item.maxElevation)} متر` },
                ].map((s) => (
                  <div key={s.label} className="text-center">
                    <div className="font-display text-lg font-extrabold text-forest-ink">{s.value}</div>
                    <div className="mt-0.5 text-[11px] text-smoke">{s.label}</div>
                  </div>
                ))}
              </div>
              <div className="rounded-2xl border border-line bg-sand/50 p-3.5">
                <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-ink">
                  <FileText className="size-4 text-forest-ink" />
                  نام فایل ذخیره‌شده{fileExt ? ` (.${fileExt})` : ""}
                </p>
                <Input
                  value={nameVal}
                  onChange={(e) => setFileName(e.target.value)}
                  placeholder="masir-janubi-damavand"
                  className="bg-white font-mono text-xs"
                  dir="ltr"
                  disabled={!fileBase}
                />
                <p className="mt-1.5 text-[11px] leading-5 text-smoke">
                  فقط حروف انگلیسی، رقم و خط تیره — حروف فارسی هنگام ذخیره خودکار فینگلیش می‌شوند. با ذخیره، فایل روی سرور هم‌نام می‌شود و نشانی قبلی از کار می‌افتد.
                </p>
              </div>
              <MetaFields f={meta} set={set} />
            </>
          ) : active === "nav" ? (
            <ParkingNavEditor
              pts={pts}
              park={park ?? null}
              color={meta.color}
              width={meta.width}
              opacity={meta.opacity}
              name={item.name}
              onChange={setParking}
            />
          ) : (
            /* نقشهٔ بزرگ (تقریباً تمام‌عرض دیالوگ) + نشانگرها در ستون کنار */
            <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_330px]">
              <div className="min-w-0 space-y-2">
                <TrackMapView
                  points={pts}
                  waypoints={wps}
                  color={meta.color}
                  lineWidth={meta.width * 1.4}
                  opacity={meta.opacity}
                  name={`نقشهٔ ویرایش مسیر — ${item.name}`}
                  height={520}
                  showWaypointLabels
                  addMode={addMode || pointEdit || addEnd !== null}
                  selectedWaypoint={selectedWp}
                  hoveredIndex={selVertex}
                  hoverLabel={(i) => <>نقطهٔ {toFa(i + 1)} از {toFa(pts.length)}</>}
                  onTrackClick={handleMapClick}
                  onWaypointClick={(i) => setSelectedWp((prev) => (prev === i ? null : i))}
                />
                <p className="text-[11px] leading-5 text-smoke">
                  {addEnd ? (
                    <>کلیک بعدی روی نقشه، {addEnd === "start" ? "مبدأ تازه" : "مقصد تازه"} می‌سازد — ارتفاعش در ستون کنار قابل تنظیم است.</>
                  ) : pointEdit ? (
                    <>روی خط مسیر کلیک کنید تا یک رأس انتخاب شود؛ برش مبدأ/مقصد، حذف و ویرایش همان رأس از ستون کنار انجام می‌شود.</>
                  ) : (
                    <>در حالت افزودن، هر کلیک روی نقشه یک نشانگر می‌سازد که به نزدیک‌ترین نقطهٔ خط مسیر می‌چسبد. متنِ بالای هر نشانگر را در ستون کنار وارد کنید.</>
                  )}
                </p>
              </div>
              <div className="min-w-0 space-y-3">
                <PointVertexPanel
                  pts={pts}
                  edited={points !== null}
                  pointEdit={pointEdit}
                  onTogglePointEdit={(v) => {
                    setPointEdit(v);
                    if (v) {
                      setAddMode(false);
                      setAddEnd(null);
                    } else {
                      setAddEnd(null);
                      setSelVertex(null);
                    }
                  }}
                  selVertex={selVertex}
                  addEnd={addEnd}
                  onArmAdd={(w) => setAddEnd((prev) => (prev === w ? null : w))}
                  newEle={newEle}
                  onNewEle={setNewEle}
                  onTrimStart={trimStartHere}
                  onTrimEnd={trimEndHere}
                  onDelete={deleteVertex}
                  onPatch={patchVertex}
                  onReset={() => {
                    setPoints(null);
                    setSelVertex(null);
                    setAddEnd(null);
                  }}
                />
                <WaypointManager
                  waypoints={wps}
                  points={pts}
                  color={meta.color}
                  onChange={setWaypoints}
                  addMode={addMode}
                  onToggleAddMode={(v) => {
                    setAddMode(v);
                    if (v) {
                      setPointEdit(false);
                      setAddEnd(null);
                      setSelVertex(null);
                    }
                  }}
                  selected={selectedWp}
                  onSelect={setSelectedWp}
                  autoFocusIndex={selectedWp}
                />
              </div>
            </div>
          )}
        </div>
      )}
    </TabbedEditorDialog>
  );
}

/* ── Section ── */

/* ── کارت مسیر — بازطراحی مطابق سایت مرجع «Path Tile Studio» ── */

/**
 * نمودارِ کوچکِ ارتفاعِ مسیر — دادهٔ واقعیِ همان مسیر (پروفایلِ نمونه‌شده از
 * pointsJson که سرور می‌فرستد). محورِ افقی مثل نمودارِ نقشه (مسافتِ تجمعی)
 * و جهت‌گیری هم مثل همان است، پس شکلش با نمودارِ ارتفاعِ صفحهٔ جزئیات یکی است.
 */
function TrackProfileChart({ profile, uid }: { profile?: number[]; uid: string }) {
  const pts = profile ?? [];
  const n = pts.length;
  const gid = `ap-track-grad-${uid.replace(/[^a-zA-Z0-9_-]/g, "-")}`;

  // بدون دادهٔ ارتفاع — یک خطِ صافِ کم‌رنگ
  if (n < 2) {
    return (
      <svg
        viewBox="0 0 300 60"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-16 w-full"
      >
        <path
          d="M0,52 L300,52"
          fill="none"
          stroke="var(--primary)"
          strokeOpacity="0.3"
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    );
  }

  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = Math.max(max - min, 1);
  const d = pts
    .map(
      (v, i) =>
        `${((i / (n - 1)) * 300).toFixed(1)},${(60 - (0.05 + ((v - min) / span) * 0.9) * 56).toFixed(1)}`
    )
    .join(" L");

  return (
    <svg
      viewBox="0 0 300 60"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="absolute inset-x-0 bottom-0 h-16 w-full"
    >
      <defs>
        <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.45" />
          <stop offset="100%" stopColor="var(--primary)" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <path d={`M0,60 L${d} L300,60 Z`} fill={`url(#${gid})`} />
      <path d={`M${d}`} fill="none" stroke="var(--primary)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** کاشیِ آماری — عددِ درشت + برچسبِ واحد (مثل مرجع). */
function TrackStat({ icon, value, unit }: { icon: ReactNode; value: string; unit: string }) {
  return (
    <div className="rounded-xl bg-muted px-2 py-2 text-center">
      <div className="mb-0.5 flex justify-center text-primary">{icon}</div>
      <div className="text-sm font-bold text-foreground">{value}</div>
      <div className="text-[10px] text-muted-foreground">{unit}</div>
    </div>
  );
}

export function TracksSection() {
  const [uploadOpen, setUploadOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);

  const { data: items, isPending, refetch } = useQuery({
    queryKey: ["admin-tracks"],
    queryFn: () => adminApi<{ items: TrackRow[] }>("/api/admin/tracks").then((d) => d?.items ?? []),
  });

  const needle = q.trim();
  const filtered = useMemo(
    () => {
      const list = items ?? [];
      return needle ? list.filter((t) => t.name.includes(needle) || (t.peakName || "").includes(needle)) : list;
    },
    [items, needle]
  );
  const PAGE_SIZE = 9;
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageRows = filtered.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  const togglePublished = async (t: TrackRow, published: boolean) => {
    const res = await adminApi(`/api/admin/tracks?id=${encodeURIComponent(t.id)}`, { method: "PUT", body: { published } });
    if (!res) return;
    toast.success(published ? `مسیر «${t.name}» منتشر شد.` : `مسیر «${t.name}» از نمایش خارج شد.`);
    void refetch();
  };

  const remove = async (t: TrackRow) => {
    const res = await adminApi<{ fileRemoved?: boolean }>(`/api/admin/tracks?id=${encodeURIComponent(t.id)}`, { method: "DELETE" });
    if (!res) return;
    toast.success(`مسیر «${t.name}» حذف شد.`);
    void refetch();
  };

  if (isPending || !items) return <AdminLoading />;

  return (
    <div className="rounded-2xl border border-line bg-card shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search className="absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => { setQ(e.target.value); setPage(0); }}
              placeholder="جستجوی نام یا قله…"
              className="h-10 w-72 max-w-full pr-9 pl-3 text-sm"
              aria-label="جستجوی مسیر"
            />
          </div>
          <span className="text-sm font-semibold text-foreground">
            {toFa(items.length)} مسیر ثبت شده
            {needle && filtered.length !== items.length ? ` — ${toFa(filtered.length)} نتیجه` : ""}
          </span>
        </div>
        <Button size="sm" className="h-10 gap-1.5 px-4 text-sm font-semibold" onClick={() => setUploadOpen(true)}>
          <Plus className="size-4" />
          بارگذاری مسیر جدید
        </Button>
      </div>

      {items.length === 0 ? (
        <EmptyHint
          icon={RouteIcon}
          title="هنوز مسیری بارگذاری نشده است."
          desc="فایل‌های GPX، KML یا KMZ را بارگذاری کنید تا روی صفحات برنامه‌ها و گزارش‌ها نمایش داده شوند."
        />
      ) : filtered.length === 0 ? (
        <EmptyHint
          icon={RouteIcon}
          title="مسیری با این مشخصات پیدا نشد."
          desc="عبارت جستجو را تغییر دهید."
        />
      ) : (
        <div className="grid gap-4 p-4 sm:grid-cols-2 xl:grid-cols-3">
          {pageRows.map((t) => {
            return (
              <article key={t.id} className="ap-track-card group">
                {/* هدر کارت — نمودارِ ارتفاعِ واقعیِ مسیر + چیپِ وضعیت + بازهٔ ارتفاع */}
                <div className="ap-track-sky relative h-24 overflow-hidden rounded-t-2xl">
                  <TrackProfileChart profile={t.profile} uid={t.id} />
                  <span
                    className={cn(
                      "ap-track-status",
                      t.published ? "ap-track-status-on" : "ap-track-status-off"
                    )}
                  >
                    <span className="size-1.5 rounded-full bg-current" />
                    {t.published ? "منتشر شده" : "پیش‌نویس"}
                  </span>
                  <span className="absolute left-3 top-3 rounded-lg bg-card/85 px-2 py-1 text-[11px] font-medium text-muted-foreground backdrop-blur">
                    <ArrowUpDown className="ml-1 inline size-3" />
                    {faNumber(t.minElevation)} – {faNumber(t.maxElevation)} م
                  </span>
                </div>

                {/* بدنهٔ کارت */}
                <div className="flex flex-1 flex-col gap-4 p-4">
                  <h3 className="line-clamp-2 min-h-[2.75rem] text-[15px] font-bold leading-snug text-foreground">
                    {t.name}
                  </h3>

                  <div className="grid grid-cols-3 gap-2">
                    <TrackStat icon={<RouteIcon className="size-3.5" />} value={toFa(t.distanceKm)} unit="کیلومتر" />
                    <TrackStat
                      icon={<TrendingUp className="size-3.5" />}
                      value={`+${faNumber(t.elevationGain)}`}
                      unit="متر صعود"
                    />
                    <TrackStat icon={<MapPin className="size-3.5" />} value={toFa(t.pointsCount)} unit="نقطه" />
                  </div>

                  <div className="flex min-h-7 flex-wrap gap-1.5">
                    {t.peakName ? (
                      <span className="ap-track-chip ap-track-chip-peak">
                        <Mountain className="size-3" />
                        {t.peakName}
                      </span>
                    ) : null}
                    {t.programSlug ? (
                      <span className="ap-track-chip ap-track-chip-slug" dir="ltr">
                        <Tag className="size-3" />
                        {t.programSlug}
                      </span>
                    ) : null}
                    {t.reportSlug ? (
                      <span className="ap-track-chip ap-track-chip-slug" dir="ltr">
                        <Tag className="size-3" />
                        {t.reportSlug}
                      </span>
                    ) : null}
                  </div>

                  {/* فوتر — کلیدِ انتشار + دکمه‌های عملیات */}
                  <div className="mt-auto flex items-center justify-between border-t border-border pt-3">
                    <button
                      type="button"
                      onClick={() => void togglePublished(t, !t.published)}
                      aria-pressed={t.published}
                      className="flex items-center gap-2 text-xs font-medium text-muted-foreground"
                    >
                      <span className={cn("ap-track-switch", t.published && "ap-track-switch-on")}>
                        <span className="ap-track-switch-dot" />
                      </span>
                      انتشار
                    </button>
                    <div className="ap-track-actions flex gap-1">
                      {t.fileUrl ? (
                        t.fileExists === false ? (
                          <span
                            title="فایل اصلی این مسیر روی سرور یافت نمی‌شود و دانلود آن خطای ۴۰۴ می‌دهد — فایل را دوباره بارگذاری کنید یا در ویرایش، نام فایل را اصلاح کنید."
                            className="inline-flex items-center gap-1 rounded-full bg-bad-tint px-2 py-0.5 text-[10px] font-bold text-bad"
                          >
                            <FileWarning className="size-3" />
                            فایل یافت نشد
                          </span>
                        ) : (
                          <a
                            href={t.fileUrl}
                            download={t.originalName || true}
                            title="دانلود فایل اصلی"
                            aria-label="دانلود فایل اصلی"
                          >
                            <Download className="size-4" />
                          </a>
                        )
                      ) : null}
                      <MiniIconBtn icon={Pencil} title="ویرایش" onClick={() => setEditingId(t.id)} />
                      <span className="ap-track-del">
                        <DeleteButton
                          onConfirm={() => void remove(t)}
                          message={`مسیر «${t.name}» برای همیشه حذف می‌شود و فایل اصلی آن نیز پاک خواهد شد. مطمئنید؟`}
                        />
                      </span>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <AdminPager page={safePage} pageCount={pageCount} total={filtered.length} unit="مسیر" onPage={setPage} />

      {uploadOpen ? (
        <UploadDialog
          onClose={() => setUploadOpen(false)}
          onSaved={() => {
            setUploadOpen(false);
            void refetch();
          }}
        />
      ) : null}
      {editingId ? (
        <TrackEditor
          key={editingId}
          trackId={editingId}
          onClose={() => setEditingId(null)}
          onSaved={() => {
            setEditingId(null);
            void refetch();
          }}
        />
      ) : null}
    </div>
  );
}

/** Linked-track Select shared with the برنامه‌ها / گزارش‌ها editors. */
export function TrackLinkSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const { data } = useQuery({
    queryKey: ["admin-tracks"],
    queryFn: () => adminApi<{ items: TrackRow[] }>("/api/admin/tracks").then((d) => d?.items ?? []),
  });
  const tracks = data ?? [];
  const selected = tracks.find((t) => t.id === value) ?? null;
  return (
    <Field
      label="مسیر Track متصل"
      hint="فایل GPS بارگذاری‌شده در «مسیرها و Trackها» — بالای نقشهٔ نمایشی صفحه جزئیات نشان داده می‌شود."
    >
      <Popover open={open} onOpenChange={setOpen} modal>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            aria-label="انتخاب ترک مسیر"
            className="w-full justify-between font-normal"
          >
            <span className="min-w-0 flex-1 truncate text-right">
              {selected ? selected.name : "— بدون مسیر"}
            </span>
            <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-56 p-0" align="start" dir="rtl">
          <Command dir="rtl">
            <CommandInput placeholder="جستجوی ترک مسیر…" />
            <CommandList className="max-h-64">
              <CommandEmpty>ترکی یافت نشد.</CommandEmpty>
              <CommandGroup>
                <CommandItem value="__none__" onSelect={() => { onChange(""); setOpen(false); }}>
                  <Check className={cn("size-4 shrink-0", !value ? "opacity-100" : "opacity-0")} />
                  <span className="min-w-0 flex-1 truncate text-right">— بدون مسیر</span>
                </CommandItem>
                {tracks.map((t) => (
                  <CommandItem
                    key={t.id}
                    value={`${t.name} ${t.peakName ?? ""}`}
                    onSelect={() => { onChange(t.id); setOpen(false); }}
                  >
                    <Check className={cn("size-4 shrink-0", value === t.id ? "opacity-100" : "opacity-0")} />
                    <span className="min-w-0 flex-1 text-right">
                      <span className="block truncate">{t.name}</span>
                      {t.peakName ? (
                        <span className="block truncate text-[11px] text-smoke">{t.peakName}</span>
                      ) : null}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </Field>
  );
}
