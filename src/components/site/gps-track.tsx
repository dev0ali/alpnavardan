"use client";

import { useMemo } from "react";
import { toFa } from "@/lib/fa";
import type { ItineraryDay } from "@/lib/types";

/**
 * GPS-style track map (B2) — a deterministic, winding track generated from the
 * program's own itinerary (stable per slug): start at the bottom-left, summit
 * at the top-right, one waypoint per day, graticule + compass + scale bar.
 * Decorative representation — not navigation data; labeled as تقریبی.
 */

function hashCode(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Catmull-Rom → cubic bezier path through points. */
function smoothPath(pts: { x: number; y: number }[]): string {
  if (pts.length < 2) return "";
  const d = [`M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    d.push(`C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`);
  }
  return d.join(" ");
}

export function GpsTrack({
  slug,
  itinerary,
  peakName,
}: {
  slug: string;
  itinerary: ItineraryDay[];
  peakName: string;
}) {
  const W = 560;
  const H = 340;

  const { pts, path, estKm } = useMemo(() => {
    const rnd = mulberry32(hashCode(slug));
    const n = Math.max(itinerary.length, 2);
    // start bottom-left → summit top-right with per-point jitter
    const raw = Array.from({ length: n }, (_, i) => {
      const t = i / (n - 1);
      const baseX = 48 + t * (W - 130);
      const baseY = H - 52 - t * (H - 120);
      const jitterX = (rnd() - 0.5) * 120 * (i === 0 || i === n - 1 ? 0.15 : 1);
      const jitterY = (rnd() - 0.5) * 70 * (i === 0 || i === n - 1 ? 0.15 : 1);
      return { x: Math.min(W - 40, Math.max(40, baseX + jitterX)), y: Math.min(H - 40, Math.max(40, baseY + jitterY)) };
    });
    const km = Math.max(4, Math.round((itinerary.length * (5.5 + rnd() * 4)) * 10) / 10);
    return { pts: raw, path: smoothPath(raw), estKm: km };
  }, [slug, itinerary]);

  const start = pts[0];
  const summit = pts[pts.length - 1];

  return (
    <figure className="rounded-2xl border border-line bg-card overflow-hidden" role="img" aria-label={`ترک مسیر GPS قله ${peakName}`}>
      <div className="flex items-center justify-between px-4 md:px-5 pt-4">
        <span className="text-sm font-bold text-forest-ink">ترک مسیر GPS — {peakName}</span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-forest-tint text-forest-ink text-[11px] font-bold px-2.5 py-1">
          ≈ {toFa(estKm)} کیلومتر
        </span>
      </div>
      <div className="p-3 md:p-4">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto rounded-xl">
          <defs>
            <linearGradient id="gps-land" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="var(--map-land-1)" />
              <stop offset="100%" stopColor="var(--map-land-2)" />
            </linearGradient>
            <linearGradient id="gps-track" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0%" stopColor="var(--ok)" />
              <stop offset="100%" stopColor="#E8A838" />
            </linearGradient>
          </defs>

          <rect x="0" y="0" width={W} height={H} fill="url(#gps-land)" />

          {/* graticule */}
          {Array.from({ length: 7 }, (_, i) => (i + 1) * (W / 8)).map((x) => (
            <line key={`v${x}`} x1={x} y1="0" x2={x} y2={H} stroke="var(--chart-grid)" strokeWidth="0.7" strokeDasharray="3 6" />
          ))}
          {Array.from({ length: 5 }, (_, i) => (i + 1) * (H / 6)).map((y) => (
            <line key={`h${y}`} x1="0" y1={y} x2={W} y2={y} stroke="var(--chart-grid)" strokeWidth="0.7" strokeDasharray="3 6" />
          ))}

          {/* decorative contours around the summit */}
          <circle cx={summit.x} cy={summit.y} r="26" fill="none" stroke="var(--forest-ink)" strokeOpacity="0.18" strokeWidth="1.2" />
          <circle cx={summit.x} cy={summit.y} r="17" fill="none" stroke="var(--forest-ink)" strokeOpacity="0.26" strokeWidth="1.2" />
          <circle cx={summit.x} cy={summit.y} r="9" fill="none" stroke="var(--forest-ink)" strokeOpacity="0.34" strokeWidth="1.2" />

          {/* track */}
          <path d={path} fill="none" stroke="var(--card)" strokeWidth="6" strokeLinecap="round" opacity="0.85" />
          <path d={path} fill="none" stroke="url(#gps-track)" strokeWidth="3.4" strokeLinecap="round" strokeDasharray="8 5" />

          {/* start marker */}
          <g>
            <circle cx={start.x} cy={start.y} r="7" fill="var(--ok)" stroke="var(--card)" strokeWidth="2.5" />
            <text x={start.x + 12} y={start.y + 4} fontSize="12.5" fontWeight="800" fill="var(--ok)" fontFamily="Vazirmatn">
              شروع
            </text>
          </g>

          {/* intermediate day dots */}
          {pts.slice(1, -1).map((p, i) => (
            <g key={i}>
              <circle cx={p.x} cy={p.y} r="4.6" fill="var(--card)" stroke="var(--forest-ink)" strokeWidth="2.2" />
              <text x={p.x} y={p.y - 9} fontSize="10" fontWeight="700" fill="var(--forest-ink-strong)" fontFamily="Vazirmatn" textAnchor="middle">
                روز {toFa(i + 2)}
              </text>
            </g>
          ))}

          {/* summit marker */}
          <g>
            <path d={`M${summit.x - 9},${summit.y + 7} L${summit.x},${summit.y - 9} L${summit.x + 9},${summit.y + 7} Z`} fill="#E8A838" stroke="var(--card)" strokeWidth="2" />
            <text x={summit.x - 12} y={summit.y - 14} fontSize="12.5" fontWeight="800" fill="#a8760c" fontFamily="Vazirmatn" textAnchor="end">
              قله
            </text>
          </g>

          {/* compass */}
          <g transform={`translate(${W - 34}, 34)`} opacity="0.9">
            <circle r="16" fill="var(--card)" stroke="var(--chart-grid)" />
            <path d="M0,-11 L4,3 L0,0 L-4,3 Z" fill="var(--forest-ink)" />
            <text y="13" fontSize="8.5" fontWeight="800" textAnchor="middle" fill="var(--forest-ink-strong)" fontFamily="Vazirmatn">ش</text>
          </g>

          {/* scale bar */}
          <g transform={`translate(20, ${H - 18})`}>
            <line x1="0" y1="0" x2="56" y2="0" stroke="var(--ink)" strokeWidth="2" />
            <line x1="0" y1="-4" x2="0" y2="4" stroke="var(--ink)" strokeWidth="2" />
            <line x1="56" y1="-4" x2="56" y2="4" stroke="var(--ink)" strokeWidth="2" />
            <text x="28" y="-6" fontSize="10" textAnchor="middle" fill="var(--ink)" fontFamily="Vazirmatn">{toFa(5)} km</text>
          </g>
        </svg>
      </div>
      <figcaption className="px-4 md:px-5 pb-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-smoke">
        <span>مسیر نمایشی بر پایهٔ برنامهٔ روزشمار — صعود از پایین (شروع) به بالا (قله).</span>
        <span className="inline-flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5"><span className="inline-block w-5 h-0 border-t-2 border-dashed border-[var(--forest-ink)]" /> ترک مسیر</span>
          <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-[#E8A838]" /> قله</span>
        </span>
      </figcaption>
    </figure>
  );
}
