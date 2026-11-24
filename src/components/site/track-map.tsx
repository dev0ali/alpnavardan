"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { Maximize, Minimize, Minus, Plus, Target } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

/**
 * TrackMapView — real slippy map (OpenStreetMap raster tiles) under the GPS
 * track polyline. Shared by the public TrackView (wikiloc-style sync) and the
 * admin tracks editor (click-on-map waypoint placement).
 *
 * - Web-Mercator projection, integer zoom levels, screen-space rendering:
 *   every commit projects vertices to viewport pixels; panning translates the
 *   layer via CSS transform (no re-render), releasing commits the new center.
 * - Wheel/±/double-click zoom (wheel is non-passive + preventDefault so the
 *   page never scrolls over the map). Visible tiles capped at 60, keyed <img>
 *   nodes are reused, onerror just hides the tile (graceful, no retry storm).
 * - Start «شروع» (green), end «پایان/قله» (dark-red) and mid-track summit «قله»
 *   (there-and-back routes, where the end would repeat the start) markers +
 *   waypoints are
 *   constant-pixel HTML overlays — RTL never mirrors the math (dir="ltr" root).
 */

export interface TrackMapPoint {
  lat: number;
  lng: number;
  ele?: number;
}

export interface TrackMapWaypoint {
  lat: number;
  lng: number;
  name: string;
  type?: string;
  ele?: number;
  /** متن دلخواه بالای نشانگر — همیشه روی نقشه دیده می‌شود */
  label?: string;
}

export interface TrackMapClickInfo {
  /** مختصات دقیق محل کلیک (بدون چسبیدن به خط) */
  lat: number;
  lng: number;
  /** index into the ORIGINAL `points` array of the snapped vertex */
  index: number;
  /** true when the click was close enough to the line to feel "on the track" */
  near: boolean;
}

/* ── shared geo helpers (track-view.tsx + admin tracks editor reuse these) ── */

export const R_EARTH = 6371000;

const toRad = (d: number) => (d * Math.PI) / 180;

export function haversineM(a: TrackMapPoint, b: TrackMapPoint): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R_EARTH * Math.asin(Math.min(1, Math.sqrt(s)));
}

/** Elevation at every point (fallback for missing values). */
export function elevationArray(points: TrackMapPoint[], fallback: number): number[] {
  return points.map((p) => (typeof p.ele === "number" ? p.ele : fallback || 0));
}

/** Cumulative haversine distance (km) per point — index-aligned. */
export function cumulativeKm(points: TrackMapPoint[]): number[] {
  const cum: number[] = [0];
  for (let i = 1; i < points.length; i++) {
    cum.push(cum[i - 1] + haversineM(points[i - 1], points[i]) / 1000);
  }
  return cum;
}

/**
 * Wikiloc orientation — «شروع از چپ، قله در راست». If the file was recorded
 * from the summit down (the max-elevation point sits in the first 45٪ of the
 * distance and the end is clearly lower), flip the display order so the
 * profile ascends from the trailhead (left) to the summit (right).
 */
export { orientAscend } from "@/lib/gpx";

/** Does the track END at (or very near) its highest point? → label «قله». */
export function summitAtEndOf(points: TrackMapPoint[]): boolean {
  const n = points.length;
  if (n === 0) return false;
  const eles = elevationArray(points, typeof points[0]?.ele === "number" ? (points[0].ele as number) : 0);
  const eMax = Math.max(...eles);
  return eles[n - 1] >= eMax - 25;
}

/* ── Web-Mercator tile math ── */

const TILE = 256;
const MIN_Z = 3;
const MAX_Z = 17;
const MAX_VERTS = 1000; // polyline vertices rendered
const MAX_HITS = 700; // hover/snap candidates sampled from the vertices
const MAX_TILES = 96; // hard cap of visible tile <img> nodes (کاشی در سطح ceil — همیشه واضح)
const HOVER_PX = 26; // pointer→line distance for the wikiloc hover
const SNAP_PX = 48; // admin click→line distance for waypoint placement

const lngToWorldX = (lng: number, z: number) => ((lng + 180) / 360) * TILE * 2 ** z;
const worldXToLng = (x: number, z: number) => (x / (TILE * 2 ** z)) * 360 - 180;
const latToWorldY = (lat: number, z: number) => {
  const s = Math.sin(toRad(Math.max(-85.05112878, Math.min(85.05112878, lat))));
  return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * TILE * 2 ** z;
};
const worldYToLat = (y: number, z: number) => {
  const n = Math.PI - (2 * Math.PI * y) / (TILE * 2 ** z);
  return (180 / Math.PI) * Math.atan((Math.exp(n) - Math.exp(-n)) / 2);
};
const clampLat = (lat: number) => Math.max(-85, Math.min(85, lat));

function fitView(
  pts: TrackMapPoint[],
  wps: TrackMapWaypoint[],
  w: number,
  h: number
): { z: number; lat: number; lng: number } | null {
  let minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
  for (const p of pts) {
    if (!Number.isFinite(p?.lat) || !Number.isFinite(p?.lng)) continue;
    minLat = Math.min(minLat, p.lat); maxLat = Math.max(maxLat, p.lat);
    minLng = Math.min(minLng, p.lng); maxLng = Math.max(maxLng, p.lng);
  }
  for (const wp of wps) {
    if (!Number.isFinite(wp?.lat) || !Number.isFinite(wp?.lng)) continue;
    minLat = Math.min(minLat, wp.lat); maxLat = Math.max(maxLat, wp.lat);
    minLng = Math.min(minLng, wp.lng); maxLng = Math.max(maxLng, wp.lng);
  }
  if (!Number.isFinite(minLat) || !Number.isFinite(minLng)) return null;
  const pad = 72;
  let z = MAX_Z;
  for (; z > MIN_Z; z--) {
    const ww = lngToWorldX(maxLng, z) - lngToWorldX(minLng, z);
    const wh = latToWorldY(minLat, z) - latToWorldY(maxLat, z);
    if (ww <= w - pad * 2 && wh <= h - pad * 2) break;
  }
  const cx = (lngToWorldX(minLng, z) + lngToWorldX(maxLng, z)) / 2;
  const cy = (latToWorldY(minLat, z) + latToWorldY(maxLat, z)) / 2;
  return { z, lat: clampLat(worldYToLat(cy, z)), lng: worldXToLng(cx, z) };
}

interface TrackMapViewProps {
  /** ordered polyline vertices (already display-oriented by the caller) */
  points: TrackMapPoint[];
  waypoints?: TrackMapWaypoint[];
  color?: string;
  lineWidth?: number;
  opacity?: number;
  name?: string;
  /** map height in px (constant — the map does not scale with page width) */
  height?: number;
  startLabel?: string;
  /** «auto» → «قله» when the displayed track ends at its summit, else «پایان» */
  endLabel?: string;
  /** controlled wikiloc hover (index into `points`) */
  hoveredIndex?: number | null;
  onHoverIndex?: (i: number | null) => void;
  /** content of the elevation chip following the hover marker */
  hoverLabel?: (index: number) => ReactNode;
  showWaypointLabels?: boolean;
  /**
   * کاشی‌های نقشه بارگذاری شوند؟ (پیش‌فرض: بله)
   * در «نمای نقشه» صفحهٔ عمومی تا قبل از زدن دکمه خاموش است تا کاشی‌های OSM
   * همه‌ی پهنای باند را از قبل نگیرند.
   */
  loadTiles?: boolean;
  /** admin click-to-add mode (crosshair cursor + snap callback) */
  addMode?: boolean;
  onTrackClick?: (info: TrackMapClickInfo) => void;
  /** free map click (no snap to track) — used e.g. for picking a parking spot */
  onMapClick?: (info: { lat: number; lng: number }) => void;
  onWaypointClick?: (index: number) => void;
  selectedWaypoint?: number | null;
  className?: string;
}

export function TrackMapView({
  points,
  waypoints,
  color = "#d9364c",
  lineWidth = 5.6,
  opacity = 0.9,
  name = "نقشهٔ مسیر",
  height = 380,
  startLabel = "شروع",
  endLabel = "auto",
  hoveredIndex = null,
  onHoverIndex,
  hoverLabel,
  showWaypointLabels = false,
  loadTiles = true,
  addMode = false,
  onTrackClick,
  onMapClick,
  onWaypointClick,
  selectedWaypoint = null,
  className,
}: TrackMapViewProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const layerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [userView, setUserView] = useState<{ z: number; lat: number; lng: number } | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [activeWpIdx, setActiveWpIdx] = useState<number | null>(null);
  const zoomAccum = useRef(0);
  const dragRef = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const lastAddRef = useRef(0);
  const touchRef = useRef<{
    startDist: number;
    startZ: number;
    startMidX: number;
    startMidY: number;
    prevTransform: string;
  } | null>(null);

  /* fullscreen state sync (ESC / F11 / button) */
  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);


  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      const w = Math.max(120, Math.round(r.width));
      const h = Math.max(160, Math.round(r.height));
      setSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /* اگر ResizeObserver هنوز اجرا نشده باشد (مثلاً تب در پس‌زمینه است و مرورگر
     گام‌های ترسیم را متوقف کرده) نقشه خالی می‌ماند؛ با یک اندازهٔ پیش‌فرض
     نقشه همان اول رندر می‌شود و به‌محض اندازه‌گیری واقعی دقیق می‌شود. */
  const effW = size.w || 640;
  const effH = size.h || height;

  /* ورود/خروج از تمام‌صفحه — با پشتیبانی از پیشوند webkit و گزارش خطا
     به کاربر (اگر مرورگر اجازه ندهد، دکمه نباید بی‌صدا کار کند). */
  const toggleFullscreen = () => {
    const el = wrapRef.current;
    if (!el) return;
    const doc = document as Document & {
      webkitExitFullscreen?: () => Promise<void>;
      webkitFullscreenElement?: Element | null;
    };
    const elFs = el as HTMLElement & {
      webkitRequestFullscreen?: (opts?: { navigationUI?: string }) => Promise<void>;
    };
    try {
      if (!document.fullscreenElement && !doc.webkitFullscreenElement) {
        const req = el.requestFullscreen ?? elFs.webkitRequestFullscreen;
        const p = req?.call(el, { navigationUI: "hide" });
        if (p && typeof p.catch === "function") {
          p.catch(() => toast.error("مرورگر اجازهٔ نمایش تمام‌صفحه را نداد."));
        }
      } else {
        const exit = document.exitFullscreen ?? doc.webkitExitFullscreen;
        const p = exit?.call(document);
        if (p && typeof p.catch === "function") {
          p.catch(() => toast.error("خروج از حالت تمام‌صفحه ممکن نشد."));
        }
      }
    } catch {
      toast.error("مرورگر اجازهٔ نمایش تمام‌صفحه را نداد.");
    }
  };

  /* render vertices — sampled, keeping the index map back to `points` */
  const sampled = useMemo(() => {
    const pts: TrackMapPoint[] = [];
    const idx: number[] = [];
    const n = points.length;
    if (n >= 2) {
      const stride = Math.max(1, Math.ceil(n / MAX_VERTS));
      for (let i = 0; i < n; i += stride) {
        const p = points[i];
        if (Number.isFinite(p?.lat) && Number.isFinite(p?.lng)) {
          pts.push(p);
          idx.push(i);
        }
      }
      const last = n - 1;
      if (idx[idx.length - 1] !== last) {
        const p = points[last];
        if (Number.isFinite(p?.lat) && Number.isFinite(p?.lng)) {
          pts.push(p);
          idx.push(last);
        }
      }
    }
    return { pts, idx };
  }, [points]);

  const wps = useMemo(
    () => (waypoints ?? []).filter((w) => Number.isFinite(w?.lat) && Number.isFinite(w?.lng)),
    [waypoints]
  );

  /* view — derived: the auto-fit for the measured container until the user
   * pans/zooms (then userView wins; refit clears it back to the fit). */
  const fitted = useMemo(
    () => (effW >= 80 && sampled.pts.length >= 2 ? fitView(sampled.pts, wps, effW, effH) : null),
    [effW, effH, sampled, wps]
  );
  const view = userView ?? fitted;

  /* projection for the current committed view (screen-space px) */
  const proj = useMemo(() => {
    if (!view || effW === 0 || sampled.pts.length < 2) return null;
    const { z, lat, lng } = view;
    const tlx = lngToWorldX(lng, z) - effW / 2;
    const tly = latToWorldY(lat, z) - effH / 2;
    const n = sampled.pts.length;
    const xs = new Array<number>(n);
    const ys = new Array<number>(n);
    let d = "";
    for (let i = 0; i < n; i++) {
      const x = lngToWorldX(sampled.pts[i].lng, z) - tlx;
      const y = latToWorldY(sampled.pts[i].lat, z) - tly;
      xs[i] = x;
      ys[i] = y;
      d += `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    }
    return { z, tlx, tly, xs, ys, d };
  }, [view, effW, effH, sampled]);

  /* tile list — کاشی‌ها در نزدیک‌ترین سطحِ بالاتر (lod = ceil) رندر می‌شوند تا
   * هر موقعیت زوم — حتی کسری — همیشه واضح باشد؛ مقیاس باقی‌مانده روی
   * اندازه و جای کاشی‌ها می‌نشیند (بدون هیچ transform وضعیت شناور). */
  const zq = proj?.z ?? 0;
  const lod = Math.min(MAX_Z, Math.max(MIN_Z, Math.ceil(zq)));
  const lodScale = 2 ** (zq - lod); // ∈ (0.5, 1]
  const qx = proj ? Math.round(proj.tlx / 96) : 0;
  const qy = proj ? Math.round(proj.tly / 96) : 0;
  const tiles = useMemo(() => {
    if (!proj || !loadTiles) return [];
    const n = 2 ** lod;
    const step = TILE * lodScale;
    const x0 = Math.max(0, Math.floor(proj.tlx / step) - 1);
    const x1 = Math.min(n - 1, Math.floor((proj.tlx + effW) / step) + 1);
    const y0 = Math.max(0, Math.floor(proj.tly / step) - 1);
    const y1 = Math.min(n - 1, Math.floor((proj.tly + effH) / step) + 1);
    const ccx = (x0 + x1) / 2;
    const ccy = (y0 + y1) / 2;
    const list: { tx: number; ty: number; d2: number }[] = [];
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) list.push({ tx, ty, d2: (tx - ccx) ** 2 + (ty - ccy) ** 2 });
    }
    list.sort((a, b) => a.d2 - b.d2);
    return list.slice(0, MAX_TILES).sort((a, b) => a.ty - b.ty || a.tx - b.tx);
  }, [lod, lodScale, qx, qy, effW, effH, loadTiles]);

  /* شمار کاشی‌های ناموفق — فقط برای پیام خطا (چیپ «در حال بارگذاری» حذف شد) */
  const [tilesBad, setTilesBad] = useState(0);
  /* تنظیم state حین رندر (الگوی رسمی React) — با عوض‌شدن فهرست کاشی‌ها
     شمارنده صفر می‌شود (بدون setState داخل افکت) */
  const tilesKey = `${lod}/${tiles.length}`;
  const [lastTilesKey, setLastTilesKey] = useState(tilesKey);
  if (lastTilesKey !== tilesKey) {
    setLastTilesKey(tilesKey);
    setTilesBad(0);
  }
  const tilesPending = Math.max(0, tiles.length - tilesBad);
  const mapFailed = loadTiles && tiles.length > 0 && tilesBad > 0 && tilesPending === 0;

  const zoomAt = (clientX: number, clientY: number, dz: number) => {
    if (!dz || !view || !proj || effW === 0) return;
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return;
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const z0 = view.z;
    const z1 = Math.min(MAX_Z, Math.max(MIN_Z, z0 + dz));
    if (z1 === z0) return;
    const scale = 2 ** (z1 - z0);
    // keep the point under the cursor fixed while zooming
    const ncx = (px + proj.tlx) * scale - px + effW / 2;
    const ncy = (py + proj.tly) * scale - py + effH / 2;
    setUserView({ z: z1, lat: clampLat(worldYToLat(ncy, z1)), lng: worldXToLng(ncx, z1) });
  };

  const zoomCenter = (dz: number) => {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return;
    zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, dz);
  };

  const wheelPos = useRef({ x: 0, y: 0 });
  const rafRef = useRef<number | null>(null);

  /* چرخ‌موش — زوم پیوسته و واقعی: دلتای اسکرول (≈×1.16 در هر چرخ) با rAF
   * یکجا و مستقیم روی سطحِ نمایش می‌نشیند؛ چون کاشی‌ها در سطح ceil رندر
   * می‌شوند، هر موقعیت کسری هم واضح است — هیچ وضعیت شناور و هیچ
   * برگشتی وجود ندارد. */
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const NOTCH_LEVELS = 0.22;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * 100 : e.deltaY;
      wheelPos.current = { x: e.clientX, y: e.clientY };
      zoomAccum.current = Math.max(-2, Math.min(2, zoomAccum.current + (-dy / 100) * NOTCH_LEVELS));
      if (rafRef.current === null && typeof requestAnimationFrame === "function") {
        rafRef.current = requestAnimationFrame(() => {
          rafRef.current = null;
          const dz = zoomAccum.current;
          zoomAccum.current = 0;
          zoomAt(wheelPos.current.x, wheelPos.current.y, dz);
        });
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    };
  });

  /* smooth pinch-to-zoom on touch devices — پیوسته و واقعی (بدون قفل سطح صحیح).
   * بعد از تعریفِ zoomAt می‌نشیند تا ارجاع به آن TDZ نخورد. */
   /* pinch-to-zoom — پیوسته و کامل (طول عمر useEffect مثل قبل). */
  /* pinch-to-zoom — پیوسته و کامل (طول عمر useEffect مثل قبل). */
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;

    const commit = (r: number, curMidX: number, curMidY: number) => {
      const t = touchRef.current;
      if (!t || !view || !proj || effW === 0 || !Number.isFinite(r) || r <= 0) return;
      const targetZ = Math.min(MAX_Z, Math.max(MIN_Z, t.startZ + Math.log2(r)));
      zoomAt(curMidX, curMidY, targetZ - view.z);
    };

    const onStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        const a = e.touches[0];
        const b = e.touches[1];
        touchRef.current = {
          startDist: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
          startZ: view?.z ?? MIN_Z,
          startMidX: (a.clientX + b.clientX) / 2,
          startMidY: (a.clientY + b.clientY) / 2,
          prevTransform: layerRef.current?.style.transform || "",
        };
      }
    };

    const onMove = (e: TouchEvent) => {
      const t = touchRef.current;
      if (!t || e.touches.length !== 2) return;
      e.preventDefault();
      const a = e.touches[0];
      const b = e.touches[1];
      const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      const r = dist / t.startDist;
      if (!Number.isFinite(r) || r <= 0) return;
      const curMidX = (a.clientX + b.clientX) / 2;
      const curMidY = (a.clientY + b.clientY) / 2;
      // scale around the start-midpoint and pan so the midpoint follows fingers
      const tx = curMidX - r * t.startMidX;
      const ty = curMidY - r * t.startMidY;
      if (layerRef.current) {
        layerRef.current.style.transform = `${t.prevTransform} translate(${tx}px, ${ty}px) scale(${r})`;
      }
    };

    const onEnd = (e: TouchEvent) => {
      const t = touchRef.current;
      if (!t) return;
      if (e.touches.length < 2) {
        const changed = e.changedTouches[0];
        // use the last known midpoint of the two fingers
        const a = e.touches[0] || changed;
        const b = e.changedTouches[1] || changed;
        const curMidX = (a.clientX + b.clientX) / 2;
        const curMidY = (a.clientY + b.clientY) / 2;
        const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        const r = dist / t.startDist;
        if (Number.isFinite(r) && r > 0) {
          commit(r, curMidX, curMidY);
        }
        if (layerRef.current) layerRef.current.style.transform = t.prevTransform;
        touchRef.current = null;
      }
    };

    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: false });
    el.addEventListener("touchend", onEnd, { passive: true });
    el.addEventListener("touchcancel", onEnd, { passive: true });
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", onEnd);
    };
  }, [view?.z, proj, effW, effH]);

  const refit = () => {
    setUserView(fitView(sampled.pts, wps, effW, effH));
  };

  const nearestSampled = (clientX: number, clientY: number) => {
    if (!proj) return null;
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const mx = clientX - rect.left;
    const my = clientY - rect.top;
    const { pts, idx } = sampled;
    const step = Math.max(1, Math.floor(pts.length / MAX_HITS));
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < pts.length; i += step) {
      const dx = proj.xs[i] - mx;
      const dy = proj.ys[i] - my;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best < 0) return null;
    return { i: best, index: idx[best], dist: Math.sqrt(bestD) };
  };

  const setDragTransform = (t: string) => {
    if (layerRef.current) layerRef.current.style.transform = t;
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    dragRef.current = { x: e.clientX, y: e.clientY, moved: false };
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (d) {
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      if (!d.moved && Math.abs(dx) + Math.abs(dy) > 4) d.moved = true;
      if (d.moved) setDragTransform(`translate(${dx}px, ${dy}px)`); // smooth CSS pan, no re-render
      return;
    }
    if (onHoverIndex) {
      const hit = nearestSampled(e.clientX, e.clientY);
      onHoverIndex(hit && hit.dist <= HOVER_PX ? hit.index : null);
    }
  };

  const cancelDrag = () => {
    dragRef.current = null;
    setDragTransform("");
  };

  const finishPointer = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    dragRef.current = null;
    setDragTransform("");
    if (!d) return;
    if (d.moved) {
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      if (view) {
        const z = view.z;
        setUserView({
          z,
          lat: clampLat(worldYToLat(latToWorldY(view.lat, z) - dy, z)),
          lng: worldXToLng(lngToWorldX(view.lng, z) - dx, z),
        });
      }
      return;
    }
    // plain click (no drag) — let controls/markers win, then free map click / add-mode / hover
    const target = e.target as HTMLElement | null;
    if (target?.closest?.("[data-wp], [data-map-control]")) return;
    const rect = wrapRef.current?.getBoundingClientRect();
    if (rect && proj && !addMode && onMapClick) {
      const wx = e.clientX - rect.left + proj.tlx;
      const wy = e.clientY - rect.top + proj.tly;
      onMapClick({ lat: clampLat(worldYToLat(wy, proj.z)), lng: worldXToLng(wx, proj.z) });
      return;
    }
    const hit = nearestSampled(e.clientX, e.clientY);
    if (!hit) return;
    if (addMode && onTrackClick) {
      const now = Date.now();
      if (now - lastAddRef.current > 300) {
        lastAddRef.current = now;
        // مختصات دقیق محل کلیک — نه مختصات نزدیک‌ترین رأس؛ وگرنه افزودن مبدأ/مقصد
        // به انتها/ابتدای خط همان نقطهٔ تکراری را می‌ساخت و چیزی دیده نمی‌شد
        if (rect && proj) {
          const wx = e.clientX - rect.left + proj.tlx;
          const wy = e.clientY - rect.top + proj.tly;
          onTrackClick({
            lat: clampLat(worldYToLat(wy, proj.z)),
            lng: worldXToLng(wx, proj.z),
            index: hit.index,
            near: hit.dist <= SNAP_PX,
          });
        } else {
          const p = points[hit.index];
          if (p) onTrackClick({ lat: p.lat, lng: p.lng, index: hit.index, near: hit.dist <= SNAP_PX });
        }
      }
    } else if (onHoverIndex) {
      onHoverIndex(hit.dist <= HOVER_PX ? hit.index : null);
    }
  };

  /* hovered marker position — project the exact point for perfect sync */
  const hoverPt = useMemo(() => {
    if (hoveredIndex == null || !proj) return null;
    const p = points[hoveredIndex];
    if (!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lng)) return null;
    return {
      x: lngToWorldX(p.lng, proj.z) - proj.tlx,
      y: latToWorldY(p.lat, proj.z) - proj.tly,
    };
  }, [hoveredIndex, points, proj]);

  const endAtSummit = summitAtEndOf(sampled.pts);
  const endTxt = endLabel === "auto" ? (endAtSummit ? "قله" : "پایان") : endLabel;

  /* highest vertex of the sampled polyline (−1 when no elevation data) */
  const nS = sampled.pts.length;
  let summitIdx = -1;
  for (let i = 0; i < nS; i++) {
    const e = sampled.pts[i].ele;
    if (typeof e === "number" && (summitIdx < 0 || e > (sampled.pts[summitIdx].ele as number))) summitIdx = i;
  }
  /* there-and-back route — the line returns to its trailhead, so the «پایان»
   * marker would land on top of «شروع»: hide it and pin «قله» on the mid-track
   * highest point instead */
  const summitMid = endLabel === "auto" && !endAtSummit && summitIdx > 0 && summitIdx < nS - 1;
  const roundTrip = summitMid && haversineM(sampled.pts[0], sampled.pts[nS - 1]) < 150;

  const ready = proj && sampled.pts.length >= 2;
  const pz = proj?.z ?? 0;
  const tlx = proj?.tlx ?? 0;
  const tly = proj?.tly ?? 0;
  const sx = (lng: number) => lngToWorldX(lng, pz) - tlx;
  const sy = (lat: number) => latToWorldY(lat, pz) - tly;

  return (
    <div
      ref={wrapRef}
      dir="ltr"
      style={{ height: isFullscreen ? "100%" : height }}
      className={cn(
        "relative touch-none select-none overflow-hidden rounded-xl border border-line bg-[var(--map-land-1,#e9edde)]",
        isFullscreen && "map-fullscreen h-full w-full rounded-none border-0",
        addMode ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing",
        className
      )}
      aria-label={name}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={finishPointer}
      onPointerCancel={cancelDrag}
      onPointerLeave={() => {
        cancelDrag();
        onHoverIndex?.(null);
      }}
      onDoubleClick={addMode ? undefined : (e) => zoomAt(e.clientX, e.clientY, 1)}
    >
      {/* tiles + polyline + markers — one layer, panned via CSS transform */}
      <div ref={layerRef} className="absolute inset-0 will-change-transform">
        {tiles.map((t) => (
          <img
            key={`${lod}/${t.tx}/${t.ty}`}
            /* کاشی‌ها مستقیم از مبدأ مرجع (OpenStreetMap) می‌آیند —
               هیچ پروکسی یا کشی روی سرور ما نیست */
            src={`https://tile.openstreetmap.org/${lod}/${t.tx}/${t.ty}.png`}
            alt=""
            draggable={false}
            decoding="async"
            onError={(e) => {
              e.currentTarget.style.visibility = "hidden";
              setTilesBad((n) => n + 1);
            }}
            className="pointer-events-none absolute"
            style={{
              left: t.tx * TILE * lodScale - tlx,
              top: t.ty * TILE * lodScale - tly,
              width: TILE * lodScale,
              height: TILE * lodScale,
            }}
          />
        ))}

        {ready ? (
          <svg
            width={effW}
            height={effH}
            className="pointer-events-none absolute left-0 top-0 overflow-visible"
            aria-hidden="true"
          >
            <path
              d={proj.d}
              fill="none"
              stroke="#ffffff"
              strokeWidth={lineWidth + 3.6}
              strokeOpacity={0.92}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d={proj.d}
              fill="none"
              stroke={color}
              strokeWidth={lineWidth}
              strokeOpacity={opacity}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        ) : null}

        {/* waypoints — constant pixel size, optional tiny labels, clickable */}
        {ready
          ? wps.map((w, i) => {
              // لیبل دلخواه همیشه دیده می‌شود؛ در غیر این صورت نام فقط وقتی
              // showWaypointLabels فعال است
              const chipText = w.label?.trim() ? w.label.trim() : showWaypointLabels ? w.name : "";
              const isSelected = selectedWaypoint === i || activeWpIdx === i;
              return (
                <button
                  key={`wp-${i}`}
                  type="button"
                  data-wp
                  title={`${w.name}${w.type ? ` — ${w.type}` : ""}`}
                  aria-label={w.name}
                  aria-pressed={isSelected}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (onWaypointClick) onWaypointClick(i);
                    else setActiveWpIdx((prev) => (prev === i ? null : i));
                  }}
                  className="absolute z-10 -translate-x-1/2 -translate-y-1/2 cursor-pointer"
                  style={{ left: sx(w.lng), top: sy(w.lat) }}
                >
                  <span
                    className={cn(
                      "block size-[13px] rounded-full border-2 bg-white shadow transition-transform hover:scale-125",
                      isSelected && "scale-125 ring-2 ring-[#E8A838] ring-offset-1"
                    )}
                    style={{ borderColor: color }}
                  />
                  {chipText ? (
                    <span
                      dir="rtl"
                      className={cn(
                        "absolute left-1/2 top-0 max-w-44 -translate-x-1/2 -translate-y-full truncate rounded-md border px-1.5 py-0.5 text-[10px] font-bold leading-4 shadow-sm",
                        w.label?.trim()
                          ? "border-forest/40 bg-forest text-white"
                          : "border-line bg-white/95 text-ink"
                      )}
                    >
                      {chipText}
                    </span>
                  ) : null}
                </button>
              );
            })
          : null}

        {/* start marker — «شروع» */}
        {ready ? (
          <div className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2" style={{ left: sx(sampled.pts[0].lng), top: sy(sampled.pts[0].lat) }}>
            <span className="block size-4 rounded-full border-[2.5px] border-white shadow" style={{ backgroundColor: "#16a34a" }} />
            <span dir="rtl" className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-[135%] rounded-full px-1.5 py-px text-[10px] font-extrabold leading-4 text-white shadow" style={{ backgroundColor: "#15803d" }}>
              {startLabel}
            </span>
          </div>
        ) : null}

        {/* summit pin — «قله» on the highest point when it sits mid-track (there-and-back routes) */}
        {ready && summitMid ? (
          <div className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2" style={{ left: sx(sampled.pts[summitIdx].lng), top: sy(sampled.pts[summitIdx].lat) }}>
            <span className="block size-4 rounded-full border-[2.5px] border-white shadow" style={{ backgroundColor: "#7f1d1d" }} />
            <span dir="rtl" className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-[135%] rounded-full px-1.5 py-px text-[10px] font-extrabold leading-4 text-white shadow" style={{ backgroundColor: "#991b1b" }}>
              قله
            </span>
          </div>
        ) : null}

        {/* end marker — «پایان» or «قله» (hidden on there-and-back routes: it would sit on «شروع») */}
        {ready && !roundTrip ? (
          <div className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2" style={{ left: sx(sampled.pts[sampled.pts.length - 1].lng), top: sy(sampled.pts[sampled.pts.length - 1].lat) }}>
            <span className="block size-4 rounded-full border-[2.5px] border-white shadow" style={{ backgroundColor: "#7f1d1d" }} />
            <span dir="rtl" className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-[135%] rounded-full px-1.5 py-px text-[10px] font-extrabold leading-4 text-white shadow" style={{ backgroundColor: "#991b1b" }}>
              {endTxt}
            </span>
          </div>
        ) : null}

        {/* wikiloc hover marker + elevation chip (kept on top of everything) */}
        {hoverPt ? (
          <>
            <div className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2" style={{ left: hoverPt.x, top: hoverPt.y }}>
              <span className="block size-3.5 rounded-full border-2 border-white shadow" style={{ backgroundColor: "#E8A838" }} />
            </div>
            {hoverLabel ? (
              <div
                dir="rtl"
                role="status"
                className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-[calc(100%+10px)] rounded-full border border-line bg-card/95 px-3 py-1 text-[11px] font-bold whitespace-nowrap text-forest-ink shadow-card"
                style={{ left: hoverPt.x, top: hoverPt.y }}
              >
                {hoverLabel(hoveredIndex as number)}
              </div>
            ) : null}
          </>
        ) : null}
      </div>

      {/* fullscreen toggle */}
      <button
        type="button"
        data-map-control
        onClick={toggleFullscreen}
        aria-label={isFullscreen ? "خروج از حالت تمام‌صفحه" : "تمام‌صفحه کردن نقشه"}
        className="absolute left-2 top-2 z-20 flex size-8 items-center justify-center rounded-lg border border-line bg-card text-forest-ink shadow-card transition-colors hover:bg-forest-tint"
      >
        {isFullscreen ? <Minimize className="size-4" /> : <Maximize className="size-4" />}
      </button>

      {/* zoom controls */}
      <div data-map-control className="absolute right-2 top-2 z-20 flex flex-col overflow-hidden rounded-lg border border-line bg-card shadow-card">
        <button type="button" onClick={() => zoomCenter(1)} aria-label="بزرگ‌نمایی نقشه" className="flex size-8 items-center justify-center text-forest-ink transition-colors hover:bg-forest-tint">
          <Plus className="size-4" />
        </button>
        <span className="h-px bg-line" />
        <button type="button" onClick={() => zoomCenter(-1)} aria-label="کوچک‌نمایی نقشه" className="flex size-8 items-center justify-center text-forest-ink transition-colors hover:bg-forest-tint">
          <Minus className="size-4" />
        </button>
        <span className="h-px bg-line" />
        <button type="button" onClick={refit} aria-label="نمایش کل مسیر" className="flex size-8 items-center justify-center text-forest-ink transition-colors hover:bg-forest-tint">
          <Target className="size-4" />
        </button>
      </div>

      {/* add-mode hint */}
      {addMode ? (
        <div dir="rtl" className="absolute left-2 top-2 z-20 rounded-full bg-[#E8A838]/95 px-2.5 py-1 text-[10.5px] font-bold text-ink shadow">
          روی خط مسیر کلیک کنید
        </div>
      ) : null}

      {/* selected waypoint quick card (public view) */}
      {!onWaypointClick && activeWpIdx !== null && wps[activeWpIdx] ? (
        <div
          dir="rtl"
          data-map-control
          className="absolute bottom-2 right-2 z-20 flex items-center gap-2 rounded-xl border border-line bg-card/95 px-3 py-1.5 text-xs shadow-card backdrop-blur-xs"
        >
          <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
          <span className="font-bold text-forest-ink">{wps[activeWpIdx].name}</span>
          {typeof wps[activeWpIdx].ele === "number" ? (
            <span className="text-[11px] font-semibold text-smoke tabular-nums">
              · {Math.round(wps[activeWpIdx].ele as number)} م
            </span>
          ) : null}
          <button
            type="button"
            onClick={() => setActiveWpIdx(null)}
            className="ms-1 text-[11px] text-smoke hover:text-ink"
            aria-label="بستن"
          >
            ✕
          </button>
        </div>
      ) : !addMode ? (
        <div
          dir="rtl"
          className="pointer-events-none absolute bottom-2 right-2 z-20 hidden items-center gap-2.5 rounded-lg border border-line/80 bg-card/90 px-2.5 py-1 text-[10px] font-bold text-ink shadow-xs backdrop-blur-xs sm:inline-flex"
        >
          <span className="inline-flex items-center gap-1">
            <span className="size-2 rounded-full bg-[#16a34a]" />
            {startLabel}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="size-2 rounded-full bg-[#991b1b]" />
            {endTxt}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-0.5 w-3 rounded-full" style={{ backgroundColor: color }} />
            مسیر
          </span>
        </div>
      ) : null}

      {/* attribution (OSM tile policy) */}
      <a
        data-map-control
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noreferrer"
        dir="ltr"
        className="absolute bottom-1 left-1 z-20 rounded bg-white/85 px-1.5 py-0.5 text-[10px] leading-3 text-ink/80 hover:text-ink hover:underline"
      >
        © OpenStreetMap
      </a>

      {!ready ? (
        <div dir="rtl" className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center text-xs text-smoke">
          {sampled.pts.length < 2 ? "نقاطی برای نمایش روی نقشه نیست." : ""}
        </div>
      ) : null}

      {/* پیام خطا — وقتی کاشی‌ها از سرور نرسیدند (چیپ «در حال بارگذاری» حذف شده) */}
      {mapFailed ? (
        <div dir="rtl" className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center px-4">
          <span className="rounded-full bg-card/95 px-3.5 py-1.5 text-[11.5px] font-bold text-bad shadow-card">
            بارگذاری کاشی‌های نقشه ناموفق بود — خط مسیر همچنان نمایش داده می‌شود.
          </span>
        </div>
      ) : null}
    </div>
  );
}
