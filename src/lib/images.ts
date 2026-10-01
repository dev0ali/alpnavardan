/** Shared image URL map — OSS-hosted (z-cdn) URLs from image-search, curated per section. */

const D = (i: number) => DAMAVAND[i];
const C = (i: number) => CLIMBING[i];
const G = (i: number) => GEAR[i];
const V = (i: number) => VALLEY[i];
const M = (i: number) => CAMPING[i];
const P = (i: number) => GROUP[i];

const DAMAVAND = [
  "/cdn/image-search-mcp/images-ppt/af3ec4d59e4f.jpg",
  "/cdn/image-search-mcp/images-ppt/146950a3205f.jpg",
  "/cdn/image-search-mcp/images-ppt/7f12aa9d1bb9.jpg",
  "/cdn/image-search-mcp/images-ppt/0207f1d37856.jpg",
  "/cdn/image-search-mcp/images-ppt/b52ad216439e.jpg",
  "/cdn/image-search-mcp/images-ppt/0eecd2e2ba2c.jpg",
  "/cdn/image-search-mcp/images-ppt/d48de08a9720.jpg",
  "/cdn/image-search-mcp/images-ppt/20672e102438.jpg",
  "/cdn/image-search-mcp/images-ppt/caf1e00853f0.jpg",
  "/cdn/image-search-mcp/images-ppt/228c000e662e.jpg",
];

const CLIMBING = [
  "/cdn/image-search-mcp/images-ppt/32cb136c6d3f.jpg",
  "/cdn/image-search-mcp/images-ppt/0455acb9443d.jpg",
  "/cdn/image-search-mcp/images-ppt/04c775d403e4.jpg",
  "/cdn/image-search-mcp/images-ppt/793e3f45b4bd.jpg",
  "/cdn/image-search-mcp/images-ppt/3e495a178fa7.jpg",
  "/cdn/image-search-mcp/images-ppt/90147649af0a.jpg",
  "/cdn/image-search-mcp/images-ppt/56d6be5726cf.jpg",
  "/cdn/image-search-mcp/images-ppt/27921bf00e81.jpg",
  "/cdn/image-search-mcp/images-ppt/a5d14ba4eb67.jpg",
  "/cdn/image-search-mcp/images-ppt/d80f22e58cc8.jpg",
];

const GEAR = [
  "/cdn/image-search-mcp/images-ppt/4eb8f6f99a1b.jpg",
  "/cdn/image-search-mcp/images-ppt/67a3ec582f1c.jpg",
  "/cdn/image-search-mcp/images-ppt/d8b919ee7ecd.jpg",
  "/cdn/image-search-mcp/images-ppt/f7c97f141dc9.jpg",
  "/cdn/image-search-mcp/images-ppt/64cccde94cb7.jpg",
  "/cdn/image-search-mcp/images-ppt/90075c12aff3.jpg",
  "/cdn/image-search-mcp/images-ppt/8158d04d237e.jpg",
];

const VALLEY = [
  "/cdn/image-search-mcp/images-ppt/91fe28a2b724.jpg",
  "/cdn/image-search-mcp/images-ppt/8365771344ac.jpg",
  "/cdn/image-search-mcp/images-ppt/dab94a916670.jpeg",
  "/cdn/image-search-mcp/images-ppt/26914ef64727.jpg",
  "/cdn/image-search-mcp/images-ppt/91efd0859baa.jpg",
  "/cdn/image-search-mcp/images-ppt/e25821d2dfd4.jpg",
  "/cdn/image-search-mcp/images-ppt/411411508a13.jpeg",
  "/cdn/image-search-mcp/images-ppt/0e7ed3660f94.jpg",
  "/cdn/image-search-mcp/images-ppt/c7db550ac135.jpg",
  "/cdn/image-search-mcp/images-ppt/a88165f022b9.jpeg",
];

const CAMPING = [
  "/cdn/image-search-mcp/images-ppt/5896e7cda44b.jpg",
  "/cdn/image-search-mcp/images-ppt/802f5a075370.jpg",
  "/cdn/image-search-mcp/images-ppt/3dc613a42fe1.jpg",
  "/cdn/image-search-mcp/images-ppt/ee6911483812.jpg",
  "/cdn/image-search-mcp/images-ppt/ee8ffa893a99.jpeg",
  "/cdn/image-search-mcp/images-ppt/33414f0a7f97.jpg",
  "/cdn/image-search-mcp/images-ppt/db7a8547d34d.jpg",
];

const GROUP = [
  "/cdn/image-search-mcp/images-ppt/49482d97954f.jpg",
  "/cdn/image-search-mcp/images-ppt/79ec87a1289c.jpg",
  "/cdn/image-search-mcp/images-ppt/8026d7689bc8.jpg",
  "/cdn/image-search-mcp/images-ppt/46e49ee2c64e.jpg",
  "/cdn/image-search-mcp/images-ppt/b144bbaaa516.jpg",
  "/cdn/image-search-mcp/images-ppt/ffe9ca679d3b.jpg",
  "/cdn/image-search-mcp/images-ppt/54eb0783a26f.jpeg",
  "/cdn/image-search-mcp/images-ppt/0992e5f83a81.jpg",
  "/cdn/image-search-mcp/images-ppt/7e153df92147.jpg",
  "/cdn/image-search-mcp/images-ppt/72ef806de940.jpeg",
];

export const IMAGES = {
  hero: D(0),
  aboutHero: P(3),
  membershipHero: M(0),
  galleryHero: V(2),
  calendarHero: D(3),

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
export { IMAGES };
