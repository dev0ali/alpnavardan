/** Shared image URL map — OSS-hosted (z-cdn) URLs from image-search, curated per section. */

const D = (i: number) => DAMAVAND[i];
const C = (i: number) => CLIMBING[i];
const G = (i: number) => GEAR[i];
const V = (i: number) => VALLEY[i];
const M = (i: number) => CAMPING[i];
const P = (i: number) => GROUP[i];

const DAMAVAND = [
  "/uploads/media/migrated/af3ec4d59e4f.jpg",
  "/uploads/media/migrated/146950a3205f.jpg",
  "/uploads/media/migrated/7f12aa9d1bb9.jpg",
  "/uploads/media/migrated/0207f1d37856.jpg",
  "/uploads/media/migrated/b52ad216439e.jpg",
  "/uploads/media/migrated/0eecd2e2ba2c.jpg",
  "/uploads/media/migrated/d48de08a9720.jpg",
  "/uploads/media/migrated/20672e102438.jpg",
  "/uploads/media/migrated/caf1e00853f0.jpg",
  "/uploads/media/migrated/228c000e662e.jpg",
];

const CLIMBING = [
  "/uploads/media/migrated/32cb136c6d3f.jpg",
  "/uploads/media/migrated/0455acb9443d.jpg",
  "/uploads/media/migrated/04c775d403e4.jpg",
  "/uploads/media/migrated/793e3f45b4bd.jpg",
  "/uploads/media/migrated/3e495a178fa7.jpg",
  "/uploads/media/migrated/90147649af0a.jpg",
  "/uploads/media/migrated/56d6be5726cf.jpg",
  "/uploads/media/migrated/27921bf00e81.jpg",
  "/uploads/media/migrated/a5d14ba4eb67.jpg",
  "/uploads/media/migrated/d80f22e58cc8.jpg",
];

const GEAR = [
  "/uploads/media/migrated/4eb8f6f99a1b.jpg",
  "/uploads/media/migrated/67a3ec582f1c.jpg",
  "/uploads/media/migrated/d8b919ee7ecd.jpg",
  "/uploads/media/migrated/f7c97f141dc9.jpg",
  "/uploads/media/migrated/64cccde94cb7.jpg",
  "/uploads/media/migrated/90075c12aff3.jpg",
  "/uploads/media/migrated/8158d04d237e.jpg",
];

const VALLEY = [
  "/uploads/media/migrated/91fe28a2b724.jpg",
  "/uploads/media/migrated/8365771344ac.jpg",
  "/uploads/media/migrated/dab94a916670.jpeg",
  "/uploads/media/migrated/26914ef64727.jpg",
  "/uploads/media/migrated/91efd0859baa.jpg",
  "/uploads/media/migrated/e25821d2dfd4.jpg",
  "/uploads/media/migrated/411411508a13.jpeg",
  "/uploads/media/migrated/0e7ed3660f94.jpg",
  "/uploads/media/migrated/c7db550ac135.jpg",
  "/uploads/media/migrated/a88165f022b9.jpeg",
];

const CAMPING = [
  "/uploads/media/migrated/5896e7cda44b.jpg",
  "/uploads/media/migrated/802f5a075370.jpg",
  "/uploads/media/migrated/3dc613a42fe1.jpg",
  "/uploads/media/migrated/ee6911483812.jpg",
  "/uploads/media/migrated/ee8ffa893a99.jpeg",
  "/uploads/media/migrated/33414f0a7f97.jpg",
  "/uploads/media/migrated/db7a8547d34d.jpg",
];

const GROUP = [
  "/uploads/media/migrated/49482d97954f.jpg",
  "/uploads/media/migrated/79ec87a1289c.jpg",
  "/uploads/media/migrated/8026d7689bc8.jpg",
  "/uploads/media/migrated/46e49ee2c64e.jpg",
  "/uploads/media/migrated/b144bbaaa516.jpg",
  "/uploads/media/migrated/ffe9ca679d3b.jpg",
  "/uploads/media/migrated/54eb0783a26f.jpeg",
  "/uploads/media/migrated/0992e5f83a81.jpg",
  "/uploads/media/migrated/7e153df92147.jpg",
  "/uploads/media/migrated/72ef806de940.jpeg",
];

export const IMAGES = {
  hero: "/images/hero-sunrise.jpg",
  aboutHero: P(3),
  galleryHero: V(2),
  calendarHero: "/images/calendar-cover.jpg",

  programs: {
    damavandSouth: C(0),
    alamkuhHakal: C(4),
    trainingCamp: P(6),
    sabalan: D(4),
    tochal: P(8),
    zagrosSpring: V(3),
  },

  peaks: {
    damavand: D(2),
    alamkuh: C(2),
    sabalan: V(0),
    alvand: V(5),
    tochal: P(4),
    zardkuh: V(7),
  },

  articles: {
    shoes: G(0),
    altitude: C(8),
    nutrition: M(4),
    layers: G(2),
    weather: D(6),
    rope: C(6),
  },

  reports: {
    alamkuhWinter: C(1),
    damavandGroup: P(0),
    tochalNight: D(8),
    varzin: M(5),
  },

  gallery: [
    { url: D(0), tall: true },
    { url: C(3), tall: false },
    { url: V(1), tall: false },
    { url: M(0), tall: false },
    { url: P(2), tall: false },
    { url: G(1), tall: false },
    { url: D(5), tall: true },
    { url: C(7), tall: false },
    { url: V(4), tall: false },
    { url: M(2), tall: false },
    { url: P(7), tall: false },
    { url: D(9), tall: false },
  ],
};

export const HERO_IMG = IMAGES.hero;
/** پیش‌فرض کارت قله‌های بدون تصویر — رشتهٔ خالی به src نرود (console error). */
export const PEAK_FALLBACK_IMAGE = C(2);
/** پیش‌فرض برنامه‌های بدون تصویر — همان قاعده: رشتهٔ خالی به src نرود (console error). */
export const PROGRAM_FALLBACK_IMAGE = IMAGES.programs.damavandSouth;
/** بافت پس‌زمینهٔ جعبهٔ دعوت به عضویت صفحهٔ اصلی (کم‌رنگ با opacity نمایش داده می‌شود) — عکس کوهستان دماوند */
export const CTA_BOX_IMG = D(2);
