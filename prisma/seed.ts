/**
 * Seed — همراه کوه
 * All Persian copy per hamrah-kooh-figma-spec.md (STEP 2 + audit addendum).
 * Run: bun prisma/seed.ts
 */
import { PrismaClient } from "@prisma/client";
import { randomBytes, scryptSync } from "crypto";

const db = new PrismaClient();

const IMG = {
  hero: "/cdn/image-search-mcp/images-ppt/af3ec4d59e4f.jpg",
  programs: {
    damavandSouth: "/cdn/image-search-mcp/images-ppt/32cb136c6d3f.jpg",
    alamkuhHakal: "/cdn/image-search-mcp/images-ppt/3e495a178fa7.jpg",
    trainingCamp: "/cdn/image-search-mcp/images-ppt/54eb0783a26f.jpeg",
    sabalan: "/cdn/image-search-mcp/images-ppt/b52ad216439e.jpg",
    tochal: "/cdn/image-search-mcp/images-ppt/7e153df92147.jpg",
    zagrosSpring: "/cdn/image-search-mcp/images-ppt/26914ef64727.jpg",
  },
  peaks: {
    damavand: "/cdn/image-search-mcp/images-ppt/7f12aa9d1bb9.jpg",
    alamkuh: "/cdn/image-search-mcp/images-ppt/04c775d403e4.jpg",
    sabalan: "/cdn/image-search-mcp/images-ppt/91fe28a2b724.jpg",
    alvand: "/cdn/image-search-mcp/images-ppt/e25821d2dfd4.jpg",
    tochal: "/cdn/image-search-mcp/images-ppt/b144bbaaa516.jpg",
    zardkuh: "/cdn/image-search-mcp/images-ppt/0e7ed3660f94.jpg",
  },
  articles: {
    shoes: "/cdn/image-search-mcp/images-ppt/4eb8f6f99a1b.jpg",
    altitude: "/cdn/image-search-mcp/images-ppt/a5d14ba4eb67.jpg",
    nutrition: "/cdn/image-search-mcp/images-ppt/ee8ffa893a99.jpeg",
    layers: "/cdn/image-search-mcp/images-ppt/d8b919ee7ecd.jpg",
    weather: "/cdn/image-search-mcp/images-ppt/d48de08a9720.jpg",
    rope: "/cdn/image-search-mcp/images-ppt/56d6be5726cf.jpg",
  },
  reports: {
    alamkuhWinter: "/cdn/image-search-mcp/images-ppt/0455acb9443d.jpg",
    damavandGroup: "/cdn/image-search-mcp/images-ppt/49482d97954f.jpg",
    tochalNight: "/cdn/image-search-mcp/images-ppt/caf1e00853f0.jpg",
    varzin: "/cdn/image-search-mcp/images-ppt/33414f0a7f97.jpg",
  },
  gallery: [
    "/cdn/image-search-mcp/images-ppt/af3ec4d59e4f.jpg",
    "/cdn/image-search-mcp/images-ppt/793e3f45b4bd.jpg",
    "/cdn/image-search-mcp/images-ppt/8365771344ac.jpg",
    "/cdn/image-search-mcp/images-ppt/5896e7cda44b.jpg",
    "/cdn/image-search-mcp/images-ppt/8026d7689bc8.jpg",
    "/cdn/image-search-mcp/images-ppt/67a3ec582f1c.jpg",
    "/cdn/image-search-mcp/images-ppt/0eecd2e2ba2c.jpg",
    "/cdn/image-search-mcp/images-ppt/27921bf00e81.jpg",
    "/cdn/image-search-mcp/images-ppt/91efd0859baa.jpg",
    "/cdn/image-search-mcp/images-ppt/3dc613a42fe1.jpg",
    "/cdn/image-search-mcp/images-ppt/0992e5f83a81.jpg",
    "/cdn/image-search-mcp/images-ppt/228c000e662e.jpg",
  ],
};

/**
 * ساخت حساب مدیر در نصب‌های تازه — seed فقط محتواست و مدیر نمی‌ساخت؛ با این
 * بلوک، روی دیتابیس خالیِ دیپلوی هم حساب مدیر با ADMIN_PASSWORD از env ساخته
 * می‌شود (اگر env خالی باشد، سرور هنگام اولین تلاش ورود خودش رمز اولیه می‌سازد).
 * هش دقیقاً همان قالب auth.ts است (s1$salt$hash با scrypt/۶۴ بایت).
 */
const ADMIN_SEED_EMAIL = (process.env.ADMIN_EMAIL ?? "").trim() || "arminkooh@alpnavardan.ir";

function seedHashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `s1$${salt}$${hash}`;
}

async function ensureSeedAdmin(): Promise<void> {
  const existing = await db.member.findFirst({ where: { email: ADMIN_SEED_EMAIL } });
  if (existing) return;
  const password = (process.env.ADMIN_PASSWORD ?? "").trim();
  if (!password) {
    console.log("Seed: ADMIN_PASSWORD در env نیست — حساب مدیر هنگام اولین تلاش ورود توسط سرور ساخته می‌شود.");
    return;
  }
  await db.member.create({
    data: {
      fullName: "سید آرمین دریاباری",
      firstName: "سید آرمین",
      lastName: "دریاباری",
      bio: "",
      isActive: true,
      email: ADMIN_SEED_EMAIL,
      nationalId: "",
      birthLabel: "",
      phone: "",
      plan: "",
      city: "",
      experience: "",
      trackingCode: "",
      role: "admin",
      passwordHash: seedHashPassword(password),
      docsJson: "[]",
    },
  });
  console.log("Seed: حساب مدیر ساخته شد:", ADMIN_SEED_EMAIL);
}

async function main() {
  // wipe
  await db.comment.deleteMany();
  await db.booking.deleteMany();
  await db.member.deleteMany();
  await db.contactMessage.deleteMany();
  await db.newsletterSubscriber.deleteMany();
  await db.testimonial.deleteMany();
  await db.galleryImage.deleteMany();
  await db.report.deleteMany();
  await db.article.deleteMany();
  await db.peak.deleteMany();
  await db.program.deleteMany();

  /* ── Programs ── */
  await db.program.createMany({
    data: [
      {
        slug: "damavand-south",
        title: "صعود به قله دماوند از مسیر جنوبی",
        peakName: "دماوند",
        category: "صعود قله",
        province: "مازندران",
        difficulty: "فنی",
        status: "در حال ثبت‌نام",
        durationDays: 5,
        nights: 4,
        maxAlt: 5610,
        priceMember: 8500000,
        priceGuest: 9500000,
        startDateLabel: "۲۵ مهر",
        endDateLabel: "۲۹ مهر ۱۴۰۴",
        startISO: "2025-10-17",
        regDeadlineLabel: "۳۰ شهریور ۱۴۰۴",
        capacity: 15,
        booked: 12,
        rating: 4.9,
        reviewsCount: 64,
        image: IMG.programs.damavandSouth,
        summary:
          "صعود بلندترین قله ایران و خاورمیانه از مسیر کلاسیک جنوبی؛ با دو شب سازگاری با ارتفاع در بارگاه سوم و بلوار، همراه با سرپرست فنی و تیم حمایتی کامل.",
        description:
          "دماوند، بام ایران، با ۵٬۶۱۰ متر ارتفاع مقصدی است که هر کوهنوردی یک بار در زندگی باید فتح کند. مسیر جنوبی، کلاسیک‌ترین و امن‌ترین راه صعود است؛ با پناهگاه‌های مجهز و چشمه‌های آب گرم رینه که سازگاری با ارتفاع را آسان می‌کند.\n\nاین برنامه با دو شب اقامت تدریجی در بارگاه سوم و بلوار طراحی شده تا شانس موفقیت و سلامت اعضا به حداکثر برسد. نسبت سرپرست به نفرات ۱ به ۶ است و تمام اعضا تحت پایش علائم ارتفاع‌زدگی قرار دارند.",
        itinerary: JSON.stringify([
          { day: 1, title: "انتقال از تهران به رینه و استقرار در بارگاه سوم (۳٬۳۰۰ متر)", desc: "حرکت صبح زود از تهران با اتوبوس تا رینه؛ حمل کوله با قاطرها و اقامت در بارگاه سوم. جلسه توجیهی فنی عصر.", alt: 3300 },
          { day: 2, title: "سازگاری با ارتفاع؛ گشت تمرینی تا تخت فروس", desc: "گشت اکتسابی سبک تا ارتفاع ۴٬۲۰۰ متر و بازگشت به بارگاه؛ آموزش تکنیک راه‌رفتن با کرامپون.", alt: 4200 },
          { day: 3, title: "انتقال به بلوار (۴٬۷۰۰ متر)", desc: "جابه‌جایی کوله‌ها به بلوار، استراحت زودهنگام و آماده‌سازی برای حمله نهایی. کنترل علائم حیاتی توسط سرپرست.", alt: 4700 },
          { day: 4, title: "حمله به قله (۵٬۶۱۰ متر) و بازگشت به بارگاه", desc: "حرکت ساعت ۴ بامداد؛ رسیدن به قله پیش از ظهر، ثبت رکورد و بازگشت به بلوار یا بارگاه سوم.", alt: 5610 },
          { day: 5, title: "بازگشت به تهران", desc: "فرود به رینه، استراحت و آب‌درمانی آب گرم لاریجان و حرکت به تهران؛ پایان برنامه ساعت ۲۰.", alt: 2200 },
        ]),
        meals: JSON.stringify([
          { day: 1, stay: "بارگاه سوم", breakfast: false, lunch: true, dinner: true },
          { day: 2, stay: "بارگاه سوم", breakfast: true, lunch: true, dinner: true },
          { day: 3, stay: "بلوار", breakfast: true, lunch: true, dinner: true },
          { day: 4, stay: "بلوار", breakfast: true, lunch: true, dinner: true },
          { day: 5, stay: "—", breakfast: true, lunch: true, dinner: false },
        ]),
        gear: JSON.stringify([
          { group: "پوشاک", items: ["کلاه گرم", "دستکش", "جوراب آسفالت", "لایه‌بندی سه‌لایه"] },
          { group: "تجهیزات فنی", items: ["کرامپون", "کلنگ", "هارنس", "طناب", "کلاه‌ایمنی"] },
          { group: "دارو", items: ["داروهای شخصی", "قرص استولامید", "پماد عضلانی"] },
          { group: "تنقلات", items: ["آجیل", "خرما", "شکلات", "آب‌میوه"] },
        ]),
        faq: JSON.stringify([
          { q: "آیا بیمه ورزشی الزامی است؟", a: "بله، داشتن بیمه ورزشی معتبر برای همه شرکت‌کنندگان الزامی است؛ کارشناسان ما فرایند صدور را انجام می‌دهند." },
          { q: "شرایط فیزیکی لازم چیست؟", a: "توانایی ۵ ساعت پیاده‌روی مداوم با کوله ۸ کیلوگرمی و گذراندن دوره کارآموزی کوهپیمایی یا سابقه یک صعود بالای ۴٬۰۰۰ متر." },
          { q: "در صورت نامساعد بودن هوا چه می‌شود؟", a: "در صورت هشدار جوی، حمله به قله یک روز جابه‌جا می‌شود؛ اگر امکان‌پذیر نباشد، برنامه با بازگشت کامل وجه کنسل می‌شود." },
          { q: "چه مدارکی باید ارائه کنم؟", a: "تصویر کارت ملی، گواهی سلامت از پزشک و کارنامه دوره کارآموزی یا سابقه صعود؛ فهرست کامل در بخش چک‌لیست مدارک آمده است." },
        ]),
        includes: JSON.stringify(["حمل‌ونقل تهران–رینه رفت‌وبرگشت", "اقامت در بارگاه‌ها", "وعده‌های غذایی طبق جدول", "سرپرست فنی فدراسیون", "بیمه ورزشی", "تجهیزات جمعی (طناب، دولاک)"]),
        excludes: JSON.stringify(["تجهیزات شخصی", "ناهار روز آخر", "هزینه‌های شخصی و انعام قاطرها"]),
        guide: JSON.stringify({ name: "مهرداد کاظمی", role: "سرپرست فنی — ۱۸ سال سابقه", initials: "م‌ک" }),
      },
      {
        slug: "alamkuh-hakal",
        title: "صعود به قله علم‌کوه از مسیر هاکل",
        peakName: "علم‌کوه",
        category: "صعود قله",
        province: "مازندران",
        difficulty: "دشوار",
        status: "در حال ثبت‌نام",
        durationDays: 3,
        nights: 2,
        maxAlt: 4850,
        priceMember: 6200000,
        priceGuest: 7000000,
        startDateLabel: "۸ آبان",
        endDateLabel: "۱۰ آبان ۱۴۰۴",
        startISO: "2025-10-30",
        regDeadlineLabel: "۱۰ مهر ۱۴۰۴",
        capacity: 12,
        booked: 8,
        rating: 4.8,
        reviewsCount: 41,
        image: IMG.programs.alamkuhHakal,
        summary:
          "علم‌کوه، آلپ‌های ایران، از مسیر یخچالی هاکل؛ برنامه‌ای فشرده برای کوهنوردان با تجربه صعودهای بالای ۴٬۰۰۰ متر.",
        description:
          "دیواره ۸۰۰ متری علم‌کوه چهره آشنا آلپ‌های اروپا در ایران است. مسیر هاکل از شمالشرقی، ترکیبی از یخچال و ستیغ‌های بادی است و تجربه‌ای نزدیک به صعودهای آلپی می‌دهد.\n\nاقامت در پناهگاه شر ziel سرچال و شب صعود از تیغه فرود، برنامه را به تجربه‌ای فراموش‌نشدنی تبدیل می‌کند.",
        itinerary: JSON.stringify([
          { day: 1, title: "رودبارک تا سرچال (۳٬۷۰۰ متر)", desc: "حرکت از رودبارک پس از توقف در جاده‌های جنگلی؛ استقرار در پناهگاه سرچال و بازدید تمرینی از یخچال.", alt: 3700 },
          { day: 2, title: "حمله به قله از تیغه فرود (۴٬۸۵۰ متر)", desc: "حرکت نیمه‌شب از سرچال؛ عبور از یخچال هاکل با کرامپون و رسیدن به قله پیش از طلوع کامل.", alt: 4850 },
          { day: 3, title: "بازگشت به رودبارک و تهران", desc: "فرود از مسیر تنگ گلو و بازگشت به تهران؛ پایان برنامه ساعت ۱۹.", alt: 1800 },
        ]),
        meals: JSON.stringify([
          { day: 1, stay: "پناهگاه سرچال", breakfast: false, lunch: true, dinner: true },
          { day: 2, stay: "پناهگاه سرچال", breakfast: true, lunch: true, dinner: true },
          { day: 3, stay: "—", breakfast: true, lunch: true, dinner: false },
        ]),
        gear: JSON.stringify([
          { group: "پوشاک", items: ["کلاه گرم", "دستکش آلپاین", "جوراب ضخیم", "بادگیر"] },
          { group: "تجهیزات فنی", items: ["کرامپون", "کلنگ", "هارنس", "کلاه‌ایمنی", "طناب جمعی"] },
          { group: "دارو", items: ["داروهای شخصی", "قرص استولامید"] },
          { group: "تنقلات", items: ["آجیل", "شکلات تلخ", "ژل انرژی"] },
        ]),
        faq: JSON.stringify([
          { q: "آیا بیمه ورزشی الزامی است؟", a: "بله، بیمه ورزشی معتبر برای همه شرکت‌کنندگان الزامی است." },
          { q: "شرایط فیزیکی لازم چیست؟", a: "سابقه حداقل یک صعود ۴٬۰۰۰ متری و توانایی پیاده‌روی ۷ ساعته در شیب تند." },
          { q: "در صورت نامساعد بودن هوا چه می‌شود؟", a: "مسیر به شرط ایمن‌بودن یخچال تغییر می‌کند؛ در شرایط بحرانی برنامه کنسل و وجه بازگردانده می‌شود." },
          { q: "چه مدارکی باید ارائه کنم؟", a: "تصویر کارت ملی، گواهی سلامت و رزومه صعود (فهرست قلل بالای ۴٬۰۰۰ متر)." },
        ]),
        includes: JSON.stringify(["حمل‌ونقل تهران–رودبارک", "اقامت پناهگاه", "وعده‌ها طبق جدول", "سرپرست یخچالی", "بیمه ورزشی"]),
        excludes: JSON.stringify(["تجهیزات شخصی", "هزینه‌های شخصی"]),
        guide: JSON.stringify({ name: "مهدی رضایی", role: "سرپرست یخچال و برف — مدرس فدراسیون", initials: "م‌ر" }),
      },
      {
        slug: "training-camp-tehran",
        title: "اردوی آموزشی کوهپیمایی — شمال تهران",
        peakName: "رشته‌کوه توچال",
        category: "اردوی آموزشی",
        province: "تهران",
        difficulty: "آسان",
        status: "در حال ثبت‌نام",
        durationDays: 2,
        nights: 1,
        maxAlt: 2900,
        priceMember: 1800000,
        priceGuest: 2200000,
        startDateLabel: "۱۵ آبان",
        endDateLabel: "۱۶ آبان ۱۴۰۴",
        startISO: "2025-11-06",
        regDeadlineLabel: "۱ آبان ۱۴۰۴",
        capacity: 20,
        booked: 9,
        rating: 4.7,
        reviewsCount: 88,
        image: IMG.programs.trainingCamp,
        summary:
          "اردوی دوشبانه آموزش مبانی کوهپیمایی، نقشه‌خوانی و لایه‌بندی؛ مناسب ورود به دنیای کوهستان برای بزرگسالان و نوجوانان بالای ۱۴ سال.",
        description:
          "نخستین گام در کوهستان باید درست برداشته شود. این اردو در دامنه‌های شمال تهران برگزار می‌شود و تمام مفاهیم پایه — از بستن کوله تا نقشه‌خوانی با قطب‌نما — به‌صورت عملی تمرین می‌شود.\n\nشب، کنار آتش و زیر چادر، جلسه پرسش‌وپاسخ با مربیان و مرور آموخته‌ها برگزار می‌شود.",
        itinerary: JSON.stringify([
          { day: 1, title: "حرکت از میدان تجریش و آموزش در مسیر تا دره دربند", desc: "آموزش گام‌برداری، تنفس و تنظیم کوله در مسیر؛ اقامت در کمپ پایه و تمرین برپایی چادر.", alt: 2100 },
          { day: 2, title: "صعود تمرینی به قله پلنگ‌چال (۲٬۹۰۰ متر) و بازگشت", desc: "صعود تدریجی با توقف‌های آموزشی؛ تمرین نقشه‌خوانی و بازگشت به تهران تا ساعت ۱۸.", alt: 2900 },
        ]),
        meals: JSON.stringify([
          { day: 1, stay: "کمپ پایه دربند", breakfast: false, lunch: true, dinner: true },
          { day: 2, stay: "—", breakfast: true, lunch: true, dinner: false },
        ]),
        gear: JSON.stringify([
          { group: "پوشاک", items: ["کفش کوهستان", "کلاه آفتاب", "لایه‌بندی دو‌لایه"] },
          { group: "تجهیزات", items: ["کوله ۳۰ لیتری", "چادر دو‌نفره (مشترک)", "سویس و فلاسک"] },
          { group: "دارو", items: ["داروهای شخصی", "کرم ضدآفتاب"] },
          { group: "تنقلات", items: ["خرما", "مغزها", "میوه خشک"] },
        ]),
        faq: JSON.stringify([
          { q: "آیا بیمه ورزشی الزامی است؟", a: "بله، بیمه ورزشی یک‌روزه در هزینه برنامه لحاظ شده است." },
          { q: "شرایط فیزیکی لازم چیست؟", a: "سلامت عمومی و توانایی ۳ ساعت پیاده‌روی سبک؛ هیچ سابقه کوهنوردی لازم نیست." },
          { q: "در صورت نامساعد بودن هوا چه می‌شود؟", a: "اردو به آخر هفته بعد منتقل می‌شود یا وجه به‌طور کامل بازگردانده می‌شود." },
          { q: "چه مدارکی باید ارائه کنم؟", a: "تنها تصویر کارت ملی یا شناسنامه و فرم رضایت‌نامه (برای نوجوانان، امضای والدین)." },
        ]),
        includes: JSON.stringify(["حمل‌ونقل درون‌شهری", "چادر و تجهیزات کمپ", "وعده‌ها طبق جدول", "مربی کوهنوردی", "بیمه ورزشی", "جزوه آموزشی"]),
        excludes: JSON.stringify(["کفش و کوله شخصی", "هزینه‌های شخصی"]),
        guide: JSON.stringify({ name: "سارا محمدی", role: "مسئول آموزش — مدرس درجه ۲ فدراسیون", initials: "س‌م" }),
      },
      {
        slug: "sabalan-northeast",
        title: "صعود به قله سبلان از جبهه شمالشرقی",
        peakName: "سبلان",
        category: "صعود قله",
        province: "اردبیل",
        difficulty: "متوسط",
        status: "در حال ثبت‌نام",
        durationDays: 3,
        nights: 2,
        maxAlt: 4811,
        priceMember: 5400000,
        priceGuest: 6200000,
        startDateLabel: "۲۲ آبان",
        endDateLabel: "۲۴ آبان ۱۴۰۴",
        startISO: "2025-11-13",
        regDeadlineLabel: "۵ آبان ۱۴۰۴",
        capacity: 14,
        booked: 5,
        rating: 4.8,
        reviewsCount: 37,
        image: IMG.programs.sabalan,
        summary:
          "قله افسانه‌ای آتشفشانی سبلان با دریاچه قله‌ای‌اش؛ از مسیر شمالشرقی با اقامت در چشمه‌های آب گرم سرعین.",
        description:
          "سبلان، سومین قله بلند ایران، با دهانه آتشفشانی و دریاچه یخی قله، تجربه‌ای متفاوت از صعودهای البرز است. مسیر شمالشرقی از قطره‌سنگ، کلاسیک‌ترین و امن‌ترین خط صعود است.\n\nاقامت اول در چشمه‌های آب گرم سرعین، ریکاوری عضلات پیش از صعود را تضمین می‌کند.",
        itinerary: JSON.stringify([
          { day: 1, title: "حرکت از اردبیل به سرعین و استقرار در اقامتگاه", desc: "استقبال در اردبیل، اقامت در سرعین و استفاده از آب‌های گرم؛ جلسه توجیهی عصر.", alt: 1600 },
          { day: 2, title: "صعود از قطره‌سنگ به قله (۴٬۸۱۱ متر) و بازگشت به سرعین", desc: "حرکت با خودرو تا قطره‌سنگ؛ صعود تدریجی تا دهانه قله و بازگشت به سرعین.", alt: 4811 },
          { day: 3, title: "گشت بازارچه سرعین و بازگشت", desc: "گشت آزاد در سرعین و حرکت به اردبیل؛ پایان برنامه ساعت ۱۴.", alt: 1600 },
        ]),
        meals: JSON.stringify([
          { day: 1, stay: "اقامتگاه سرعین", breakfast: false, lunch: true, dinner: true },
          { day: 2, stay: "اقامتگاه سرعین", breakfast: true, lunch: true, dinner: true },
          { day: 3, stay: "—", breakfast: true, lunch: false, dinner: false },
        ]),
        gear: JSON.stringify([
          { group: "پوشاک", items: ["کلاه باد", "دستکش", "شلوار سافت‌شل", "پرتک"] },
          { group: "تجهیزات", items: ["کوله ۴۰ لیتری", "سویس", "عصا"] },
          { group: "دارو", items: ["داروهای شخصی", "مسکن عضلانی"] },
          { group: "تنقلات", items: ["آجیل", "خرما", "شکلات"] },
        ]),
        faq: JSON.stringify([
          { q: "آیا بیمه ورزشی الزامی است؟", a: "بله، بیمه ورزشی برای همه شرکت‌کنندگان الزامی و در هزینه برنامه لحاظ شده است." },
          { q: "شرایط فیزیکی لازم چیست؟", a: "توانایی ۶ ساعت پیاده‌روی با شیب ملایم؛ سابقه صعود قله بالای ۳٬۵۰۰ متر توصیه می‌شود." },
          { q: "در صورت نامساعد بودن هوا چه می‌شود؟", a: "در صورت طوفانی‌بودن قله، صعود به صبح روز بعد منتقل و در نهایت با مسیر جایگزین الوند انجام می‌شود." },
          { q: "چه مدارکی باید ارائه کنم؟", a: "تصویر کارت ملی و گواهی سلامت." },
        ]),
        includes: JSON.stringify(["حمل‌ونقل داخل اردبیل", "اقامتگاه سرعین", "وعده‌ها طبق جدول", "سرپرست", "بیمه ورزشی", "ورودی آب‌درمانی"]),
        excludes: JSON.stringify(["حمل‌ونقل تا اردبیل", "تجهیزات شخصی", "هزینه‌های شخصی"]),
        guide: JSON.stringify({ name: "آرش مرادی", role: "سرپرست طبیعت‌گردی", initials: "آ‌م" }),
      },
      {
        slug: "tochal-night",
        title: "شب‌گردی توچال و قله پلنگ‌چال",
        peakName: "توچال",
        category: "طبیعت‌گردی",
        province: "تهران",
        difficulty: "متوسط",
        status: "در حال اجرا",
        durationDays: 1,
        nights: 0,
        maxAlt: 3964,
        priceMember: 650000,
        priceGuest: 850000,
        startDateLabel: "۱ آبان",
        endDateLabel: "۱ آبان ۱۴۰۴",
        startISO: "2025-10-23",
        regDeadlineLabel: "۲۵ مهر ۱۴۰۴",
        capacity: 25,
        booked: 17,
        rating: 4.6,
        reviewsCount: 129,
        image: IMG.programs.tochal,
        summary:
          "صعود شبانه از درکه به پلنگ‌چال و تماشای طلوع بر روی کلان‌شهر تهران؛ برنامه یک‌روزه پایان هفته با بازگشت ظهر.",
        description:
          "تهران نیمه‌شب زیر پایتان گسترده می‌شود و نخستین پرتوهای خورشید بر خط‌الرأس البرز می‌نشیند. این شب‌گرد کلاسیک، بهترین تمرین صعودهای بلند و فرار هفتگی از آلودگی هواست.\n\nمسیر درکه – پلنگ‌چال با ۷ ایستگاه کنترل سرپرست همراه است.",
        itinerary: JSON.stringify([
          { day: 1, title: "حرکت ساعت ۲ بامداد از درکه و تماشای طلوع از پلنگ‌چال", desc: "استراحت کوتاه در پناهگاه یک و دو؛ رسیدن به قله پیش از طلوع و بازگشت تا ظهر.", alt: 3964 },
        ]),
        meals: JSON.stringify([{ day: 1, stay: "—", breakfast: true, lunch: false, dinner: false }]),
        gear: JSON.stringify([
          { group: "پوشاک", items: ["کلاه گرم", "هده لامپ", "بادگیر"] },
          { group: "تجهیزات", items: ["کوله ۲۵ لیتری", "فلاسک چای"] },
          { group: "دارو", items: ["داروهای شخصی"] },
          { group: "تنقلات", items: ["خرما", "شکلات", "مغزها"] },
        ]),
        faq: JSON.stringify([
          { q: "آیا بیمه ورزشی الزامی است؟", a: "بله، بیمه ورزشی یک‌روزه در هزینه گنجانده شده است." },
          { q: "شرایط فیزیکی لازم چیست؟", a: "آشنایی با پیاده‌روی ۴ ساعته شبانه؛ مناسب عموم با آمادگی متوسط." },
          { q: "در صورت نامساعد بودن هوا چه می‌شود؟", a: "برنامه به پنجشنبه بعد منتقل می‌شود." },
          { q: "چه مدارکی باید ارائه کنم؟", a: "فقط کارت ملی برای ثبت گروهی." },
        ]),
        includes: JSON.stringify(["سرپرست و هماهنگی", "بیمه ورزشی", "صبحانه کوهستانی"]),
        excludes: JSON.stringify(["حمل‌ونقل درون‌شهری", "تجهیزات شخصی"]),
        guide: JSON.stringify({ name: "نگار احمدی", role: "مربی کوهنوردی", initials: "ن‌ا" }),
      },
      {
        slug: "zagros-spring",
        title: "طبیعت‌گردی زاگرس — آبشار شی‌وی و تنگ سولک",
        peakName: "زاگرس جنوبی",
        category: "سفر چندروزه",
        province: "لرستان",
        difficulty: "آسان",
        status: "به‌زودی",
        durationDays: 2,
        nights: 1,
        maxAlt: 1800,
        priceMember: 2100000,
        priceGuest: 2600000,
        startDateLabel: "۱۲ آذر",
        endDateLabel: "۱۳ آذر ۱۴۰۴",
        startISO: "2025-12-03",
        regDeadlineLabel: "۲۵ آبان ۱۴۰۴",
        capacity: 18,
        booked: 6,
        rating: 4.9,
        reviewsCount: 52,
        image: IMG.programs.zagrosSpring,
        summary:
          "دو روز در دل زاگرس؛ تماشای آبشار شی‌وی در خرم‌آباد و قایق‌سواری تنگ سولک با اقامت بوم‌گردی محلی و غذای سنتی.",
        description:
          "زاگرس بهاری‌اش معروف است اما پاییزش رازی دارد؛ بلوط‌های زرشکی، آبشارهای پرآب و مهمان‌نوازی لرها. این سفر بدون هیچ چالش فنی، برای خانواده‌ها و عکاسان طراحی شده است.\n\nاقامت در بوم‌گردی روستای نوژیان با سفره‌ای از غذاهای محلی و شب‌های موسیقی محلی.",
        itinerary: JSON.stringify([
          { day: 1, title: "حرکت از خرم‌آباد به آبشار شی‌وی و بوم‌گردی نوژیان", desc: "گشت آبشار و جنگل بلوط؛ شب مانی محلی با موسیقی.", alt: 1400 },
          { day: 2, title: "قایق‌سواری تنگ سولک و بازگشت", desc: "کروز در تنگه سولک و بازدید از کوه‌های هزار دره؛ بازگشت به خرم‌آباد ساعت ۱۶.", alt: 1800 },
        ]),
        meals: JSON.stringify([
          { day: 1, stay: "بوم‌گردی نوژیان", breakfast: false, lunch: true, dinner: true },
          { day: 2, stay: "—", breakfast: true, lunch: true, dinner: false },
        ]),
        gear: JSON.stringify([
          { group: "پوشاک", items: ["کفش راحتی", "کاپشن گرم", "کلاه"] },
          { group: "تجهیزات", items: ["کوله کوچک روز", "دوربین"] },
          { group: "دارو", items: ["داروهای شخصی"] },
          { group: "تنقلات", items: ["میوه", "تنقلات محلی"] },
        ]),
        faq: JSON.stringify([
          { q: "آیا بیمه ورزشی الزامی است؟", a: "بیمه مسافرتی برای همه مسافران صادر می‌شود." },
          { q: "شرایط فیزیکی لازم چیست؟", a: "مناسب همه گروه‌های سنی؛ پیاده‌روی‌ها حداکثر ۲ ساعت است." },
          { q: "در صورت نامساعد بودن هوا چه می‌شود؟", a: "ترتیب بازدیدها تغییر می‌کند؛ در شرایط جوی شدید سفر به هفته بعد منتقل می‌شود." },
          { q: "چه مدارکی باید ارائه کنم؟", a: "کارت ملی و (برای کودکان) شناسنامه." },
        ]),
        includes: JSON.stringify(["حمل‌ونقل داخل لرستان", "اقامت بوم‌گردی", "وعده‌ها طبق جدول", "راهنمای محلی", "بیمه مسافرتی", "قایق‌سواری"]),
        excludes: JSON.stringify(["حمل‌ونقل تا خرم‌آباد", "هزینه‌های شخصی"]),
        guide: JSON.stringify({ name: "آرش مرادی", role: "سرپرست طبیعت‌گردی", initials: "آ‌م" }),
      },
    ],
  });

  /* ── Peaks ── */
  await db.peak.createMany({
    data: [
      {
        name: "دماوند",
        height: 5610,
        province: "مازندران",
        range: "البرز مرکزی",
        difficulty: "فنی",
        status: "برنامه فعال دارد",
        bestSeason: "تیر تا شهریور",
        image: IMG.peaks.damavand,
        description: "بلندترین قله ایران و آتشفشان فعال آرام؛ صعود آن نیازمند سازگاری با ارتفاع و تجربه تجهیزات یخچالی است.",
        mapX: 42,
        mapY: 25,
        programsCount: 1,
        route: JSON.stringify([
          { title: "رینه", alt: 2260 },
          { title: "گوسفندسرا", alt: 3000 },
          { title: "بارگاه سوم", alt: 4200 },
          { title: "قله دماوند", alt: 5610 },
        ]),
      },
      {
        name: "علم‌کوه",
        height: 4850,
        province: "مازندران",
        range: "تخت سلیمان",
        difficulty: "دشوار",
        status: "برنامه فعال دارد",
        bestSeason: "مرداد تا مهر",
        image: IMG.peaks.alamkuh,
        description: "دیواره ۸۰۰ متری آن شبیه آلپ‌های اروپاست؛ مقصد اصلی صعودهای یخچالی و فنی البرز.",
        mapX: 38.9,
        mapY: 22.8,
        programsCount: 1,
        route: JSON.stringify([
          { title: "رودبارک", alt: 2200 },
          { title: "سرچال", alt: 3950 },
          { title: "یخچال شمالی", alt: 4300 },
          { title: "قله علم‌کوه", alt: 4850 },
        ]),
      },
      {
        name: "سبلان",
        height: 4811,
        province: "اردبیل",
        range: "سبلان",
        difficulty: "متوسط",
        status: "برنامه فعال دارد",
        bestSeason: "خرداد تا مهر",
        image: IMG.peaks.sabalan,
        description: "آتشفشان افسانه‌ای آذربایجان با دریاچه یخ‌زده قله و چشمه‌های آب گرم دامنه‌ها.",
        mapX: 19.9,
        mapY: 8.7,
        programsCount: 1,
        route: JSON.stringify([
          { title: "روستای نمیر", alt: 1800 },
          { title: "دشت سبلان", alt: 3200 },
          { title: "قله سبلان", alt: 4811 },
        ]),
      },
      {
        name: "الوند",
        height: 2750,
        province: "همدان",
        range: "الوند",
        difficulty: "آسان",
        status: "برنامه فعال دارد",
        bestSeason: "بهار و تابستان",
        image: IMG.peaks.alvand,
        description: "قله‌ای ساده و پرمسیر بر فراز همدان؛ مقصد ایده‌آل نخستین صعودها و تمرین‌های هفتگی.",
        mapX: 23.1,
        mapY: 35.9,
        programsCount: 1,
        route: JSON.stringify([
          { title: "گنج‌نامه", alt: 1800 },
          { title: "میدان میشان", alt: 2100 },
          { title: "قله الوند", alt: 2750 },
        ]),
      },
      {
        name: "توچال",
        height: 3964,
        province: "تهران",
        range: "البرز مرکزی",
        difficulty: "متوسط",
        status: "برنامه فعال دارد",
        bestSeason: "تمام سال",
        image: IMG.peaks.tochal,
        description: "همسایه همیشگی تهران؛ صعود یک‌روزه و شب‌گردی‌های معروف آن به پلنگ‌چال، تمرین‌خانه کوهنوردان پایتخت است.",
        mapX: 38.4,
        mapY: 25.6,
        programsCount: 1,
        route: JSON.stringify([
          { title: "دره درکه", alt: 1700 },
          { title: "پلنگ‌چال", alt: 2500 },
          { title: "قله توچال", alt: 3964 },
        ]),
      },
      {
        name: "زردکوه بختیاری",
        height: 4221,
        province: "چهارمحال و بختیاری",
        range: "زاگرس",
        difficulty: "دشوار",
        status: "بدون برنامه فعال",
        bestSeason: "اردیبهشت تا خرداد",
        image: IMG.peaks.zardkuh,
        description: "بام زاگرس با یخچال‌های ماندگار؛ صعودش نیازمند هماهنگی محلی و فصل برف است.",
        mapX: 31.1,
        mapY: 49,
        programsCount: 0,
        route: JSON.stringify([
          { title: "چلگرد", alt: 2200 },
          { title: "کول یخچالی", alt: 3600 },
          { title: "قله زردکوه", alt: 4221 },
        ]),
      },
    ],
  });

  /* ── Articles ── */
  await db.article.createMany({
    data: [
      {
        slug: "kafsh-kuhnvardi",
        title: "راهنمای کامل انتخاب کفش کوهنوردی",
        excerpt: "کفش، مهم‌ترین سرمایه شما در کوهستان است؛ چطور سایز، زیره و ساق مناسب مسیرتان را انتخاب کنید؟",
        cover: IMG.articles.shoes,
        category: "تجهیزات",
        level: "مبتدی",
        author: "سارا محمدی",
        authorRole: "مسئول آموزش",
        readTime: 7,
        publishedLabel: "۱۲ مهر ۱۴۰۴",
        publishedISO: "2025-10-04",
        views: 4820,
        tags: JSON.stringify(["کفش", "تجهیزات شخصی", "خرید هوشمند"]),
        content: [
          "پیش از هر کوله‌پوشی و قله‌ای، یک جفت کفش درست است که سفر شما را می‌سازد یا خراب می‌کند. انتخاب کفش کوهنوردی سه رکن دارد: اندازه درست، زیره مناسب و ساق متناسب با مسیر.",
          "## ۱. سایز را عصر و با جوراب کوهستان پرو کنید",
          "1. عصر خرید کنید؛ پا در پایان روز نیم‌سایز متورم‌تر است.\n1. هنگام پرو، انگشتان باید آزاد و پنجه سفت باشد.\n1. داخل فروشگاه روی سطح شیب‌دار تست کنید.\n1. وزن کفش را زیر ۱٬۸۰۰ گرم نگه دارید.",
          "[TIP] پیش از خرید، کفش را عصر و با جوراب کوهستان پرو کنید.",
          "[WARN] هرگز با کفش نو و نرم‌نشده صعود بلند انجام ندهید.",
          "[CHECK] اندازه +۱ سانتی‌متر، پنجه سفت، مچ آزاد، وزن زیر ۱٬۸۰۰ گرم",
          "## ۲. زیره (Sole) متناسب با مسیر",
          "برای مسیرهای سنگی البرز، زیره با ترکیب لاستیک سخت و پنجه محافظ (Toe Cap) انتخاب اول است. زیره‌های نرم برای جنگل و دره‌های خاکی مناسب‌اند و روی سنگ به‌سرعت می‌سایند.",
          "## ۳. ساق کوتاه یا بلند؟",
          "ساق بلند (Booting) مچ را در مسیرهای سنگ‌ریزه‌ای حمایت می‌کند و برای کرامپون ضروری است. برای اردوهای آموزشی و مسیرهای ملایم، ساق میانی کافی است.",
          "در پایان، بودجه را نه روی برند بلکه روی تناسب کفش با پای خود خرج کنید؛ بهترین کفش، کفشی است که پس از هشت ساعت فراموشش می‌کنید.",
        ].join("\n\n"),
      },
      {
        slug: "ertefa-zadegi",
        title: "شناخت و پیشگیری از ارتفاع‌زدگی",
        excerpt: "سردرد در بلوار دماوند شوخی‌بردار نیست؛ علائم هشدار ارتفاع‌زدگی و پروتکل واکنش صحیح را بشناسید.",
        cover: IMG.articles.altitude,
        category: "ایمنی",
        level: "متوسط",
        author: "مهرداد کاظمی",
        authorRole: "سرپرست فنی",
        readTime: 9,
        publishedLabel: "۲۸ شهریور ۱۴۰۴",
        publishedISO: "2025-09-19",
        views: 3910,
        tags: JSON.stringify(["ارتفاع", "سلامت", "دماوند"]),
        content: [
          "ارتفاع‌زدگی حاصل بالا رفتن سریع‌تر از ظرفیت سازگاری بدن است. قانون طلایی ساده است: بالای ۳٬۰۰۰ متر، شب‌ها را بیش از ۵۰۰ متر بالا نروید.",
          "## علائم را جدی بگیرید",
          "سردرد همراه با تهوع، بی‌اشتهایی و بی‌خوابی، نخستین زنگ‌خطر ارتفاع‌زدگی حاد است. اگر استراحت و آب‌رسانی تا ۲۴ ساعت بهبود نداد، فرود فوری تنها راه‌حل است.",
          "[WARN] ارتفاع‌زدگی مغزی یا ریوی اورژانس مطلق است؛ حتی نیم‌ساعت تأخیر خطرناک است.",
          "## پروتکل سه‌مرحله‌ای سرپرستان",
          "1. ثبت روزانه علائم همه اعضا در چک‌لیست سرپرست.\n1. پایش اکسیژن خون با پالس‌اکسیمتر (زیر ۸۵٪ در ارتفاع = هشدار).\n1. تصمیم فرود با سرپرست فنی، بدون رأی‌گیری.",
          "> هیچ قله‌ای ارزش سلامت یک همراه را ندارد؛ قله‌ها می‌مانند، ما برمی‌گردیم.",
          "داروی استولامید فقط با تجویز پزشک و پیش از سفر شروع می‌شود؛ خوددرمانی در ارتفاع اشتباه رایج و پرخطری است.",
        ].join("\n\n"),
      },
      {
        slug: "taghzie-ab-rasani",
        title: "تغذیه و آب‌رسانی در صعودهای بلند",
        excerpt: "در ارتفاع، اشتها سرکوب می‌شود؛ چطور روز صعود، انرژی کافی به بدن برسانیم؟",
        cover: IMG.articles.nutrition,
        category: "تغذیه",
        level: "متوسط",
        author: "نگار احمدی",
        authorRole: "مربی کوهنوردی",
        readTime: 6,
        publishedLabel: "۱۵ شهریور ۱۴۰۴",
        publishedISO: "2025-09-06",
        views: 2740,
        tags: JSON.stringify(["تغذیه", "آب‌رسانی", "انرژی"]),
        content: [
          "در ارتفاع بالای ۴٬۰۰۰ متر، بدن تا ۳۰ درصد اشتها را از دست می‌دهد اما مصرف انرژی به اوج می‌رسد. راه‌حل، وعده‌های کوچک و پرتراکم است.",
          "## قبل از صعود",
          "شام شب صعود، کربوهیدرات غالب با چربی کم باشد؛ ماکارونی، برنج و سیب‌زمینی. صبح صعود، صبحانه سنگین ممنوع؛ نان و عسل و موز انتخاب درست است.",
          "## حین صعود: قاعده هر ۴۵ دقیقه",
          "1. هر ۴۵ دقیقه دو سه لقمه بایت‌سایز (خرما، مغزها، شکلات).\n1. هر ۳۰ دقیقه سه قلپ آب؛ حتی اگر تشنه نیستید.\n1. ژل انرژی را برای بخش‌های تکنیکال نگه دارید.",
          "[TIP] فلاسک را به‌جای آب خالص با الکترولیت رقیق پر کنید؛ جذب آب بهتر می‌شود.",
          "بعد از قله هم ریکاوری ادامه دارد؛ نیم ساعت پس از پایان مسیر، پروتئین و کربوهیدرات مصرف کنید تا عضلات بازسازی شوند.",
        ].join("\n\n"),
      },
      {
        slug: "laye-bandi",
        title: "اصول لایه‌بندی پوشاک در کوهستان",
        excerpt: "سه لایه، هزار باد؛ هنر تنظیم دمای بدن با لباس به‌جای لباس‌های حجیم.",
        cover: IMG.articles.layers,
        category: "تجهیزات",
        level: "مبتدی",
        author: "سارا محمدی",
        authorRole: "مسئول آموزش",
        readTime: 5,
        publishedLabel: "۲ شهریور ۱۴۰۴",
        publishedISO: "2025-08-24",
        views: 2150,
        tags: JSON.stringify(["پوشاک", "لایه‌بندی", "سرما"]),
        content: [
          "پوشاک حرفه‌ای یعنی چند لایه نازک به‌جای یک کاپشن حجیم؛ هر لایه یک وظیفه دارد و با تغییر فعالیت، لایه‌ها را کم و زیاد می‌کنید.",
          "## سه لایه پایه",
          "لایه اول (Base) رطوبت را از پوست دور می‌کند؛ پنبه هرگز. لایه دوم (Mid) عایق حرارتی است؛ فلیس یا پر. لایه سوم (Shell) در برابر باد و باران می‌ایستد.",
          "1. متوقف شدید؟ پیش از سرد شدن، لایه عایق بپوشید.\n1. عرق کردید؟ پیش از خنک شدن، لایه کم کنید.\n1. کلاه و دستکش را از ارتفاع ۳٬۰۰۰ متر در دسترس نگه دارید.",
          "[CHECK] لایه اول بدون پنبه، فلیس میان‌لایه، شل هاردشل، کلاه گرم، دستکش یدکی",
        ].join("\n\n"),
      },
      {
        slug: "hav-va-sharayet",
        title: "پیش‌بینی آب و هوا در کوهستان؛ از ابر تا تصمیم",
        excerpt: "هواشناسی کوهستان علم نیست، مهارت است؛ نشانه‌های طبیعی و منابع معتبر قبل و حین صعود.",
        cover: IMG.articles.weather,
        category: "آب و هوا",
        level: "حرفه‌ای",
        author: "مهرداد کاظمی",
        authorRole: "سرپرست فنی",
        readTime: 8,
        publishedLabel: "۲ مرداد ۱۴۰۴",
        publishedISO: "2025-07-24",
        views: 1890,
        tags: JSON.stringify(["هواشناسی", "تصمیم‌گیری", "ایمنی"]),
        content: [
          "هفتاد درصد صعودهای حادثه‌خیز، با نادیده‌گرفتن یک پیش‌بینی ساده آغاز شده‌اند. هواشناسی کوهستان از سه منبع ساخته می‌شود: داده، زمین و آسمان.",
          "## منابع داده معتبر",
          "برای البرز، مدل‌های ECMWF و Windy با لایه گاست دمای نقطه شبنم را بررسی کنید؛ اگر نقطه شبنم به دمای هوا نزدیک شد، احتمال مه و بارش بالاست.",
          "## خواندن آسمان حین مسیر",
          "ابرهای کومولوس‌های در حال رشد تا ظهر، یعنی تندباد و رعدوبرق بعدازظهر؛ برنامه را جلو بیندازید یا برگردید. حلقه دور ماه، نمناکی بالای جو است.",
          "[WARN] صدای غرش دور یا سوزن‌سوز شدن فلزات در طوفان الکتریکی، یعنی فرود فوری و دوری از خط‌الرأس.",
          "تصمیم برگشت همیشه از صبح گرفته می‌شود، نه از نیمه راه؛ سرپرست خوب، قله را با احتراحیت آب‌وهوا معامله می‌کند.",
        ].join("\n\n"),
      },
      {
        slug: "tanab-va-imni",
        title: "مقدماتی طناب و ایمنی در صعودهای فنی",
        excerpt: "گره‌های ضروری، فاصله‌گذاری روی یخچال و اصول کمند؛ آنچه پیش از نخستین صعود فنی باید بلد باشید.",
        cover: IMG.articles.rope,
        category: "ایمنی",
        level: "حرفه‌ای",
        author: "مهدی رضایی",
        authorRole: "سرپرست یخچال",
        readTime: 10,
        publishedLabel: "۲۰ تیر ۱۴۰۴",
        publishedISO: "2025-07-11",
        views: 1420,
        tags: JSON.stringify(["طناب", "صعود فنی", "گره"]),
        content: [
          "طناب تنها وسیله‌ای نیست که در حادثه نجات‌تان می‌دهد؛ نحوه استفاده از آن است. در نخستین دوره فنی، سه مهارت را تمرین می‌کنیم: گره، کمند و خودمحافظتی.",
          "## چهار گره ضروری",
          "1. هشت (Figure Eight) برای اتصال به هارنس.\n1. پراکسیک با شکل دوتایی برای یومار.\n1. کلوخک برای خودایمنی موقت.\n1. ماهیچی (Fisherman) برای اتصال دو طناب.",
          "## فاصله‌گذاری روی یخچال",
          "روی یخچال بسته، فاصله دو طناب‌بسته باید ۱۰ تا ۱۵ متر باشد؛ کمتر، هر دو در یک ترک می‌افتند و بیشتر، کنترل سخت می‌شود.",
          "[TIP] پیش از هر صعود فنی، تمام گره‌ها را با هم‌تیمی بازبینی کنید؛ بازبینی متقابل قانون تیم است.",
          "هیچ بخشی از این مقاله جای دوره عملی را نمی‌گیرد؛ مدرسه کوهنوردی همراه کوه هر ماه دوره مقدماتی طناب برگزار می‌کند.",
        ].join("\n\n"),
      },
    ],
  });

  /* ── Reports ── */
  await db.report.createMany({
    data: [
      {
        slug: "alamkuh-hakal-winter",
        title: "صعود زمستانی به علم‌کوه از مسیر هاکل",
        excerpt: "سه روز، یک یخچال منجمد و تیغه‌ای که بادش ما را تا حد مرز ایستاند؛ روایت صعود زمستانی علم‌کوه.",
        cover: IMG.reports.alamkuhWinter,
        author: "مهدی رضایی",
        authorRole: "سرپرست فنی",
        dateLabel: "۲۲ مرداد ۱۴۰۴",
        dateISO: "2025-08-13",
        programTitle: "علم‌کوه",
        difficulty: "دشوار",
        durationLabel: "۳ روز",
        province: "مازندران",
        cityRegion: "علم‌کوه",
        likes: 143,
        stats: JSON.stringify({ distance: "۴۲ کیلومتر", altitude: "۴٬۸۵۰ متر", duration: "۹ ساعت", gain: "۲٬۴۰۰ متر" }),
        images: JSON.stringify([IMG.gallery[1], IMG.gallery[6], IMG.gallery[7], IMG.gallery[10], IMG.reports.alamkuhWinter, IMG.articles.rope]),
        content: [
          "ساعت ۳ بامداد، دمای منفی ۱۴ درجه و یخچال هاکل زیر ماه کامل؛ این صعود قرار بود تمرین زمستانی باشد و به یکی از به‌یادماندنی‌ترین برنامه‌های سال تبدیل شد.",
          "## روز اول — رودبارک تا سرچال",
          "مسیر جنگلی رودبارک با برف تازه پوشیده بود. به وزن کوله‌ها اضافه شد: کرامپون، کلنگ و دو شب سوخت. در پناهگاه سرچال، تیم با شام داغ و مرور نقشه، زود خوابید.",
          "> باد در تیغه فرود صدا دارد؛ صدایی مثل قطار. وقتی صدای قطار آمد، هنوز نیم‌ساعت تا قله بود.",
          "## روز دوم — یخچال و تیغه",
          "از ساعت ۴ با کرامپون روی یخچال منجمد حرکت کردیم؛ پوشش برف سخت و ایمن بود. در تیغه فرود، باد گاهی به ۶۰ کیلومتر می‌رسید؛ تیم با فاصله ۱۲ متری و توقف‌های محافظت‌شده پیش رفت.",
          "قله ساعت ۹:۲۰ زیر آسمان بی‌ابر؛ دید کامل تا دماوند. پس از ۲۰ دقیقه ثبت و عکس، فرود سریع شروع شد.",
          "## روز سوم — فرود و بازگشت",
          "فرود از تنگ گلو با زانوهای خسته اما روحیه بالا؛ در رودبارک، چای تازه‌دم مهمان مردمان محلی شدیم. درس این صعود ساده بود: زمستان علم‌کوه سخت است اما با تیم آماده، منصفانه.",
        ].join("\n\n"),
      },
      {
        slug: "damavand-morgan",
        title: "صعود تابستانی دماوند با گروه مهرگان",
        excerpt: "۱۴ نفر، پنج روز، یک قله؛ از چشمه‌های آب گرم رینه تا بام ایران در سپیده‌دم روز چهارم.",
        cover: IMG.reports.damavandGroup,
        author: "نگار احمدی",
        authorRole: "مربی کوهنوردی",
        dateLabel: "۵ مرداد ۱۴۰۴",
        dateISO: "2025-07-27",
        programTitle: "دماوند",
        difficulty: "فنی",
        durationLabel: "۵ روز",
        province: "مازندران",
        cityRegion: "دماوند",
        likes: 210,
        stats: JSON.stringify({ distance: "۳۶ کیلومتر", altitude: "۵٬۶۱۰ متر", duration: "۷ ساعت", gain: "۲٬۹۰۰ متر" }),
        images: JSON.stringify([IMG.gallery[0], IMG.gallery[4], IMG.gallery[8], IMG.reports.damavandGroup, IMG.gallery[11]]),
        content: [
          "گروه مهرگان با میانگین سنی ۳۴ سال، ترکیبی از چهار صعودکننده نخست‌بار و ده نفر باتجربه بود؛ ترکیبی که نشان داد با برنامه درست، دماوند برای همه مهربان می‌شود.",
          "## سازگاری، کلید قفل قله",
          "دو شب اقامت تدریجی در بارگاه سوم و گشت تمرینی تخت فروس، تیم را برای حمله نهایی آماده کرد. پایش روزانه اکسیژن خون هیچ عدد هشداری نشان نداد.",
          "## حمله نهایی",
          "حرکت ساعت ۴؛ ریزدانه‌های جنوبی در تاریکی و هوای بی‌باد. قله ۸:۴۰ صبح؛ دریاچه یخ‌زده دهانه و افق کاسپین در شمال. تمام ۱۴ نفر روی قله — رکورد خوبی برای یک گروه مختلط.",
          "> در قله کسی حرف نمی‌زد؛ فقط نفس و باد و آن سکوت سفید.",
          "درس بزرگ این صعود برای تازه‌واردها: سرعت خودتان را با سرعت کندترین نفر تنظیم کنید؛ قله مال تیم است، نه فرد.",
        ].join("\n\n"),
      },
      {
        slug: "tochal-shabgard",
        title: "شب‌گردی توچال؛ طلوع از پلنگ‌چال",
        excerpt: "پنج ساعت پیاده‌روی در تاریکی، و آن صبح که تهران زیر پایتان چراغان می‌شود.",
        cover: IMG.reports.tochalNight,
        author: "آرش مرادی",
        authorRole: "سرپرست طبیعت‌گردی",
        dateLabel: "۲۴ خرداد ۱۴۰۴",
        dateISO: "2025-06-14",
        programTitle: "توچال",
        difficulty: "متوسط",
        durationLabel: "۱ شب",
        province: "تهران",
        cityRegion: "توچال",
        likes: 98,
        stats: JSON.stringify({ distance: "۱۴ کیلومتر", altitude: "۳٬۹۶۴ متر", duration: "۵ ساعت", gain: "۱٬۶۰۰ متر" }),
        images: JSON.stringify([IMG.reports.tochalNight, IMG.gallery[2], IMG.gallery[9]]),
        content: [
          "شب‌گردی توچال نخستین قرار جدی بیشتر کوهنوردان شهر با کوه است؛ کوتاه، در دسترس و سرشار از هیجان.",
          "## تاریکی مهربان",
          "از درکه ساعت ۲ حرکت کردیم؛ گروه ۱۹ نفره با هده‌لامپ‌های روشن مثل مارستانی متحرک روی دامنه. در پناهگاه دو، توقف چای و استراحت ۱۵ دقیقه‌ای.",
          "## طلوع",
          "به پلنگ‌چال رسیدیم بیست دقیقه پیش از طلوع؛ تهران هنوز خواب بود و چراغ‌هایش تا افق ادامه داشت. خورشید که از خط البرز بالا آمد، همه آن‌ها خاموش شدند و کوه روشن.",
          "برای خیلی از همراهان، همین صبح بود که مسیر بعدی را تصمیم گرفت: علم‌کوه، و بعد دماوند.",
        ].join("\n\n"),
      },
      {
        slug: "varzin-camp",
        title: "اردوی چندروزه دره وارزی؛ دو روز آرامش",
        excerpt: "بدون قله و رکورد؛ فقط چشمه، بلوط، غذای محلی و سکوتی که فقط دره‌های وارزن‌سر می‌شناسند.",
        cover: IMG.reports.varzin,
        author: "سارا محمدی",
        authorRole: "مسئول آموزش",
        dateLabel: "۹ خرداد ۱۴۰۴",
        dateISO: "2025-05-30",
        programTitle: "وارزی — کردستان",
        difficulty: "آسان",
        durationLabel: "۲ روز",
        province: "کردستان",
        cityRegion: "دره وارزی",
        likes: 76,
        stats: JSON.stringify({ distance: "۹ کیلومتر", altitude: "۲٬۱۰۰ متر", duration: "۳ ساعت", gain: "۴۰۰ متر" }),
        images: JSON.stringify([IMG.reports.varzin, IMG.gallery[3], IMG.gallery[5]]),
        content: [
          "نه هر برنامه‌ای باید به قله برسد؛ اردوی وارزی برای ریکاوری، آموزش کمپ و لذت صرفِ بودن در طبیعت طراحی شد.",
          "## روز اول — کمپ کنار چشمه",
          "برپایی چادرها با آموزش گام‌به‌گام برای تازه‌کارها؛ عصر، گشت سبک تا آبشار کوچک انتهای دره و شام جمعی کنار آتش.",
          "## روز دوم — نقشه‌خوانی عملی",
          "تمرین قطب‌نما و نقشه‌خوانی در مسیر حلقوی دره؛ بچه‌ها نقشه می‌خواندند و بزرگ‌ترها راه می‌افتادند — تمرینی که در قله‌های بعدی نجات‌مان داد.",
          "دره‌هایی مثل وارزی یادمان می‌دهند کوهستان فقط درباره ارتفاع نیست؛ گاهی درباره عمق سکوت است.",
        ].join("\n\n"),
      },
    ],
  });

  /* ── Gallery ── */
  const galleryMeta = [
    { title: "طلوع بر قله دماوند", dateLabel: "۲۹ مهر ۱۴۰۴", location: "بارگاه سوم", peak: "دماوند", photographer: "نگار احمدی", category: "قلل", tall: true },
    { title: "کمند زنی روی یخچال هاکل", dateLabel: "۲۲ مرداد ۱۴۰۴", location: "یخچال هاکل", peak: "علم‌کوه", photographer: "مهدی رضایی", category: "قلل", tall: false },
    { title: "دره بهاری سبزلر", dateLabel: "۱۴ اردیبهشت ۱۴۰۴", location: "اردبیل", peak: "سبلان", photographer: "آرش مرادی", category: "طبیعت", tall: false },
    { title: "شب کنار آتش، وارزی", dateLabel: "۹ خرداد ۱۴۰۴", location: "دره وارزی", peak: "—", photographer: "سارا محمدی", category: "اردو", tall: false },
    { title: "صف صعود در دامنه", dateLabel: "۵ مرداد ۱۴۰۴", location: "مسیر جنوبی", peak: "دماوند", photographer: "نگار احمدی", category: "گروه", tall: false },
    { title: "تجهیزات پیش از حرکت", dateLabel: "۱ آبان ۱۴۰۴", location: "دفتر باشگاه", peak: "—", photographer: "امید کریمی", category: "اردو", tall: false },
    { title: "دماوند از تخت فروس", dateLabel: "۲۷ مهر ۱۴۰۴", location: "تخت فروس", peak: "دماوند", photographer: "مهرداد کاظمی", category: "قلل", tall: true },
    { title: "تیغه فرود زیر ماه", dateLabel: "۲۲ مرداد ۱۴۰۴", location: "علم‌کوه", peak: "علم‌کوه", photographer: "مهدی رضایی", category: "قلل", tall: false },
    { title: "چشمه‌های دامنه سبلان", dateLabel: "۲۳ آبان ۱۴۰۴", location: "سرعین", peak: "سبلان", photographer: "آرش مرادی", category: "طبیعت", tall: false },
    { title: "چادرهای کمپ پایه", dateLabel: "۱۵ آبان ۱۴۰۴", location: "دربند", peak: "توچال", photographer: "سارا محمدی", category: "اردو", tall: false },
    { title: "همراهان در خط‌الرأس", dateLabel: "۵ مرداد ۱۴۰۴", location: "دماوند", peak: "دماوند", photographer: "نگار احمدی", category: "گروه", tall: false },
    { title: "ابرهای زیر پایمان", dateLabel: "۲۹ مهر ۱۴۰۴", location: "بلوار", peak: "دماوند", photographer: "مهرداد کاظمی", category: "طبیعت", tall: false },
  ];
  await db.galleryImage.createMany({
    data: galleryMeta.map((m, i) => ({ ...m, url: IMG.gallery[i], tall: Boolean(m.tall) })),
  });

  /* ── Testimonials ── */
  await db.testimonial.createMany({
    data: [
      {
        name: "امیرحسین طاهری",
        role: "عضو باشگاه از ۱۴۰۲",
        content: "سرپرست‌ها حرفه‌ای و منظم بودند؛ برای نخستین صعودم به دماوند احساس امنیت کامل داشتم. از جلسه توجیهی تا بازگشت، همه‌چیز طبق برنامه پیش رفت.",
        rating: 5,
        programLabel: "صعود دماوند ۱۴۰۳",
        initials: "ا‌ط",
      },
      {
        name: "مریم کوثری",
        role: "عضو باشگاه از ۱۴۰۱",
        content: "اردوی آموزشی‌شان دقیقاً همان چیزی بود که برای شروع نیاز داشتم؛ از بستن کوله تا نقشه‌خوانی، همه‌چیز عملی تمرین شد. حالا با اعتمادبه‌نفس برنامه‌های بلندتر می‌روم.",
        rating: 5,
        programLabel: "اردوی آموزشی شمال تهران",
        initials: "م‌ک",
      },
      {
        name: "حسین امیری",
        role: "عضو باشگاه از ۱۴۰۰",
        content: "سفر زاگرس برای خانواده ما تعطیلاتی فراموش‌نشدنی بود؛ بوم‌گردی، غذای محلی و راهنمایی که با عشق معرفی می‌کرد. قیمت منصفانه و سازمان‌دهی بی‌نقص.",
        rating: 5,
        programLabel: "طبیعت‌گردی زاگرس",
        initials: "ح‌ا",
      },
      {
        name: "زهرا نادری",
        role: "عضو باشگاه از ۱۴۰۳",
        content: "در صعود سبلان هوا یک‌دفعه خراب شد؛ سرپرست بی‌درنگ تصمیم درست را گرفت و برنامه جابه‌جا شد. همین حرفه‌ای‌گری بود که عضو دائمی باشگاه شدم.",
        rating: 4,
        programLabel: "صعود سبلان",
        initials: "ز‌ن",
      },
    ],
  });

  await ensureSeedAdmin();

  const counts = {
    programs: await db.program.count(),
    peaks: await db.peak.count(),
    articles: await db.article.count(),
    reports: await db.report.count(),
    gallery: await db.galleryImage.count(),
    testimonials: await db.testimonial.count(),
  };
  console.log("Seed complete:", counts);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
