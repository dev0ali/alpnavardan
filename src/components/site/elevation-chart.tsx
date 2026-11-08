"use client";

import { useId } from "react";
import { toFa, faNumber } from "@/lib/fa";
import type { ItineraryDay } from "@/lib/types";

/**
 * Elevation profile — LTR progression chart:
 * X axis runs LEFT→RIGHT — the START sits on the left and the SUMMIT (last
 * waypoint) on the right (per D5). Y = ارتفاع (متر), Persian digits.
 * variant="route" renders a per-peak route profile (ایستگاه instead of روز,
 * dynamic Y floor for low-altitude peaks like الوند/توچال).
 */
export function ElevationChart({
  itinerary,
  variant = "itinerary",
}: {
  itinerary: ItineraryDay[];
  variant?: "itinerary" | "route";
}) {
  const uid = useId().replace(/:/g, "");
  const W = 820;
  const H = 320;
  const P = { top: 28, right: 24, bottom: 56, left: 64 };
  const innerW = W - P.left - P.right;
  const innerH = H - P.top - P.bottom;

  const alts = itinerary.map((d) => d.alt);
  const maxAlt = variant === "route" ? Math.max(...alts, 1) : Math.max(...alts, 5800);
  const yMax = Math.ceil(maxAlt / 1000) * 1000;
  const yMin = variant === "route" ? Math.max(0, Math.floor((Math.min(...alts) - 150) / 500) * 500) : 2000;
  const step = yMax - yMin > 3000 ? 1000 : 500;

  const n = itinerary.length;
  // x positions: first waypoint (شروع) at LEFT edge, summit at RIGHT (D5)
  const pts = itinerary.map((d, i) => {
    const t = n === 1 ? 0 : i / (n - 1);
    const x = P.left + t * innerW; // left → right
    const y = P.top + innerH - ((d.alt - yMin) / (yMax - yMin)) * innerH;
    return { x, y, ...d };
  });

  const line = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const area = `${line} L${pts[pts.length - 1].x.toFixed(1)},${P.top + innerH} L${pts[0].x.toFixed(1)},${P.top + innerH} Z`;

  const gridAlts: number[] = [];
  for (let a = Math.ceil(yMin / 1000) * 1000; a <= yMax; a += step) gridAlts.push(a);
  const yFor = (alt: number) => P.top + innerH - ((alt - yMin) / (yMax - yMin)) * innerH;
  const xUnit = variant === "route" ? "ایستگاه" : "روز";
  const last = pts[pts.length - 1];

  return (
    <figure className="rounded-2xl border border-line bg-card p-4 md:p-6" role="img" aria-label="نمودار ارتفاع‌سنجی مسیر">
      <figcaption className="flex items-center justify-between mb-3">
        <span className="text-sm text-smoke">واحد عمودی: ارتفاع (متر)</span>
        <span className="text-sm font-bold text-forest-ink">پروفایل ارتفاع مسیر</span>
      </figcaption>
      <div className="overflow-x-auto scrollbar-slim">
        <svg viewBox={`0 0 ${W} ${H}`} className="min-w-[600px] w-full" style={{ direction: "ltr" }}>
          <defs>
            <linearGradient id={`grad-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--forest-ink)" stopOpacity="0.38" />
              <stop offset="100%" stopColor="var(--forest-ink)" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* grid + Y labels (left edge, standard chart position) */}
          {gridAlts.map((alt) => {
            const y = yFor(alt);
            return (
              <g key={alt}>
                <line x1={P.left} x2={W - P.right} y1={y} y2={y} stroke="var(--chart-grid)" strokeDasharray="4 6" strokeWidth="1" />
                <text x={P.left - 10} y={y + 4} fontSize="12" fill="var(--smoke)" fontFamily="Vazirmatn" textAnchor="end">
                  {faNumber(alt)}
                </text>
              </g>
            );
          })}

          {/* area + line */}
          <path d={area} fill={`url(#grad-${uid})`} />
          <path d={line} fill="none" stroke="var(--forest-ink)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />

          {/* points + annotations */}
          {pts.map((p, i) => (
            <g key={`${p.day}-${i}`}>
              <circle cx={p.x} cy={p.y} r="6" fill="var(--card)" stroke="var(--forest-ink)" strokeWidth="3" />
              <circle cx={p.x} cy={p.y} r="2.2" fill="#E8A838" />
              <text x={p.x} y={p.y - 14} fontSize="13" fontWeight="700" fill="var(--forest-ink-strong)" fontFamily="Vazirmatn" textAnchor="middle">
                {faNumber(p.alt)}
              </text>
              <text x={p.x} y={P.top + innerH + 22} fontSize="12.5" fill="var(--ink)" fontFamily="Vazirmatn" textAnchor="middle" fontWeight="600">
                {p.title.split("؛")[0].split("،")[0]}
              </text>
              <text x={p.x} y={P.top + innerH + 42} fontSize="11.5" fill="var(--smoke)" fontFamily="Vazirmatn" textAnchor="middle">
                {xUnit} {toFa(p.day)}
              </text>
              {i === 0 && (
                <text x={p.x + 4} y={P.top + innerH + 62} fontSize="11" fill="var(--ok)" fontFamily="Vazirmatn" textAnchor="start" fontWeight="700">
                  ▸ شروع مسیر
                </text>
              )}
            </g>
          ))}

          {/* summit flag on the right (D5) */}
          <text x={last.x} y={last.y - 30} fontSize="11.5" fontWeight="800" fill="#E8A838" fontFamily="Vazirmatn" textAnchor="end">
            ⛰ قله
          </text>
          <text x={last.x + 4} y={P.top + innerH + 62} fontSize="11" fill="var(--smoke)" fontFamily="Vazirmatn" textAnchor="end">
            پایان مسیر (قله) ◂
          </text>

          {/* baseline */}
          <line x1={P.left} x2={W - P.right} y1={P.top + innerH} y2={P.top + innerH} stroke="var(--ink)" strokeWidth="1.5" />
        </svg>
      </div>
      <p className="text-xs text-smoke mt-3 text-left" dir="ltr">
        {variant === "route" ? "جهت حرکت: از نقطهٔ شروع (چپ) تا قله (راست) →" : "جهت حرکت: از روز ۱ (چپ) به سمت قله (راست) →"}
      </p>
    </figure>
  );
}
