"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Compass, Download, Eye, EyeOff, MapPin, Mountain, Route } from "lucide-react";
import { Button } from "@/components/ui/button";
import { faNumber, toFa } from "@/lib/fa";
import { cn } from "@/lib/utils";
import type { ParkingLocation } from "@/lib/types";
import {
  TrackMapView,
  cumulativeKm,
  elevationArray,
  haversineM,
  orientAscend,
} from "@/components/site/track-map";

/**
 * TrackView — رندر مسیر واقعی GPS (صفحهٔ قله، برنامه و گزارش سفر).
 *
 * - پیش از کلیک کاربر: پیش‌نمایش برداریِ واضح (بدون تارشدگی و بدون هیچ درخواست
 *   کاشی به OpenStreetMap) با طرح واقعی مسیر، منحنی توپوگرافی، پروفایل کوچک
 *   ارتفاع و آمار عددیِ ساختاریافته — اسکرول سریع و بدون مصرف ترافیک اضافه.
 * - پس از کلیک «نمایش نقشه و نمودار ارتفاع»: نقشهٔ تعاملی کامل + نمودار ارتفاع
 *   دوطرفه (همگام‌سازی هاور بین نمودار و نقشه) + دکمهٔ «بستن نقشه» برای بازگشت
 *   به حالت فشرده.
 */

export interface TrackPoint {
  lat: number;
  lng: number;
  ele?: number;
  t?: string;
}

export interface TrackWaypoint {
  lat: number;
  lng: number;
  name: string;
  type?: string;
  ele?: number;
}

export interface TrackData {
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
  startElevation: number;
  endElevation: number;
  durationMin: number;
  /** مسافت مبدأ تا قله (km) — وقتی صفر باشد نمایش داده نمی‌شود */
  distanceToSummitKm?: number;
  /** مسافت برگشت (km) */
  returnDistanceKm?: number;
  /** ارتفاع قله (متر) */
  summitElevation?: number;
  /** اختلاف ارتفاع قله تا نقطهٔ شروع (متر) */
  elevationFromStart?: number;
  pointsCount: number;
  points: TrackPoint[];
  waypoints: TrackWaypoint[];
  /** مختصات محل پارک خودرو — اگر ثبت شده باشد، دکمه‌های ناوبری نمایش داده می‌شوند */
  parkingLocation?: ParkingLocation | null;
  fileUrl: string;
  fileType: string;
  originalName: string;
}

/* ── helpers ── */

/** «۱۲٫۴» — ارقام فارسی با ممیز فارسی */
function faDecimal(n: number): string {
  return toFa(n.toFixed(1).replace(/\.0$/, "").replace(".", "٫"));
}

/** نزدیک‌ترین اندیس `cum` به مقدار هدف (جستجوی دودویی) */
function nearestIndex(cum: number[], target: number): number {
  let lo = 0;
  let hi = cum.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] < target) lo = mid + 1;
    else hi = mid;
  }
  if (lo > 0 && Math.abs(cum[lo - 1] - target) < Math.abs(cum[lo] - target)) lo -= 1;
  return lo;
}

function formatDuration(durationMin: number): string {
  if (!(durationMin > 0)) return "";
  if (durationMin >= 60) {
    const h = Math.floor(durationMin / 60);
    const m = durationMin % 60;
    return `${toFa(h)} ساعت${m ? ` و ${toFa(m)} دقیقه` : ""}`;
  }
  return `${toFa(durationMin)} دقیقه`;
}

/* ── پیش‌نمایش برداری مسیر در حالت بسته (بدون تارشدگی و بدون لود کاشی OSM) ── */

function computePreviewGeometry(points: TrackPoint[], startElevation: number) {
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  const valid: TrackPoint[] = [];

  const stride = Math.max(1, Math.ceil(points.length / 260));
  for (let i = 0; i < points.length; i += stride) {
    const p = points[i];
    if (!Number.isFinite(p?.lat) || !Number.isFinite(p?.lng)) continue;
    valid.push(p);
    minLat = Math.min(minLat, p.lat);
    maxLat = Math.max(maxLat, p.lat);
    minLng = Math.min(minLng, p.lng);
    maxLng = Math.max(maxLng, p.lng);
  }
  const lastRaw = points[points.length - 1];
  if (lastRaw && Number.isFinite(lastRaw.lat) && Number.isFinite(lastRaw.lng) && valid[valid.length - 1] !== lastRaw) {
    valid.push(lastRaw);
    minLat = Math.min(minLat, lastRaw.lat);
    maxLat = Math.max(maxLat, lastRaw.lat);
    minLng = Math.min(minLng, lastRaw.lng);
    maxLng = Math.max(maxLng, lastRaw.lng);
  }

  const VW = 720;
  const VH = 220;
  const PAD_X = 68;
  const PAD_Y = 30;
  const midLat = ((minLat + maxLat) / 2) * (Math.PI / 180);
  const lngScale = Math.max(0.25, Math.cos(midLat));
  const rawW = Math.max((maxLng - minLng) * lngScale, 0.002);
  const rawH = Math.max(maxLat - minLat, 0.002);

  const availW = VW - PAD_X * 2;
  const availH = VH - PAD_Y * 2;
  const scale = Math.min(availW / rawW, availH / rawH);
  const drawW = rawW * scale;
  const drawH = rawH * scale;
  const offsetX = PAD_X + (availW - drawW) / 2;
  const offsetY = PAD_Y + (availH - drawH) / 2;

  const projPts = valid.map((p) => ({
    x: offsetX + ((p.lng - minLng) * lngScale) * scale,
    y: offsetY + (maxLat - p.lat) * scale,
  }));

  const routePath = projPts
    .map((pt, i) => `${i === 0 ? "M" : "L"}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
    .join(" ");

  const eles = elevationArray(valid, startElevation);
  let summitIdx = 0;
  for (let i = 1; i < eles.length; i++) {
    if (eles[i] > eles[summitIdx]) summitIdx = i;
  }
  const startPt = projPts[0];
  const summitPt = projPts[summitIdx] ?? projPts[projPts.length - 1];

  // مینی پروفایل ارتفاع در پس‌زمینهٔ لبهٔ پایین (۰–۱۰۰٪ عرض)
  const eMin = Math.min(...eles);
  const eSpan = Math.max(Math.max(...eles) - eMin, 1);
  const eleStep = Math.max(1, Math.floor(eles.length / 72));
  const eleCoords: { x: number; y: number }[] = [];
  for (let i = 0; i < eles.length; i += eleStep) {
    const t = eles.length > 1 ? i / (eles.length - 1) : 0;
    const ey = VH - 8 - ((eles[i] - eMin) / eSpan) * 42;
    eleCoords.push({ x: t * VW, y: ey });
  }
  if (eles.length > 1) {
    const lastEle = eles[eles.length - 1];
    eleCoords.push({ x: VW, y: VH - 8 - ((lastEle - eMin) / eSpan) * 42 });
  }
  const eleLine = eleCoords
    .map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(" ");
  const eleArea = eleCoords.length >= 2 ? `${eleLine} L${VW},${VH} L0,${VH} Z` : "";

  return { VW, VH, routePath, startPt, summitPt, eleLine, eleArea };
}

function TrackCollapsedPreview({
  track,
  points,
  showProfile,
  compact,
  onReveal,
}: {
  track: TrackData;
  points: TrackPoint[];
  showProfile: boolean;
  compact: boolean;
  onReveal: () => void;
}) {
  const uid = useId().replace(/:/g, "");
  const geom = useMemo(
    () => computePreviewGeometry(points, track.startElevation),
    [points, track.startElevation]
  );

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl border border-line/80 bg-gradient-to-br from-[#eef6fb] via-[#f8fbfd] to-[#e9f2f7] dark:from-[#0e1e31] dark:via-[#112034] dark:to-[#13263d]",
        compact ? "min-h-[195px]" : "min-h-[220px]"
      )}
    >
      {/* بوم برداری توپوگرافی و رد مسیر واقعی — کاملاً واضح، بدون blur و بدون بارگذاری کاشی */}
      <svg
        viewBox={`0 0 ${geom.VW} ${geom.VH}`}
        preserveAspectRatio="xMidYMid slice"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`prev-ele-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--sky-brand)" stopOpacity="0.16" />
            <stop offset="100%" stopColor="var(--sky-brand)" stopOpacity="0.02" />
          </linearGradient>
          <pattern id={`prev-grid-${uid}`} width="48" height="48" patternUnits="userSpaceOnUse">
            <path
              d="M 48 0 L 0 0 0 48"
              fill="none"
              stroke="var(--sky-brand)"
              strokeOpacity="0.09"
              strokeWidth="1"
            />
          </pattern>
        </defs>

        <rect width={geom.VW} height={geom.VH} fill={`url(#prev-grid-${uid})`} />

        {/* خطوط هم‌تراز توپوگرافی پس‌زمینه */}
        {geom.summitPt ? (
          <g fill="none" stroke="var(--forest-ink)" strokeOpacity="0.1">
            <ellipse cx={geom.summitPt.x} cy={geom.summitPt.y} rx="140" ry="62" strokeWidth="1" strokeDasharray="5 5" />
            <ellipse cx={geom.summitPt.x} cy={geom.summitPt.y} rx="92" ry="42" strokeWidth="1" />
            <ellipse cx={geom.summitPt.x} cy={geom.summitPt.y} rx="46" ry="22" strokeWidth="1" />
          </g>
        ) : null}

        {/* سایه‌نمای ارتفاع در لبهٔ پایین */}
        {geom.eleArea ? (
          <>
            <path d={geom.eleArea} fill={`url(#prev-ele-${uid})`} />
            <path
              d={geom.eleLine}
              fill="none"
              stroke="var(--sky-brand)"
              strokeOpacity="0.28"
              strokeWidth="1.5"
            />
          </>
        ) : null}

        {/* رد مسیر واقعی GPX */}
        {geom.routePath ? (
          <g>
            <path
              d={geom.routePath}
              fill="none"
              stroke="var(--card)"
              strokeOpacity="0.92"
              strokeWidth="6.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d={geom.routePath}
              fill="none"
              stroke={track.color || "#d9364c"}
              strokeOpacity="0.72"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        ) : null}

        {/* نقاط شروع و قله روی پیش‌نمایش برداری */}
        {geom.startPt ? (
          <circle
            cx={geom.startPt.x}
            cy={geom.startPt.y}
            r="5.5"
            fill="#16a34a"
            stroke="var(--card)"
            strokeWidth="2.5"
          />
        ) : null}
        {geom.summitPt ? (
          <g transform={`translate(${geom.summitPt.x}, ${geom.summitPt.y})`}>
            <circle r="11" fill="#E8A838" fillOpacity="0.2" />
            <circle r="5.5" fill="#991b1b" stroke="var(--card)" strokeWidth="2.5" />
          </g>
        ) : null}
      </svg>

      {/* برچسب کوچک نوع پیش‌نمایش در گوشه بالا-چپ */}
      <div className="pointer-events-none relative z-10 flex items-center justify-between px-4 pt-3">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-forest-ink/75">
          <Compass className="size-3.5 text-sky-brand" aria-hidden="true" />
          طرح برداری مسیر واقعی
        </span>
        {track.waypoints?.length > 0 ? (
          <span className="text-[11px] font-medium text-smoke tabular-nums">
            {toFa(track.waypoints.length)} نقطهٔ شاخص مسیر
          </span>
        ) : null}
      </div>

      {/* کارت مرکزی دعوت به باز کردن نقشه — بدون تارشدگی پشت‌سر، خوانا و شفاف */}
      <div className="relative z-10 flex min-h-[168px] flex-col items-center justify-center px-4 py-6">
        <div className="flex max-w-md flex-col items-center rounded-2xl border border-line bg-card/92 px-5 py-4 text-center shadow-panel backdrop-blur-xs">
          <Button
            type="button"
            onClick={onReveal}
            className="h-11 cursor-pointer gap-2 rounded-xl bg-sky-brand px-5 text-sm font-bold text-white shadow-card transition-colors hover:bg-sky-brand/90"
          >
            <Eye className="size-4" aria-hidden="true" />
            {showProfile ? "نمایش نقشه تعاملی و نمودار ارتفاع" : "نمایش نقشه تعاملی مسیر"}
          </Button>
          <p className="mt-2.5 text-[11.5px] leading-5 text-smoke">
            کاشی‌های نقشه تنها با کلیک شما بارگذاری می‌شوند تا اسکرول صفحه سریع و سبک بماند.
          </p>
        </div>
      </div>
    </div>
  );
}

/* ── elevation profile computation ── */

const PP = { top: 28, right: 26, bottom: 44, left: 62 };

function computeProfile(
  points: TrackPoint[],
  waypoints: TrackWaypoint[],
  startElevation: number,
  durationMin: number,
  PW: number,
  PH: number
) {
  const cumKm = cumulativeKm(points);
  const totalKm = Math.max(cumKm[cumKm.length - 1] ?? 0, 0.01);

  const eles = elevationArray(points, startElevation);
  const eMin = Math.min(...eles);
  const eMax = Math.max(...eles);
  let maxEleIdx = 0;
  for (let i = 1; i < eles.length; i++) if (eles[i] > eles[maxEleIdx]) maxEleIdx = i;

  const span = Math.max(eMax - eMin, 100);
  const padStep = span > 1500 ? 200 : 100;
  const yMin = Math.max(0, Math.floor((eMin - padStep * 0.4) / padStep) * padStep);
  const yMax = Math.ceil((eMax + padStep * 0.5) / padStep) * padStep || yMin + 200;

  const innerPW = PW - PP.left - PP.right;
  const innerPH = PH - PP.top - PP.bottom;
  const px = (km: number) => PP.left + (km / totalKm) * innerPW;
  const py = (ele: number) => PP.top + innerPH - ((ele - yMin) / Math.max(yMax - yMin, 1)) * innerPH;

  const profilePts = points.map((p, i) => ({
    x: px(cumKm[i]),
    y: py(eles[i]),
    km: cumKm[i],
    ele: eles[i],
  }));

  const line = profilePts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const area = `${line} L${profilePts[profilePts.length - 1].x.toFixed(1)},${PP.top + innerPH} L${profilePts[0].x.toFixed(1)},${PP.top + innerPH} Z`;

  const gridStep = yMax - yMin > 3000 ? 1000 : yMax - yMin > 1200 ? 500 : yMax - yMin > 500 ? 250 : 100;
  const gridAlts: number[] = [];
  for (let a = Math.ceil(yMin / gridStep) * gridStep; a <= yMax; a += gridStep) gridAlts.push(a);

  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({
    t,
    km: totalKm * t,
    x: PP.left + t * innerPW,
  }));

  const summitAtEnd =
    maxEleIdx >= points.length - Math.max(3, points.length * 0.02) || eles[eles.length - 1] >= eMax - 25;
  const summit = {
    idx: maxEleIdx,
    px: profilePts[maxEleIdx].x,
    py: profilePts[maxEleIdx].y,
    ele: eles[maxEleIdx],
    km: cumKm[maxEleIdx],
  };

  // نگاشت نقاط شاخص روی نمودار ارتفاع (نزدیک‌ترین نقطه از ترک)
  const chartWaypoints = (waypoints ?? [])
    .filter((w) => Number.isFinite(w?.lat) && Number.isFinite(w?.lng))
    .map((w) => {
      let bestIdx = 0;
      let bestD = Infinity;
      for (let i = 0; i < points.length; i += Math.max(1, Math.floor(points.length / 250))) {
        const d = haversineM(points[i], w);
        if (d < bestD) {
          bestD = d;
          bestIdx = i;
        }
      }
      return {
        name: w.name,
        idx: bestIdx,
        x: profilePts[bestIdx].x,
        y: profilePts[bestIdx].y,
        ele: typeof w.ele === "number" ? w.ele : eles[bestIdx],
        distM: bestD,
      };
    })
    .filter((w) => w.distM <= 1500);

  return {
    cumKm,
    totalKm,
    eles,
    eMin,
    eMax,
    profilePts,
    line,
    area,
    gridAlts,
    xTicks,
    yMin,
    yMax,
    innerPW,
    innerPH,
    summit,
    summitAtEnd,
    chartWaypoints,
    durationLabel: formatDuration(durationMin),
    maxEleIdx,
  };
}

/** محاسبهٔ درصد شیب محلی اطراف یک نقطه برای نمایش دقیق‌تر هنگام هاور روی نمودار */
function localSlopePercent(cumKm: number[], eles: number[], idx: number): number | null {
  const n = cumKm.length;
  if (n < 3) return null;
  const i0 = Math.max(0, idx - 3);
  const i1 = Math.min(n - 1, idx + 3);
  const dxM = (cumKm[i1] - cumKm[i0]) * 1000;
  if (dxM < 25) return null;
  const dyM = eles[i1] - eles[i0];
  return Math.round((dyM / dxM) * 100);
}

/* ── parking navigation buttons ── */

function ParkingNavButtons({ loc }: { loc: ParkingLocation }) {
  const { lat, lng } = loc;
  const links = [
    {
      key: "neshan",
      label: "مسیریابی با نشان",
      icon: "/icons/nav/neshan.png",
      href: `https://nshn.ir/maps?destination=${lat},${lng}&type=drive`,
    },
    {
      key: "balad",
      label: "مسیریابی با بلد",
      icon: "/icons/nav/balad.png",
      href: `https://balad.ir/location?latitude=${lat}&longitude=${lng}&zoom=16.5`,
    },
    {
      key: "google",
      label: "مسیریابی با Google Maps",
      icon: "/icons/nav/google-maps.png",
      href: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`,
    },
  ];
  return (
    <div className="border-t border-line px-4 py-3.5 md:px-5">
      <p className="mb-2 text-[11px] font-bold text-forest-ink">مسیریابی تا محل پارک خودرو</p>
      <div className="flex flex-wrap gap-2">
        {links.map((l) => (
          <a
            key={l.key}
            href={l.href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-w-[140px] flex-1 items-center justify-center gap-2 rounded-xl border border-line bg-card px-3 py-2 text-xs font-bold text-forest-ink transition-colors hover:border-forest hover:bg-forest-tint"
          >
            <img src={l.icon} alt="" className="size-5 shrink-0 object-contain" />
            <span>{l.label}</span>
          </a>
        ))}
      </div>
      <p className="mt-1.5 text-[10.5px] text-smoke">
        با کلیک روی هر گزینه، اپلیکیشن نقشه باز شده و مقصد روی مختصات پارکینگ تنظیم می‌شود.
      </p>
    </div>
  );
}

/* ── component ── */

export function TrackView({
  track,
  size = "full",
  showProfile = true,
}: {
  track: TrackData;
  size?: "full" | "compact";
  /** نمودار ارتفاع — در درون‌ریزی محتوا (RichHtml) خاموش می‌شود */
  showProfile?: boolean;
}) {
  const compact = size === "compact";
  const uid = useId().replace(/:/g, "");
  const [hovered, setHovered] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const profWrapRef = useRef<HTMLDivElement | null>(null);
  const [profW, setProfW] = useState(0);

  const points = track.points ?? [];
  const PH = compact ? 205 : 248;
  const mapH = compact ? 380 : 440;

  const oriented = useMemo(() => orientAscend(points), [points]);
  const hasProfile = oriented.length >= 2;

  /* اندازه‌گیری دقیق عرض بوم نمودار پس از باز شدن (۱:۱ پیکسل بدون کشیدگی فونت) */
  useEffect(() => {
    if (!revealed || !showProfile) return;
    const el = profWrapRef.current;
    if (!el) return;
    const measure = () => {
      const w = Math.round(el.getBoundingClientRect().width);
      if (w > 0) setProfW((prev) => (prev === w ? prev : w));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [hasProfile, revealed, showProfile]);

  const PW = profW || 680;
  const prof = useMemo(
    () =>
      oriented.length >= 2
        ? computeProfile(oriented, track.waypoints ?? [], track.startElevation, track.durationMin, PW, PH)
        : null,
    [oriented, track.waypoints, track.startElevation, track.durationMin, PW, PH]
  );

  if (!prof) {
    return (
      <div className="rounded-2xl border border-dashed border-line bg-card p-8 text-center text-sm text-smoke">
        دادهٔ مسیر برای نمایش کافی نیست.
      </div>
    );
  }

  const hp = hovered !== null ? prof.profilePts[hovered] : null;
  const hpSlope = hovered !== null ? localSlopePercent(prof.cumKm, prof.eles, hovered) : null;
  const hpY = hp ? hp.y : 0;

  /* همگام‌سازی هاور نمودار با مارکر روی نقشه */
  const moveProfile = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const vx = e.clientX - rect.left;
    const t = Math.min(1, Math.max(0, (vx - PP.left) / (PW - PP.left - PP.right)));
    setHovered(nearestIndex(prof.cumKm, t * prof.totalKm));
  };

  const stats: { label: string; value: string; accent?: "gain" | "loss" | "summit" }[] = [
    { label: "مسافت کل", value: `${faDecimal(track.distanceKm)} کیلومتر` },
    ...(track.distanceToSummitKm
      ? [{ label: "مسافت تا قله", value: `${faDecimal(track.distanceToSummitKm)} کیلومتر` }]
      : []),
    ...(track.returnDistanceKm
      ? [{ label: "مسافت برگشت", value: `${faDecimal(track.returnDistanceKm)} کیلومتر` }]
      : []),
    {
      label: track.summitElevation ? "بازهٔ ارتفاعی" : "کمینه تا بیشینه",
      value: `${faNumber(track.minElevation)} تا ${faNumber(track.summitElevation || track.maxElevation)} متر`,
      accent: "summit",
    },
    ...(track.elevationFromStart
      ? [{ label: "اختلاف ارتفاع صعود", value: `+${faNumber(track.elevationFromStart)} متر`, accent: "gain" as const }]
      : []),
    { label: "مجموع صعود", value: `+${faNumber(track.elevationGain)} متر`, accent: "gain" },
    { label: "مجموع فرود", value: `${faNumber(track.elevationLoss)} متر`, accent: "loss" },
    ...(prof.durationLabel ? [{ label: "زمان تقریبی", value: prof.durationLabel }] : []),
  ];

  const metaParts = [
    track.fileType ? track.fileType.toUpperCase() : null,
    `≈ ${faDecimal(track.distanceKm)} کیلومتر`,
    track.pointsCount > 0 ? `${toFa(track.pointsCount)} نقطه` : null,
  ].filter(Boolean);

  const summitAnchor: "start" | "middle" | "end" =
    prof.summit.px > PW - 115 ? "end" : prof.summit.px < 115 ? "start" : "middle";

  // جلوگیری از بیرون‌زدن چیپ tooltip در لبه‌های چپ و راست نمودار
  const clampedTipX = hp ? Math.min(Math.max(hp.x, 115), Math.max(115, PW - 115)) : 0;

  return (
    <figure
      className="overflow-hidden rounded-3xl border border-line bg-card shadow-card"
      role="img"
      aria-label={`مسیر واقعی ثبت‌شده — ${track.name}`}
    >
      {/* سربرگ واحد کارت مسیر */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line/70 px-4 py-3.5 md:px-5">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-extrabold text-forest-ink md:text-[15px]">
            <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-forest-tint text-sky-brand">
              <MapPin className="size-4" aria-hidden="true" />
            </span>
            <span className="truncate">{track.name}</span>
          </div>
          {metaParts.length > 0 ? (
            <p className="mt-1 flex flex-wrap items-center gap-1.5 ps-10 text-xs font-medium text-smoke tabular-nums">
              {metaParts.map((part, idx) => (
                <span key={String(part)} className="inline-flex items-center gap-1.5">
                  {idx > 0 ? <span aria-hidden="true">·</span> : null}
                  <span>{part}</span>
                </span>
              ))}
            </p>
          ) : null}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {revealed ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setHovered(null);
                setRevealed(false);
              }}
              className="h-9 cursor-pointer gap-1.5 rounded-xl border-line px-3 text-xs font-bold text-forest-ink hover:border-sky-brand/40 hover:bg-forest-tint/60"
            >
              <EyeOff className="size-3.5" aria-hidden="true" />
              بستن نقشه
            </Button>
          ) : null}
          {track.fileUrl ? (
            <a
              href={track.fileUrl}
              download={track.originalName || true}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line bg-card px-3 text-xs font-bold text-forest-ink transition-colors hover:border-forest hover:bg-forest-tint"
            >
              <Download className="size-3.5" aria-hidden="true" />
              دانلود فایل GPS
            </a>
          ) : null}
        </div>
      </div>

      {track.description ? (
        <p className="px-4 pt-3 text-xs leading-6 text-smoke md:px-5">{track.description}</p>
      ) : null}

      {/* بدنه اصلی: حالت بسته (پیش‌نمایش برداری واضح) یا حالت باز (نقشه واقعی + نمودار پیشرفته ارتفاع) */}
      <div className="p-3.5 md:p-4">
        {!revealed ? (
          <TrackCollapsedPreview
            track={track}
            points={oriented}
            showProfile={showProfile}
            compact={compact}
            onReveal={() => setRevealed(true)}
          />
        ) : (
          <div className="space-y-4">
            {/* نقشه واقعی OpenStreetMap + خط مسیر کادر سفیددار */}
            <TrackMapView
              points={oriented}
              waypoints={track.waypoints ?? []}
              color={track.color}
              lineWidth={track.width * 1.4}
              opacity={track.opacity}
              name={`نقشهٔ مسیر — ${track.name}`}
              height={mapH}
              loadTiles={revealed}
              hoveredIndex={showProfile ? hovered : null}
              onHoverIndex={showProfile ? setHovered : undefined}
              hoverLabel={showProfile ? (i) => <>ارتفاع: {faNumber(prof.eles[i] ?? 0)} متر</> : undefined}
            />

            {/* نمودار تعاملی ارتفاع */}
            {showProfile ? (
              <div className="rounded-2xl border border-line bg-sand/30 p-3.5 md:p-4 dark:bg-card/60">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-forest-ink">
                      <Mountain className="size-4 text-sky-brand" aria-hidden="true" />
                      پروفایل ارتفاع مسیر
                    </span>
                    <span className="text-[11px] font-medium text-smoke tabular-nums">
                      کمینه {faNumber(prof.eMin)} م · بیشینه {faNumber(prof.eMax)} م
                    </span>
                  </div>
                  <div className="text-[11px] font-semibold text-forest-ink tabular-nums" role="status">
                    {hp ? (
                      <span className="inline-flex flex-wrap items-center gap-2">
                        <span>ارتفاع: {faNumber(hp.ele)} متر</span>
                        <span aria-hidden="true">·</span>
                        <span>فاصله: {faDecimal(hp.km)} کیلومتر</span>
                        {hpSlope !== null ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className={hpSlope >= 0 ? "text-ok" : "text-warn"}>
                              شیب: {hpSlope > 0 ? `+${toFa(hpSlope)}٪` : `${toFa(hpSlope)}٪`}
                            </span>
                          </>
                        ) : null}
                      </span>
                    ) : (
                      <span className="font-normal text-smoke">
                        نشانگر را روی نمودار بکشید تا موقعیت متناظر روی نقشه مشخص شود
                      </span>
                    )}
                  </div>
                </div>

                <div ref={profWrapRef} className="relative">
                  <svg
                    viewBox={`0 0 ${PW} ${PH}`}
                    width="100%"
                    height={PH}
                    className="cursor-crosshair touch-none select-none"
                    onPointerMove={moveProfile}
                    onPointerLeave={() => setHovered(null)}
                  >
                    <defs>
                      <linearGradient id={`tv-grad-${uid}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--sky-brand)" stopOpacity="0.42" />
                        <stop offset="55%" stopColor="var(--lake)" stopOpacity="0.16" />
                        <stop offset="100%" stopColor="var(--lake)" stopOpacity="0.01" />
                      </linearGradient>
                    </defs>

                    {/* خطوط افقی شبکه + برچسب ارتفاع */}
                    {prof.gridAlts.map((alt) => {
                      const y =
                        PP.top +
                        prof.innerPH -
                        ((alt - prof.yMin) / Math.max(prof.yMax - prof.yMin, 1)) * prof.innerPH;
                      return (
                        <g key={alt}>
                          <line
                            x1={PP.left}
                            x2={PW - PP.right}
                            y1={y}
                            y2={y}
                            stroke="var(--chart-grid)"
                            strokeDasharray="4 6"
                            strokeWidth="1"
                          />
                          <text
                            x={PP.left - 10}
                            y={y + 4}
                            fontSize="11.5"
                            fill="var(--smoke)"
                            fontFamily="Vazirmatn"
                            textAnchor="end"
                          >
                            {faNumber(alt)}
                          </text>
                        </g>
                      );
                    })}

                    {/* خطوط عمودی مرجع مسافت */}
                    {prof.xTicks.slice(1, -1).map(({ t, x }) => (
                      <line
                        key={`xg-${t}`}
                        x1={x}
                        x2={x}
                        y1={PP.top}
                        y2={PH - PP.bottom}
                        stroke="var(--chart-grid)"
                        strokeOpacity="0.55"
                        strokeDasharray="2 6"
                        strokeWidth="1"
                      />
                    ))}

                    {/* خط عمودی شاخص قله تا کف محور */}
                    <line
                      x1={prof.summit.px}
                      y1={prof.summit.py}
                      x2={prof.summit.px}
                      y2={PH - PP.bottom}
                      stroke="#E8A838"
                      strokeOpacity="0.45"
                      strokeDasharray="3 4"
                      strokeWidth="1.2"
                    />

                    {/* مساحت و خط پروفایل */}
                    <path d={prof.area} fill={`url(#tv-grad-${uid})`} />
                    <path
                      d={prof.line}
                      fill="none"
                      stroke="var(--sky-brand)"
                      strokeWidth="2.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />

                    {/* نقاط شاخص مسیر روی نمودار (Waypoints) */}
                    {prof.chartWaypoints.map((w, idx) => (
                      <g key={`cwp-${idx}`}>
                        <circle
                          cx={w.x}
                          cy={w.y}
                          r="3.8"
                          fill="var(--card)"
                          stroke="var(--forest-ink)"
                          strokeWidth="1.8"
                        />
                      </g>
                    ))}

                    {/* نقطه شروع */}
                    <circle
                      cx={prof.profilePts[0].x}
                      cy={prof.profilePts[0].y}
                      r="4.2"
                      fill="#16a34a"
                      stroke="var(--card)"
                      strokeWidth="2"
                    />

                    {/* نشانگر قله (بیشترین ارتفاع) */}
                    <g>
                      <circle
                        cx={prof.summit.px}
                        cy={prof.summit.py}
                        r="5"
                        fill="#991b1b"
                        stroke="var(--card)"
                        strokeWidth="2"
                      />
                      <text
                        x={prof.summit.px}
                        y={Math.max(15, prof.summit.py - 11)}
                        fontSize="11.5"
                        fontWeight="800"
                        fill="var(--forest-ink)"
                        fontFamily="Vazirmatn"
                        textAnchor={summitAnchor}
                      >
                        ▲ قله · {faNumber(prof.summit.ele)} م
                      </text>
                    </g>

                    {/* محور افقی و برچسب‌های مسافت */}
                    {prof.xTicks.map(({ t, km, x }) => (
                      <text
                        key={t}
                        x={x}
                        y={PH - 14}
                        fontSize="11"
                        fill="var(--smoke)"
                        fontFamily="Vazirmatn"
                        textAnchor="middle"
                      >
                        {faDecimal(km)}
                      </text>
                    ))}
                    <text
                      x={PP.left + prof.innerPW / 2}
                      y={PH - 30}
                      fontSize="10.5"
                      fill="var(--smoke)"
                      fontFamily="Vazirmatn"
                      textAnchor="middle"
                    >
                      فاصله (کیلومتر)
                    </text>
                    <text
                      x={PP.left - 10}
                      y={14}
                      fontSize="10.5"
                      fill="var(--smoke)"
                      fontFamily="Vazirmatn"
                      textAnchor="end"
                    >
                      ارتفاع (متر)
                    </text>

                    {/* خط پایه */}
                    <line
                      x1={PP.left}
                      x2={PW - PP.right}
                      y1={PH - PP.bottom}
                      y2={PH - PP.bottom}
                      stroke="var(--line)"
                      strokeWidth="1.5"
                    />

                    {/* راهنمای متقاطع هاور */}
                    {hp ? (
                      <g>
                        <line
                          x1={PP.left}
                          y1={hpY}
                          x2={PW - PP.right}
                          y2={hpY}
                          stroke="#E8A838"
                          strokeOpacity="0.45"
                          strokeWidth="1"
                          strokeDasharray="3 4"
                        />
                        <line
                          x1={hp.x}
                          y1={PP.top}
                          x2={hp.x}
                          y2={PH - PP.bottom}
                          stroke="#E8A838"
                          strokeWidth="1.5"
                          strokeDasharray="4 3"
                        />
                        <circle
                          cx={hp.x}
                          cy={hpY}
                          r="8"
                          fill="#E8A838"
                          fillOpacity="0.22"
                        />
                        <circle
                          cx={hp.x}
                          cy={hpY}
                          r="5"
                          fill="#E8A838"
                          stroke="var(--card)"
                          strokeWidth="2.2"
                        />
                      </g>
                    ) : null}
                  </svg>

                  {/* برچسب شناور کنترل‌شده داخل کادر */}
                  {hp ? (
                    <div
                      className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 rounded-lg border border-line bg-card/95 px-2.5 py-1 text-[11px] font-bold whitespace-nowrap text-forest-ink shadow-card tabular-nums"
                      style={{ left: `${clampedTipX}px` }}
                    >
                      {faNumber(hp.ele)} متر · {faDecimal(hp.km)} کیلومتر
                    </div>
                  ) : null}
                </div>

                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-smoke">
                  <span className="inline-flex items-center gap-3">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2 rounded-full bg-[#16a34a]" />
                      شروع ({faNumber(prof.eles[0])} م)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2 rounded-full bg-[#991b1b]" />
                      قله ({faNumber(prof.summit.ele)} م)
                    </span>
                  </span>
                  <span>جهت پیمایش روی نمودار: از مبدأ شروع (چپ) به سمت قله (راست)</span>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>

      {/* نوار آمار عددی مسیر — شبکه‌ای و ساختاریافته بدون حباب‌های پراکنده */}
      <div className="grid grid-cols-2 border-t border-line bg-sand/30 sm:grid-cols-3 lg:grid-cols-5 dark:bg-card/40">
        {stats.map((s) => (
          <div
            key={s.label}
            className="border-b border-e border-line/70 px-4 py-3 last:border-e-0"
          >
            <span className="flex items-center gap-1 text-[11px] font-medium text-smoke">
              {s.accent === "gain" ? (
                <ArrowUpRight className="size-3.5 text-ok" aria-hidden="true" />
              ) : s.accent === "loss" ? (
                <ArrowDownRight className="size-3.5 text-warn" aria-hidden="true" />
              ) : s.accent === "summit" ? (
                <Mountain className="size-3.5 text-sky-brand" aria-hidden="true" />
              ) : (
                <Route className="size-3.5 text-sky-brand" aria-hidden="true" />
              )}
              {s.label}
            </span>
            <span className="mt-1 block text-xs font-extrabold text-forest-ink tabular-nums md:text-[13px]">
              {s.value}
            </span>
          </div>
        ))}
      </div>

      {/* مسیریابی تا محل پارک خودرو */}
      {track.parkingLocation ? <ParkingNavButtons loc={track.parkingLocation} /> : null}

      {/* پانویس اطلاعات فایل اصلی */}
      {track.pointsCount > 0 || track.originalName ? (
        <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2.5 text-[11px] text-smoke md:px-5">
          <span>
            {track.pointsCount > 0 ? `${toFa(track.pointsCount)} نقطهٔ ثبت‌شده در فایل مسیر` : "فایل مسیر GPS"}
          </span>
          {track.originalName ? (
            <bdi dir="ltr" className="font-mono text-[10.5px] text-smoke/90">
              {track.originalName}
            </bdi>
          ) : null}
        </figcaption>
      ) : null}
    </figure>
  );
}
