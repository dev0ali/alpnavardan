"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Image from "next/image";
import { ArrowLeft, CalendarDays, Compass, LocateFixed, MapPin, Minus, Mountain, Plus, Star, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { toFa, faNumber } from "@/lib/fa";
import { peakUrlName } from "@/lib/slug";
import { PEAK_FALLBACK_IMAGE } from "@/lib/images";
import { cardThumbSrc } from "@/lib/media-preview";
import { IRAN_VIEWBOX, IRAN_PROVINCES, projectLatLng, unprojectLatLng, SVG_UNITS_PER_DEG_LNG } from "@/components/site/iran-admin1";
import { AppLink } from "@/components/site/app-link";
import type { Peak, PeakMarker } from "@/lib/types";

/**
 * نقشهٔ پراکنش قله‌ها روی نقشهٔ واقعی ایران (simplemaps.com — رایگان برای
 * استفادهٔ تجاری).
 *
 *  • شبکهٔ مختصات جغرافیایی بسیار ملایم + سایهٔ تفکیک خشکی ایران از آب
 *  • تفکیک بصری قله‌های سیمرغی (طلایی/کهربایی با نشان ستاره) از سایر قله‌ها
 *  • فیلتر سریع «همه / سیمرغی» روی نقشه + نمایش نام استان هنگام هاور
 *  • ادغام قله‌های نزدیک در یک خوشه و تفکیک خودکار با زوم
 *  • کارت مشخصات قله با تصویر بندانگشتی استاندارد، ارتفاع، فصل صعود و دکمهٔ زوم روی قله
 */

/** Bounding box of the drawn Iran landmass in SVG units. */
const IRAN_LAND = { x: 46.2, y: 40.7, w: 908.9, h: 825.8 };
/** Breathing room around the land at fit zoom (fraction, per side). */
const LAND_PAD = 0.055;
const ZOOM_STEP = 1.45;
const WHEEL_STEP = 1.3;
const DBL_STEP = 1.6;
const MAX_ZOOM = 170; // deepest zoom-in, relative to the fit view (17000٪ — کاشی‌های OSM تا زوم ۱۳ می‌رسند که نام قله زیر گره نمایش داده می‌شود)
/** از این زوم (۸۰۰٪) به بعد، به‌جای خوشه‌های سمت سرور، قله‌های تک‌به‌تک داخل bbox لود می‌شوند. */
const PEAK_MIN_ZOOM = 8;
/** از این زوم (۱۸۰۰٪) به بعد، به‌جای نقشهٔ برداری، نقشهٔ OpenStreetMap با کاشی‌های واقعی
 *  نمایش داده می‌شود و قله‌ها روی آن قرار می‌گیرند (مقیاس کاملاً هم‌راستا با زوم برداری). */
const OSM_MIN_ZOOM = 18;
/** مدت فِید تعویض لایهٔ برداری ↔ OSM (میلی‌ثانیه). */
const LAYER_FADE_MS = 420;
/** شعاع خوشه‌بندی بر حسب پیکسل صفحه — کمی کاهش یافته تا قله‌های دورتر زودتر از هم جدا شوند. */
const CLUSTER_PX = 32;
/** جای‌نمای سبک خوشه‌ها هنگام بارگذاری اولیه — فقط چند حباب چشمک‌زن، بدون بلاک کردن نقشه. */
const SKELETON_PINS: [number, number][] = [
  [30, 35], [42, 28], [55, 32], [62, 40], [48, 48],
  [36, 55], [58, 58], [44, 63], [66, 50], [28, 48],
];

const SEA_LABELS = [
  { name: "دریای خزر", x: 420, y: 120 },
  { name: "خلیج فارس", x: 392, y: 795 },
  { name: "دریای عمان", x: 620, y: 870 },
];
const SEA_LABEL_PX = 12;
const PROV_LABEL_PX = 10;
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

/** Web-Mercator world pixel of a WGS84 coordinate at fractional OSM zoom z (1px ≈ 1 css px). */
function latLngToWorldPx(lat: number, lng: number, z: number): { x: number; y: number } {
  const scale = 256 * Math.pow(2, z);
  const s = Math.sin((lat * Math.PI) / 180);
  const y = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * scale;
  return { x: ((lng + 180) / 360) * scale, y };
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

/**
 * نشانگرهای قله‌های هم‌پروفایل (سرکچال ۱/۲/۳، دوبرار ۱/۲، …) — یک رکورد قله،
 * چند پین روی نقشه که همه به همان پروفایل لینک می‌شوند.
 */
function parseExtraMarkers(p: Peak): PeakMarker[] {
  const raw = p.extraMarkers;
  if (!raw) return [];
  let parsed: unknown = raw;
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(
    (m): m is PeakMarker =>
      Boolean(m) && typeof m === "object" && typeof (m as PeakMarker).lat === "number" &&
      typeof (m as PeakMarker).lng === "number"
  );
}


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
  /** خوشهٔ سمت سرور — قله‌های داخلش هنوز لود نشده‌اند */
  server?: boolean;
  simorgh?: boolean;
  province?: string;
}

/** پاسخ /api/peaks/map */
interface MapResponse {
  mode: "clusters" | "peaks";
  clusters: {
    id: string;
    lat: number;
    lng: number;
    count: number;
    province?: string;
    simorgh?: boolean;
    /** فقط برای خوشه‌های تک‌قله: اطلاعات همان قله برای رندر پین معمولی */
    peak?: { id: string; name: string; height: number };
  }[];
  items: Peak[];
  stats: { total: number; simorgh: number; high: number; provinces: { name: string; count: number }[] };
}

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

  // خوشه‌بندی سلسله‌مراتبی بر اساس نزدیک‌ترین جفت مرکزها:
  // قله‌های بسیار نزدیک (مثل توچال، آزادکوه و خلنو) همیشه اول کنار هم جمع می‌شوند
  // تا هنگام بزرگ‌نمایی، یک خوشهٔ ۲تایی ناگهان به ۱ + ۳ تبدیل نشود.
  const groups = points.map((p) => ({
    x: p.x,
    y: p.y,
    members: [p.peak],
  }));

  while (groups.length > 1) {
    let bestDist = Infinity;
    let bi = -1;
    let bj = -1;
    for (let i = 0; i < groups.length; i++) {
      for (let j = i + 1; j < groups.length; j++) {
        const d = Math.hypot(groups[i].x - groups[j].x, groups[i].y - groups[j].y);
        if (d <= radius && d < bestDist) {
          bestDist = d;
          bi = i;
          bj = j;
        }
      }
    }
    if (bi === -1) break;
    const a = groups[bi];
    const b = groups[bj];
    const total = a.members.length + b.members.length;
    groups[bi] = {
      x: (a.x * a.members.length + b.x * b.members.length) / total,
      y: (a.y * a.members.length + b.y * b.members.length) / total,
      members: [...a.members, ...b.members],
    };
    groups.splice(bj, 1);
  }

  return groups.map((g) => ({
    id:
      g.members.length > 1
        ? `cluster-${g.members
            .map((m) => m.id)
            .sort()
            .join("-")}`
        : `peak-${g.members[0].id}`,
    x: g.x,
    y: g.y,
    members: g.members,
    count: g.members.length,
  }));
}

/**
 * جداسازی نرم پین‌های منفرد در بزرگ‌نمایی بالا تا اگر دو قله جغرافیایی بسیار نزدیک باشند
 * (مثل علم‌کوه و تخت سلیمان با فاصلهٔ ~۳ کیلومتر)، آیکون و برچسب آن‌ها روی هم نیفتند.
 */
function declutterSinglePins(clusters: MapCluster[], pxPerUnit: number, minScreenPx = 42): MapCluster[] {
  if (!(pxPerUnit > 0) || clusters.length < 2) return clusters;
  const minDist = minScreenPx / pxPerUnit;
  const out = clusters.map((c) => ({ ...c }));

  for (let pass = 0; pass < 4; pass++) {
    let moved = false;
    for (let i = 0; i < out.length; i++) {
      if (out[i].count !== 1) continue;
      for (let j = i + 1; j < out.length; j++) {
        if (out[j].count !== 1) continue;
        let dx = out[j].x - out[i].x;
        let dy = out[j].y - out[i].y;
        const dist = Math.hypot(dx, dy);
        if (dist >= minDist) continue;
        moved = true;
        if (dist < 1e-4) {
          const angle = ((i * 137.5) % 360) * (Math.PI / 180);
          dx = Math.cos(angle);
          dy = Math.sin(angle);
        } else {
          dx /= dist;
          dy /= dist;
        }
        const push = (minDist - dist) * 0.52;
        out[i].x -= dx * push;
        out[i].y -= dy * push;
        out[j].x += dx * push;
        out[j].y += dy * push;
      }
    }
    if (!moved) break;
  }

  return out;
}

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

const PROVINCE_LABELS: { name: string; x: number; y: number; area: number }[] = IRAN_PROVINCES.map(
  (p) => {
    const box = pathBox(p.d);
    return { name: provinceFa(p.name), x: p.labelX, y: p.labelY, area: box.w * box.h };
  }
).sort((a, b) => b.area - a.area);

/* ──────────────────────────── کامپوننت ──────────────────────────── */

export function IranMap({
  q = "",
  province = "all",
  active = true,
  flush = false,
}: {
  q?: string;
  province?: string;
  /** فقط وقتی نقشه نمایان است درخواست می‌فرستد (کشوی بسته = بدون درخواست) */
  active?: boolean;
  /** داخل کشو: بدون کادر/گردی اضافی، لب‌به‌لب با باکس کشو */
  flush?: boolean;
}) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const viewRef = useRef<Rect>(INITIAL_BASE);
  const baseRef = useRef<Rect>(INITIAL_BASE);

  const [base, setBase] = useState<Rect>(INITIAL_BASE);
  const [containerW, setContainerW] = useState(1152);
  const [containerH, setContainerH] = useState(720);
  const [view, setView] = useState<Rect>(INITIAL_BASE);
  const [grabbing, setGrabbing] = useState(false);
  const [selected, setSelected] = useState<Peak | null>(null);
  const [clusterOpen, setClusterOpen] = useState<Peak[] | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [hoverProvince, setHoverProvince] = useState<string | null>(null);
  const [mapFilter, setMapFilter] = useState<"all" | "simorgh" | "high4000">("all");

  const dragging = useRef<{ px: number; py: number; vx: number; vy: number } | null>(null);
  const moved = useRef(false);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; w: number } | null>(null);

  /* ── دادهٔ تنبل نقشه ──
     تا زوم ۸۰۰٪ فقط خوشه‌ها از سرور می‌آیند (بدون هیچ قله‌ای در پس‌زمینه)؛
     بعد از آن فقط قله‌های داخل bbox نمای فعلی. تغییر نما با ۲۶۰ms تأخیر
     اعمال می‌شود تا حرکت/زوم پیوسته باعث رگبار درخواست نشود. */
  const zoomNow = base.w / view.w;
  const bboxNow = useMemo(() => {
    const nw = unprojectLatLng(view.x, view.y);
    const se = unprojectLatLng(view.x + view.w, view.y + view.h);
    return [
      Math.min(nw.lng, se.lng),
      Math.min(nw.lat, se.lat),
      Math.max(nw.lng, se.lng),
      Math.max(nw.lat, se.lat),
    ] as const;
  }, [view]);
  const [debounced, setDebounced] = useState({ z: zoomNow, bbox: bboxNow });
  useEffect(() => {
    const t = setTimeout(() => setDebounced({ z: zoomNow, bbox: bboxNow }), 260);
    return () => clearTimeout(t);
  }, [zoomNow, bboxNow]);

  const mapMode = debounced.z >= PEAK_MIN_ZOOM ? "peaks" : "clusters";
  const mapParams = useMemo(() => {
    const p = new URLSearchParams({ z: debounced.z.toFixed(2), filter: mapFilter });
    if (q.trim()) p.set("q", q.trim());
    if (province !== "all") p.set("province", province);
    // bbox در هر دو حالت فرستاده می‌شود تا خوشه‌های خارج از نما هم لود نشوند
    p.set("bbox", debounced.bbox.map((n) => n.toFixed(4)).join(","));
    return p.toString();
  }, [debounced, mapFilter, q, province, mapMode]);

  const {
    data: mapData,
    isLoading: mapLoading,
    isFetching: mapFetching,
  } = useQuery({
    queryKey: ["peaks", "map", mapParams],
    queryFn: () =>
      fetch(`/api/peaks/map?${mapParams}`).then((r) => {
        if (!r.ok) throw new Error("peaks-map");
        return r.json() as Promise<MapResponse>;
      }),
    enabled: active,
    staleTime: 5 * 60 * 1000,
    // هنگام پن/زوم، دادهٔ نمای قبلی تا رسیدن پاسخ جدید سر جایش می‌ماند
    placeholderData: (prev) => prev,
  });

  const simorghPeaksCount = mapData?.stats.simorgh ?? 0;
  const highPeaksCount = mapData?.stats.high ?? 0;
  const provincePeakCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of mapData?.stats.provinces ?? []) counts.set(p.name, p.count);
    return counts;
  }, [mapData]);
  const visiblePeaks = useMemo(() => {
    const items = mapData?.items ?? [];
    if (mapFilter === "simorgh") return items.filter((p) => p.simorgh);
    if (mapFilter === "high4000") return items.filter((p) => p.height >= 4000);
    return items;
  }, [mapData, mapFilter]);

  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0].contentRect;
      const cw = Math.round(r.width);
      const ch = Math.round(r.height);
      if (cw <= 0 || ch <= 0) return;
      setContainerW(cw);
      setContainerH(ch);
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
      const anchorX = cx ?? v.x + v.w / 2;
      const anchorY = cy ?? v.y + v.h / 2;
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

  const zoomToPoint = useCallback((ux: number, uy: number, targetZoom: number) => {
    setView(() => {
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

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const handler = (e: WheelEvent) => {
      e.preventDefault();
      const rect = box.getBoundingClientRect();
      const v = viewRef.current;
      const ux = v.x + ((e.clientX - rect.left) / rect.width) * v.w;
      const uy = v.y + ((e.clientY - rect.top) / rect.height) * v.h;
      zoomAt(e.deltaY < 0 ? WHEEL_STEP : 1 / WHEEL_STEP, ux, uy);
    };
    box.addEventListener("wheel", handler, { passive: false });
    return () => box.removeEventListener("wheel", handler);
  }, [zoomAt]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    // در برخی مرورگرها/دستگاه‌ها (قلم، لمس هم‌زمان و رویدادهای سنتزی) فعال نبودن
    // اشاره‌گر فعال باعث خطای setPointerCapture می‌شود — بی‌خطر نادیده گرفته می‌شود.
    try {
      (e.target as Element).setPointerCapture?.(e.pointerId);
    } catch {
      /* no active pointer — drag/pan بدون capture هم کار می‌کند */
    }
    if (pointers.current.size === 2) {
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

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = boxRef.current;
    if (!box) return;
    const pt = pointers.current.get(e.pointerId);
    if (pt) {
      pt.x = e.clientX;
      pt.y = e.clientY;
    }
    if (pinch.current && pointers.current.size >= 2) {
      const pts = [...pointers.current.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (dist > 1) {
        const rect = box.getBoundingClientRect();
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
    const rect = box.getBoundingClientRect();
    const kx = viewRef.current.w / rect.width;
    const dx = e.clientX - d.px;
    const dy = e.clientY - d.py;
    if (Math.abs(dx) + Math.abs(dy) > 4) moved.current = true;
    setView((v) => {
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

  const endPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (pointers.current.size === 1) {
      const [p] = [...pointers.current.values()];
      dragging.current = { px: p.x, py: p.y, vx: viewRef.current.x, vy: viewRef.current.y };
      setGrabbing(true);
    } else if (pointers.current.size === 0) {
      dragging.current = null;
      setGrabbing(false);
    }
  };

  const zoomPct = Math.round((base.w / view.w) * 100);
  const zoomFactor = base.w / view.w;
  const pxPerUnit = containerW / view.w;
  const pinScale = 1 / pxPerUnit;
  const osmActive = zoomFactor >= OSM_MIN_ZOOM;
  // خوشه‌بندی تا زوم ۱۱۹۰۰٪ (= ٪۷۰ حداکثر زوم) با شعاع کامل ادامه دارد و در
  // بازهٔ ۱۱۹۰۰٪ تا ۱۷۰۰۰٪ به‌تدریج صفر می‌شود تا در حداکثر زوم همهٔ قله‌ها — حتی
  // قله‌های بسیار نزدیک (مثل علم‌کوه و تخت سلیمان) — به‌صورت پین‌های جدا نمایش داده شوند.
  const effectiveClusterPx =
    zoomFactor >= 170
      ? 0
      : zoomFactor >= 119
        ? CLUSTER_PX * ((170 - zoomFactor) / 51)
        : CLUSTER_PX;
  const clusterRadius = effectiveClusterPx / pxPerUnit;

  // بارگیری تنبل کاشی‌های OSM: لایه فقط وقتی سوار می‌شود که زوم از ۱۸۰۰٪ بگذرد
  // (پیش از آن هیچ درخواستی به سرور کاشی نمی‌رود)؛ هنگام بازگشت به زیر ۱۸۰۰٪
  // ابتدا فِید می‌شود و پس از پایان انیمیشن پیاده می‌شود.
  const [osmMounted, setOsmMounted] = useState(false);
  useEffect(() => {
    if (osmActive) {
      setOsmMounted(true);
      return;
    }
    const t = setTimeout(() => setOsmMounted(false), LAYER_FADE_MS + 80);
    return () => clearTimeout(t);
  }, [osmActive]);

  const points = useMemo<PinPoint[]>(
    () =>
      visiblePeaks.flatMap((p) => {
        const pts: PinPoint[] = [{ peak: p, ...pinPos(p) }];
        parseExtraMarkers(p).forEach((m, i) => {
          // رکورد سنتزی با همان هویت قله (لینک پروفایل از نام اصلی ساخته می‌شود)
          // اما مختصات/ارتفاع/نام نمایشیِ خود نشانگر — تا روی نقشه پین جدا بگیرد.
          const synthetic: Peak = {
            ...p,
            id: `${p.id}::m${i + 1}`,
            lat: m.lat,
            lng: m.lng,
            height: typeof m.height === "number" && m.height > 0 ? m.height : p.height,
            displayName: m.name?.trim() || p.name,
          };
          pts.push({ peak: synthetic, ...pinPos(synthetic) });
        });
        return pts;
      }),
    [visiblePeaks]
  );
  const clientClusters = useMemo(() => {
    const grouped = clusterPins(points, clusterRadius);
    return zoomFactor >= 8 ? declutterSinglePins(grouped, pxPerUnit) : grouped;
  }, [points, clusterRadius, zoomFactor, pxPerUnit]);

  /* در زوم پایین فقط خوشه‌های سبک سرور (بدون members)؛ در زوم بالا،
     قله‌های لودشدهٔ همان نما با همان الگوریتم قبلی خوشه می‌شوند. */
  const clusters = useMemo<MapCluster[]>(() => {
    if (mapData?.mode === "clusters") {
      return mapData.clusters.map((c) => {
        const pos = projectLatLng(c.lat, c.lng);
        // خوشهٔ تک‌قلهٔ سرور → پین معمولی تک‌قله با نام/ارتفاع/شناسهٔ واقعی همان
        // قله (هاور = نام قله، کلیک = کارت مشخصات). این هم همان باگی بود که قبلاً
        // خوشه‌های بدون members در هاور کل صفحه را می‌انداخت.
        if (c.count === 1 && c.peak) {
          const single = {
            id: c.peak.id,
            name: c.peak.name,
            displayName: c.peak.name,
            height: c.peak.height,
            lat: c.lat,
            lng: c.lng,
            simorgh: Boolean(c.simorgh),
            province: c.province ?? "",
          } as Peak;
          return {
            id: `srv-${c.id}`,
            x: pos.x,
            y: pos.y,
            count: 1,
            members: [single],
            server: false,
            simorgh: Boolean(c.simorgh),
            province: c.province,
          };
        }
        return {
          id: `srv-${c.id}`,
          x: pos.x,
          y: pos.y,
          count: c.count,
          members: [],
          server: true,
          simorgh: Boolean(c.simorgh),
          province: c.province,
        };
      });
    }
    return clientClusters;
  }, [mapData, clientClusters]);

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

  const focusSelectedPeak = (p: Peak) => {
    const pos = pinPos(p);
    zoomToPoint(pos.x, pos.y, Math.max(zoomFactor, 3.2));
  };

  const openCluster = (c: MapCluster) => {
    if (moved.current) return;
    setSelected(null);
    // خوشهٔ سمت سرور: قله‌های داخلش هنوز لود نشده‌اند → زوم می‌کنیم تا
    // bbox جدید قله‌های تک‌به‌تک را از سرور بخواهد.
    if (c.server) {
      setClusterOpen(null);
      zoomToPoint(c.x, c.y, Math.max(zoomFactor * 2.2, PEAK_MIN_ZOOM * 1.2));
      return;
    }
    if (zoomFactor >= MAX_ZOOM - 0.05) {
      setClusterOpen(c.members);
      return;
    }
    setClusterOpen(null);
    const minDist = minPairDistance(c.members);
    const neededPxPerUnit = minDist > 0 ? (CLUSTER_PX / minDist) * 1.15 : pxPerUnit * 2;
    const rawTargetZoom = Math.max(zoomFactor * 2, (base.w * neededPxPerUnit) / containerW);
    const targetZoom = clamp(rawTargetZoom >= 93.5 ? MAX_ZOOM : rawTargetZoom, 1, MAX_ZOOM);
    zoomToPoint(c.x, c.y, targetZoom);
  };

  return (
    <div className={cn("overflow-hidden bg-card", !flush && "rounded-2xl border border-line")}>
      <div className="relative">
        <div
          ref={boxRef}
          className={cn(
            "iran-map-surface relative w-full overflow-hidden touch-none select-none transition-all duration-300",
            grabbing ? "cursor-grabbing" : "cursor-grab",
            "aspect-[4/5] sm:aspect-[6/5] md:aspect-[4/3] lg:aspect-[16/10]"
          )}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endPointer}
          onPointerLeave={endPointer}
          onPointerCancel={endPointer}
          onClick={(e) => {
            const target = e.target as Element | null;
            if (target?.closest?.(".iran-map-pin")) return;
            setSelected(null);
            setClusterOpen(null);
          }}
          onDoubleClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            zoomAt(
              DBL_STEP,
              view.x + ((e.clientX - rect.left) / rect.width) * view.w,
              view.y + ((e.clientY - rect.top) / rect.height) * view.h
            );
          }}
        >
          {/* لایهٔ برداری همیشه رندر می‌شود؛ لایهٔ OSM از زوم ۱۸۰۰٪ روی آن فِید می‌شود.
              چون دوربین OSM از همان نما مشتق می‌شود، پین‌ها در هر دو لایه مو در مو
              هم‌مکان‌اند و تعویض بدون هیچ پرشی انجام می‌شود. */}
          <svg
            ref={svgRef}
            viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
            className="absolute inset-0 h-full w-full iran-map-vector"
            preserveAspectRatio="xMidYMid slice"
            role="group"
            aria-label="نقشه پراکنش قله‌ها در ایران — با دکمه‌ها، چرخ موس، پینچ یا کشیدن بزرگ‌نمایی کنید"
          >
            <defs>
              <linearGradient id="iran-land" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="var(--map-land-1)" />
                <stop offset="100%" stopColor="var(--map-land-2)" />
              </linearGradient>
              <pattern id="iran-graticule" width="75" height="75" patternUnits="userSpaceOnUse">
                <path
                  d="M 75 0 L 0 0 0 75"
                  fill="none"
                  stroke="var(--map-sea-label)"
                  strokeOpacity="0.11"
                  strokeWidth={0.7 / Math.sqrt(zoomFactor)}
                  strokeDasharray="3 3"
                />
              </pattern>
              <filter id="iran-land-shadow" x="-5%" y="-5%" width="110%" height="110%">
                <feDropShadow dx="0" dy="6" stdDeviation="10" floodColor="#0b1f33" floodOpacity="0.12" />
              </filter>
            </defs>

            {/* شبکهٔ لطیف مختصات روی اقیانوس/نقشه */}
            <rect
              x={IRAN_VIEWBOX.x - 400}
              y={IRAN_VIEWBOX.y - 400}
              width={IRAN_VIEWBOX.w + 800}
              height={IRAN_VIEWBOX.h + 800}
              fill="url(#iran-graticule)"
              aria-hidden="true"
            />

            {/* مرز جغرافیایی استان‌های ایران */}
            <g aria-hidden="true" filter="url(#iran-land-shadow)">
              {IRAN_PROVINCES.map((prov) => {
                const fa = provinceFa(prov.name);
                return (
                  <path
                    key={prov.code}
                    d={prov.d}
                    fill="url(#iran-land)"
                    stroke="var(--map-label)"
                    strokeOpacity="0.4"
                    strokeWidth={0.65 / Math.sqrt(zoomFactor)}
                    strokeLinejoin="round"
                    className="iran-prov"
                    onMouseEnter={() => setHoverProvince(fa)}
                    onMouseLeave={() => setHoverProvince((cur) => (cur === fa ? null : cur))}
                  >
                    <title>{fa}</title>
                  </path>
                );
              })}
            </g>

            {/* نام استان‌ها */}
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

            {/* نام دریاها و خلیجها */}
            <g aria-hidden="true">
              {SEA_LABELS.map((s) => (
                <text
                  key={s.name}
                  x={s.x}
                  y={s.y}
                  textAnchor="middle"
                  className="iran-map-sea-label"
                  fontSize={SEA_LABEL_PX / pxPerUnit}
                >
                  {s.name}
                </text>
              ))}
            </g>

            {/* نشان قله‌ها — تک‌قله یا خوشه */}
            {clusters.map((c) => {
              const isCluster = c.count > 1 || c.server === true;
              const single = isCluster ? null : c.members[0];
              const isSimorgh = single ? single.simorgh : Boolean(c.simorgh);
              const isSelected = Boolean(single && selected?.id === single.id);
              return (
                <g
                  key={c.id}
                  transform={`translate(${c.x},${c.y})`}
                  className={cn(
                    "iran-map-pin",
                    isCluster && "iran-map-pin-cluster",
                    !isCluster && isSimorgh && "iran-map-pin-simorgh"
                  )}
                  role="button"
                  tabIndex={0}
                  aria-label={isCluster ? `گروه ${toFa(c.count)} قله` : `قله ${single!.displayName ?? single!.name}`}
                  data-selected={isSelected ? "true" : undefined}
                  onMouseEnter={() => setHoverId(c.id)}
                  onMouseLeave={() => setHoverId((h) => (h === c.id ? null : h))}
                  onFocus={() => setHoverId(c.id)}
                  onBlur={() => setHoverId((h) => (h === c.id ? null : h))}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (isCluster) openCluster(c);
                    else openPeak(single!);
                  }}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" && e.key !== " ") return;
                    e.preventDefault();
                    if (isCluster) openCluster(c);
                    else openPeak(single!);
                  }}
                >
                  <g transform={`scale(${pinScale.toFixed(4)})`}>
                    <title>
                      {isCluster
                        ? `${toFa(c.count)} قله در این ناحیه — برای تفکیک کلیک کنید`
                        : `${c.members[0].displayName ?? c.members[0].name} — ارتفاع ${faNumber(c.members[0].height)} متر`}
                    </title>
                    <rect className="iran-map-pin-hit" x="-20" y="-24" width="40" height="44" />

                    {/* هالهٔ ملایم زیر قلهٔ انتخاب‌شده */}
                    {isSelected && (
                      <circle
                        cx="0"
                        cy="2"
                        r="19"
                        fill={isSimorgh ? "#f59e0b" : "var(--sky-brand)"}
                        fillOpacity="0.22"
                      />
                    )}

                    {/* نشان کوه — دو قله با کلاهک برفی */}
                    <path className="iran-map-pin-mountain" d="M-13 10 -3 -12 2 -3 6 -8 16 10Z" />
                    <path className="iran-map-pin-snow" d="m-3-12-4 9 4-2 3 3 2-1Z" />

                    {/* ستاره کوچک بالای نشان برای قله‌های سیمرغ */}
                    {!isCluster && isSimorgh && (
                      <circle cx="8.5" cy="-12" r="3.4" fill="#f59e0b" stroke="var(--card)" strokeWidth="1.2" />
                    )}

                    {/* برچسب مختصر نام قله زیر پین در بزرگ‌نمایی */}
                    {!isCluster && single && zoomFactor >= 1.45 && hoverId !== c.id && !isSelected && (
                      <text x="0" y="21" textAnchor="middle" className="iran-map-pin-mini-label">
                        {single.displayName ?? single.name}
                      </text>
                    )}

                    {isCluster && (
                      <g style={{ opacity: hoverId === c.id ? 0 : 1, transition: "opacity 0.15s ease" }}>
                        <rect
                          className="iran-map-cluster-badge"
                          x="7"
                          y="-19"
                          width="23"
                          height="18"
                          rx="6"
                        />
                        <text className="iran-map-cluster-count" x="18.5" y="-6.5" textAnchor="middle">
                          {toFa(c.count)}
                        </text>
                      </g>
                    )}
                  </g>
                </g>
              );
            })}

            {/* برچسب نام هنگام هاور یا انتخاب */}
            {clusters.map((c) => {
              const isSelected = c.count === 1 && !c.server && selected?.id === c.members[0]?.id;
              if (hoverId !== c.id && !isSelected) return null;
              const label =
                c.count > 1 || c.server
                  ? `${toFa(c.count)} قله نزدیک هم`
                  : `${c.members[0].displayName ?? c.members[0].name} · ${faNumber(c.members[0].height)} م`;
              const w = Math.max(88, label.length * 6.8 + 20);
              return (
                <g
                  key={`callout-${c.id}`}
                  transform={`translate(${c.x},${c.y}) scale(${pinScale.toFixed(4)})`}
                  className="pointer-events-none"
                >
                  <rect
                    x={-w / 2}
                    y="-36"
                    width={w}
                    height="22"
                    rx="8"
                    fill="var(--card)"
                    stroke={
                      c.count === 1 && !c.server && c.members[0]?.simorgh
                        ? "#d97706"
                        : "var(--line)"
                    }
                    strokeWidth="1.2"
                  />
                  <text x="0" y="-25" textAnchor="middle" dominantBaseline="central" className="iran-map-pin-name">
                    {label}
                  </text>
                </g>
              );
            })}
          </svg>

          {/* لایهٔ OpenStreetMap — فقط از زوم ۱۸۰۰٪ بارگیری و با فِید نمایان می‌شود */}
          {osmMounted && (
            <IranMapOsmLayer
              view={view}
              containerW={containerW}
              containerH={containerH}
              clusters={clusters}
              selected={selected}
              hoverId={hoverId}
              setHoverId={setHoverId}
              openPeak={openPeak}
              openCluster={openCluster}
              active={osmActive}
            />
          )}

          {/* نوار فیلتر سریع بالا-راست نقشه */}
          <div className="iran-map-filter-dock" role="group" aria-label="فیلتر قله‌ها روی نقشه">
            <button
              type="button"
              data-active={mapFilter === "all" ? "true" : undefined}
              onClick={() => {
                setMapFilter("all");
                setClusterOpen(null);
              }}
              className="iran-map-filter-btn"
            >
              همه قله‌ها ({toFa(mapData?.stats.total ?? 0)})
            </button>
            <button
              type="button"
              data-active={mapFilter === "simorgh" ? "true" : undefined}
              data-simorgh="true"
              onClick={() => {
                setMapFilter("simorgh");
                setClusterOpen(null);
                if (selected && !selected.simorgh) setSelected(null);
              }}
              className="iran-map-filter-btn"
            >
              <Star className="size-3 fill-current" aria-hidden="true" />
              سیمرغی‌ها ({toFa(simorghPeaksCount)})
            </button>
            <button
              type="button"
              data-active={mapFilter === "high4000" ? "true" : undefined}
              onClick={() => {
                setMapFilter("high4000");
                setClusterOpen(null);
                if (selected && selected.height < 4000) setSelected(null);
              }}
              className="iran-map-filter-btn"
            >
              +۴۰۰۰ متر ({toFa(highPeaksCount)})
            </button>
          </div>

          {/* علامت قطب‌نمای کوچک — بالا-چپ */}
          <div
            aria-hidden="true"
            title="شمال جغرافیایی"
            className="pointer-events-none absolute left-4 top-4 z-10 hidden size-8.5 items-center justify-center rounded-full border border-line/80 bg-card/85 text-forest-ink shadow-xs backdrop-blur-md sm:inline-flex"
          >
            <Compass className="size-4" />
          </div>

          {/* دکمه‌های زوم — پایین-چپ نقشه */}
          <div className="iran-map-tools">
            <span className="iran-map-scale" dir="ltr">
              ×{toFa(zoomPct)}٪
            </span>
            <button type="button" onClick={zoomIn} aria-label="بزرگ‌نمایی" title="بزرگ‌نمایی" className="iran-map-tool-btn">
              <Plus className="size-4.5" />
            </button>
            <button type="button" onClick={zoomOut} aria-label="کوچک‌نمایی" title="کوچک‌نمایی" className="iran-map-tool-btn">
              <Minus className="size-4.5" />
            </button>
            <button type="button" onClick={reset} aria-label="نمای کامل نقشه" title="نمای کامل نقشه" className="iran-map-tool-btn">
              <LocateFixed className="size-4.5" />
            </button>
          </div>

          {/* راهنما — پایین-راست (در چیدمان RTL: ابتدا طرح سیمرغ در سمت راست، سپس سایر قله‌ها در سمت چپ) */}
          <div className="iran-map-legend">
            <span className="inline-flex items-center gap-1.5 text-ink">
              <span className="size-2.5 rounded-full bg-amber-600 dark:bg-amber-400" aria-hidden="true" />
              <span>طرح سیمرغ</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-ink">
              <span className="size-2.5 rounded-full bg-forest dark:bg-[#38bdf8]" aria-hidden="true" />
              <span>سایر قله‌ها</span>
            </span>
            <span className="hidden text-smoke sm:inline">
              · {toFa(mapData?.stats.total ?? visiblePeaks.length)} قله
              {hoverProvince
                ? ` · استان ${hoverProvince} (${toFa(provincePeakCounts.get(hoverProvince) ?? 0)} قله)`
                : ""}
            </span>
          </div>

          {/* حالت لود تنبل خوشه‌ها — قبل از رسیدن داده، چند حباب سبک سر جای خود می‌مانند */}
          {mapLoading && !mapData && (
            <>
              {SKELETON_PINS.map(([left, top], i) => (
                <span
                  key={i}
                  aria-hidden="true"
                  className="pointer-events-none absolute z-10 size-8 animate-pulse rounded-full border border-sky-brand/20 bg-sky-brand/10 shadow-xs"
                  style={{ left: `${left}%`, top: `${top}%` }}
                />
              ))}
              <div className="pointer-events-none absolute inset-x-0 bottom-14 z-10 flex justify-center">
                <span className="rounded-full border border-line/70 bg-card/85 px-4 py-1.5 text-[11px] font-semibold text-smoke shadow-xs backdrop-blur">
                  در حال بارگذاری خوشه‌ها…
                </span>
              </div>
            </>
          )}
          {mapFetching && !mapLoading && (
            <div className="pointer-events-none absolute bottom-14 left-1/2 z-10 -translate-x-1/2">
              <span className="rounded-full border border-line/70 bg-card/85 px-3 py-1.5 text-[11px] font-semibold text-smoke shadow-xs backdrop-blur">
                به‌روزرسانی نقشه…
              </span>
            </div>
          )}

          {/* کارت مشخصات قله — فقط پس از کلیک و با لود تنبل لود می‌شود */}
          {selected && (
            <PeakMapCard
              peak={selected}
              onClose={() => setSelected(null)}
              onFocus={focusSelectedPeak}
            />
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
              <div className="p-3.5">
                <strong className="flex items-center gap-1.5 text-[13px] text-ink">
                  <Mountain className="size-4 text-sky-brand" aria-hidden="true" />
                  قله‌های این ناحیه ({toFa(clusterOpen.length)})
                </strong>
                <ul className="mt-2.5 max-h-52 space-y-1 overflow-y-auto">
                  {clusterOpen.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelected(p);
                          setClusterOpen(null);
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-[12px] transition-colors hover:bg-forest-tint"
                      >
                        <span className="inline-flex items-center gap-1.5 font-bold text-ink">
                          {p.simorgh && <Star className="size-3 fill-amber-500 text-amber-500" aria-hidden="true" />}
                          {p.name}
                        </span>
                        <span className="tabular-fa text-[11px] font-semibold text-smoke">{faNumber(p.height)} متر</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ────────────────── کارت قله — فقط پس از کلیک و با لود تنبل ────────────────── */
function PeakMapCard({
  peak,
  onClose,
  onFocus,
}: {
  peak: Peak;
  onClose: () => void;
  onFocus: (p: Peak) => void;
}) {
  const { data, isLoading } = useQuery({
    queryKey: ["peaks", "card", peak.id],
    queryFn: () =>
      fetch(`/api/peaks?view=card&id=${encodeURIComponent(peak.id)}`)
        .then((r) => r.json() as Promise<{ item: Peak | null }>)
        .then((d) => d.item ?? null),
    staleTime: 10 * 60 * 1000,
  });
  const p = data ?? peak;
  return (
    <div className="iran-map-selection" dir="rtl" role="dialog" aria-label={`مشخصات ${p.name}`}>
      <button
        type="button"
        className="iran-map-selection-close"
        onClick={onClose}
        aria-label="بستن اطلاعات قله"
      >
        <X className="size-3.5" />
      </button>
      {isLoading ? (
        <div className="aspect-[16/9] w-full animate-pulse bg-sand" aria-hidden="true" />
      ) : (
        <div className="relative aspect-[16/9] w-full overflow-hidden bg-sand">
          <Image
            src={cardThumbSrc(p.image || PEAK_FALLBACK_IMAGE)}
            alt={p.name}
            fill
            sizes="262px"
            referrerPolicy="no-referrer"
            className="object-cover"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/80 via-black/30 to-transparent"
          />
          {p.simorgh ? (
            <span className="status-chip status-simorgh absolute right-2.5 top-2.5 text-[10px]">
              <span className="status-icon">
                <Star className="size-2.5" fill="currentColor" aria-hidden="true" />
              </span>
              سیمرغی
            </span>
          ) : null}
          <div className="absolute inset-x-3 bottom-2 flex items-end justify-between gap-2">
            <h3 className="truncate text-[16px] font-black text-white">{p.displayName ?? p.name}</h3>
            <span className="shrink-0 text-[12px] font-extrabold text-sun tabular-fa">
              {faNumber(p.height)} متر
            </span>
          </div>
        </div>
      )}
      <div className="p-3.5">
        <p className="flex items-center gap-1.5 text-[12px] font-medium text-ink">
          <MapPin className="size-3.5 shrink-0 text-sky-brand" aria-hidden="true" />
          {isLoading ? (
            <span className="inline-block h-3 w-28 animate-pulse rounded-full bg-sand" aria-hidden="true" />
          ) : (
            <span className="truncate">{p.range} · استان {p.province}</span>
          )}
        </p>
        <p className="mt-1 flex items-center gap-1.5 text-[11.5px] text-smoke">
          <CalendarDays className="size-3.5 shrink-0 text-sky-brand" aria-hidden="true" />
          {isLoading ? (
            <span className="inline-block h-3 w-24 animate-pulse rounded-full bg-sand" aria-hidden="true" />
          ) : (
            <span>بهترین فصل صعود: {p.bestSeason}</span>
          )}
        </p>
        <div className="mt-3 flex items-center gap-2">
          <AppLink
            href={`/peaks/${encodeURIComponent(peakUrlName(p.name))}`}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-forest px-3 py-2 text-[12px] font-bold text-white transition-colors hover:bg-forest-deep"
          >
            مشاهده شناسنامه
            <ArrowLeft className="size-3.5" />
          </AppLink>
          <button
            type="button"
            onClick={() => onFocus(p)}
            title="بزرگ‌نمایی روی قله"
            aria-label="بزرگ‌نمایی روی قله"
            className="grid size-8.5 shrink-0 place-items-center rounded-xl border border-line bg-sand text-ink transition-colors hover:border-sky-brand/40 hover:bg-forest-tint hover:text-forest-ink"
          >
            <LocateFixed className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

/* ────────────────── لایهٔ OpenStreetMap (از زوم ۱۸۰۰٪ به بعد) ──────────────────
 * دوربین OSM کاملاً از نمای برداری مشتق می‌شود (مرکز + مقیاس)، بنابراین تعویض
 * لایه در مرز ۱۸۰۰٪ بدون هیچ پرشی انجام می‌شود و پین‌ها همان‌جا می‌مانند.
 * کاشی‌ها فقط بعد از عبور زوم از ۱۸۰۰٪ بارگیری می‌شوند (بارگیری تنبل) و با فِید
 * نرم روی لایهٔ برداری نمایان/محو می‌شوند. */
function IranMapOsmLayer({
  view,
  containerW,
  containerH,
  clusters,
  selected,
  hoverId,
  setHoverId,
  openPeak,
  openCluster,
  active,
}: {
  view: Rect;
  containerW: number;
  containerH: number;
  clusters: MapCluster[];
  selected: Peak | null;
  hoverId: string | null;
  setHoverId: React.Dispatch<React.SetStateAction<string | null>>;
  openPeak: (p: Peak) => void;
  openCluster: (c: MapCluster) => void;
  /** true = نمایان (زوم ≥ ۱۸۰۰٪)؛ false = فِید به بیرون و سپس پیاده شدن */
  active: boolean;
}) {
  const center = unprojectLatLng(view.x + view.w / 2, view.y + view.h / 2);
  // مقیاس هم‌راستا: پیکسلِ جهان در پیکسل صفحه = pxPerUnit برداری
  const osmZoom = Math.log2((360 * SVG_UNITS_PER_DEG_LNG * (containerW / view.w)) / 256);
  const zi = clamp(Math.round(osmZoom), 3, 19);
  const tilePx = 256 * Math.pow(2, osmZoom - zi);
  const cw = latLngToWorldPx(center.lat, center.lng, osmZoom);
  const originX = cw.x - containerW / 2;
  const originY = cw.y - containerH / 2;
  const n = Math.pow(2, zi);
  const tx0 = Math.floor(originX / tilePx);
  const tx1 = Math.floor((originX + containerW) / tilePx);
  const ty0 = Math.max(0, Math.floor(originY / tilePx));
  const ty1 = Math.min(n - 1, Math.floor((originY + containerH) / tilePx));
  const tiles: { key: string; url: string; x: number; y: number }[] = [];
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      const wx = ((tx % n) + n) % n; // wrap حول کره
      tiles.push({
        key: `${zi}-${wx}-${ty}`,
        url: `https://tile.openstreetmap.org/${zi}/${wx}/${ty}.png`,
        x: tx * tilePx - originX,
        y: ty * tilePx - originY,
      });
    }
  }

  const pinPosOf = (c: MapCluster) => {
    const ll = unprojectLatLng(c.x, c.y);
    const wp = latLngToWorldPx(ll.lat, ll.lng, osmZoom);
    return { x: wp.x - originX, y: wp.y - originY };
  };

  return (
    <div
      className="iran-osm-layer"
      role="group"
      aria-label="نقشهٔ OpenStreetMap با موقعیت قله‌ها"
      data-active={active ? "true" : "false"}
    >
      {tiles.map((t) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={t.key}
          src={t.url}
          alt=""
          draggable={false}
          className="iran-osm-tile"
          style={{ left: `${t.x}px`, top: `${t.y}px`, width: `${tilePx}px`, height: `${tilePx}px` }}
        />
      ))}

      {clusters.map((c) => {
        const isCluster = c.count > 1 || c.server === true;
        const single = isCluster ? null : c.members[0];
        const isSimorgh = single ? single.simorgh : Boolean(c.simorgh);
        const isSelected = Boolean(single && selected?.id === single.id);
        const p = pinPosOf(c);
        return (
          <button
            type="button"
            key={c.id}
            className={cn(
              "iran-osm-pin iran-map-pin",
              isCluster && "iran-map-pin-cluster",
              !isCluster && isSimorgh && "iran-map-pin-simorgh"
            )}
            data-selected={isSelected ? "true" : undefined}
            style={{ left: `${p.x}px`, top: `${p.y}px` }}
            aria-label={isCluster ? `گروه ${toFa(c.count)} قله` : `قله ${single!.displayName ?? single!.name}`}
            title={
              isCluster
                ? `${toFa(c.count)} قله در این ناحیه — برای تفکیک کلیک کنید`
                : `${single!.displayName ?? single!.name} — ارتفاع ${faNumber(single!.height)} متر`
            }
            onMouseEnter={() => setHoverId(c.id)}
            onMouseLeave={() => setHoverId((h) => (h === c.id ? null : h))}
            onFocus={() => setHoverId(c.id)}
            onBlur={() => setHoverId((h) => (h === c.id ? null : h))}
            onClick={(e) => {
              e.stopPropagation();
              if (isCluster) openCluster(c);
              else openPeak(single!);
            }}
          >
            <svg viewBox="-24 -30 48 58" width="40" height="48.3" aria-hidden="true">
              <rect className="iran-map-pin-hit" x="-20" y="-24" width="40" height="44" />
              {isSelected && (
                <circle
                  cx="0"
                  cy="2"
                  r="19"
                  fill={isSimorgh ? "#f59e0b" : "var(--sky-brand)"}
                  fillOpacity="0.22"
                />
              )}
              <path className="iran-map-pin-mountain" d="M-13 10 -3 -12 2 -3 6 -8 16 10Z" />
              <path className="iran-map-pin-snow" d="m-3-12-4 9 4-2 3 3 2-1Z" />
              {!isCluster && isSimorgh && (
                <circle cx="8.5" cy="-12" r="3.4" fill="#f59e0b" stroke="var(--card)" strokeWidth="1.2" />
              )}
              {!isCluster && hoverId !== c.id && !isSelected && (
                <text x="0" y="21" textAnchor="middle" className="iran-map-pin-mini-label">
                  {single!.displayName ?? single!.name}
                </text>
              )}
              {isCluster && (
                <g style={{ opacity: hoverId === c.id ? 0 : 1, transition: "opacity 0.15s ease" }}>
                  <rect className="iran-map-cluster-badge" x="7" y="-19" width="23" height="18" rx="6" />
                  <text className="iran-map-cluster-count" x="18.5" y="-6.5" textAnchor="middle">
                    {toFa(c.count)}
                  </text>
                </g>
              )}
            </svg>
          </button>
        );
      })}

      {/* برچسب نام هنگام هاور یا انتخاب */}
      {clusters.map((c) => {
        const isSelected = c.count === 1 && !c.server && selected?.id === c.members[0]?.id;
        if (hoverId !== c.id && !isSelected) return null;
        const p = pinPosOf(c);
        const label =
          c.count > 1 || c.server
            ? `${toFa(c.count)} قله نزدیک هم`
            : `${c.members[0].displayName ?? c.members[0].name} · ${faNumber(c.members[0].height)} م`;
        return (
          <span
            key={`callout-${c.id}`}
            className="iran-osm-callout"
            style={{ left: `${p.x}px`, top: `${p.y - 28}px` }}
          >
            {label}
          </span>
        );
      })}

      {/* ارجاع الزامی OpenStreetMap */}
      <span className="iran-osm-attrib" dir="ltr">
        ©{" "}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
          OpenStreetMap
        </a>{" "}
        contributors
      </span>
    </div>
  );
}

/** Peak rows for the table view (RTL columns) — همان دادهٔ کارت، به‌صورت مقایسه‌ای. */
export function PeakTable({ peaks }: { peaks: Peak[] }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-card shadow-card">
      <div className="scrollbar-slim overflow-x-auto">
        <table className="w-full min-w-[780px] text-right">
          <thead>
            <tr className="border-b border-line bg-forest-tint text-[13px] text-forest-ink">
              <th scope="col" className="px-4 py-3.5 font-bold">نام قله</th>
              <th scope="col" className="px-4 py-3.5 font-bold">ارتفاع (متر)</th>
              <th scope="col" className="px-4 py-3.5 font-bold">استان</th>
              <th scope="col" className="px-4 py-3.5 font-bold">رشته‌کوهستان</th>
              <th scope="col" className="px-4 py-3.5 font-bold">بهترین فصل</th>
              <th scope="col" className="px-4 py-3.5 font-bold">عملیات</th>
            </tr>
          </thead>
          <tbody>
            {peaks.map((p, i) => {
              const href = `/peaks/${encodeURIComponent(peakUrlName(p.name))}`;
              return (
                <tr
                  key={p.id}
                  className={cn(
                    "border-b border-line transition-colors last:border-b-0 hover:bg-lake-tint/60",
                    i % 2 === 1 && "bg-sand/40"
                  )}
                >
                  <th scope="row" className="px-4 py-3.5 font-bold text-ink">
                    <AppLink href={href} className="inline-flex items-center gap-1.5 transition-colors hover:text-forest-ink">
                      {p.name}
                      {p.simorgh ? <Star className="size-3.5 fill-sun text-sun" aria-label="قله سیمرغی" /> : null}
                    </AppLink>
                  </th>
                  <td className="tabular-fa px-4 py-3.5 font-bold text-forest-ink">{faNumber(p.height)}</td>
                  <td className="px-4 py-3.5 text-smoke">{p.province}</td>
                  <td className="px-4 py-3.5 text-smoke">{p.range}</td>
                  <td className="px-4 py-3.5 text-smoke">{p.bestSeason}</td>
                  <td className="px-4 py-3.5">
                    <AppLink
                      href={href}
                      className="inline-flex items-center gap-1 text-[13px] font-bold text-forest-ink transition-colors hover:text-lake"
                    >
                      مشاهده
                      <ArrowLeft className="size-3.5" aria-hidden="true" />
                    </AppLink>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="border-t border-line px-4 py-3 text-xs text-smoke">{toFa(peaks.length)} قله در فهرست</p>
    </div>
  );
}
