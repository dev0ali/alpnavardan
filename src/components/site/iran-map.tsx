"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Plus, Minus, Crosshair } from "lucide-react";
import { cn } from "@/lib/utils";
import { toFa, faNumber, difficultyColor } from "@/lib/fa";
import { IRAN_VIEWBOX, IRAN_PROVINCES, projectLatLng } from "@/components/site/iran-admin1";
import { AppLink } from "@/components/site/app-link";
import type { Peak } from "@/lib/types";

/**
 * Real Iran admin-1 SVG map (province geometry: simplemaps.com, free for
 * commercial use) with peak pins (audit #16) + zoom & pan (D11).
 * Pins are projected from real WGS84 lat/lng via `projectLatLng`;
 * peaks without coordinates fall back to the legacy mapX/mapY placement.
 * Pin colors: آسان green · متوسط amber · دشوار orange · فنی gray.
 * Pins are small mountain glyphs and link straight to the peak page.
 * Zoom: +/− buttons, mouse wheel, touch pinch, drag to pan, double-click.
 * Frame: responsive aspect classes (tall on mobile, wide 16:10 on desktop)
 * and the viewBox is re-fitted to the container on resize so the landmass
 * always fills the frame with even padding — no dead margins, no letterbox.
 */

/** Bounding box of the drawn Iran landmass in SVG units — the mercator
 * anchors of `iran-admin1.ts` projected through the mainland extremes
 * (39.78°N/25.05°S, 44.03–63.33°E). Used to fit the base view to the frame. */
const IRAN_LAND = { x: 46.2, y: 40.7, w: 908.9, h: 825.8 };
/** Breathing room around the land at fit zoom (fraction, per side). */
const LAND_PAD = 0.055;
/** Legacy pins were authored in a 108-unit square viewBox — same scale keeps their on-screen size identical. */
const PIN_SCALE = IRAN_VIEWBOX.w / 108;
const ZOOM_STEP = 1.45;
const WHEEL_STEP = 1.3;
const DBL_STEP = 1.6;
const MAX_ZOOM = 7; // deepest zoom-in, relative to the fit view
/** Rendered size of peak labels (CSS px) — kept constant across zoom & breakpoints. */
const LABEL_PX = 11;

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Base viewBox: fit the land box (plus padding) into the container's aspect, centered. */
function fitView(cw: number, ch: number): Rect {
  const lw = IRAN_LAND.w * (1 + 2 * LAND_PAD);
  const lh = IRAN_LAND.h * (1 + 2 * LAND_PAD);
  const w = Math.max(lw, lh * (cw / ch));
  const h = w * (ch / cw);
  return {
    x: IRAN_LAND.x + IRAN_LAND.w / 2 - w / 2,
    y: IRAN_LAND.y + IRAN_LAND.h / 2 - h / 2,
    w,
    h,
  };
}

/** SSR/startup guess — replaced by the real container measure immediately after mount. */
const INITIAL_BASE = fitView(1152, 720);

/** Peak pin position: real projection when coordinates exist, legacy mapX/mapY (0–100 square) otherwise. */
function pinPos(p: Peak): { x: number; y: number } {
  if (p.lat !== 0 || p.lng !== 0) return projectLatLng(p.lat, p.lng);
  return {
    x: ((p.mapX + 4) / 108) * IRAN_VIEWBOX.w,
    y: ((p.mapY + 4) / 108) * IRAN_VIEWBOX.h,
  };
}

export function IranMap({ peaks }: { peaks: Peak[] }) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  /** همیشه آخرین viewport — برای لیسنر wheel بومی که یک‌بار ثبت می‌شود (عدم کهنگی). */
  const viewRef = useRef<Rect>(INITIAL_BASE);
  const baseRef = useRef<Rect>(INITIAL_BASE);

  const [base, setBase] = useState<Rect>(INITIAL_BASE);
  const [containerW, setContainerW] = useState(1152);
  const [view, setView] = useState<Rect>(INITIAL_BASE);
  const [grabbing, setGrabbing] = useState(false);

  const dragging = useRef<{ px: number; py: number; vx: number; vy: number } | null>(null);
  /** true پس از یک درگ واقعی — کلیکِ بعدِ درگ نباید لینکِ پین را باز کند */
  const moved = useRef(false);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; w: number } | null>(null);

  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  /** Measure the frame and re-fit the base view, preserving zoom fraction + relative center. */
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0].contentRect;
      const cw = Math.round(r.width);
      const ch = Math.round(r.height);
      if (cw <= 0 || ch <= 0) return;
      setContainerW(cw);
      const nextBase = fitView(cw, ch);
      const prevBase = baseRef.current;
      if (prevBase.w === nextBase.w && prevBase.h === nextBase.h && prevBase.x === nextBase.x && prevBase.y === nextBase.y) return;
      baseRef.current = nextBase;
      setBase(nextBase);
      setView((v) => {
        const z = v.w / prevBase.w;
        const fx = (v.x + v.w / 2 - prevBase.x) / prevBase.w;
        const fy = (v.y + v.h / 2 - prevBase.y) / prevBase.h;
        const w = nextBase.w * z;
        const h = w * (nextBase.h / nextBase.w);
        return { x: nextBase.x + fx * nextBase.w - w / 2, y: nextBase.y + fy * nextBase.h - h / 2, w, h };
      });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const zoomToWidth = useCallback((targetW: number, cx?: number, cy?: number) => {
    setView((v) => {
      const b = baseRef.current;
      const aspect = b.h / b.w;
      const w = clamp(targetW, b.w / MAX_ZOOM, b.w);
      const scale = w / v.w;
      const h = w * aspect;
      // keep the point under cursor/pinch-center fixed
      const anchorX = cx ?? v.x + v.w / 2;
      const anchorY = cy ?? v.y + v.h / 2;
      // clamp pan so the land never leaves the frame entirely (≥20٪ stays visible)
      const x = clamp(anchorX - (anchorX - v.x) * scale, IRAN_LAND.x - w * 0.8, IRAN_LAND.x + IRAN_LAND.w - w * 0.2);
      const y = clamp(anchorY - (anchorY - v.y) * scale, IRAN_LAND.y - h * 0.8, IRAN_LAND.y + IRAN_LAND.h - h * 0.2);
      return { x, y, w, h };
    });
  }, []);

  const zoomAt = useCallback(
    (factor: number, cx?: number, cy?: number) => {
      zoomToWidth(viewRef.current.w / factor, cx, cy);
    },
    [zoomToWidth]
  );

  const zoomIn = () => zoomAt(ZOOM_STEP);
  const zoomOut = () => zoomAt(1 / ZOOM_STEP);
  const reset = () => setView(baseRef.current);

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
      zoomAt(e.deltaY < 0 ? WHEEL_STEP : 1 / WHEEL_STEP, ux, uy);
    };
    svg.addEventListener("wheel", handler, { passive: false });
    return () => svg.removeEventListener("wheel", handler);
  }, [zoomAt]);

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    (e.target as Element).setPointerCapture?.(e.pointerId);
    if (pointers.current.size === 2) {
      // پینچ شروع می‌شود — درگ تک‌انگشتی لغو شود
      const pts = [...pointers.current.values()];
      dragging.current = null;
      pinch.current = {
        dist: Math.max(1, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)),
        w: viewRef.current.w,
      };
      setGrabbing(false);
    } else if (pointers.current.size === 1) {
      dragging.current = { px: e.clientX, py: e.clientY, vx: viewRef.current.x, vy: viewRef.current.y };
      moved.current = false;
      setGrabbing(true);
    }
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const pt = pointers.current.get(e.pointerId);
    if (pt) {
      pt.x = e.clientX;
      pt.y = e.clientY;
    }
    if (pinch.current && pointers.current.size >= 2) {
      const pts = [...pointers.current.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (dist > 1) {
        const rect = svg.getBoundingClientRect();
        const v = viewRef.current;
        const mx = (pts[0].x + pts[1].x) / 2;
        const my = (pts[0].y + pts[1].y) / 2;
        const ux = v.x + ((mx - rect.left) / rect.width) * v.w;
        const uy = v.y + ((my - rect.top) / rect.height) * v.h;
        moved.current = true;
        zoomToWidth((pinch.current.w * pinch.current.dist) / dist, ux, uy);
      }
      return;
    }
    const d = dragging.current;
    if (!d) return;
    const rect = svg.getBoundingClientRect();
    const kx = viewRef.current.w / rect.width;
    const dx = e.clientX - d.px;
    const dy = e.clientY - d.py;
    if (Math.abs(dx) + Math.abs(dy) > 4) moved.current = true;
    setView((v) => {
      // هم‌کلمپِ زوم — خشکی هیچ‌وقت کامل از قاب خارج نشود
      const b = baseRef.current;
      const w = v.w;
      const h = w * (b.h / b.w);
      return {
        ...v,
        x: clamp(d.vx - dx * kx, IRAN_LAND.x - w * 0.8, IRAN_LAND.x + IRAN_LAND.w - w * 0.2),
        y: clamp(d.vy - dy * kx, IRAN_LAND.y - h * 0.8, IRAN_LAND.y + IRAN_LAND.h - h * 0.2),
      };
    });
  };

  const endPointer = (e: React.PointerEvent<SVGSVGElement>) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (pointers.current.size === 1) {
      // پینچ تمام شد و یک انگشت مانده → از همین‌جا پین ادامه یابد
      const [p] = [...pointers.current.values()];
      dragging.current = { px: p.x, py: p.y, vx: viewRef.current.x, vy: viewRef.current.y };
      setGrabbing(true);
    } else if (pointers.current.size === 0) {
      dragging.current = null;
      setGrabbing(false);
    }
  };

  const zoomPct = Math.round((base.w / view.w) * 100);
  /**
   * Counter-scale factor — pins/labels are drawn inside the zoomed viewBox, so
   * without compensation they grow when zooming in and hide the neighbouring
   * peaks. Scaling by (view.w / base.w) keeps their on-screen size CONSTANT at
   * every zoom level.
   */
  const pinK = view.w / base.w;
  /** Label font in 108-units so the rendered size stays ≈LABEL_PX on every frame size. */
  const labelUnits = clamp((LABEL_PX * base.w) / (containerW * PIN_SCALE), 1.4, 4.5);
  const labelStroke = labelUnits * 0.18;

  /**
   * رنگ نشان = درجه سختی (آسان سبز · متوسط کهربایی · دشوار نارنجی · فنی سرخ).
   * خاکستری فقط برای پیش‌نویس — قله‌های ثبت‌شده از ادمین («منتشرشده») هم رنگ
   * درجه سختی خودشان را می‌گیرند (رفع باگ وضعیت قدیمی «برنامه فعال دارد»).
   */
  const pinColor = (p: Peak) => {
    if (p.status === "پیش‌نویس") return "#9A978C";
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
            <span className="size-2.5 rounded-full bg-bad" /> فنی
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
        ref={boxRef}
        className={cn(
          "relative w-full overflow-hidden rounded-xl touch-none select-none",
          grabbing ? "cursor-grabbing" : "cursor-grab",
          "aspect-[4/5] sm:aspect-[6/5] md:aspect-[4/3] lg:aspect-[16/10]"
        )}
      >
        <svg
          ref={svgRef}
          viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
          className="absolute inset-0 h-full w-full"
          preserveAspectRatio="xMidYMid slice"
          role="img"
          aria-label="نقشه پراکنش قله‌ها در ایران — با دکمه‌ها، چرخ موس، پینچ یا کشیدن بزرگ‌نمایی کنید"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endPointer}
          onPointerLeave={endPointer}
          onPointerCancel={endPointer}
          onDoubleClick={(e) => {
            const svg = svgRef.current;
            if (!svg) return;
            const rect = svg.getBoundingClientRect();
            zoomAt(DBL_STEP, view.x + ((e.clientX - rect.left) / rect.width) * view.w, view.y + ((e.clientY - rect.top) / rect.height) * view.h);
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
            const color = pinColor(p);
            return (
              <AppLink
                key={p.id}
                href={`/peaks/${encodeURIComponent(p.name)}`}
                className="peak-pin-link cursor-pointer outline-none"
                onClick={(e) => {
                  // بعدِ درگ/پینچ، کلیکِ آزادشده نباید لینک را باز کند
                  if (moved.current) {
                    e.preventDefault();
                    e.stopPropagation();
                  }
                }}
                aria-label={`${p.name} — ${faNumber(p.height)} متر — صفحهٔ قله`}
              >
                <g transform={`translate(${pos.x},${pos.y}) scale(${(PIN_SCALE * pinK).toFixed(4)})`}>
                  <title>{`${p.name} — ارتفاع ${faNumber(p.height)} متر`}</title>
                  <circle r="2.4" fill={color} opacity="0.16">
                    <animate attributeName="r" values="2.2;4;2.2" dur="2.6s" repeatCount="indefinite" />
                    <animate attributeName="opacity" values="0.3;0.04;0.3" dur="2.6s" repeatCount="indefinite" />
                  </circle>
                  {/* نشان کوه کوچک — مثلث با کلاهک برفی، به رنگ درجه سختی */}
                  <g className="peak-pin-glyph">
                    <path d="M-1.7 1.7 L0 -2.1 L1.7 1.7 Z" fill={color} stroke="var(--card)" strokeWidth="0.55" strokeLinejoin="round" />
                    <path d="M-0.34 -1.33 L0 -2.1 L0.34 -1.33 L0.15 -1.02 L0 -1.24 L-0.15 -1.02 Z" fill="#fff" opacity="0.92" />
                  </g>
                  <text
                    x="0"
                    y="-3"
                    textAnchor="middle"
                    fontSize={labelUnits.toFixed(2)}
                    fontWeight="700"
                    fill="var(--forest-ink-strong)"
                    fontFamily="Vazirmatn"
                    stroke="var(--card)"
                    strokeWidth={labelStroke.toFixed(2)}
                    paintOrder="stroke"
                  >
                    {p.name}
                  </text>
                </g>
              </AppLink>
            );
          })}
        </svg>
      </div>
      <p className="text-center text-[11px] text-smoke mt-2">
        نمایش موقعیت قله‌ها روی نقشهٔ ایران — با دکمه‌های بزرگ‌نمایی، چرخ موس، پینچ یا کشیدن، به منطقهٔ موردنظر نزدیک شوید و روی نشان هر قله بزنید تا صفحهٔ آن باز شود.
        <span className="mx-1.5" aria-hidden="true">·</span>
        نقشه: simplemaps.com
      </p>
    </div>
  );
}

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
                  <AppLink
                    href={`/peaks/${encodeURIComponent(p.name)}`}
                    className="inline-flex items-center gap-1 text-forest-ink text-sm font-bold hover:text-forest-ink-strong transition-colors"
                  >
                    مشاهده جزئیات
                    <span aria-hidden="true">‹</span>
                  </AppLink>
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
