"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Download, Eye, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { faNumber, toFa } from "@/lib/fa";
import { cn } from "@/lib/utils";
import type { ParkingLocation } from "@/lib/types";
import {
  TrackMapView,
  cumulativeKm,
  elevationArray,
  orientAscend,
} from "@/components/site/track-map";

/**
 * TrackView — wikiloc-style real GPS track renderer (public pages).
 *
 * - REAL map: OpenStreetMap raster tiles under the polyline (TrackMapView)
 *   + elevation profile DIRECTLY below it over cumulative haversine distance.
 * - Bidirectional sync: hovering/dragging the profile highlights the matching
 *   point on the map AND hovering/dragging the track line on the map shows the
 *   elevation on the profile (shared hoveredIndex) — like wikiloc.
 * - Orientation: شروع (مبدأ) on the LEFT and قله on the RIGHT — if the file was
 *   recorded summit-down (max elevation near the start), the geometry is
 *   displayed reversed so the profile ascends toward the right edge.
 * - A live elevation chip follows the cursor on both the map and the profile.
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

/** «۱۲٫۴» — Persian digits with the Persian decimal separator. */
function faDecimal(n: number): string {
  return toFa(n.toFixed(1).replace(/\.0$/, "").replace(".", "٫"));
}

/** Closest index of `cum` to the target value (binary search). */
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

/* ── elevation profile (module-level so the memo stays trivial) ── */

const PP = { top: 18, right: 24, bottom: 44, left: 62 };

function computeProfile(
  points: TrackPoint[],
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
  const yMin = Math.max(0, Math.floor(eMin / 200) * 200 - (eMax - eMin < 200 ? 100 : 0));
  const yMax = Math.ceil(eMax / 200) * 200 || yMin + 200;
  const innerPW = PW - PP.left - PP.right;
  const innerPH = PH - PP.top - PP.bottom;
  const px = (km: number) => PP.left + (km / totalKm) * innerPW;
  const py = (ele: number) => PP.top + innerPH - ((ele - yMin) / Math.max(yMax - yMin, 1)) * innerPH;

  const profilePts = points.map((p, i) => ({ x: px(cumKm[i]), y: py(eles[i]), km: cumKm[i], ele: eles[i] }));
  const line = profilePts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const area = `${line} L${profilePts[profilePts.length - 1].x.toFixed(1)},${PP.top + innerPH} L${profilePts[0].x.toFixed(1)},${PP.top + innerPH} Z`;

  const gridStep = yMax - yMin > 3000 ? 1000 : yMax - yMin > 1200 ? 500 : 250;
  const gridAlts: number[] = [];
  for (let a = Math.ceil(yMin / gridStep) * gridStep; a <= yMax; a += gridStep) gridAlts.push(a);

  // x ticks — quarter marks over total distance
  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({ t, km: totalKm * t }));

  // does the track END at (or very near) its highest point? → «قله» flag on the right
  const summitAtEnd = maxEleIdx >= points.length - Math.max(3, points.length * 0.02) || eles[eles.length - 1] >= eMax - 25;
  const summit = { px: profilePts[maxEleIdx].x, py: profilePts[maxEleIdx].y, ele: eles[maxEleIdx] };

  const durationLabel =
    durationMin > 0
      ? durationMin >= 60
        ? `${toFa(Math.floor(durationMin / 60))} ساعت${durationMin % 60 ? ` و ${toFa(durationMin % 60)} دقیقه` : ""}`
        : `${toFa(durationMin)} دقیقه`
      : "";

  return { cumKm, totalKm, eles, profilePts, line, area, gridAlts, xTicks, yMin, yMax, summit, summitAtEnd, durationLabel, maxEleIdx };
}

/* ── parking navigation buttons (shown below the elevation profile) ── */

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
    <div className="px-4 pb-3 md:px-5">
      <p className="mb-2 text-[11px] font-bold text-forest-ink">مسیریابی تا محل پارک خودرو</p>
      <div className="flex flex-wrap gap-2">
        {links.map((l) => (
          <a
            key={l.key}
            href={l.href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex flex-1 min-w-[140px] items-center justify-center gap-2 rounded-xl border border-line bg-card px-3 py-2.5 text-xs font-bold text-forest-ink transition-colors hover:border-forest hover:bg-forest-tint"
          >
            <img src={l.icon} alt="" className="size-6 shrink-0 object-contain" />
            <span>{l.label}</span>
          </a>
        ))}
      </div>
      <p className="mt-1.5 text-[10px] text-smoke">
        با کلیک روی هر دکمه، اپلیکیشن نقشه باز می‌شود و مقصد روی مختصات ثبت‌شده تنظیم می‌شود (مبدأ: موقعیت فعلی شما).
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
  const PH = compact ? 190 : 235;
  const mapH = compact ? 380 : 430;

  const oriented = useMemo(() => orientAscend(points), [points]);
  const hasProfile = oriented.length >= 2;

  /* measure the profile wrapper → 1:1 pixel rendering (no stretched text) */
  useEffect(() => {
    const el = profWrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const w = Math.round(el.getBoundingClientRect().width);
      setProfW((prev) => (prev === w ? prev : w));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [hasProfile]);
  const PW = profW || 640;

  const prof = useMemo(
    () => (oriented.length >= 2 ? computeProfile(oriented, track.startElevation, track.durationMin, PW, PH) : null),
    [oriented, track.startElevation, track.durationMin, PW, PH]
  );

  if (!prof) {
    return (
      <div className="rounded-2xl border border-dashed border-line bg-card p-8 text-center text-sm text-smoke">
        دادهٔ مسیر برای نمایش کافی نیست.
      </div>
    );
  }

  const hp = hovered !== null ? prof.profilePts[hovered] : null;
  const firstPt = prof.profilePts[0];
  const lastPt = prof.profilePts[prof.profilePts.length - 1];

  /* profile hover → marker on map (wikiloc sync) — svg is 1:1 px */
  const moveProfile = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const vx = e.clientX - rect.left;
    const t = Math.min(1, Math.max(0, (vx - PP.left) / (PW - PP.left - PP.right)));
    setHovered(nearestIndex(prof.cumKm, t * prof.totalKm));
  };

  const stats = [
    { label: "مسافت", value: `${faDecimal(track.distanceKm)} کیلومتر` },
    ...(track.distanceToSummitKm ? [{ label: "مسافت تا قله", value: `${faDecimal(track.distanceToSummitKm)} کیلومتر` }] : []),
    ...(track.returnDistanceKm ? [{ label: "مسافت برگشت", value: `${faDecimal(track.returnDistanceKm)} کیلومتر` }] : []),
    { label: "حداقل ارتفاع", value: `${faNumber(track.minElevation)} متر` },
    ...(track.summitElevation ? [{ label: "ارتفاع قله", value: `${faNumber(track.summitElevation)} متر` }] : []),
    ...(track.elevationFromStart ? [{ label: "صعود از نقطهٔ شروع", value: `+${faNumber(track.elevationFromStart)} متر` }] : []),
    { label: "مجموع صعود", value: `+${faNumber(track.elevationGain)} متر` },
    { label: "مجموع فرود", value: `${faNumber(track.elevationLoss)} متر` },
    ...(prof.durationLabel ? [{ label: "زمان تقریبی", value: prof.durationLabel }] : []),
  ];

  return (
    <figure className="overflow-hidden rounded-2xl border border-line bg-card shadow-card" role="img" aria-label={`مسیر واقعی ثبت‌شده — ${track.name}`}>
      {/* header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4 md:px-5">
        <span className="flex items-center gap-2 text-sm font-bold text-forest-ink">
          <MapPin className="size-4 text-forest-ink" />
          {track.name}
        </span>
        <span className="inline-flex items-center gap-2">
          {track.fileType ? (
            <span className="rounded-full bg-forest-tint px-2.5 py-1 text-[11px] font-bold text-forest-ink" dir="ltr">
              {track.fileType.toUpperCase()}
            </span>
          ) : null}
          <span className="rounded-full bg-forest-tint px-2.5 py-1 text-[11px] font-bold text-forest-ink">
            ≈ {faDecimal(track.distanceKm)} کیلومتر
          </span>
        </span>
      </div>
      {track.description ? (
        <p className="px-4 pt-2 text-xs leading-6 text-smoke md:px-5">{track.description}</p>
      ) : null}

      {/* ── REAL MAP + ELEVATION PROFILE (hidden by default, revealed on click) ── */}
      <div className={cn("relative", !revealed && "max-h-72 overflow-hidden rounded-xl")}>
        <div
          className={cn(
            "transition-all duration-300",
            !revealed && "pointer-events-none select-none blur-md"
          )}
        >
          <div className="p-3 pb-1 md:p-4 md:pb-1">
            <TrackMapView
              points={oriented}
              waypoints={track.waypoints ?? []}
              color={track.color}
              lineWidth={track.width * 1.4}
              opacity={track.opacity}
              name={`نقشهٔ مسیر — ${track.name}`}
              height={mapH}
              hoveredIndex={showProfile ? hovered : null}
              onHoverIndex={showProfile ? setHovered : undefined}
              hoverLabel={showProfile ? (i) => <>ارتفاع: {faNumber(prof.eles[i] ?? 0)} متر</> : undefined}
            />
          </div>

          {showProfile ? (
            <div className="px-3 pb-2 md:px-4">
              <div ref={profWrapRef} className="relative">
                <svg
                  viewBox={`0 0 ${PW} ${PH}`}
                  width="100%"
                  height={PH}
                  className="cursor-crosshair touch-none"
                  onPointerMove={moveProfile}
                  onPointerLeave={() => setHovered(null)}
                >
                  <defs>
                    <linearGradient id={`tv-grad-${uid}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--forest-ink)" stopOpacity="0.38" />
                      <stop offset="100%" stopColor="var(--forest-ink)" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>

                  {/* y grid + labels */}
                  {prof.gridAlts.map((alt) => {
                    const y = PP.top + (PH - PP.top - PP.bottom) - ((alt - prof.yMin) / Math.max(prof.yMax - prof.yMin, 1)) * (PH - PP.top - PP.bottom);
                    return (
                      <g key={alt}>
                        <line x1={PP.left} x2={PW - PP.right} y1={y} y2={y} stroke="var(--chart-grid)" strokeDasharray="4 6" strokeWidth="1" />
                        <text x={PP.left - 10} y={y + 4} fontSize="12" fill="var(--smoke)" fontFamily="Vazirmatn" textAnchor="end">
                          {faNumber(alt)}
                        </text>
                      </g>
                    );
                  })}

                  {/* area + line */}
                  <path d={prof.area} fill={`url(#tv-grad-${uid})`} />
                  <path d={prof.line} fill="none" stroke="var(--forest-ink)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />

                  {/* summit marker on the profile */}
                  <g>
                    <circle cx={prof.summit.px} cy={prof.summit.py} r="4" fill="var(--forest-ink-strong)" stroke="var(--card)" strokeWidth="1.6" />
                    <text
                      x={Math.min(prof.summit.px, PW - PP.right - 6)}
                      y={Math.max(prof.summit.py - 10, 12)}
                      fontSize="11.5"
                      fontWeight="800"
                      fill="var(--forest-ink-strong)"
                      fontFamily="Vazirmatn"
                      textAnchor={prof.summit.px > PW - PP.right - 60 ? "end" : "middle"}
                    >
                      قله {faNumber(prof.summit.ele)} م
                    </text>
                  </g>

                  {/* start / end dots on the profile endpoints */}
                  <circle cx={firstPt.x} cy={firstPt.y} r="4.2" fill="#16a34a" stroke="var(--card)" strokeWidth="1.8" />
                  <circle cx={lastPt.x} cy={lastPt.y} r="4.2" fill="#7f1d1d" stroke="var(--card)" strokeWidth="1.8" />

                  {/* x ticks */}
                  {prof.xTicks.map(({ t, km }) => (
                    <text key={t} x={PP.left + t * (PW - PP.left - PP.right)} y={PH - 12} fontSize="11.5" fill="var(--smoke)" fontFamily="Vazirmatn" textAnchor="middle">
                      {faDecimal(km)}
                    </text>
                  ))}
                  <text x={PP.left + (PW - PP.left - PP.right) / 2} y={PH - 30} fontSize="11" fill="var(--smoke)" fontFamily="Vazirmatn" textAnchor="middle">
                    فاصله (کیلومتر)
                  </text>
                  <text x={PP.left - 10} y={14} fontSize="11" fill="var(--smoke)" fontFamily="Vazirmatn" textAnchor="end">
                    ارتفاع (متر)
                  </text>

                  {/* baseline */}
                  <line x1={PP.left} x2={PW - PP.right} y1={PH - PP.bottom} y2={PH - PP.bottom} stroke="var(--ink)" strokeWidth="1.5" />

                  {/* hover cursor */}
                  {hp ? (
                    <g>
                      <line x1={hp.x} y1={PP.top} x2={hp.x} y2={PH - PP.bottom} stroke="#E8A838" strokeWidth="1.4" strokeDasharray="4 3" />
                      <circle cx={hp.x} cy={hp.y} r="5.5" fill="#E8A838" stroke="var(--card)" strokeWidth="2.5" />
                    </g>
                  ) : null}
                </svg>

                {/* tooltip chip on the profile */}
                {hp ? (
                  <div
                    className="pointer-events-none absolute -top-1 z-10 -translate-x-1/2 rounded-full border border-line bg-card/95 px-3 py-1 text-[11px] font-bold whitespace-nowrap text-forest-ink shadow-card"
                    style={{ left: `${hp.x}px` }}
                    role="status"
                  >
                    ارتفاع: {faNumber(hp.ele)} متر — فاصله: {faDecimal(hp.km)} کیلومتر
                  </div>
                ) : null}
              </div>
              <p className="mt-1 text-left text-[11px] text-smoke" dir="ltr">
                {"جهت حرکت: از شروع مبدأ (چپ) تا قله (راست) →"}
              </p>
            </div>
          ) : null}
        </div>

        {!revealed && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-card/30 p-4">
            <Button
              type="button"
              onClick={() => setRevealed(true)}
              className="gap-2 rounded-xl px-5 py-2.5 text-sm shadow-card"
            >
              <Eye className="size-4" />
              نمایش نقشه و نمودار ارتفاع
            </Button>
            <p className="max-w-xs text-center text-[11px] text-smoke">
              با زدن این دکمه، مسیر GPS و نمودار ارتفاع کامل بارگذاری و نمایش داده می‌شود.
            </p>
          </div>
        )}
      </div>

      {/* parking navigation */}
      {track.parkingLocation ? <ParkingNavButtons loc={track.parkingLocation} /> : null}

      {/* stats chips */}
      <div className="flex flex-wrap gap-2 px-4 pb-3 md:px-5">
        {stats.map((s) => (
          <span key={s.label} className="inline-flex items-baseline gap-1.5 rounded-full bg-forest-tint px-3 py-1.5 text-[11.5px] text-forest-ink">
            <span className="opacity-75">{s.label}</span>
            <span className="font-bold">{s.value}</span>
          </span>
        ))}
      </div>

      {/* footer + download */}
      <figcaption className={cn("flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 text-[11px] text-smoke md:px-5")}>
        <span>
          {track.pointsCount > 0 ? (
            <>
              {toFa(track.pointsCount)} نقطهٔ ثبت‌شده از فایل اصلی
              {track.originalName ? <> — <bdi dir="ltr">{track.originalName}</bdi></> : null}
            </>
          ) : (
            "مسیر ثبت‌شده بر پایهٔ فایل GPS"
          )}
        </span>
        {track.fileUrl ? (
          <a
            href={track.fileUrl}
            download={track.originalName || true}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line bg-card px-3 text-xs font-bold text-forest-ink transition-colors hover:border-forest hover:bg-forest-tint"
          >
            <Download className="size-3.5" />
            دانلود فایل GPS
          </a>
        ) : null}
      </figcaption>
    </figure>
  );
}
