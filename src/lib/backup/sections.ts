/**
 * بخش‌های بکاپ — هر بخش یک مجموعه جدول Prisma (camelCase نام delegate) و
 * پوشه‌های فایل را پوشش می‌دهد:
 *  - «dirs» → پوشه‌های عمومی داخل public/ (رسانه، ترک‌ها و…)
 *  - «dataDirs» → پوشه‌های فضای خصوصیِ داده، کنار دیتابیس و خارج از public
 *    (مدارک هویتی کاربران که فقط از مسیر احراز هویت‌شده سرو می‌شوند)
 * جداول موقت (OTP / تأیید / ریست رمز) عمداً در هیچ بخشی نیستند.
 *
 * ⚠️ همگام‌سازی با اسکیما: هر مدل تازه‌ای که به prisma/schema.prisma اضافه می‌شود
 * باید وارد یکی از بخش‌های همین فایل شود (به‌جز جداول موقت) — کش آب‌وهوا عمداً
 * بکاپ نمی‌گیرد؛ دادهٔ هواشناسی قله‌ها (forecastUrl/forecastCacheHours) روی خود
 * مدل Peak است و با بخش «قله‌ها» بکاپ/ریستور می‌شود.
 *
 * کلیدهای جدول Setting که بکاپ می‌شوند در «setting-keys.ts» فهرست می‌شوند:
 * تنظیمات هویت سایت + notifyConfig/emailTemplate (اعلان‌ها) + کلیدهای smtp و
 * sms (ایمیل و پیامک) + دسته‌بندی‌ها + پیکربندی صفحهٔ اصلی + رسانه‌ها + قالب
 * مدارک + کلید OWM. کلیدهای runtime (کش هواشناسی، نشانگر زمان اجرا) و
 * کلیدهای قدیمی حذف‌شده عمداً بیرون می‌مانند.
 */
export const BACKUP_SECTIONS = [
  {
    key: "users",
    label: "کاربران",
    description: "حساب‌ها، نقش‌ها، پروفایل (شامل فایل‌های عکس آواتار اعضا)، نشان‌های برنامه، مدارک هویتی و نشست‌های فعال دستگاه‌ها (تب امنیت)",
    models: ["member", "memberSession", "memberBookmark"],
    // فایل‌های مدارک در فضای خصوصی (کنار دیتابیس) و آواتارها در public نگه داشته می‌شوند
    dirs: ["uploads/avatars"],
    dataDirs: ["uploads/docs"],
  },
  {
    key: "bookings",
    label: "ثبت‌نام‌ها",
    description: "ثبت‌نام‌های برنامه‌ها، درخواست‌های اطلاع‌رسانی و لاگ عملیات ثبت‌نام (بازیابی پس از Crash)",
    models: ["booking", "programNotifyRequest", "bookingOp"],
    dirs: [],
    dataDirs: [],
  },
  {
    key: "programs",
    label: "برنامه‌ها",
    description: "برنامه‌های صعود و الگوهای محتوای برنامه",
    models: ["program", "contentPreset"],
    dirs: [],
    dataDirs: [],
  },
  {
    key: "reports",
    label: "گزارش سفرها",
    description: "گزارش‌های صعود و سفر به همراه بازخورد خوانندگان",
    models: ["report", "reportFeedback"],
    dirs: [],
    dataDirs: [],
  },
  {
    key: "peaks",
    label: "قله‌ها",
    description: "قله‌ها و اطلاعات آن‌ها — از جمله لینک mountain-forecast و بازهٔ کش هواشناسی دقیق هر قله",
    models: ["peak"],
    dirs: [],
    dataDirs: [],
  },
  {
    key: "tracks",
    label: "مسیرها و ترک‌ها",
    description: "ترک‌های GPS به همراه داده‌ها و فایل‌های GPX",
    models: ["track"],
    dirs: ["uploads/tracks"],
    dataDirs: [],
  },
  {
    key: "articles",
    label: "مقالات و صفحات",
    description: "مقالات آموزشی، صفحات ایستا و بازخورد خوانندگان روی مقاله‌ها",
    models: ["article", "articleFeedback"],
    dirs: [],
    dataDirs: [],
  },
  {
    key: "media",
    label: "رسانه‌ها",
    description: "تصاویر گالری و فایل‌های آپلودشده — رکوردهای کتابخانه و خود فایل‌های پوشهٔ uploads/media با هم بکاپ/ریستور می‌شوند",
    models: ["galleryImage"],
    dirs: ["uploads/media"],
    dataDirs: [],
  },
  {
    key: "comments",
    label: "دیدگاه‌ها",
    description: "دیدگاه‌های گزارش و مقاله و نظرات اعضا",
    models: ["comment", "testimonial"],
    dirs: [],
    dataDirs: [],
  },
  {
    key: "polls",
    label: "نظرسنجی‌ها",
    description: "امتیازهای ثبت‌شده کاربران به گزارش‌ها و مقالات",
    models: ["rating"],
    dirs: [],
    dataDirs: [],
  },
  {
    key: "messages",
    label: "پیام‌ها",
    description:
      "پیام‌های تماس، مشترکین خبرنامه، صندوق پیام‌های (اعلانات) هر کاربر و پیام‌های ارسالی از پنل به کاربران",
    models: ["contactMessage", "newsletterSubscriber", "notification", "notificationRead"],
    dirs: [],
    dataDirs: [],
  },
  {
    key: "settings",
    label: "تنظیمات سایت",
    description:
      "همهٔ تنظیمات پنل: هویت سایت، تب هواشناسی (مدارک ترجمه‌گر و کلید OWM)، اعلان‌ها (نوع ارسال پیام‌ها و قالب متنی همهٔ اعلان‌ها)، قالب HTML ایمیل، پیکربندی ایمیل و پیامک (SMTP/SMS)، دسته‌بندی‌های محتوا، سفارشی‌سازی صفحهٔ اصلی، رسانه‌ها، قالب مدارک کاربران، سئو و ریدایرکت‌های اسلاگ قدیمی",
    models: ["setting", "seoMeta", "slugRedirect"],
    dirs: [],
    dataDirs: [],
  },
  {
    // «گزارش فعالیت‌ها» با هر ۶ تب پنل — فعالیت‌های مدیران، بازدیدهای سایت
    // (یکتا + دستگاه/مرورگر)، پیامک‌ها، ایمیل‌ها، هواشناسی کوهستان و ورود/ثبت‌نام.
    key: "audit",
    label: "گزارش فعالیت‌ها",
    description:
      "لاگ‌های کامل گزارش فعالیت‌ها: فعالیت‌های مدیران، بازدیدهای سایت، پیامک‌ها، ایمیل‌ها، هواشناسی کوهستان و ورود/ثبت‌نام",
    // memberIpLog هم همراه همین بخش بکاپ می‌شود؛ زمان‌بند نگهداری ۹۰ روزه
    // (src/lib/member-ip.ts) پس از ریستور هم اجرا می‌شود و ردیف‌های قدیمی
    // را پاک می‌کند — یعنی بکاپ همان سیاست نگهداری IP را به ارث می‌برد.
    models: ["auditLog", "pageVisit", "memberIpLog", "messageLog", "authLog", "weatherLog"],
    dirs: [],
    dataDirs: [],
  },
] as const;

export type BackupSectionKey = (typeof BACKUP_SECTIONS)[number]["key"];

export const BACKUP_SECTION_KEYS = BACKUP_SECTIONS.map((s) => s.key) as BackupSectionKey[];

export function resolveSections(keys: string[]): (typeof BACKUP_SECTIONS)[number][] {
  const wanted = new Set(keys);
  return BACKUP_SECTIONS.filter((s) => wanted.has(s.key));
}
