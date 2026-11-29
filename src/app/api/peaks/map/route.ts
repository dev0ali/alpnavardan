import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * GET /api/peaks/map — دادهٔ نقشهٔ قله‌ها به‌صورت تنبل و وابسته به نما.
 *
 * پیش‌ از این نقشه «همهٔ» ۸۰۰+ قله را با تمام فیلدها در یک پاسخ می‌گرفت
 * (۲۰۲ کیلوبایت) و همهٔ پین‌ها را هم‌زمان رندر می‌کرد؛ نتیجه: سنگینی
 * حرکت نقشه و فشار روی سرور/کلاینت. حالا:
 *
 *  • z < 8  → فقط «خوشه»ها برمی‌گردند (مختصات مرکز + تعداد). هیچ قله‌ای
 *             در پس‌زمینه لود نمی‌شود.
 *  • z ≥ 8  → فقط قله‌های داخل bbox نمای فعلی (با فیلدهای سبک).
 *
 * پاسخ‌ها ۶۰ ثانیه در حافظهٔ سرور کش می‌شوند؛ فهرست سبک قله‌ها هم
 * ۵ دقیقه یک‌بار از دیتابیس خوانده می‌شود (نه با هر درخواست).
 */

const ALL_TTL = 5 * 60_000;
const RESP_TTL = 60_000;
const RESP_CACHE_MAX = 240;
/** از این زوم به بعد به‌جای خوشه، قله‌های تک‌خواسته می‌آیند. */
const PEAK_MIN_ZOOM = 8;
/** حداکثر قله در هر پاسخ — جلوگیری از پاسخ‌های بزرگ در bboxهای خیلی باز. */
const PEAK_LIMIT = 500;

type LightPeak = {
  id: string;
  name: string;
  height: number;
  lat: number;
  lng: number;
  simorgh: boolean;
  province: string;
  range: string;
  extraMarkers: string | null;
};

let allCache: { at: number; peaks: LightPeak[] } | null = null;

async function getAllPeaks(): Promise<LightPeak[]> {
  const now = Date.now();
  if (allCache && now - allCache.at < ALL_TTL) return allCache.peaks;
  const peaks = await db.peak.findMany({
    where: { status: { not: "پیش‌نویس" } },
    select: {
      id: true,
      name: true,
      height: true,
      lat: true,
      lng: true,
      simorgh: true,
      province: true,
      range: true,
      extraMarkers: true,
    },
    orderBy: { height: "desc" },
  });
  allCache = { at: now, peaks };
  return peaks;
}

/* ── کش پاسخ‌ها با سقف تعداد (LRU ساده) ── */
const respCache = new Map<string, { at: number; data: unknown }>();
function cachedResponse<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const hit = respCache.get(key);
  const now = Date.now();
  if (hit && now - hit.at < RESP_TTL) return Promise.resolve(hit.data as T);
  return fn().then((data) => {
    if (respCache.size >= RESP_CACHE_MAX) {
      // قدیمی‌ترین ورودی حذف شود (Map ترتیب درج را نگه می‌دارد)
      const first = respCache.keys().next().value;
      if (first) respCache.delete(first);
    }
    respCache.set(key, { at: now, data });
    return data;
  });
}

function havKm(a: number, b: number, c: number, d: number): number {
  const p1 = (a * Math.PI) / 180;
  const p2 = (c * Math.PI) / 180;
  const dp = ((c - a) * Math.PI) / 180;
  const dl = ((d - b) * Math.PI) / 180;
  const x = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(x));
}

type ClusterDTO = {
  id: string;
  lat: number;
  lng: number;
  count: number;
  province: string;
  simorgh: boolean;
  /** فقط برای خوشه‌های تک‌قله: شناسه/نام/ارتفاع همان قله تا سمت کلاینت
   *  بتواند آن را مثل یک پین تک‌قلهٔ معمولی (با نام و کارت مشخصات) رندر کند. */
  peak?: { id: string; name: string; height: number };
};

type ClusterAcc = Omit<ClusterDTO, "id" | "peak"> & {
  latSum: number;
  lngSum: number;
  /** قلهٔ لنگر (بلندترین عضو) — برای خوشه‌های تک‌قله منبع نام/ارتفاع/شناسه است. */
  anchor: LightPeak;
};

/** خوشه‌بندی فاصله‌محور: قله‌های بلندتر لنگر می‌شوند و بقیه به نزدیک‌ترین مرکز می‌چسبند. */
function clusterPeaks(peaks: LightPeak[], radiusKm: number): ClusterDTO[] {
  const clusters: ClusterAcc[] = [];
  for (const p of peaks) {
    let best: ClusterAcc | null = null;
    let bestD = Infinity;
    for (const c of clusters) {
      const d = havKm(p.lat, p.lng, c.lat, c.lng);
      if (d <= radiusKm && d < bestD) {
        best = c;
        bestD = d;
      }
    }
    if (best) {
      best.count += 1;
      best.latSum += p.lat;
      best.lngSum += p.lng;
      best.lat = best.latSum / best.count;
      best.lng = best.lngSum / best.count;
      best.simorgh = best.simorgh || Boolean(p.simorgh);
      if (!best.province && p.province) best.province = p.province;
    } else {
      clusters.push({
        lat: p.lat,
        lng: p.lng,
        count: 1,
        province: p.province,
        simorgh: Boolean(p.simorgh),
        latSum: p.lat,
        lngSum: p.lng,
        anchor: p,
      });
    }
  }
  // ادغام خوشه‌های نزدیک (یک پاس) تا مرکزهای همسایه یکی شوند
  for (let i = 0; i < clusters.length; i++) {
    for (let j = i + 1; j < clusters.length; j++) {
      const a = clusters[i];
      const b = clusters[j];
      if (havKm(a.lat, a.lng, b.lat, b.lng) > radiusKm * 0.75) continue;
      a.count += b.count;
      a.latSum += b.latSum;
      a.lngSum += b.lngSum;
      a.lat = a.latSum / a.count;
      a.lng = a.lngSum / a.count;
      a.simorgh = a.simorgh || b.simorgh;
      clusters.splice(j, 1);
      j -= 1;
    }
  }
  return clusters
    .sort((a, b) => b.count - a.count)
    .map((c, i) => ({
      id: `c${i}-${Math.round(c.lat * 1000)}-${Math.round(c.lng * 1000)}`,
      lat: Number(c.lat.toFixed(5)),
      lng: Number(c.lng.toFixed(5)),
      count: c.count,
      province: c.province,
      simorgh: c.simorgh,
      ...(c.count === 1
        ? { peak: { id: c.anchor.id, name: c.anchor.name, height: c.anchor.height } }
        : {}),
    }));
}

function parseBbox(raw: string | null): [number, number, number, number] | null {
  if (!raw) return null;
  const parts = raw.split(",").map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return null;
  const [minLng, minLat, maxLng, maxLat] = parts;
  if (minLng >= maxLng || minLat >= maxLat) return null;
  return [minLng, minLat, maxLng, maxLat];
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const z = Math.max(0.2, Math.min(200, Number(sp.get("z") ?? "1") || 1));
  const filter = sp.get("filter") ?? "all";
  const q = sp.get("q")?.trim() ?? "";
  const province = sp.get("province")?.trim() ?? "";
  const bbox = parseBbox(sp.get("bbox"));

  const key = [
    "map",
    z.toFixed(1),
    filter,
    q,
    province,
    bbox ? bbox.map((n) => n.toFixed(2)).join(",") : "-",
  ].join("|");

  const data = await cachedResponse(key, async () => {
    const all = await getAllPeaks();
    const qLower = q.toLowerCase();
    let filtered = all.filter((p) => {
      if (province && province !== "all" && p.province !== province) return false;
      if (filter === "simorgh" && !p.simorgh) return false;
      if (filter === "high4000" && p.height < 4000) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(qLower) ||
        (p.province ?? "").toLowerCase().includes(qLower) ||
        (p.range ?? "").toLowerCase().includes(qLower)
      );
    });

    const stats = {
      total: filtered.length,
      simorgh: filtered.filter((p) => p.simorgh).length,
      high: filtered.filter((p) => p.height >= 4000).length,
      provinces: (() => {
        const m = new Map<string, number>();
        for (const p of filtered) {
          if (!p.province) continue;
          m.set(p.province, (m.get(p.province) ?? 0) + 1);
        }
        return [...m.entries()]
          .map(([name, count]) => ({ name, count }))
          .sort((a, b) => a.name.localeCompare(b.name, "fa"));
      })(),
    };

    if (z < PEAK_MIN_ZOOM || !bbox) {
      // شعاع خوشه متناسب با زوم: روی صفحه همیشه حدود ۳۸ پیکسل
      const radiusDeg = Math.max(0.015, Math.min(0.9, 0.66 / z));
      let clusters = clusterPeaks(filtered, radiusDeg * 111);
      // فقط خوشه‌های داخل نمای فعلی (با کمی حاشیه) به کلاینت بروند
      if (bbox) {
        const padX = (bbox[2] - bbox[0]) * 0.12;
        const padY = (bbox[3] - bbox[1]) * 0.12;
        clusters = clusters.filter(
          (c) =>
            c.lng >= bbox[0] - padX &&
            c.lng <= bbox[2] + padX &&
            c.lat >= bbox[1] - padY &&
            c.lat <= bbox[3] + padY
        );
      }
      return { mode: "clusters" as const, clusters, items: [], stats };
    }

    // لبه‌های bbox کمی بازتر شود تا پین‌های لب نمای هم بیایند
    const padX = (bbox[2] - bbox[0]) * 0.08;
    const padY = (bbox[3] - bbox[1]) * 0.08;
    const items = filtered
      .filter(
        (p) =>
          p.lng >= bbox[0] - padX &&
          p.lng <= bbox[2] + padX &&
          p.lat >= bbox[1] - padY &&
          p.lat <= bbox[3] + padY
      )
      .slice(0, PEAK_LIMIT)
      .map((p) => ({
        id: p.id,
        name: p.name,
        height: p.height,
        lat: p.lat,
        lng: p.lng,
        simorgh: p.simorgh,
        province: p.province,
        extraMarkers: p.extraMarkers,
      }));
    return { mode: "peaks" as const, clusters: [], items, stats };
  });

  return NextResponse.json(data, {
    headers: {
      "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=300",
    },
  });
}
