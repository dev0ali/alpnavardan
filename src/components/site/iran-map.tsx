"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import Link from "next/link";
import { Plus, Minus, Crosshair } from "lucide-react";
import { cn } from "@/lib/utils";
import { toFa, faNumber, difficultyColor } from "@/lib/fa";
import { IRAN_VIEWBOX, IRAN_PROVINCES, projectLatLng } from "@/components/site/iran-admin1";
import type { Peak } from "@/lib/types";

/**
 * Real Iran admin-1 SVG map (province geometry: simplemaps.com, free for
 * commercial use) with peak pins (audit #16) + zoom & pan (D11).
 * Pins are projected from real WGS84 lat/lng via `projectLatLng`;
 * peaks without coordinates fall back to the legacy mapX/mapY placement.
 * Pin colors: آسان green · متوسط amber · دشوار orange · فنی gray.
 * Zoom: +/− buttons, mouse wheel, drag to pan, double-click step, reset.
 */

const BASE = { x: IRAN_VIEWBOX.x, y: IRAN_VIEWBOX.y, w: IRAN_VIEWBOX.w, h: IRAN_VIEWBOX.h };
const ASPECT = IRAN_VIEWBOX.h / IRAN_VIEWBOX.w;
const MIN_W = 220; // deepest zoom
const MAX_W = 1200; // zoomed out a bit beyond base
/** Legacy pins were authored in a 108-unit square viewBox — same scale keeps their on-screen size identical. */
const PIN_SCALE = IRAN_VIEWBOX.w / 108;

/** English province names from the simplemaps source → Persian, for hover tooltips. */
const PROVINCE_FA: Record<string, string> = {
  "West Azarbaijan": "آذربایجان غربی",
  "East Azarbaijan": "آذربایجان شرقی",
  Ardebil: "اردبیل",
  Gilan: "گیلان",
  Kordestan: "کردستان",
  Kermanshah: "کرمانشاه",
  Ilam: "ایلام",
  Khuzestan: "خوزستان",
  Qazvin: "قزوین",
  Golestan: "گلستان",
  "Razavi Khorasan": "خراسان رضوی",
  "South Khorasan": "خراسان جنوبی",
  "North Khorasan": "خراسان شمالی",
  "Sistan and Baluchestan": "سیستان و بلوچستان",
  Bushehr: "بوشهر",
  Hormozgan: "هرمزگان",
  Mazandaran: "مازندران",
  Semnan: "سمنان",
  Zanjan: "زنجان",
  Markazi: "مرکزی",
  Esfahan: "اصفهان",
  "Chahar Mahall and Bakhtiari": "چهارمحال و بختیاری",
  "Kohgiluyeh and Buyer Ahmad": "کهگیلویه و بویراحمد",
  Fars: "فارس",
  Kerman: "کرمان",
  Hamadan: "همدان",
  Lorestan: "لرستان",
  Yazd: "یزد",
  Qom: "قم",
  Tehran: "تهران",
  Alborz: "البرز",
};
const provinceFa = (name: string) => PROVINCE_FA[name] ?? name;

/** Peak pin position: real projection when coordinates exist, legacy mapX/mapY (0–100 square) otherwise. */
function pinPos(p: Peak): { x: number; y: number } {
  if (p.lat !== 0 || p.lng !== 0) return projectLatLng(p.lat, p.lng);
  return {
    x: ((p.mapX + 4) / 108) * IRAN_VIEWBOX.w,
    y: ((p.mapY + 4) / 108) * IRAN_VIEWBOX.h,
  };
}

export function IranMap({ peaks, onSelect }: { peaks: Peak[]; onSelect?: (p: Peak) => void }) {
  const [view, setView] = useState(BASE);
  const [grabbing, setGrabbing] = useState(false);
  const dragging = useRef<{ px: number; py: number; vx: number; vy: number } | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  /** همیشه آخرین viewport — برای لیسنر wheel بومی که یک‌بار ثبت می‌شود (عدم کهنگی). */
  const viewRef = useRef(view);

  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  const zoomAt = useCallback((factor: number, cx?: number, cy?: number) => {
    setView((v) => {
      const w = Math.min(MAX_W, Math.max(MIN_W, v.w / factor));
      const scale = w / v.w;
      const h = w * ASPECT;
      // keep the point under cursor fixed
      const anchorX = cx ?? v.x + v.w / 2;
      const anchorY = cy ?? v.y + v.h / 2;
      const x = anchorX - (anchorX - v.x) * scale;
      const y = anchorY - (anchorY - v.y) * scale;
      // clamp pan so Iran never leaves the frame entirely (≥20٪ of the window stays on the map)
      const nx = Math.min(Math.max(x, BASE.x - w * 0.8), BASE.x + BASE.w - w * 0.2);
      const ny = Math.min(Math.max(y, BASE.y - h * 0.8), BASE.y + BASE.h - h * 0.2);
      return { x: nx, y: ny, w, h };
    });
  }, []);

  const zoomIn = () => zoomAt(1.45);
  const zoomOut = () => zoomAt(1 / 1.45);
  const reset = () => setView(BASE);

  /**
   * wheel zoom toward the pointer (SVG user units) — با لیسنر بومیِ غیر·passive
   * ثبت می‌شود؛ React onWheel روی برخی مرورگرها passive است و preventDefault
   * در آن نادیده گرفته می‌شود (صفحه هنگام زوم اسکرول می‌کرد — D12).
   */
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const handler = (e: WheelEvent) => {
      e.preventDefault();
      const rect = svg.getBoundingClientRect();
      const v = viewRef.current;
      const ux = v.x + ((e.clientX - rect.left) / rect.width) * v.w;
      const uy = v.y + ((e.clientY - rect.top) / rect.height) * v.h;
      zoomAt(e.deltaY < 0 ? 1.3 : 1 / 1.3, ux, uy);
    };
    svg.addEventListener("wheel", handler, { passive: false });
    return () => svg.removeEventListener("wheel", handler);
  }, [zoomAt]);

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    dragging.current = { px: e.clientX, py: e.clientY, vx: view.x, vy: view.y };
    setGrabbing(true);
    (e.target as Element).setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = dragging.current;
    const svg = svgRef.current;
    if (!d || !svg) return;
    const rect = svg.getBoundingClientRect();
    const kx = view.w / rect.width;
    setView((v) => ({ ...v, x: d.vx - (e.clientX - d.px) * kx, y: d.vy - (e.clientY - d.py) * kx }));
  };
  const onPointerUp = () => {
    dragging.current = null;
    setGrabbing(false);
  };

  const zoomPct = Math.round((BASE.w / view.w) * 100);
  /**
   * Counter-scale factor — pins/labels are drawn inside the zoomed viewBox, so
   * without compensation they grow when zooming in and hide the neighbouring
   * peaks. Scaling by (view.w / BASE.w) keeps their on-screen size CONSTANT at
   * every zoom level.
   */
  const pinK = view.w / BASE.w;

  const pinColor = (p: Peak) => {
    if (p.status !== "برنامه فعال دارد") return "#9A978C";
    if (p.difficulty === "آسان") return "#27AE60";
    if (p.difficulty === "متوسط") return "#E8A838";
    if (p.difficulty === "دشوار") return "#E67E22";
    return "#C0392B";
  };

  return (
    <div className="rounded-2xl border border-line bg-card p-4 md:p-6">
      <div className="flex items-center justify-between flex-wrap gap-3 mb-2">
        <div className="flex flex-wrap items-center gap-3 text-xs text-smoke">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-ok" /> آسان
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-sun" /> متوسط
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-warn" /> دشوار
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-[#9A978C]" /> فنی / بدون برنامه
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-smoke tabular-fa" dir="ltr">×{toFa(zoomPct)}٪</span>
          <div className="flex items-center rounded-lg border border-line overflow-hidden bg-background/60">
            <button onClick={zoomIn} aria-label="بزرگ‌نمایی نقشه" title="بزرگ‌نمایی" className="size-9 grid place-items-center text-ink/70 hover:bg-forest-tint hover:text-forest-ink transition-colors">
              <Plus className="size-4" />
            </button>
            <button onClick={zoomOut} aria-label="کوچک‌نمایی نقشه" title="کوچک‌نمایی" className="size-9 grid place-items-center text-ink/70 hover:bg-forest-tint hover:text-forest-ink transition-colors border-x border-line">
              <Minus className="size-4" />
            </button>
            <button onClick={reset} aria-label="بازنشانی نقشه" title="بازنشانی" className="size-9 grid place-items-center text-ink/70 hover:bg-forest-tint hover:text-forest-ink transition-colors">
              <Crosshair className="size-4" />
            </button>
          </div>
          <span className="text-sm font-bold text-forest-ink">نقشهٔ قله‌ها</span>
        </div>
      </div>

      <div
        className={cn("relative mx-auto overflow-hidden rounded-xl touch-none select-none", grabbing ? "cursor-grabbing" : "cursor-grab")}
        style={{ maxWidth: 560 }}
      >
        <svg
          ref={svgRef}
          viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
          className="w-full h-auto"
          role="img"
          aria-label="نقشه پراکنش قله‌ها در ایران — با دکمه‌ها یا چرخ موس بزرگ‌نمایی کنید"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerLeave={onPointerUp}
          onDoubleClick={(e) => {
            const svg = svgRef.current;
            if (!svg) return;
            const rect = svg.getBoundingClientRect();
            zoomAt(1.6, view.x + ((e.clientX - rect.left) / rect.width) * view.w, view.y + ((e.clientY - rect.top) / rect.height) * view.h);
          }}
        >
          <defs>
            <linearGradient id="iran-land" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="var(--map-land-1)" />
              <stop offset="100%" stopColor="var(--map-land-2)" />
            </linearGradient>
          </defs>

          {/* Real province geometry — simplemaps.com (free for commercial use) */}
          <g aria-hidden="true">
            {IRAN_PROVINCES.map((prov) => (
              <path
                key={prov.code}
                d={prov.d}
                fill="url(#iran-land)"
                stroke="var(--forest-ink)"
                strokeWidth="0.8"
                strokeLinejoin="round"
                className="iran-prov"
              >
                <title>{provinceFa(prov.name)}</title>
              </path>
            ))}
          </g>

          {peaks.map((p) => {
            const pos = pinPos(p);
            return (
              <g
                key={p.id}
                transform={`translate(${pos.x},${pos.y}) scale(${(PIN_SCALE * pinK).toFixed(4)})`}
                className="cursor-pointer"
                onClick={(e) => {
                  if (dragging.current) return;
                  e.stopPropagation();
                  onSelect?.(p);
                }}
                role="button"
                aria-label={`${p.name} — ${faNumber(p.height)} متر`}
              >
                <circle r="2.6" fill={pinColor(p)} stroke="var(--card)" strokeWidth="0.9" />
                <circle r="4.6" fill={pinColor(p)} opacity="0.22">
                  <animate attributeName="r" values="3.4;5.6;3.4" dur="2.6s" repeatCount="indefinite" />
                  <animate attributeName="opacity" values="0.35;0.05;0.35" dur="2.6s" repeatCount="indefinite" />
                </circle>
                <text
                  x="0"
                  y="-4.6"
                  textAnchor="middle"
                  fontSize="3.1"
                  fontWeight="700"
                  fill="var(--forest-ink-strong)"
                  fontFamily="Vazirmatn"
                  stroke="var(--card)"
                  strokeWidth="0.55"
                  paintOrder="stroke"
                >
                  {p.name}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <p className="text-center text-[11px] text-smoke mt-2">
        نمایش موقعیت قله‌ها روی نقشهٔ ایران — با دکمه‌های بزرگ‌نمایی، چرخ موس یا کشیدن، به منطقهٔ موردنظر نزدیک شوید.
        <span className="mx-1.5" aria-hidden="true">·</span>
        نقشه: simplemaps.com
      </p>
    </div>
  );
}

/** Peak row for the table view (RTL columns). */
export function PeakTable({ peaks }: { peaks: Peak[] }) {
  return (
    <div className="rounded-2xl border border-line bg-card overflow-hidden">
      <div className="overflow-x-auto scrollbar-slim">
        <table className="w-full min-w-[720px] text-right">
          <thead>
            <tr className="bg-forest-tint text-forest-ink text-sm">
              <th className="py-3.5 px-4 font-bold">نام قله</th>
              <th className="py-3.5 px-4 font-bold">ارتفاع (متر)</th>
              <th className="py-3.5 px-4 font-bold">استان</th>
              <th className="py-3.5 px-4 font-bold">درجه سختی</th>
              <th className="py-3.5 px-4 font-bold">بهترین فصل</th>
              <th className="py-3.5 px-4 font-bold">عملیات</th>
            </tr>
          </thead>
          <tbody>
            {peaks.map((p, i) => (
              <tr key={p.id} className={cn("border-t border-line hover:bg-cream/70 transition-colors", i % 2 === 1 && "bg-sand/40")}>
                <td className="py-3.5 px-4 font-bold text-ink">{p.name}</td>
                <td className="py-3.5 px-4 tabular-fa text-forest-ink font-bold">{faNumber(p.height)}</td>
                <td className="py-3.5 px-4 text-smoke">{p.province}</td>
                <td className="py-3.5 px-4">
                  <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold", difficultyColor(p.difficulty).bg, difficultyColor(p.difficulty).text)}>
                    {p.difficulty}
                  </span>
                </td>
                <td className="py-3.5 px-4 text-smoke">{p.bestSeason}</td>
                <td className="py-3.5 px-4">
                  <Link
                    href={`/peaks/${encodeURIComponent(p.name)}`}
                    className="inline-flex items-center gap-1 text-forest-ink text-sm font-bold hover:text-forest-ink-strong transition-colors"
                  >
                    مشاهده جزئیات
                    <span aria-hidden="true">‹</span>
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-smoke px-4 py-3">{toFa(peaks.length)} قله در فهرست</p>
    </div>
  );
}
