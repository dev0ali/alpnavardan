/**
 * GPX seed importer — واقعی‌سازی مسیرهای GPS گروه (درخواست کاربر):
 * ۹ فایل GPX آپلودشده را پارس، در «مسیرها» ثبت و به برنامه‌ها/قله‌ها متصل می‌کند.
 * برای قله‌های چندمسیره (دماوند، توچال، سبلان) مسیرهای متفاوت از جبهه‌های مختلف
 * درج می‌شود و برنامه‌های جدید (دو برنامهٔ گذشته برای نمایش «پایان‌یافتهٔ» خودکار)
 * ساخته می‌شوند.
 *
 * Idempotent: ترک‌ها با «name» و برنامه‌ها با «slug» چک می‌شوند — اجرای مجدد دوبله نمی‌سازد.
 *
 * Run: bun run scripts/import-gpx.ts
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";
import { parseTrackFile, computeStats, simplify, type TrackPoint, type TrackWaypoint } from "../src/lib/gpx";
import { isoToJalali, FA_MONTHS, toFa } from "../src/lib/fa";

const db = new PrismaClient();

const ROOT = process.cwd();
const SRC_DIR = join(ROOT, "prisma", "gpx-seed");
const OUT_DIR = join(ROOT, "public", "uploads", "tracks");

/** jalaliLabel("2026-10-17") → «۲۵ مهر ۱۴۰۵» */
function jalaliLabel(iso: string): string {
  const j = isoToJalali(iso);
  if (!j) return "";
  return `${toFa(j.jd)} ${FA_MONTHS[j.jm - 1]} ${toFa(j.jy)}`;
}
function jalaliShort(iso: string): string {
  const j = isoToJalali(iso);
  if (!j) return "";
  return `${toFa(j.jd)} ${FA_MONTHS[j.jm - 1]}`;
}

/* ── Track definitions (فایل‌های آپلودشده کاربر) ── */

interface TrackSeed {
  file: string;
  name: string;
  description: string;
  peakName: string;
  programSlug: string;
  featured: boolean;
  color: string;
}

const TRACKS: TrackSeed[] = [
  {
    file: "قله دماوند مسیرجبهه جنوبی.gpx",
    name: "دماوند — مسیر جنوبی (جبههٔ جنوب)",
    description: "مسیر کلاسیک جنوبی از رینه و بارگاه سوم؛ پرمخاطب‌ترین جبههٔ دماوند با اقامتگاه‌های مجهز.",
    peakName: "دماوند",
    programSlug: "damavand-south",
    featured: true,
    color: "#d9364c",
  },
  {
    file: "دماوند مسیر شمالی و برگشت از مسیر شمال شرقی.gpx",
    name: "دماوند — مسیر شمالی (بازگشت از شمالشرقی)",
    description: "جبههٔ کم‌رف‌وآمد شمالی از پناهگاه سیمرغ با بازگشت از مسیر شمالشرقی؛ مسیری خلوت‌تر و بادخیز.",
    peakName: "دماوند",
    programSlug: "damavand-north",
    featured: false,
    color: "#2D5016",
  },
  {
    file: "علم کوه از مسیر حصارچال.gpx",
    name: "علم‌کوه — مسیر حصارچال",
    description: "صعود از تنگ حصارچال و یخچال شرقی؛ مسیر مرسوم پناهگاه سرچال تا تیغهٔ فرود.",
    peakName: "علم‌کوه",
    programSlug: "alamkuh-hakal",
    featured: true,
    color: "#d9364c",
  },
  {
    file: "قله سبلان - مسیر شمال شرقی از شابیل و حسینیه - مشگین شهر اردبیل.gpx",
    name: "سبلان — مسیر شمالشرقی (شابیل/حسینیه)",
    description: "جبههٔ شمالشرقی از دامنه‌های شابیل و حسینیهٔ مشگین‌شهر؛ مسیر کلاسیک سبلان با چشمه‌های آبگرم.",
    peakName: "سبلان",
    programSlug: "sabalan-northeast",
    featured: true,
    color: "#d9364c",
  },
  {
    file: "صعود به قله سبلان از مسیر آلوارس (جنوب شرقی).gpx",
    name: "سبلان — مسیر جنوبشرقی (آلوارس)",
    description: "صعود از ییلاق آلوارس در جبههٔ جنوبشرقی؛ شیب ملایم‌تر و مسیری مناسب صعودهای تابستانه.",
    peakName: "سبلان",
    programSlug: "sabalan-alvars",
    featured: false,
    color: "#2D5016",
  },
  {
    file: "قله توچال مسیر دربند.gpx",
    name: "توچال — مسیر دربند",
    description: "خط‌الرأس دربند تا قلهٔ پلنگ‌چال از گردنهٔ وارستون؛ مسیر پرطرفدار شب‌گردی‌های تهران.",
    peakName: "توچال",
    programSlug: "tochal-night",
    featured: true,
    color: "#d9364c",
  },
  {
    file: "قله توچال از ولنجک.gpx",
    name: "توچال — مسیر ولنجک",
    description: "صعود از درهٔ ولنجک و قلعه‌های فرمانفرما تا خط‌الرأس؛ مسیری سرسبز برای نیم‌روز صعود.",
    peakName: "توچال",
    programSlug: "tochal-valenjak",
    featured: false,
    color: "#2D5016",
  },
  {
    file: "مسیر صعود به قله الوند.gpx",
    name: "الوند — مسیر میرحبیب‌الدین",
    description: "خط صعود مرسوم الوند از دامنهٔ روستای میرحبیب‌الدین تا قلهٔ رفیع همدان.",
    peakName: "الوند",
    programSlug: "alvand-summit",
    featured: true,
    color: "#d9364c",
  },
  {
    file: "صعود به قله کلونچین (زردکوه بختیاری).gpx",
    name: "کلونچین (زردکوه بختیاری) — مسیر جنوبی",
    description: "صعود یخچالی کلونچین، دومین بام ایران در زاگرس؛ از تنگ زندان و یخچال جنوبی.",
    peakName: "زردکوه بختیاری",
    programSlug: "zardkuh-kolonchin",
    featured: true,
    color: "#d9364c",
  },
];

/* ── New programs (برای مسیرهای بدون برنامه — دو مورد گذشته برای «پایان‌یافتهٔ» خودکار) ── */

const PEAK_IMAGE: Record<string, string> = {
  "دماوند": "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/7f12aa9d1bb9.jpg",
  "توچال": "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/b144bbaaa516.jpg",
  "سبلان": "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/91fe28a2b724.jpg",
  "الوند": "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/e25821d2dfd4.jpg",
  "زردکوه بختیاری": "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/0e7ed3660f94.jpg",
  "علم‌کوه": "https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/04c775d403e4.jpg",
};

const GUIDE_ARMIN = JSON.stringify({ name: "سید آرمین دریاباری", role: "سرپرست ارشد گروه", initials: "آ‌د" });

interface ProgramSeed {
  slug: string;
  title: string;
  peakName: string;
  province: string;
  difficulty: string;
  status: string;
  durationDays: number;
  nights: number;
  maxAlt: number;
  priceMember: number;
  priceGuest: number;
  startISO: string;
  capacity: number;
  booked: number;
  rating: number;
  reviewsCount: number;
  featured: boolean;
  summary: string;
  description: string;
  itinerary: { day: number; title: string; desc: string; alt: number }[];
}

const NEW_PROGRAMS: ProgramSeed[] = [
  {
    slug: "damavand-north",
    title: "صعود به قله دماوند از مسیر شمالی",
    peakName: "دماوند",
    province: "مازندران",
    difficulty: "فنی",
    status: "پایان یافته",
    durationDays: 5,
    nights: 4,
    maxAlt: 5610,
    priceMember: 9200000,
    priceGuest: 10200000,
    startISO: "2025-08-06",
    capacity: 12,
    booked: 12,
    rating: 4.9,
    reviewsCount: 27,
    featured: false,
    summary:
      "صعود دماوند از جبههٔ کم‌رف‌وآمد شمالی با اقامت در پناهگاه سیمرغ و بازگشت از مسیر شمالشرقی؛ برنامه‌ای برای کوهنوردان باتجربهٔ ارتفاع.",
    description:
      "جبههٔ شمالی دماوند، خلوت‌ترین و بادخیزترین راه رسیدن به بام ایران است. مسیر از پایگاه سیمرغ آغاز می‌شود و با شیب یکنواخت ستیغ‌های شمالی به بلوار و قله می‌رسد.\n\nبرنامهٔ گذشتهٔ گروه — گزارش کامل صعود با نقشهٔ GPS واقعی مسیر در همین صفحه ثبت شده است.",
    itinerary: [
      { day: 1, title: "حرکت از تهران به نندل و پایگاه سیمرغ (۳٬۲۰۰ متر)", desc: "انتقال با ماشین‌های آفرود از نندل؛ استقرار در پناهگاه سیمرغ و جلسهٔ توجیهی فنی.", alt: 3200 },
      { day: 2, title: "سازگاری با ارتفاع — گشت تمرینی ستیغ شمالی", desc: "گشت اکتسابی تا ارتفاع ۴٬۰۰۰ متر و بازگشت به سیمرغ؛ آموزش حرکت روی سنگ‌ریزه.", alt: 4000 },
      { day: 3, title: "انتقال به بلوار شمالی (۴٬۷۰۰ متر)", desc: "حمل کوله‌ها به بلوار؛ استراحت زودهنگام و پایش علائم حیاتی.", alt: 4700 },
      { day: 4, title: "حمله به قله (۵٬۶۱۰ متر) و فرود به سیمرغ", desc: "حرکت ۴ بامداد؛ قله‌پیمایی و بازگشت از مسیر شمالشرقی به دامنه.", alt: 5610 },
      { day: 5, title: "بازگشت به تهران", desc: "خروج از دامنه، استراحت و حرکت به تهران؛ پایان برنامه.", alt: 2200 },
    ],
  },
  {
    slug: "tochal-valenjak",
    title: "صعود به قله توچال از مسیر ولنجک",
    peakName: "توچال",
    province: "تهران",
    difficulty: "متوسط",
    status: "پایان یافته",
    durationDays: 1,
    nights: 0,
    maxAlt: 3964,
    priceMember: 650000,
    priceGuest: 800000,
    startISO: "2025-09-19",
    capacity: 20,
    booked: 20,
    rating: 4.7,
    reviewsCount: 41,
    featured: false,
    summary:
      "یک صعود کلاسیک پایتخت از درهٔ سرسبز ولنجک تا خط‌الرأس توچال؛ مناسب آماده‌سازی برای صعودهای بلندتر.",
    description:
      "مسیر ولنجک، نرم‌ترین شیب رسیدن به خط‌الرأس توچال است؛ از میان قلعه‌های فرمانفرما و باغ‌های دامنه تا ایستگاه هفتم تله‌کابین.\n\nبرنامهٔ گذشتهٔ گروه — نقشهٔ GPS واقعی مسیر در همین صفحه ثبت شده است.",
    itinerary: [
      { day: 1, title: "صعود از ولنجک به قلهٔ پلنگ‌چال و بازگشت", desc: "حرکت ۶ صبح از میدان ولنجک؛ صعود تدریجی تا خط‌الرأس و قلهٔ پلنگ‌چال و فرود از همان مسیر.", alt: 3964 },
    ],
  },
  {
    slug: "sabalan-alvars",
    title: "صعود به قله سبلان از جبههٔ جنوبشرقی (آلوارس)",
    peakName: "سبلان",
    province: "اردبیل",
    difficulty: "دشوار",
    status: "به‌زودی",
    durationDays: 3,
    nights: 2,
    maxAlt: 4811,
    priceMember: 6800000,
    priceGuest: 7600000,
    startISO: "2027-05-21",
    capacity: 14,
    booked: 3,
    rating: 4.8,
    reviewsCount: 12,
    featured: false,
    summary:
      "صعود سبلان از ییلاق آلوارس در جبههٔ جنوبشرقی؛ مسیری با شیب ملایم‌تر، چشمه‌سارهای تابستانه و دریاچهٔ قله.",
    description:
      "جبههٔ جنوبشرقی سبلان از ییلاق آلوارس، مسیری خوش‌منظره با شیب ملایم‌تر نسبت به شمالشرقی است؛ گزینه‌ای عالی برای نخستین تجربهٔ صعودهای بالای ۴٬۵۰۰ متر.\n\nاقامت در چادر، شنای آبگرم‌های آلوارس پس از فرود و بازدید از دریاچهٔ دهانهٔ قله از نقاط اوج این برنامه است.",
    itinerary: [
      { day: 1, title: "حرکت از تهران به ییلاق آلوارس (۲٬۷۰۰ متر)", desc: "حرکت شبانه از تهران؛ استقرار کمپ در ییلاق آلوارس و گشت تمرینی عصرگاهی.", alt: 2700 },
      { day: 2, title: "حمله به قله از جبههٔ جنوبشرقی (۴٬۸۱۱ متر)", desc: "حرکت ۵ بامداد؛ صعود از ستیغ جنوبشرقی، بازدید دریاچهٔ دهانه و فرود به کمپ.", alt: 4811 },
      { day: 3, title: "آبگرم آلوارس و بازگشت", desc: "صبحگاهی آب‌درمانی در چشمه‌های آلوارس و حرکت به تهران؛ پایان برنامه.", alt: 2700 },
    ],
  },
  {
    slug: "alvand-summit",
    title: "صعود به قله الوند",
    peakName: "الوند",
    province: "همدان",
    difficulty: "متوسط",
    status: "به‌زودی",
    durationDays: 2,
    nights: 1,
    maxAlt: 2750,
    priceMember: 2200000,
    priceGuest: 2700000,
    startISO: "2027-06-11",
    capacity: 18,
    booked: 2,
    rating: 4.6,
    reviewsCount: 8,
    featured: false,
    summary:
      "صعود کلاسیک الوند از دامنهٔ میرحبیب‌الدین؛ ترکیبی از یال‌های سرسبز، قلعهٔ یخچالی عباس‌آباد و تخت نباتی.",
    description:
      "الوند، فرمانروای کوهستان همدان، مقصدی ایده‌آل برای کوهپیمایان و آماده‌سازی صعودهای بلندتر است. مسیر از روستای میرحبیب‌الدین آغاز و پس از عبور از چشمه‌ها و یال‌های خوش‌آب‌وهوا به قله می‌رسد.\n\nدر راه فرود، بازدید از تخت نباتی و آبشار گنج‌نامه در برنامه گنجانده شده است.",
    itinerary: [
      { day: 1, title: "حرکت به همدان و صعود به قله (۲٬۷۵۰ متر)", desc: "حرکت صبح از تهران به میرحبیب‌الدین؛ صعود تا قلهٔ الوند و فرود به دامنه و اقامت.", alt: 2750 },
      { day: 2, title: "گنج‌نامه و بازگشت به تهران", desc: "بازدید صبحگاهی از تخت نباتی و آبشار گنج‌نامه؛ بازگشت به تهران تا ساعت ۲۰.", alt: 1800 },
    ],
  },
  {
    slug: "zardkuh-kolonchin",
    title: "صعود به قله کلونچین (زردکوه بختیاری)",
    peakName: "زردکوه بختیاری",
    province: "چهارمحال و بختیاری",
    difficulty: "دشوار",
    status: "به‌زودی",
    durationDays: 4,
    nights: 3,
    maxAlt: 4221,
    priceMember: 7400000,
    priceGuest: 8300000,
    startISO: "2027-07-09",
    capacity: 12,
    booked: 1,
    rating: 4.9,
    reviewsCount: 6,
    featured: false,
    summary:
      "صعود کلونچین، بام زاگرس، از تنگ زندان و یخچال جنوبی؛ سفری چهارروزه به قلب بختیاری با طبیعت‌گردی تنگ‌ها.",
    description:
      "زردکوه بختیاری با قلهٔ کلونچین، پس از دماوند دومین قلهٔ بلند ایران و پادشاه زاگرس است. مسیر جنوبی از تنگ زندان، ترکیبی از جنگل بلوط، چشمه‌سار و یخچال دائمی است.\n\nحمل بار با قاطر، اقامت کنار چشمهٔ بلوطی و صعود یخچالی از دامنهٔ جنوبی، تجربه‌ای متفاوت از کوهستان ایران می‌سازد.",
    itinerary: [
      { day: 1, title: "حرکت به تنگ زستان و کمپ اول (۲٬۳۰۰ متر)", desc: "انتقال از شهرکرد به تنگ زستان؛ کمپ‌زدگی کنار چشمهٔ بلوطی و جلسهٔ فنی.", alt: 2300 },
      { day: 2, title: "کوچ به دامنهٔ یخچال (۳٬۲۰۰ متر)", desc: "حمل بار با قاطر به پای یخچال جنوبی؛ تمرین حرکت با کرامپون عصر.", alt: 3200 },
      { day: 3, title: "حمله به کلونچین (۴٬۲۲۱ متر)", desc: "حرکت ۵ بامداد روی یخچال؛ قله‌پیمایی کلونچین و فرود به کمپ دوم.", alt: 4221 },
      { day: 4, title: "فرود از تنگ زستان و بازگشت", desc: "خروج از تنگ، صرف ناهار محلی بختیاری و بازگشت به تهران.", alt: 2000 },
    ],
  },
];

/* ── main ── */

async function main() {
  if (!existsSync(OUT_DIR)) mkdirSync(OUT_DIR, { recursive: true });

  let created = 0;
  let skipped = 0;

  for (const seed of TRACKS) {
    const existing = await db.track.findFirst({ where: { name: seed.name } });
    if (existing) {
      skipped += 1;
      console.log(`↷ track exists: ${seed.name}`);
      continue;
    }

    const filePath = join(SRC_DIR, seed.file);
    if (!existsSync(filePath)) {
      console.warn(`✗ file missing: ${seed.file}`);
      continue;
    }
    const buf = readFileSync(filePath);
    const parsed = parseTrackFile(seed.file, buf);
    if (parsed.points.length < 10) {
      console.warn(`✗ not enough points in: ${seed.file}`);
      continue;
    }

    const stats = computeStats(parsed.points);
    const slim = simplify(parsed.points, 1200);

    // slugify for file URL (ASCII-safe, unique per track index)
    const slug = `gpx-${seed.programSlug}`;
    const outName = `${slug}.gpx`;
    writeFileSync(join(OUT_DIR, outName), buf);

    const track = await db.track.create({
      data: {
        name: seed.name,
        description: seed.description,
        color: seed.color,
        width: 4,
        opacity: 0.9,
        distanceKm: Math.round(stats.distanceKm * 10) / 10,
        minElevation: Math.round(stats.minElevation),
        maxElevation: Math.round(stats.maxElevation),
        elevationGain: Math.round(stats.elevationGain),
        elevationLoss: Math.round(stats.elevationLoss),
        startElevation: Math.round(stats.startElevation),
        endElevation: Math.round(stats.endElevation),
        durationMin: stats.durationMin,
        pointsCount: stats.pointsCount,
        pointsJson: JSON.stringify(slim),
        waypointsJson: JSON.stringify(parsed.waypoints),
        originalName: seed.file,
        fileType: parsed.fileType,
        fileUrl: `/uploads/tracks/${outName}`,
        peakName: seed.peakName,
        programSlug: seed.programSlug,
        published: true,
        featured: seed.featured,
      },
    });
    created += 1;
    console.log(
      `✓ track «${seed.name}» — ${stats.distanceKm.toFixed(1)}km ${Math.round(stats.minElevation)}–${Math.round(stats.maxElevation)}m +${Math.round(stats.elevationGain)}m (${stats.pointsCount} pts, id=${track.id})`
    );
  }

  /* attach existing programs to their new tracks */
  const attach: [string, string][] = [
    ["damavand-south", "دماوند — مسیر جنوبی (جبههٔ جنوب)"],
    ["alamkuh-hakal", "علم‌کوه — مسیر حصارچال"],
    ["sabalan-northeast", "سبلان — مسیر شمالشرقی (شابیل/حسینیه)"],
    ["tochal-night", "توچال — مسیر دربند"],
  ];
  for (const [slug, trackName] of attach) {
    const t = await db.track.findFirst({ where: { name: trackName } });
    if (!t) continue;
    await db.program.updateMany({ where: { slug, trackSlug: "" }, data: { trackSlug: t.id } });
    console.log(`✓ program ${slug} ← track ${trackName}`);
  }

  /* create the new programs */
  for (const p of NEW_PROGRAMS) {
    const exists = await db.program.findUnique({ where: { slug: p.slug } });
    if (exists) {
      console.log(`↷ program exists: ${p.slug}`);
      continue;
    }
    const t = await db.track.findFirst({ where: { programSlug: p.slug } });
    const meals = Array.from({ length: p.durationDays }, (_, i) => ({
      day: i + 1,
      stay: i === p.durationDays - 1 ? "—" : "کمپ گروهی",
      breakfast: i > 0,
      lunch: true,
      dinner: i < p.durationDays - 1,
    }));
    const endISO = new Date(new Date(p.startISO).getTime() + (p.durationDays - 1) * 86400000)
      .toISOString()
      .slice(0, 10);
    await db.program.create({
      data: {
        slug: p.slug,
        title: p.title,
        peakName: p.peakName,
        category: "صعود قله",
        province: p.province,
        difficulty: p.difficulty,
        status: p.status,
        durationDays: p.durationDays,
        nights: p.nights,
        maxAlt: p.maxAlt,
        priceMember: p.priceMember,
        priceGuest: p.priceGuest,
        startDateLabel: jalaliShort(p.startISO),
        endDateLabel: jalaliLabel(endISO),
        startISO: p.startISO,
        regDeadlineLabel: jalaliLabel(p.startISO),
        capacity: p.capacity,
        booked: p.booked,
        rating: p.rating,
        reviewsCount: p.reviewsCount,
        image: PEAK_IMAGE[p.peakName] ?? "",
        summary: p.summary,
        description: p.description,
        itinerary: JSON.stringify(p.itinerary),
        meals: JSON.stringify(meals),
        gear: JSON.stringify([
          { group: "پوشاک", items: ["لایه‌بندی سه‌لایه", "کلاه گرم", "دستکش", "جوراب آسفالت"] },
          { group: "تجهیزات فنی", items: ["کرامپون", "کلنگ", "هارنس", "کلاه‌ایمنی"] },
          { group: "دارو", items: ["داروهای شخصی", "قرص استولامید", "پماد عضلانی"] },
          { group: "تنقلات", items: ["آجیل", "خرما", "شکلات", "ژل انرژی"] },
        ]),
        faq: JSON.stringify([
          { q: "آیا بیمه ورزشی الزامی است؟", a: "بله، بیمه ورزشی معتبر برای همهٔ شرکت‌کنندگان الزامی است؛ کارشناسان گروه فرایند صدور را انجام می‌دهند." },
          { q: "شرایط فیزیکی لازم چیست؟", a: "توانایی پیاده‌روی چندساعته با کوله شخصی و سابقهٔ کوهپیمایی منظم؛ جزئیات در بخش شرایط ثبت‌نام آمده است." },
          { q: "در صورت نامساعد بودن هوا چه می‌شود؟", a: "در صورت هشدار جوی، حملهٔ قله یک روز جابه‌جا یا برنامه با بازگشت کامل وجه کنسل می‌شود." },
        ]),
        includes: JSON.stringify(["حمل‌ونقل رفت‌وبرگشت", "اقامت کمپی/پناهگاه", "وعده‌ها طبق جدول", "سرپرست فنی گروه", "بیمه ورزشی"]),
        excludes: JSON.stringify(["تجهیزات شخصی", "هزینه‌های شخصی"]),
        guide: GUIDE_ARMIN,
        departureTime: "۰۴:۳۰",
        trackSlug: t?.id ?? "",
        featured: p.featured,
      },
    });
    console.log(`✓ program created: ${p.slug} (${p.status}, start ${p.startISO})`);
  }

  const totalTracks = await db.track.count();
  const totalPrograms = await db.program.count();
  console.log(`\nDONE — tracks: ${totalTracks} (created ${created}, skipped ${skipped}) · programs: ${totalPrograms}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
