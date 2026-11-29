import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { sanitizeSections } from "@/lib/home-config";

export const dynamic = "force-dynamic";

/**
 * GET /api/peaks — فهرست قله‌ها با صفحه‌بندی سمت سرور.
 *
 * چرا صفحه‌بندی سمت سرور؟ صفحهٔ قله‌ها پیش از این «همهٔ» قله‌ها را با توضیح کامل
 * و آمار ترک‌ها در هر بار باز شدن می‌گرفت (برای ۸۰۰+ قله چند صد کیلوبایت و چند
 * پرس‌وجوی کامل). حالا فقط همان صفحه‌ای که کاربر می‌بیند از سرور خوانده می‌شود
 * و «دیدن بیشتر» یعنی درخواست صفحهٔ بعد.
 *
 * حالت‌ها:
 *  - view=list (پیش‌فرض وقتی page آمده): صفحه‌بندی‌شده + متادیتا
 *  - view=map: همهٔ قله‌ها فقط با مختصات (برای نقشه؛ بدون توضیح)
 *  - view=picker: فقط نام/ارتفاع/استان (انتخاب‌گر پنل)
 *  - view=home: قله‌های بخش «قله‌های قابل صعود» صفحهٔ اصلی (حداکثر ۸)
 *  - بدون پارامتر: همهٔ قله‌ها بدون توضیح (سازگاری با فراخوان‌های قدیمی)
 */

const PAGE_SIZE_DEFAULT = 6;
const PAGE_SIZE_MAX = 48;
const CACHE_TTL = 60_000; // یک دقیقه — دادهٔ قله‌ها به‌ندرت تغییر می‌کند
const CACHE_TTL_MAP = 300_000; // نقشه: ۵ دقیقه

type CacheEntry = { at: number; data: unknown };
const cache = new Map<string, CacheEntry>();

function cached<T>(key: string, ttl: number, fn: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  const now = Date.now();
  if (hit && now - hit.at < ttl) return Promise.resolve(hit.data as T);
  return fn().then((data) => {
    cache.set(key, { at: now, data });
    return data;
  });
}

const CACHE_HEADERS = {
  "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=300",
};

/** آمار مشترک: استان‌ها + شمارها + مسافت ترک‌ها */
async function getMeta() {
  return cached("meta", CACHE_TTL, async () => {
    const [peaks, programsCount, tracks] = await Promise.all([
      db.peak.findMany({
        where: { status: { not: "پیش‌نویس" } },
        select: { province: true, simorgh: true },
      }),
      db.program.count(),
      db.track.findMany({
        where: { published: true },
        select: { peakName: true, distanceKm: true },
      }),
    ]);

    const provCount = new Map<string, number>();
    for (const p of peaks) {
      const k = p.province?.trim();
      if (k) provCount.set(k, (provCount.get(k) ?? 0) + 1);
    }
    const provinces = [...provCount.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name, "fa"));

    const distByPeak = new Map<string, number[]>();
    for (const t of tracks) {
      const name = t.peakName?.trim();
      if (!name) continue;
      const d = Number(t.distanceKm);
      if (!Number.isFinite(d) || d <= 0) continue;
      const arr = distByPeak.get(name);
      if (arr) arr.push(d);
      else distByPeak.set(name, [d]);
    }

    return {
      totalPeaks: peaks.length,
      simorghCount: peaks.filter((p) => p.simorgh).length,
      programsCount,
      tracksCount: tracks.length,
      provinces,
      distByPeak,
    };
  });
}

const LIST_SELECT = {
  id: true,
  name: true,
  height: true,
  province: true,
  range: true,
  status: true,
  bestSeason: true,
  image: true,
  imageFocus: true,
  mapX: true,
  mapY: true,
  lat: true,
  lng: true,
  programsCount: true,
  trackSlug: true,
  simorgh: true,
} as const;

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const q = sp.get("q")?.trim() ?? "";
  const province = sp.get("province")?.trim() ?? "";
  const sort = sp.get("sort")?.trim() || "height-desc";
  const view = sp.get("view")?.trim() ?? "";
  const page = Math.max(1, Number(sp.get("page") ?? "1") || 1);
  const pageSize = Math.min(PAGE_SIZE_MAX, Math.max(1, Number(sp.get("pageSize") ?? PAGE_SIZE_DEFAULT) || PAGE_SIZE_DEFAULT));

  const where: Record<string, unknown> = { status: { not: "پیش‌نویس" } };
  if (q) {
    where.OR = [
      { name: { contains: q } },
      { province: { contains: q } },
      { range: { contains: q } },
    ];
  }
  if (province && province !== "all") where.province = province;

  /* ── view=card: کارت مشخصات قله روی نقشه — فقط پس از کلیک لود می‌شود ── */
  if (view === "card") {
    const id = sp.get("id")?.trim() ?? "";
    if (!id) return NextResponse.json({ error: "id" }, { status: 400 });
    const item = await cached(`card:${id}`, CACHE_TTL, () =>
      db.peak.findFirst({
        where: { id, status: { not: "پیش‌نویس" } },
        select: {
          id: true,
          name: true,
          height: true,
          province: true,
          range: true,
          bestSeason: true,
          image: true,
          simorgh: true,
          lat: true,
          lng: true,
        },
      })
    );
    if (!item) return NextResponse.json({ error: "پیدا نشد" }, { status: 404 });
    return NextResponse.json({ item }, { headers: CACHE_HEADERS });
  }

  /* ── view=map: نقشهٔ پراکنش — همهٔ قله‌ها، فقط مختصات ── */
  if (view === "map") {
    const select = {
      id: true, name: true, height: true, lat: true, lng: true,
      simorgh: true, province: true,
      image: true, range: true, bestSeason: true,
    } as const;
    const filtered = Boolean(q) || (Boolean(province) && province !== "all");
    const rows = filtered
      ? await db.peak.findMany({ where, select, orderBy: { height: "desc" } })
      : await cached("map", CACHE_TTL_MAP, () =>
          db.peak.findMany({
            where: { status: { not: "پیش‌نویس" } },
            select,
            orderBy: { height: "desc" },
          })
        );
    return NextResponse.json({ items: rows }, { headers: CACHE_HEADERS });
  }

  /* ── view=picker: انتخاب‌گر پنل — فقط نام/ارتفاع/استان ── */
  if (view === "picker") {
    const data = await cached("picker", CACHE_TTL, async () =>
      db.peak.findMany({
        where: { status: { not: "پیش‌نویس" } },
        select: { name: true, height: true, province: true },
        orderBy: { height: "desc" },
      })
    );
    return NextResponse.json({ items: data }, { headers: CACHE_HEADERS });
  }

  /* ── view=home: قله‌های بخش «قله‌های قابل صعود» صفحهٔ اصلی ── */
  if (view === "home") {
    const data = await cached("home", CACHE_TTL, async () => {
      let names: string[] = [];
      try {
        const row = await db.setting.findUnique({ where: { key: "homeSections" } });
        const sections = sanitizeSections(row ? JSON.parse(row.value) : undefined);
        const cfg = sections.find((s) => s.key === "peaks")?.config as { peaks?: string[] } | undefined;
        names = cfg?.peaks ?? [];
      } catch {
        names = [];
      }
      const chosen = names.length
        ? await db.peak.findMany({ where: { name: { in: names }, status: { not: "پیش‌نویس" } }, select: LIST_SELECT })
        : [];
      const chosenNames = new Set(chosen.map((p) => p.name));
      const rest = await db.peak.findMany({
        where: { status: { not: "پیش‌نویس" }, ...(chosenNames.size ? { name: { notIn: [...chosenNames] } } : {}) },
        select: LIST_SELECT,
        orderBy: { height: "desc" },
        take: 8,
      });
      const byName = new Map(chosen.map((p) => [p.name, p]));
      const ordered = names.map((n) => byName.get(n)).filter(Boolean);
      return [...ordered, ...rest].slice(0, 8);
    });
    return NextResponse.json({ items: data }, { headers: CACHE_HEADERS });
  }

  /* ── view=list: صفحه‌بندی سمت سرور ── */
  if (view === "list") {
    const meta = await getMeta();

    // مرتب‌سازی «نام» و «پیمایش» به فهرست کامل (سبک) نیاز دارند؛
    // ارتفاع مستقیم در دیتابیس مرتب می‌شود.
    const needsFullList = sort === "name" || sort.startsWith("tracks");
    if (!needsFullList) {
      const [total, rows] = await Promise.all([
        db.peak.count({ where }),
        db.peak.findMany({
          where,
          select: LIST_SELECT,
          orderBy: { height: sort === "height-asc" ? "asc" : "desc" },
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
      ]);
      const pages = Math.max(1, Math.ceil(total / pageSize));
      const items = rows.map((p) => ({
        ...p,
        trackDistances: meta.distByPeak.get(p.name) ?? [],
      }));
      return NextResponse.json(
        {
          items,
          page,
          pageSize,
          total,
          pages,
          meta: {
            totalPeaks: meta.totalPeaks,
            simorghCount: meta.simorghCount,
            programsCount: meta.programsCount,
            tracksCount: meta.tracksCount,
            provinces: meta.provinces,
          },
        },
        { headers: CACHE_HEADERS }
      );
    }

    // حالت‌های نام/پیمایش: کل ردیف‌ها سبک و کش‌شده (۶۰ ثانیه) خوانده می‌شوند و
    // فیلتر/مرتب‌سازی در حافظه انجام می‌شود — بدون پرس‌وجوی اضافه در هر درخواست.
    const allLight = await cached("allLight", CACHE_TTL, () =>
      db.peak.findMany({ where: { status: { not: "پیش‌نویس" } }, select: LIST_SELECT, orderBy: { height: "desc" } })
    );
    const qLower = q.toLowerCase();
    const all = allLight.filter((p) => {
      if (province && province !== "all" && p.province !== province) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(qLower) ||
        (p.province ?? "").toLowerCase().includes(qLower) ||
        (p.range ?? "").toLowerCase().includes(qLower)
      );
    });
    const withDist = all.map((p) => ({ ...p, trackDistances: meta.distByPeak.get(p.name) ?? [] }));
    const sorted = [...withDist].sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name, "fa");
      if (sort === "tracks-desc") {
        return Math.max(0, ...(b.trackDistances ?? [])) - Math.max(0, ...(a.trackDistances ?? []));
      }
      // tracks-asc: کوتاه‌ترین ترک؛ قله‌های بدون ترک در انتها
      const da = a.trackDistances?.length ? Math.min(...a.trackDistances) : Infinity;
      const dbb = b.trackDistances?.length ? Math.min(...b.trackDistances) : Infinity;
      return da - dbb;
    });
    const total = sorted.length;
    const pages = Math.max(1, Math.ceil(total / pageSize));
    const items = sorted.slice((page - 1) * pageSize, page * pageSize);
    return NextResponse.json(
      {
        items,
        page,
        pageSize,
        total,
        pages,
        meta: {
          totalPeaks: meta.totalPeaks,
          simorghCount: meta.simorghCount,
          programsCount: meta.programsCount,
          tracksCount: meta.tracksCount,
          provinces: meta.provinces,
        },
      },
      { headers: CACHE_HEADERS }
    );
  }

  /* ── بدون view: سازگاری با فراخوان‌های قدیمی — همهٔ قله‌ها بدون توضیح ── */
  const [items, meta] = await Promise.all([
    db.peak.findMany({ where, select: LIST_SELECT, orderBy: { height: "desc" } }),
    getMeta(),
  ]);
  return NextResponse.json(
    {
      items: items.map((p) => ({ ...p, trackDistances: meta.distByPeak.get(p.name) ?? [] })),
      total: items.length,
      meta: {
        totalPeaks: meta.totalPeaks,
        simorghCount: meta.simorghCount,
        programsCount: meta.programsCount,
        tracksCount: meta.tracksCount,
        provinces: meta.provinces,
      },
    },
    { headers: CACHE_HEADERS }
  );
}
