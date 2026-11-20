/**
 * Server-safe track-file parser (GPX / KML / KMZ) — NO DOM, runs in route handlers.
 *
 * - GPX: <trk><trkseg><trkpt lat lon> (+ele/time), <wpt> waypoints, <rte><rtept> routes.
 * - KML: <Placemark> → <LineString><coordinates> / <gx:coord> / <Point><coordinates>.
 * - KMZ: zipped KML — first .kml entry extracted with fflate.unzipSync.
 *
 * Output points are ordered polyline vertices {lat,lng,ele?,t?} in geographic
 * coordinates; waypoints are named markers {lat,lng,name,type?,ele?}.
 */

import { unzipSync } from "fflate";
import { XMLParser } from "fast-xml-parser";

export type TrackFileType = "gpx" | "kml" | "kmz";

export interface TrackPoint {
  lat: number;
  lng: number;
  ele?: number;
  /** ISO timestamp when the source file provides <time> (GPX) — drives durationMin. */
  t?: string;
}

export interface TrackWaypoint {
  lat: number;
  lng: number;
  name: string;
  type?: string;
  ele?: number;
}

export interface ParsedTrackFile {
  points: TrackPoint[];
  waypoints: TrackWaypoint[];
  fileType: TrackFileType;
}

/** Persian error thrown for unreadable/empty files — surfaced to the admin UI as-is. */
export const TRACK_PARSE_ERROR =
  "فایل مسیر قابل خواندن نیست. فرمت‌های GPX، KML و KMZ پشتیبانی می‌شوند.";
export const TRACK_TYPE_ERROR =
  "فرمت فایل پشتیبانی نمی‌شود. فرمت‌های GPX، KML و KMZ پشتیبانی می‌شوند.";

/* ── helpers ── */

const num = (v: unknown): number => {
  const n = Number(String(v ?? "").trim());
  return Number.isFinite(n) ? n : NaN;
};

/** fast-xml-parser returns either an object or an array (or nothing) — normalize. */
function asArray<T>(v: T | T[] | undefined | null): T[] {
  if (v === undefined || v === null) return [];
  return Array.isArray(v) ? v : [v];
}

const eleOf = (node: Record<string, unknown> | undefined): number | undefined => {
  if (!node) return undefined;
  const e = num(node.ele);
  return Number.isFinite(e) ? e : undefined;
};

const timeOf = (node: Record<string, unknown> | undefined): string | undefined => {
  if (!node) return undefined;
  const t = String(node.time ?? "").trim();
  return t && Number.isFinite(Date.parse(t)) ? t : undefined;
};

const text = (node: unknown): string => String(node ?? "").trim();

function detectType(name: string, buf: Buffer): TrackFileType | null {
  const lower = name.toLowerCase();
  if (lower.endsWith(".gpx")) return "gpx";
  if (lower.endsWith(".kml")) return "kml";
  if (lower.endsWith(".kmz")) return "kmz";
  // Content sniffing fallback (renamed uploads)
  const head = buf.subarray(0, 512).toString("utf8").trim().toLowerCase();
  if (head.startsWith("pk\x03\x04") || (buf[0] === 0x50 && buf[1] === 0x4b)) return "kmz";
  if (head.includes("<gpx")) return "gpx";
  if (head.includes("<kml")) return "kml";
  return null;
}

/* ── GPX ── */

function parseGpx(xml: string): ParsedTrackFile {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    trimValues: true,
    parseTagValue: false,
    parseAttributeValue: false,
  });
  const doc = parser.parse(xml) as Record<string, unknown>;
  const gpx = (doc?.gpx ?? doc?.["gpx:gpx"] ?? {}) as Record<string, unknown>;

  const points: TrackPoint[] = [];
  // Tracks: trk → trkseg → trkpt
  for (const trk of asArray(gpx.trk as Record<string, unknown> | Record<string, unknown>[])) {
    for (const seg of asArray(trk?.trkseg as Record<string, unknown> | Record<string, unknown>[])) {
      for (const pt of asArray(seg?.trkpt as Record<string, unknown> | Record<string, unknown>[])) {
        const lat = num(pt?.["@_lat"]);
        const lng = num(pt?.["@_lon"] ?? pt?.["@_lng"]);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        const p: TrackPoint = { lat, lng };
        const ele = eleOf(pt);
        if (ele !== undefined) p.ele = ele;
        const t = timeOf(pt);
        if (t) p.t = t;
        points.push(p);
      }
    }
  }
  // Routes: rte → rtept (fallback when the file only carries a route, not a track)
  if (points.length === 0) {
    for (const rte of asArray(gpx.rte as Record<string, unknown> | Record<string, unknown>[])) {
      for (const pt of asArray(rte?.rtept as Record<string, unknown> | Record<string, unknown>[])) {
        const lat = num(pt?.["@_lat"]);
        const lng = num(pt?.["@_lon"] ?? pt?.["@_lng"]);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        const p: TrackPoint = { lat, lng };
        const ele = eleOf(pt);
        if (ele !== undefined) p.ele = ele;
        points.push(p);
      }
    }
  }

  const waypoints: TrackWaypoint[] = [];
  for (const w of asArray(gpx.wpt as Record<string, unknown> | Record<string, unknown>[])) {
    const lat = num(w?.["@_lat"]);
    const lng = num(w?.["@_lon"] ?? w?.["@_lng"]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const name = text(w?.name) || "نقطه";
    const wp: TrackWaypoint = { lat, lng, name };
    const ele = eleOf(w);
    if (ele !== undefined) wp.ele = ele;
    waypoints.push(wp);
  }

  return { points, waypoints, fileType: "gpx" };
}

/* ── KML ── */

/** «lon,lat[,alt] lon,lat[,alt] …» → points (lat first). */
function parseCoordinates(str: string, ele: number | undefined): TrackPoint[] {
  const out: TrackPoint[] = [];
  for (const tuple of str.trim().split(/\s+/)) {
    const parts = tuple.split(",").map((s) => num(s));
    if (parts.length < 2) continue;
    const [lng, lat, alt] = parts;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const p: TrackPoint = { lat, lng };
    const e = Number.isFinite(alt) ? alt : ele;
    if (e !== undefined) p.ele = e;
    out.push(p);
  }
  return out;
}

/** <gx:coord>lon lat[ alt]</gx:coord> — single tuple per element. */
function parseGxCoord(value: unknown, ele: number | undefined): TrackPoint[] {
  const s = text(value).trim().split(/\s+/).map((v) => num(v));
  if (s.length < 2 || !Number.isFinite(s[1]) || !Number.isFinite(s[0])) return [];
  const p: TrackPoint = { lat: s[1], lng: s[0] };
  const e = Number.isFinite(s[2]) ? s[2] : ele;
  if (e !== undefined) p.ele = e;
  return [p];
}

/** Collect LineString/gx:Track points out of one Placemark. */
function placemarkPoints(pm: Record<string, unknown>): TrackPoint[] {
  const pts: TrackPoint[] = [];
  const ele = eleOf(pm as Record<string, unknown>);

  const geo = pm.MultiGeometry ?? pm;
  const lineStrings = asArray(
    ((geo as Record<string, unknown>)?.LineString) as Record<string, unknown> | Record<string, unknown>[]
  );
  for (const ls of lineStrings) {
    const coords = text(ls?.coordinates);
    if (coords) pts.push(...parseCoordinates(coords, eleOf(ls)));
  }

  const tracks = asArray((geo as Record<string, unknown>)?.Track as Record<string, unknown> | Record<string, unknown>[]);
  for (const tr of tracks) {
    for (const c of asArray(tr?.["gx:coord"] as unknown as unknown[])) {
      pts.push(...parseGxCoord(c, eleOf(tr)));
    }
  }

  // Point placemarks → treated as a single point (kept only if no line exists)
  const pointGeoms = asArray((geo as Record<string, unknown>)?.Point as Record<string, unknown> | Record<string, unknown>[]);
  for (const pg of pointGeoms) {
    const coords = text(pg?.coordinates);
    if (coords) pts.push(...parseCoordinates(coords, eleOf(pg)));
  }
  return pts;
}

function parseKml(xml: string): ParsedTrackFile {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    trimValues: true,
    parseTagValue: false,
    parseAttributeValue: false,
    // gx:coord etc. keep their prefix so we can read them explicitly
    removeNSPrefix: false,
  });
  const doc = parser.parse(xml) as Record<string, unknown>;
  const kml = (doc?.kml ?? {}) as Record<string, unknown>;

  const points: TrackPoint[] = [];
  const waypoints: TrackWaypoint[] = [];

  /** Walk Document/Folder hierarchy collecting Placemarks. */
  const walk = (node: unknown): void => {
    if (!node || typeof node !== "object") return;
    const n = node as Record<string, unknown>;
    for (const pm of asArray(n.Placemark as Record<string, unknown> | Record<string, unknown>[])) {
      const pmPts = placemarkPoints(pm);
      const name = text(pm?.name);
      if (pmPts.length > 1) {
        points.push(...pmPts);
      } else if (pmPts.length === 1) {
        // Single-point placemark → waypoint-style marker (still appended as track tail if empty)
        if (points.length === 0) points.push(...pmPts);
        else waypoints.push({ lat: pmPts[0].lat, lng: pmPts[0].lng, name: name || "نقطه", ...(pmPts[0].ele !== undefined ? { ele: pmPts[0].ele } : {}) });
      }
    }
    for (const folder of asArray(n.Folder as Record<string, unknown> | Record<string, unknown>[])) walk(folder);
    for (const d of asArray(n.Document as Record<string, unknown> | Record<string, unknown>[])) walk(d);
  };
  walk(kml);

  return { points, waypoints, fileType: "kml" };
}

/* ── KMZ ── */

function parseKmz(buf: Buffer): ParsedTrackFile {
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(new Uint8Array(buf));
  } catch {
    throw new Error(TRACK_PARSE_ERROR);
  }
  const kmlKey = Object.keys(entries).find(
    (k) => k.toLowerCase().endsWith(".kml") && !k.split("/").pop()?.startsWith(".") && !k.includes("__MACOSX")
  );
  if (!kmlKey) throw new Error(TRACK_PARSE_ERROR);
  const xml = Buffer.from(entries[kmlKey]).toString("utf8");
  const parsed = parseKml(xml);
  return { ...parsed, fileType: "kmz" };
}

/* ── Public API ── */

/**
 * Parse an uploaded track file (buffer) into ordered points + waypoints.
 * Throws Persian-language Errors for unsupported or unreadable files.
 */
export function parseTrackFile(name: string, buffer: Buffer): ParsedTrackFile {
  const type = detectType(name, buffer);
  if (!type) throw new Error(TRACK_TYPE_ERROR);

  let parsed: ParsedTrackFile;
  if (type === "gpx") {
    parsed = parseGpx(buffer.toString("utf8"));
  } else if (type === "kml") {
    parsed = parseKml(buffer.toString("utf8"));
  } else {
    parsed = parseKmz(buffer);
  }

  if (parsed.points.length < 2) throw new Error(TRACK_PARSE_ERROR);
  return parsed;
}

/* ── Stats ── */

export interface TrackStats {
  distanceKm: number;
  minElevation: number;
  maxElevation: number;
  elevationGain: number;
  elevationLoss: number;
  startElevation: number;
  endElevation: number;
  durationMin: number;
  pointsCount: number;
  /** مسافت مبدأ تا نقطهٔ اوج (km) */
  distanceToSummitKm: number;
  /** مسافت برگشت (km) — مسافت باقیمانده بعد از اوج */
  returnDistanceKm: number;
  /** ارتفاع قله/اوج (متر) */
  summitElevation: number;
  /** اختلاف ارتفاع قله تا شروع (متر) */
  elevationFromStart: number;
}

const R_EARTH = 6371000;

function haversineM(a: TrackPoint, b: TrackPoint): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R_EARTH * Math.asin(Math.min(1, Math.sqrt(s)));
}

/** Cumulative haversine distance (meters) per point — index-aligned with points. */
export function cumulativeMeters(points: TrackPoint[]): number[] {
  const cum: number[] = [0];
  for (let i = 1; i < points.length; i++) {
    cum.push(cum[i - 1] + haversineM(points[i - 1], points[i]));
  }
  return cum;
}

/**
 * جهت‌گیریِ ویکی‌لوکی — «شروع از چپ، قله در راست». اگر فایل از قله به پایین
 * ثبت شده باشد (بیشینهٔ ارتفاع در ۴۵٪ اولِ مسافت و انتها پایین‌تر)، ترتیبِ
 * نمایش برعکس می‌شود تا پروفایل از مبدأ (چپ) به قله (راست) بالا برود.
 *
 * منبعِ مشترکِ نمودارِ ارتفاعِ نقشه (TrackView در سایت عمومی) و نمودارِ کوچکِ
 * کارتِ مسیر در پنل — تا شکلِ این دو دقیقاً یکی باشد.
 */
export function orientAscend<T extends TrackPoint>(points: T[]): T[] {
  const n = points.length;
  if (n < 10 || points.some((p) => typeof p.ele !== "number")) return points;
  const eles = points.map((p) => (typeof p.ele === "number" ? p.ele : 0));
  const cum = cumulativeMeters(points);
  const total = cum[n - 1];
  if (total <= 0) return points;
  let maxIdx = 0;
  for (let i = 1; i < n; i++) if (eles[i] > eles[maxIdx]) maxIdx = i;
  const frac = cum[maxIdx] / total;
  const endsLower = eles[n - 1] < eles[maxIdx] - 30;
  return frac < 0.45 && endsLower ? [...points].reverse() : points;
}

/**
 * پروفایلِ ارتفاعِ نمونه‌شده — برای نمودارِ کوچکِ کارتِ مسیر در پنل.
 *
 * محورِ افقی مثل نمودارِ ارتفاعِ نقشه (مسافتِ تجمعی) و جهت‌گیری هم مثل همان
 * (orientAscend) است، پس شکلِ نمودارِ کارت با نمودارِ صفحهٔ جزئیات هم‌خوان
 * می‌ماند. هر سطل، نزدیک‌ترین ارتفاع به میانهٔ خودش را می‌گیرد.
 * اگر فایل ارتفاع نداشته باشد، آرایهٔ خالی برمی‌گردد.
 */
export function elevationProfile(points: TrackPoint[], buckets = 64): number[] {
  if (points.length < 2) return [];
  if (!points.some((p) => typeof p.ele === "number" && Number.isFinite(p.ele))) return [];

  const oriented = orientAscend(points);
  const vals = oriented.map((p) => (typeof p.ele === "number" && Number.isFinite(p.ele) ? p.ele : 0));
  const cum = cumulativeMeters(oriented);
  const total = cum[cum.length - 1] ?? 0;
  const n = Math.max(2, Math.min(buckets, vals.length));

  const out = new Array<number>(n).fill(NaN);
  const best = new Array<number>(n).fill(Infinity);
  for (let i = 0; i < vals.length; i++) {
    const frac = total > 0 ? cum[i] / total : i / (vals.length - 1);
    const b = Math.min(n - 1, Math.max(0, Math.floor(frac * n)));
    const mid = ((b + 0.5) / n) * total;
    const d = Math.abs(cum[i] - mid);
    if (d < best[b]) {
      best[b] = d;
      out[b] = vals[i];
    }
  }
  // سطل‌هایی که نقطه‌ای نداشتند → آخرین مقدارِ معتبر
  let last = vals[0];
  return out.map((v) => {
    if (Number.isFinite(v)) {
      last = v;
      return v;
    }
    return last;
  });
}

/**
 * Compute ride stats from parsed points:
 * distance (haversine, km, 2 decimals), elevation min/max/start/end, total
 * gain/loss (m), and duration (min) from first/last <time> stamps when at
 * least 2 points carry timestamps (else 0).
 */
export function computeStats(points: TrackPoint[]): TrackStats {
  const cum = cumulativeMeters(points);
  const totalM = cum[cum.length - 1] ?? 0;

  const eles = points.map((p) => p.ele).filter((e): e is number => typeof e === "number" && Number.isFinite(e));
  const minElevation = eles.length ? Math.round(Math.min(...eles)) : 0;
  const maxElevation = eles.length ? Math.round(Math.max(...eles)) : 0;

  let gain = 0;
  let loss = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1].ele;
    const b = points[i].ele;
    if (typeof a !== "number" || typeof b !== "number") continue;
    const d = b - a;
    if (d > 0) gain += d;
    else loss -= d;
  }

  const startElevation = typeof points[0]?.ele === "number" ? Math.round(points[0].ele as number) : 0;
  const endElevation = typeof points[points.length - 1]?.ele === "number" ? Math.round(points[points.length - 1].ele as number) : 0;

  // Duration — requires ≥2 timestamped points; first↔last spread.
  const stamped = points.filter((p) => typeof p.t === "string" && Number.isFinite(Date.parse(p.t as string)));
  let durationMin = 0;
  if (stamped.length >= 2) {
    const first = Date.parse(stamped[0].t as string);
    const last = Date.parse(stamped[stamped.length - 1].t as string);
    durationMin = Math.max(0, Math.round((last - first) / 60000));
  }

  // نقطهٔ اوج (بالاترین ارتفاع) و مسافت تا آن — برای «مسافت تا قله» و «مسافت برگشت»
  let summitIdx = -1;
  for (let i = 0; i < points.length; i++) {
    const e = points[i].ele;
    if (typeof e === "number" && (summitIdx < 0 || e > (points[summitIdx].ele as number))) summitIdx = i;
  }
  const toSummitM = summitIdx >= 0 ? (cum[summitIdx] ?? 0) : totalM;
  const distanceToSummitKm = Math.round((toSummitM / 1000) * 100) / 100;
  const returnDistanceKm = Math.round(((totalM - toSummitM) / 1000) * 100) / 100;
  const summitElevation = summitIdx >= 0 ? Math.round(points[summitIdx].ele as number) : maxElevation;
  const elevationFromStart = Math.max(0, summitElevation - startElevation);

  return {
    distanceKm: Math.round((totalM / 1000) * 100) / 100,
    minElevation,
    maxElevation,
    elevationGain: Math.round(gain),
    elevationLoss: Math.round(loss),
    startElevation,
    endElevation,
    durationMin,
    pointsCount: points.length,
    distanceToSummitKm,
    returnDistanceKm,
    summitElevation,
    elevationFromStart,
  };
}

/* ── Simplify ── */

/**
 * Stride thinning to at most `max` vertices, always preserving the first and
 * the last point. Keeps the polyline light (≈1200 pts) without any deps.
 */
export function simplify(points: TrackPoint[], max = 1200): TrackPoint[] {
  if (points.length <= max) return points.slice();
  const stride = Math.ceil(points.length / max);
  const out: TrackPoint[] = [];
  for (let i = 0; i < points.length; i += stride) out.push(points[i]);
  const last = points[points.length - 1];
  if (out[out.length - 1] !== last) out.push(last);
  return out;
}

/* ── Serialize back to GPX 1.1 ── */

/**
 * نقاط ویرایش‌شدهٔ ادیتور (+نشانگرها) را به GPX 1.1 تبدیل می‌کند —
 * همان خروجی دکمهٔ «دانلود GPX» ویرایشگر مسیر.
 */
export function buildGpx(
  name: string,
  points: { lat: number; lng: number; ele?: number; t?: string }[],
  waypoints: { lat: number; lng: number; name: string; ele?: number }[]
): string {
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const coord = (n: number) => String(Math.round(n * 1000000) / 1000000);
  const eleTag = (e: number | undefined) =>
    typeof e === "number" && Number.isFinite(e) ? `<ele>${Math.round(e * 10) / 10}</ele>` : "";
  let xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<gpx version="1.1" creator="Alpnavardan" xmlns="http://www.topografix.com/GPX/1/1">\n` +
    `  <metadata><name>${esc(name)}</name></metadata>\n` +
    `  <trk><name>${esc(name)}</name><trkseg>\n`;
  for (const p of points) {
    xml += `    <trkpt lat="${coord(p.lat)}" lon="${coord(p.lng)}">${eleTag(p.ele)}${p.t ? `<time>${esc(p.t)}</time>` : ""}</trkpt>\n`;
  }
  xml += `  </trkseg></trk>\n`;
  for (const w of waypoints) {
    xml += `  <wpt lat="${coord(w.lat)}" lon="${coord(w.lng)}">${eleTag(w.ele)}<name>${esc(w.name)}</name></wpt>\n`;
  }
  xml += `</gpx>\n`;
  return xml;
}
