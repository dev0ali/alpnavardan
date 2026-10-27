"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { ArrowLeft, Eye, LocateFixed, Minus, Mountain, Plus, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { toFa, faNumber } from "@/lib/fa";
import { PEAK_FALLBACK_IMAGE } from "@/lib/images";
import { IRAN_VIEWBOX, IRAN_PROVINCES, projectLatLng } from "@/components/site/iran-admin1";
import { AppLink } from "@/components/site/app-link";
import type { Peak } from "@/lib/types";

/**
 * نقشهٔ پراکنش قله‌ها روی نقشهٔ واقعی ایران (simplemaps.com — رایگان برای
 * استفادهٔ تجاری).
 *
 * الگوی بصری از سایت مرجع «iran-peaks-explorer» گرفته شده است:
 *  • پس‌زمینهٔ شطرنکی (شبکهٔ ۳۲px) پشت خشکیِ ایران
 *  • نشان کوه (دو قله + کلاهک برفی) به‌جای مثلث
 *  • ادغام قله‌های نزدیک در یک «خوشه» — کلیک روی خوشه زوم می‌کند تا
 *    قله‌ها از هم تفکیک شوند (تا تعداد زیادی قله، آیکون‌ها روی هم نیفتند)
 *  • نام استان‌ها در میانهٔ هر استان، بسیار ملایم
 *  • کارت مشخصات قله در گوشهٔ بالا-راست نقشه با دکمهٔ «مشاهده قله»
 *  • دکمه‌های + / − / نمای کامل در پایین-چپ نقشه (عمودی) + قطب‌نما و راهنما
 *
 * رنگ کلی نقشه همان تم آبی فعلی می‌ماند؛ فقط نشان قله از سبز پررنگِ مرجع به
 * آبی پررنگِ برند تغییر می‌کند (--map-peak).
 *
 * زوم: دکمه‌ها، چرخ موس، پینچ، کشیدن و دابل‌کلیک. چرخ موس عمداً ظریف‌تر از
 * مرجع است (پلهٔ ۱٫۳ در برابر ۰٫۰۸ درجه) و اسکرول صفحه را نمی‌بلعد.
 */

/** Bounding box of the drawn Iran landmass in SVG units. */
const IRAN_LAND = { x: 46.2, y: 40.7, w: 908.9, h: 825.8 };
/** Breathing room around the land at fit zoom (fraction, per side). */
const LAND_PAD = 0.055;
const ZOOM_STEP = 1.45;
const WHEEL_STEP = 1.3;
const DBL_STEP = 1.6;
const MAX_ZOOM = 13; // deepest zoom-in, relative to the fit view (1300٪)
/** شعاع خوشه‌بندی بر حسب پیکسل صفحه — هم‌تراز با سایت مرجع (۵۲px). */
const CLUSTER_PX = 52;
/** اندازهٔ برچسب نام استان روی صفحه (پیکسل) — همیشه ثابت و همیشه ملایم. */
const PROV_LABEL_PX = 10;
/** ضریب تخمین پهنای متن فارسی نسبت به اندازهٔ فونت. */
const PROV_LABEL_W_RATIO = 0.5;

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

/** Peak pin position: real projection when coordinates exist, legacy mapX/mapY otherwise. */
function pinPos(p: Peak): { x: number; y: number } {
  if (p.lat !== 0 || p.lng !== 0) return projectLatLng(p.lat, p.lng);
  return {
    x: ((p.mapX + 4) / 108) * IRAN_VIEWBOX.w,
    y: ((p.mapY + 4) / 108) * IRAN_VIEWBOX.h,
  };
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

/* ────────────────────────── خوشه‌بندی قله‌ها ────────────────────────── */

interface PinPoint {
  peak: Peak;
  x: number;
  y: number;
}

interface MapCluster {
  id: string;
  x: number;
  y: number;
  members: Peak[];
  count: number;
}

/**
 * قله‌هایی که روی صفحه از هم نزدیک‌تر از `radius` (واحد SVG) باشند در یک
 * خوشه ادغام می‌شوند. پیاده‌سازی سبک «greedy + شبکهٔ فضایی» — بدون وابستگی
 * بیرونی و در عمل سریع برای صدها قله.
 */
function clusterPins(points: PinPoint[], radius: number): MapCluster[] {
  if (!(radius > 0) || points.length < 2) {
    return points.map((p) => ({
      id: `peak-${p.peak.id}`,
      x: p.x,
      y: p.y,
      members: [p.peak],
      count: 1,
    }));
  }

  const cell = radius;
  const grid = new Map<string, number[]>();
  points.forEach((p, i) => {
    const key = `${Math.floor(p.x / cell)}:${Math.floor(p.y / cell)}`;
    const bucket = grid.get(key);
    if (bucket) bucket.push(i);
    else grid.set(key, [i]);
  });

  const taken = new Array(points.length).fill(false);
  const out: MapCluster[] = [];

  for (let i = 0; i < points.length; i++) {
    if (taken[i]) continue;
    taken[i] = true;
    const seed = points[i];
    const group: PinPoint[] = [seed];

    const gx = Math.floor(seed.x / cell);
    const gy = Math.floor(seed.y / cell);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const bucket = grid.get(`${gx + dx}:${gy + dy}`);
        if (!bucket) continue;
        for (const j of bucket) {
          if (taken[j]) continue;
          const q = points[j];
          if (Math.hypot(q.x - seed.x, q.y - seed.y) <= radius) {
            taken[j] = true;
            group.push(q);
          }
        }
      }
    }

    const sx = group.reduce((s, p) => s + p.x, 0) / group.length;
    const sy = group.reduce((s, p) => s + p.y, 0) / group.length;
    out.push({
      id: group.length > 1 ? `cluster-${group.map((p) => p.peak.id).join("-")}` : `peak-${seed.peak.id}`,
      x: sx,
      y: sy,
      members: group.map((p) => p.peak),
      count: group.length,
    });
  }

  return out;
}

/** کمترین فاصلهٔ بین اعضای یک خوشه (واحد SVG) — برای محاسبهٔ زومِ «تفکیک». */
function minPairDistance(members: Peak[]): number {
  let min = Infinity;
  for (let i = 0; i < members.length; i++) {
    for (let j = i + 1; j < members.length; j++) {
      const a = pinPos(members[i]);
      const b = pinPos(members[j]);
      min = Math.min(min, Math.hypot(a.x - b.x, a.y - b.y));
    }
  }
  return min;
}

/* ────────────────────── برچسب نام استان‌ها ────────────────────── */

/** کوچک‌ترین کادر مسیر (برای مرتب‌سازی و تشخیص هم‌پوشانی برچسب‌ها). */
function pathBox(d: string): { w: number; h: number } {
  const tokens = d.match(/[A-Za-z]|-?\d*\.?\d+(?:[eE][-+]?\d+)?/g) ?? [];
  let i = 0;
  let x = 0;
  let y = 0;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let cmd = "";
  const put = (nx: number, ny: number) => {
    x = nx;
    y = ny;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  };

  while (i < tokens.length) {
    const t = tokens[i];
    if (/[A-Za-z]/.test(t)) {
      cmd = t;
      i++;
      continue;
    }
    if (cmd === "M" || cmd === "m" || cmd === "L" || cmd === "l") {
      const nx = parseFloat(t);
      i++;
      if (i >= tokens.length) break;
      const ny = parseFloat(tokens[i]);
      i++;
      const rel = cmd === "m" || cmd === "l";
      put(rel ? x + nx : nx, rel ? y + ny : ny);
      if (cmd === "M") cmd = "L";
      else if (cmd === "m") cmd = "l";
    } else {
      i++;
    }
  }

  return { w: maxX - minX, h: maxY - minY };
}

/**
 * جای برچسب هر استان در میانهٔ خودش (labelX/labelY = مرکز مسیر استان).
 * سطح (area) برای مرتب‌سازی استفاده می‌شود: استان‌های بزرگ‌تر اول برچسب
 * می‌گیرند و برچسب استان‌های کوچک‌تری که روی هم می‌افتند حذف می‌شود.
 */
const PROVINCE_LABELS: { name: string; x: number; y: number; area: number }[] = IRAN_PROVINCES.map(
  (p) => {
    const box = pathBox(p.d);
    return { name: provinceFa(p.name), x: p.labelX, y: p.labelY, area: box.w * box.h };
  }
).sort((a, b) => b.area - a.area);

/* ──────────────────────────── کامپوننت ──────────────────────────── */

export function IranMap({
  peaks,
  query,
  onQueryChange,
}: {
  peaks: Peak[];
  query: string;
  onQueryChange: (v: string) => void;
}) {
  /** جستجوی نام قله: آیکون ذره‌بین گوشهٔ بالا-راست، با کلیک باکس از کنار باز می‌شود. */
  const [searchOpen, setSearchOpen] = useState(false);
  const searchShown = searchOpen || query !== "";
  const boxRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  /** همیشه آخرین viewport — برای لیسنر wheel بومی که یک‌بار ثبت می‌شود. */
  const viewRef = useRef<Rect>(INITIAL_BASE);
  const baseRef = useRef<Rect>(INITIAL_BASE);

  const [base, setBase] = useState<Rect>(INITIAL_BASE);
  const [containerW, setContainerW] = useState(1152);
  const [view, setView] = useState<Rect>(INITIAL_BASE);
  const [grabbing, setGrabbing] = useState(false);
  /** قلهٔ انتخاب‌شده — کارت مشخصات در گوشهٔ بالا-راست را نشان می‌دهد. */
  const [selected, setSelected] = useState<Peak | null>(null);
  /** اعضای خوشه‌ای که در بیشترین زوم باز شده است. */
  const [clusterOpen, setClusterOpen] = useState<Peak[] | null>(null);

  /** نقشه تا زدن دکمهٔ «نمایش نقشه» محو می‌ماند تا صفحه بتواند بی‌وقفه اسکرول شود. */
  const [revealed, setRevealed] = useState(false);
  /** هاور روی دکمهٔ پیش‌نمایش: نقشه برای دیدن قله‌ها موقتاً واضح می‌شود. */
  const [previewHover, setPreviewHover] = useState(false);
  /** نشان قله‌ای که زیرش برچسب نام باز است (هاور/فوکوس). */
  const [hoverId, setHoverId] = useState<string | null>(null);
  const landBlurred = !revealed && !previewHover;

  const dragging = useRef<{ px: number; py: number; vx: number; vy: number } | null>(null);
  /** true پس از یک درگ واقعی — کلیکِ بعدِ درگ نباید نشان را انتخاب کند */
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

  /** زوم تا سطح مشخص و قرار دادن نقطهٔ دلخواه در مرکز کادر. */
  const zoomToPoint = useCallback((ux: number, uy: number, targetZoom: number) => {
    setView((v) => {
      const b = baseRef.current;
      const w = clamp(b.w / targetZoom, b.w / MAX_ZOOM, b.w);
      const h = w * (b.h / b.w);
      const x = clamp(ux - w / 2, IRAN_LAND.x - w * 0.8, IRAN_LAND.x + IRAN_LAND.w - w * 0.2);
      const y = clamp(uy - h / 2, IRAN_LAND.y - h * 0.8, IRAN_LAND.y + IRAN_LAND.h - h * 0.2);
      return { x, y, w, h };
    });
  }, []);

  const zoomIn = () => zoomAt(ZOOM_STEP);
  const zoomOut = () => zoomAt(1 / ZOOM_STEP);
  const reset = () => {
    setView(baseRef.current);
    setSelected(null);
    setClusterOpen(null);
  };

  /**
   * wheel zoom toward the pointer (SVG user units) — با لیسنر بومیِ غیر·passive
   * ثبت می‌شود؛ React onWheel روی برخی مرورگرها passive است و preventDefault
   * در آن نادیده گرفته می‌شود (صفحه هنگام زوم اسکرول می‌کرد).
   * پلهٔ زوم عمداً ظریف نگه داشته شده (۱٫۳ در برابر ۰٫۰۸ سایت مرجع).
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
  /** ضریب زوم نسبت به نمای کامل. */
  const zoomFactor = base.w / view.w;
  /** چند پیکسل صفحه معادل یک واحد SVG — مبنای اندازهٔ ثابت نشان‌ها. */
  const pxPerUnit = containerW / view.w;
  /** مقیاس گروه داخلی هر نشان: اندازهٔ نشان روی صفحه همیشه ثابت می‌ماند. */
  const pinScale = 1 / pxPerUnit;
  /** شعاع خوشه‌بندی بر حسب واحد SVG (معادل CLUSTER_PX پیکسل روی صفحه). */
  const clusterRadius = CLUSTER_PX / pxPerUnit;

  const points = useMemo<PinPoint[]>(
    () => peaks.map((p) => ({ peak: p, ...pinPos(p) })),
    [peaks]
  );
  const clusters = useMemo(() => clusterPins(points, clusterRadius), [points, clusterRadius]);

  /**
   * برچسب نام استان‌ها — اندازهٔ ثابت روی صفحه (همیشه ملایم) و بدون
   * هم‌پوشانی: استان‌های کوچکی که برچسبشان به برچسب همسایه می‌خورد حذف
   * می‌شوند. با زوم بیشتر، استان‌ها از هم فاصله می‌گیرند و برچسب‌های
   * بیشتری دیده می‌شوند.
   */
  const visibleProvLabels = useMemo(() => {
    const placed: { x0: number; x1: number; y0: number; y1: number }[] = [];
    const out: { name: string; x: number; y: number }[] = [];
    const ch = containerW * (base.h / base.w);
    for (const l of PROVINCE_LABELS) {
      const sx = (l.x - view.x) * pxPerUnit;
      const sy = (l.y - view.y) * pxPerUnit;
      if (sx < -80 || sx > containerW + 80 || sy < -60 || sy > ch + 60) continue;
      const w = l.name.length * PROV_LABEL_PX * PROV_LABEL_W_RATIO + 6;
      const h = PROV_LABEL_PX * 1.35;
      const r = { x0: sx - w / 2, x1: sx + w / 2, y0: sy - h / 2, y1: sy + h / 2 };
      const clash = placed.some(
        (q) => !(r.x1 < q.x0 || r.x0 > q.x1 || r.y1 < q.y0 || r.y0 > q.y1)
      );
      if (clash) continue;
      placed.push(r);
      out.push({ name: l.name, x: l.x, y: l.y });
    }
    return out;
  }, [view, pxPerUnit, containerW, base]);

  const openPeak = (p: Peak) => {
    if (moved.current) return;
    setSelected(p);
    setClusterOpen(null);
  };

  /** کلیک روی خوشه: زوم تا جایی که قله‌ها از هم تفکیک شوند. */
  const openCluster = (c: MapCluster) => {
    if (moved.current) return;
    setSelected(null);
    if (zoomFactor >= MAX_ZOOM - 0.05) {
      // در بیشترین زوم دیگر نمی‌شود بیشتر زوم کرد → فهرست اعضا را باز کن
      setClusterOpen(c.members);
      return;
    }
    setClusterOpen(null);
    const minDist = minPairDistance(c.members);
    const neededPxPerUnit = minDist > 0 ? (CLUSTER_PX / minDist) * 1.15 : pxPerUnit * 2;
    const targetZoom = clamp(
      Math.max(zoomFactor * 2, (base.w * neededPxPerUnit) / containerW),
      1,
      MAX_ZOOM
    );
    zoomToPoint(c.x, c.y, targetZoom);
  };

  return (
    <div className="rounded-2xl border border-line bg-card overflow-hidden">
    <div className="relative">
      <div
        ref={boxRef}
        className={cn(
          "iran-map-surface relative w-full overflow-hidden touch-none select-none transition-all duration-300",
          grabbing ? "cursor-grabbing" : "cursor-grab",
          "aspect-[4/5] sm:aspect-[6/5] md:aspect-[4/3] lg:aspect-[16/10]",
          !revealed && "pointer-events-none select-none lg:pointer-events-auto",
          landBlurred && "blur-md lg:blur-none"
        )}
      >
        <svg
          ref={svgRef}
          viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
          className="absolute inset-0 h-full w-full"
          preserveAspectRatio="xMidYMid slice"
          role="group"
          aria-label="نقشه پراکنش قله‌ها در ایران — با دکمه‌ها، چرخ موس، پینچ یا کشیدن بزرگ‌نمایی کنید"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endPointer}
          onPointerLeave={endPointer}
          onPointerCancel={endPointer}
          onClick={(e) => {
            // کلیک روی پس‌زمینهٔ نقشه → بستن کارت مشخصات
            const target = e.target as Element | null;
            if (target?.closest?.(".iran-map-pin")) return;
            setSelected(null);
            setClusterOpen(null);
          }}
          onDoubleClick={(e) => {
            const svg = svgRef.current;
            if (!svg) return;
            const rect = svg.getBoundingClientRect();
            zoomAt(
              DBL_STEP,
              view.x + ((e.clientX - rect.left) / rect.width) * view.w,
              view.y + ((e.clientY - rect.top) / rect.height) * view.h
            );
          }}
        >
          <defs>
            <linearGradient id="iran-btn" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fdeebf" />
              <stop offset="100%" stopColor="#fbd98f" />
            </linearGradient>
            <linearGradient id="iran-land" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="color-mix(in srgb, var(--map-land-1) 55%, var(--card))" />
              <stop offset="100%" stopColor="color-mix(in srgb, var(--map-land-2) 55%, var(--card))" />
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
                strokeOpacity="0.35"
                strokeWidth={0.8 / Math.sqrt(zoomFactor)}
                strokeLinejoin="round"
                className="iran-prov"
              >
                <title>{provinceFa(prov.name)}</title>
              </path>
            ))}
          </g>

          {/* نام استان‌ها — بسیار ملایم، در میانهٔ هر استان */}
          <g aria-hidden="true">
            {visibleProvLabels.map((l) => (
              <text
                key={l.name}
                x={l.x}
                y={l.y}
                textAnchor="middle"
                className="iran-prov-label"
                fontSize={PROV_LABEL_PX / pxPerUnit}
              >
                {l.name}
              </text>
            ))}
          </g>

          {/* نشان قله‌ها — تک‌قله یا خوشه */}
          {clusters.map((c) => {
            const isCluster = c.count > 1;
            const label = isCluster ? `${toFa(c.count)} قله نزدیک هم` : c.members[0].name;
            const isSelected = !isCluster && selected?.id === c.members[0].id;
            return (
              <g
                key={c.id}
                transform={`translate(${c.x},${c.y})`}
                className={cn("iran-map-pin", isCluster && "iran-map-pin-cluster")}
                role="button"
                tabIndex={0}
                aria-label={isCluster ? `گروه ${toFa(c.count)} قله` : `قله ${c.members[0].name}`}
                data-selected={isSelected ? "true" : undefined}
                onMouseEnter={() => setHoverId(c.id)}
                onMouseLeave={() => setHoverId((h) => (h === c.id ? null : h))}
                onFocus={() => setHoverId(c.id)}
                onBlur={() => setHoverId((h) => (h === c.id ? null : h))}
                onClick={(e) => {
                  e.stopPropagation();
                  if (isCluster) openCluster(c);
                  else openPeak(c.members[0]);
                }}
                onKeyDown={(e) => {
                  if (e.key !== "Enter" && e.key !== " ") return;
                  e.preventDefault();
                  if (isCluster) openCluster(c);
                  else openPeak(c.members[0]);
                }}
              >
                <g transform={`scale(${pinScale.toFixed(4)})`}>
                  <title>
                    {isCluster
                      ? `${toFa(c.count)} قله در این ناحیه — برای تفکیک کلیک کنید`
                      : `${c.members[0].name} — ارتفاع ${faNumber(c.members[0].height)} متر`}
                  </title>
                  <rect className="iran-map-pin-hit" x="-20" y="-24" width="40" height="44" />
                  {/* نشان کوه — دو قله با کلاهک برفی (مثل سایت مرجع) */}
                  <path className="iran-map-pin-mountain" d="M-13 10 -3 -12 2 -3 6 -8 16 10Z" />
                  <path className="iran-map-pin-snow" d="m-3-12-4 9 4-2 3 3 2-1Z" />
                  {isCluster && (
                    <g style={{ opacity: hoverId === c.id ? 0 : 1, transition: "opacity 0.15s ease" }}>
                      <rect className="iran-map-cluster-badge" x="7" y="-18" width="24" height="18" rx="5" />
                      <text className="iran-map-cluster-count" x="19" y="-5" textAnchor="middle">
                        {toFa(c.count)}
                      </text>
                    </g>
                  )}
                </g>
              </g>
            );
          })}

          {/* برچسب نام — لایهٔ جدا و روی همهٔ نشان‌ها تا هیچ قله‌ای رویش نیفتد */}
          {clusters.map((c) => {
            const isSelected = c.count === 1 && selected?.id === c.members[0].id;
            if (hoverId !== c.id && !isSelected) return null;
            const label = c.count > 1 ? `${toFa(c.count)} قله نزدیک هم` : c.members[0].name;
            const w = label.length * 8 + 18;
            return (
              <g
                key={`callout-${c.id}`}
                transform={`translate(${c.x},${c.y}) scale(${pinScale.toFixed(4)})`}
                className="pointer-events-none"
              >
                <rect x={-w / 2} y="-30" width={w} height="20" rx="7" fill="url(#iran-btn)" stroke="#f0c26b" strokeWidth="1" />
                <text x="0" y="-20" textAnchor="middle" dominantBaseline="central" className="iran-map-pin-name">
                  {label}
                </text>
              </g>
            );
          })}
        </svg>

        {/* دکمه‌های زوم — پایین-چپ نقشه، عمودی (مثل سایت مرجع) */}
        <div className="iran-map-tools">
          <span className="iran-map-scale" dir="ltr">
            ×{toFa(zoomPct)}٪
          </span>
          <button type="button" onClick={zoomIn} aria-label="بزرگ‌نمایی" title="بزرگ‌نمایی" className="iran-map-tool-btn">
            <Plus className="size-6" />
          </button>
          <button type="button" onClick={zoomOut} aria-label="کوچک‌نمایی" title="کوچک‌نمایی" className="iran-map-tool-btn">
            <Minus className="size-6" />
          </button>
          <button type="button" onClick={reset} aria-label="نمای کامل نقشه" title="نمای کامل نقشه" className="iran-map-tool-btn">
            <LocateFixed className="size-6" />
          </button>
        </div>


        {/* راهنما — پایین-راست */}
        <div className="iran-map-legend">
          <Mountain className="size-4" aria-hidden="true" />
          <span>{toFa(peaks.length)} قله روی نقشه</span>
        </div>

        <span className="iran-map-credit" dir="ltr">
          Map geometry © simplemaps.com
        </span>

        <div
          className={cn(
            "absolute right-4 top-4 z-30 flex h-14 items-center overflow-hidden rounded-full border border-[#f0c26b] bg-[linear-gradient(160deg,#fdeebf_0%,#fbd98f_100%)] shadow-card transition-[width] duration-300",
            searchShown ? "w-80" : "w-14"
          )}
        >
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="جستجوی قله"
            title="جستجوی قله"
            className="grid size-14 shrink-0 place-items-center text-ink-on-sun transition-colors hover:bg-black/5"
          >
            <Search className="size-6" />
          </button>
          {searchShown && (
            <>
              <input
                autoFocus
                value={query}
                onChange={(e) => onQueryChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    onQueryChange("");
                    setSearchOpen(false);
                  }
                }}
                placeholder="نام قله را جستجو کنید…"
                aria-label="جستجوی نام قله"
                className="min-w-0 flex-1 bg-transparent text-sm text-ink-on-sun outline-none placeholder:text-ink-on-sun/60"
              />
              <button
                type="button"
                onClick={() => {
                  onQueryChange("");
                  setSearchOpen(false);
                }}
                aria-label="بستن جستجو"
                className="mx-1 grid size-7 shrink-0 place-items-center rounded-full text-ink-on-sun/80 transition-colors hover:bg-black/10 hover:text-ink-on-sun"
              >
                <X className="size-3.5" />
              </button>
            </>
          )}
        </div>

        {/* کارت مشخصات قله — گوشهٔ بالا-راست */}
        {selected && (
          <div className="iran-map-selection" dir="rtl" role="dialog" aria-label={`مشخصات ${selected.name}`}>
            <button
              type="button"
              className="iran-map-selection-close"
              onClick={() => setSelected(null)}
              aria-label="بستن اطلاعات قله"
            >
              <X className="size-3.5" />
            </button>
            <div className="relative h-20 w-full overflow-hidden bg-sand">
              <Image
                src={selected.image || PEAK_FALLBACK_IMAGE}
                alt={selected.name}
                fill
                sizes="220px"
                className="object-cover"
              />
            </div>
            <div className="p-3">
              <h3 className="text-[15px] font-bold text-ink">{selected.name}</h3>
              <p className="mt-1 flex items-center gap-1 text-[12px] text-smoke">
                <Mountain className="size-3.5 shrink-0 text-lake" aria-hidden="true" />
                {faNumber(selected.height)} متر · {selected.province}
              </p>
              <p className="mt-0.5 text-[11px] text-smoke">
                {selected.range} · بهترین فصل: {selected.bestSeason}
              </p>
              <AppLink
                href={`/peaks/${encodeURIComponent(selected.name)}`}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-forest-tint px-3 py-2 text-[12px] font-bold text-forest-ink transition-colors hover:bg-forest hover:text-white"
              >
                مشاهده قله
                <ArrowLeft className="size-3.5" />
              </AppLink>
            </div>
          </div>
        )}

        {/* فهرست قله‌های یک خوشه — وقتی دیگر نمی‌شود بیشتر زوم کرد */}
        {clusterOpen && clusterOpen.length > 0 && (
          <div className="iran-map-selection" dir="rtl" role="dialog" aria-label="قله‌های این ناحیه">
            <button
              type="button"
              className="iran-map-selection-close"
              onClick={() => setClusterOpen(null)}
              aria-label="بستن فهرست قله‌ها"
            >
              <X className="size-3.5" />
            </button>
            <div className="p-3">
              <strong className="text-[13px] text-ink">قله‌های این ناحیه</strong>
              <ul className="mt-2 space-y-0.5">
                {clusterOpen.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelected(p);
                        setClusterOpen(null);
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-[12px] transition-colors hover:bg-forest-tint"
                    >
                      <span className="font-bold text-ink">{p.name}</span>
                      <span className="tabular-fa text-[11px] text-smoke">{faNumber(p.height)} متر</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>

      {!revealed && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-card/10 p-4 lg:hidden">
          <Button
            type="button"
            onClick={() => setRevealed(true)}
            onMouseEnter={() => setPreviewHover(true)}
            onMouseLeave={() => setPreviewHover(false)}
            onFocus={() => setPreviewHover(true)}
            onBlur={() => setPreviewHover(false)}
            className="gap-2 rounded-xl px-5 py-2.5 text-sm shadow-card"
          >
            <Eye className="size-4" />
            نمایش نقشه
          </Button>
          <p className="max-w-xs text-center text-[11px] text-smoke">برای مشاهدهٔ نقشهٔ قله‌ها دکمه را بزنید.</p>
        </div>
      )}
    </div>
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
