/** Shared image URL map — verified high-resolution mountain & trekking assets. */

const D = (i: number) => DAMAVAND[i % DAMAVAND.length];
const C = (i: number) => CLIMBING[i % CLIMBING.length];
const G = (i: number) => GEAR[i % GEAR.length];
const V = (i: number) => VALLEY[i % VALLEY.length];
const M = (i: number) => CAMPING[i % CAMPING.length];
const P = (i: number) => GROUP[i % GROUP.length];

const DAMAVAND = [
  "/uploads/media/2026-11/damavand-sunrise.jpg",
  "/uploads/media/2026-11/sabalan-crater.jpg",
  "/uploads/media/2026-11/damavand-sunrise.jpg",
  "/uploads/media/2026-11/tochal-ridge.jpg",
  "/uploads/media/2026-11/sabalan-crater.jpg",
  "/uploads/media/2026-11/azadkuh-pyramid.jpg",
  "/uploads/media/2026-11/shirkuh-massif.jpg",
  "/uploads/media/2026-11/alvand-binaloud.jpg",
  "/uploads/media/migrated/d48de08a9720.jpg",
  "/uploads/media/migrated/228c000e662e.jpg",
];

const CLIMBING = [
  "/uploads/media/2026-11/alamkuh-wall.jpg",
  "/uploads/media/2026-11/winter-ascent-team.jpg",
  "/uploads/media/2026-11/alamkuh-wall.jpg",
  "/uploads/media/migrated/793e3f45b4bd.jpg",
  "/uploads/media/2026-11/azadkuh-pyramid.jpg",
  "/uploads/media/migrated/27921bf00e81.jpg",
  "/uploads/media/2026-11/climbing-rope-gear.jpg",
  "/uploads/media/migrated/a5d14ba4eb67.jpg",
  "/uploads/media/2026-11/winter-ascent-team.jpg",
  "/uploads/media/2026-11/mountain-training-team.jpg",
];

const GEAR = [
  "/uploads/media/2026-11/hiking-boots-trail.jpg",
  "/uploads/media/migrated/67a3ec582f1c.jpg",
  "/uploads/media/2026-11/climbing-rope-gear.jpg",
  "/uploads/media/migrated/d8b919ee7ecd.jpg",
  "/uploads/media/2026-11/gps-trail-map.jpg",
  "/uploads/media/2026-11/alpine-camp-tents.jpg",
  "/uploads/media/2026-11/hiking-boots-trail.jpg",
];

const VALLEY = [
  "/uploads/media/2026-11/zagros-dena.jpg",
  "/uploads/media/migrated/8365771344ac.jpg",
  "/uploads/media/2026-11/alvand-binaloud.jpg",
  "/uploads/media/2026-11/zagros-dena.jpg",
  "/uploads/media/migrated/91efd0859baa.jpg",
  "/uploads/media/2026-11/shirkuh-massif.jpg",
  "/uploads/media/2026-11/tochal-ridge.jpg",
  "/uploads/media/2026-11/zagros-dena.jpg",
  "/uploads/media/2026-11/azadkuh-pyramid.jpg",
  "/uploads/media/2026-11/alvand-binaloud.jpg",
];

const CAMPING = [
  "/uploads/media/2026-11/alpine-camp-tents.jpg",
  "/uploads/media/migrated/5896e7cda44b.jpg",
  "/uploads/media/migrated/3dc613a42fe1.jpg",
  "/uploads/media/2026-11/alpine-camp-tents.jpg",
  "/uploads/media/migrated/ee8ffa893a99.jpeg",
  "/uploads/media/migrated/33414f0a7f97.jpg",
  "/uploads/media/2026-11/shirkuh-massif.jpg",
];

const GROUP = [
  "/uploads/media/2026-11/mountain-training-team.jpg",
  "/uploads/media/2026-11/winter-ascent-team.jpg",
  "/uploads/media/migrated/8026d7689bc8.jpg",
  "/uploads/media/2026-11/mountain-training-team.jpg",
  "/uploads/media/2026-11/tochal-ridge.jpg",
  "/uploads/media/2026-11/winter-ascent-team.jpg",
  "/uploads/media/2026-11/mountain-training-team.jpg",
  "/uploads/media/migrated/0992e5f83a81.jpg",
  "/uploads/media/2026-11/tochal-ridge.jpg",
  "/uploads/media/2026-11/alpine-camp-tents.jpg",
];

export const IMAGES = {
  hero: "/images/hero-sunrise.webp",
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
