"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Download,
  Flag,
  Loader2,
  MapPin,
  Mountain,
  Pencil,
  Play,
  Plus,
  Route as RouteIcon,
  UploadCloud,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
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
import {
  AdminLoading,
  DeleteButton,
  EmptyHint,
  Field,
  MiniIconBtn,
  NumField,
  TextField,
} from "@/components/admin/admin-ui";
import { adminApi } from "@/components/admin/api";
import { useAdminAuth } from "@/lib/admin-auth-client";
import { TrackMapView, cumulativeKm, haversineM, type TrackMapClickInfo } from "@/components/site/track-map";
import { faNumber, toFa } from "@/lib/fa";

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
  pointsCount: number;
  originalName: string;
  fileType: string;
  fileUrl: string;
  peakName: string;
  programSlug: string;
  reportSlug: string;
  published: boolean;
  featured: boolean;
}

interface TrackRowFull extends TrackRow {
  points: { lat: number; lng: number; ele?: number }[];
  waypoints: TrackWaypoint[];
}

interface MetaForm {
  name: string;
  description: string;
  peakName: string;
  color: string;
  width: number;
  opacity: number;
}

/* ── Shared metadata fields (upload step 2 + edit dialog) ── */

function MetaFields({ f, set }: { f: MetaForm; set: <K extends keyof MetaForm>(k: K, v: MetaForm[K]) => void }) {
  return (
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
  );
}

/* ── Waypoint manager (edit dialog) — افزودن با کلیک روی نقشه ── */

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
      {/* toolbar — افزودن نشانگر با کلیک روی مسیر (بدون ورود مختصات) */}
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
          {addMode ? "حالت افزودن فعال است — روی خط مسیر کلیک کنید" : "افزودن نشانگر روی مسیر"}
        </Button>
        <p className="mt-2 text-[10.5px] leading-5 text-smoke">
          با کلیک روی قسمتی از خط مسیر در نقشه، نزدیک‌ترین نقطهٔ مسیر ثابت می‌شود و نشانگر جدید همان‌جا ثبت می‌گردد؛ سپس می‌توانید نام و نوع آن را همین‌جا ویرایش کنید.
        </p>
      </div>

      {waypoints.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line bg-card p-4 text-center text-xs text-smoke">
          هنوز نقطهٔ راهنما (Waypoint) ثبت نشده است — با کلیک روی خط مسیر در نقشه اضافه کنید.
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

/* ── Upload dialog (2 steps: file → metadata) ── */

function UploadDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [peakName, setPeakName] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploaded, setUploaded] = useState<TrackRow | null>(null);
  const [f, setF] = useState<MetaForm>({ name: "", description: "", peakName: "", color: "#d9364c", width: 4, opacity: 0.9 });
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
      const token = useAdminAuth.getState().token;
      const res = await fetch("/api/admin/tracks", {
        method: "POST",
        headers: { "x-admin-key": token ?? "" },
        body: fd,
      });
      if (res.status === 401) {
        useAdminAuth.getState().clear();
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
      setF((prev) => ({ ...prev, name: item.name, peakName: item.peakName || prev.peakName }));
      toast.success(`فایل مسیر خوانده شد — ${toFa(item.pointsCount)} نقطه و ${faNumber(item.elevationGain)} متر صعود.`);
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
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b border-line bg-sand/60 px-5 py-4 text-right">
          <DialogTitle className="font-display text-xl text-forest-ink">بارگذاری مسیر جدید</DialogTitle>
        </DialogHeader>

        <div className="scrollbar-slim max-h-[66vh] space-y-4 overflow-y-auto px-5 py-4">
          {!uploaded ? (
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
          ) : (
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
          )}
        </div>

        <DialogFooter className="gap-2 border-t border-line bg-sand/60 px-5 py-3 sm:justify-start">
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
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ── Edit dialog: metadata + waypoint manager ── */

function TrackEditor({ trackId, onClose, onSaved }: { trackId: string; onClose: () => void; onSaved: () => void }) {
  const { data, isPending, isError } = useQuery({
    queryKey: ["admin-track", trackId],
    queryFn: () => adminApi<{ item: TrackRowFull }>(`/api/admin/tracks?id=${encodeURIComponent(trackId)}`),
  });

  const [f, setF] = useState<MetaForm | null>(null);
  const [waypoints, setWaypoints] = useState<TrackWaypoint[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [addMode, setAddMode] = useState(false);
  const [selectedWp, setSelectedWp] = useState<number | null>(null);

  if (isPending) return <AdminLoading label="در حال خواندن مسیر…" />;
  if (isError || !data?.item) {
    return (
      <Dialog open onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="max-w-md">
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
  const meta: MetaForm = f ?? { name: item.name, description: item.description, peakName: item.peakName, color: item.color, width: item.width, opacity: item.opacity };
  const wps = waypoints ?? item.waypoints ?? [];
  const set = <K extends keyof MetaForm>(k: K, v: MetaForm[K]) => setF({ ...meta, [k]: v });

  /* کلیک روی خط مسیر در نقشه → نشانگر جدید روی نزدیک‌ترین رأس (چسبیده به مسیر) */
  const handleMapClick = (info: TrackMapClickInfo) => {
    if (!info.near) {
      toast.error("برای افزودن نشانگر، روی خط مسیر کلیک کنید تا به مسیر بچسبد.");
      return;
    }
    if (waypoints == null) return;
    const src = (item.points ?? [])[info.index];
    const next: TrackWaypoint = {
      lat: info.lat,
      lng: info.lng,
      name: `نشانگر ${toFa(wps.length + 1)}`,
      ...(src && typeof src.ele === "number" ? { ele: Math.round(src.ele) } : {}),
    };
    setWaypoints([...wps, next]);
    setSelectedWp(wps.length); // فوراً قابل تغییر نام
  };

  const save = async () => {
    if (!meta.name.trim()) {
      toast.error("نام مسیر الزامی است.");
      return;
    }
    setSaving(true);
    const res = await adminApi(`/api/admin/tracks?id=${encodeURIComponent(item.id)}`, {
      method: "PUT",
      body: { ...meta, waypoints: wps },
    });
    setSaving(false);
    if (!res) return;
    toast.success("تغییرات مسیر ذخیره شد.");
    onSaved();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b border-line bg-sand/60 px-5 py-4 text-right">
          <DialogTitle className="font-display text-xl text-forest-ink">ویرایش مسیر — {item.name}</DialogTitle>
        </DialogHeader>

        <div className="scrollbar-slim max-h-[68vh] space-y-4 overflow-y-auto px-5 py-4">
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

          <MetaFields f={meta} set={set} />

          {/* نقشهٔ واقعی + نشانگرها — افزودن با کلیک روی خط مسیر */}
          <div>
            <h4 className="mb-2 text-sm font-bold text-forest-ink">پیش‌نمایش روی نقشه و نقاط راهنما (Waypointها)</h4>
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_280px]">
              <TrackMapView
                points={item.points ?? []}
                waypoints={wps}
                color={meta.color}
                lineWidth={meta.width * 1.4}
                opacity={meta.opacity}
                name={`نقشهٔ ویرایش مسیر — ${item.name}`}
                height={340}
                showWaypointLabels
                addMode={addMode}
                selectedWaypoint={selectedWp}
                onTrackClick={handleMapClick}
                onWaypointClick={(i) => setSelectedWp((prev) => (prev === i ? null : i))}
              />
              <div className="min-w-0">
                <WaypointManager
                  waypoints={wps}
                  points={item.points ?? []}
                  color={meta.color}
                  onChange={setWaypoints}
                  addMode={addMode}
                  onToggleAddMode={setAddMode}
                  selected={selectedWp}
                  onSelect={setSelectedWp}
                  autoFocusIndex={selectedWp}
                />
              </div>
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2 border-t border-line bg-sand/60 px-5 py-3 sm:justify-start">
          <Button type="button" onClick={save} disabled={saving} className="min-w-36 gap-2">
            {saving ? <Loader2 className="size-4 animate-spin" /> : null}
            ذخیره تغییرات
          </Button>
          <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>
            انصراف
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ── Section ── */

export function TracksSection() {
  const [uploadOpen, setUploadOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const { data: items, isPending, refetch } = useQuery({
    queryKey: ["admin-tracks"],
    queryFn: () => adminApi<{ items: TrackRow[] }>("/api/admin/tracks").then((d) => d?.items ?? []),
  });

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
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5">
        <p className="text-sm font-extrabold text-forest-ink">{toFa(items.length)} مسیر ثبت شده</p>
        <Button size="sm" className="gap-1.5" onClick={() => setUploadOpen(true)}>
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
      ) : (
        <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2 xl:grid-cols-3">
          {items.map((t) => (
            <div key={t.id} className="flex flex-col rounded-2xl border border-line bg-sand/60 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="mt-0.5 size-3.5 shrink-0 rounded-full border-2 border-white shadow" style={{ backgroundColor: t.color }} />
                  <div>
                    <p className="font-bold leading-6 text-forest-ink">{t.name}</p>
                    <p className="text-[11px] text-smoke" dir="ltr">{t.fileType.toUpperCase()} — {t.originalName}</p>
                  </div>
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${t.published ? "bg-ok-tint text-ok" : "bg-ink/8 text-smoke"}`}>
                  {t.published ? "منتشر شده" : "پیش‌نویس"}
                </span>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
                <span className="rounded-full bg-card px-2.5 py-1 font-bold text-forest-ink">≈ {toFa(t.distanceKm)} کیلومتر</span>
                <span className="rounded-full bg-card px-2.5 py-1 font-bold text-forest-ink">+{faNumber(t.elevationGain)} متر صعود</span>
                <span className="rounded-full bg-card px-2.5 py-1 font-bold text-forest-ink">{toFa(t.pointsCount)} نقطه</span>
                <span className="rounded-full bg-card px-2.5 py-1 text-smoke">{faNumber(t.minElevation)}–{faNumber(t.maxElevation)} متر</span>
              </div>

              {(t.peakName || t.programSlug || t.reportSlug) && (
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                  {t.peakName ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-forest-tint px-2.5 py-1 font-bold text-forest-ink">
                      <Mountain className="size-3" />
                      {t.peakName}
                    </span>
                  ) : null}
                  {t.programSlug ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-sun-tint px-2.5 py-1 text-[#a8760c]" dir="ltr">
                      <RouteIcon className="size-3" />
                      {t.programSlug}
                    </span>
                  ) : null}
                  {t.reportSlug ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-lake-tint px-2.5 py-1 text-lake" dir="ltr">
                      <MapPin className="size-3" />
                      {t.reportSlug}
                    </span>
                  ) : null}
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center gap-1 border-t border-line pt-3">
                <div className="flex items-center gap-2 pl-2">
                  <Switch checked={t.published} onCheckedChange={(v) => void togglePublished(t, v)} aria-label="انتشار مسیر" />
                  <span className="text-[11px] font-bold text-smoke">انتشار</span>
                </div>
                <div className="mr-auto flex items-center gap-1">
                  {t.fileUrl ? (
                    <a
                      href={t.fileUrl}
                      download={t.originalName || true}
                      title="دانلود فایل اصلی"
                      aria-label="دانلود فایل اصلی"
                      className="inline-flex size-8 items-center justify-center rounded-lg text-smoke transition-colors hover:bg-forest-tint hover:text-forest-ink"
                    >
                      <Download className="size-4" />
                    </a>
                  ) : null}
                  <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setEditingId(t.id)}>
                    <Pencil className="size-3.5" />
                    ویرایش
                  </Button>
                  <DeleteButton onConfirm={() => void remove(t)} message={`مسیر «${t.name}» برای همیشه حذف می‌شود و فایل اصلی آن نیز پاک خواهد شد. مطمئنید؟`} />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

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
  const { data } = useQuery({
    queryKey: ["admin-tracks"],
    queryFn: () => adminApi<{ items: TrackRow[] }>("/api/admin/tracks").then((d) => d?.items ?? []),
  });
  const tracks = data ?? [];
  return (
    <Field
      label="مسیر Track متصل"
      hint="فایل GPS بارگذاری‌شده در «مسیرها و Trackها» — بالای نقشهٔ نمایشی صفحه جزئیات نشان داده می‌شود."
    >
      <Select value={value || "none"} onValueChange={(v) => onChange(v === "none" ? "" : v)} dir="rtl">
        <SelectTrigger className="w-full">
          <SelectValue placeholder="— بدون مسیر" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="none">— بدون مسیر</SelectItem>
          {tracks.map((t) => (
            <SelectItem key={t.id} value={t.id}>
              {t.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}
