#!/usr/bin/env node
/**
 * seed-sample-messages-notifs — دادهٔ نمونه برای «صندوق پیام‌ها» و «اعلان‌ها» (خواستهٔ کاربر).
 *
 *  ۱) چند پیام نمونه در صندوق پیام‌ها (فرم تماس با ما) — موضوع‌های متنوع:
 *     سوال درباره برنامه، درخواست عضویت، مشکل فنی، پیشنهاد برنامه، اردوی گروهی.
 *     دو پیام آخر «دیده‌نشده» می‌مانند تا نشان قرمز صندوق پیام‌ها دیده شود.
 *
 *  ۲) چند اعلان نمونه — از هر مدل یکی (خواستهٔ کاربر):
 *      - پیام مدیر (admin-message / همه + اعضای ویژه)
 *      - برنامه (program / همه)
 *      - هشدار هواشناسی (weather-alert / مدیران)
 *      - اعلان‌های مدیر (system / admins): ثبت‌نام جدید، لیست انتظار، مدرک جدید
 *     — همان قالب و آیکون‌هایی که ارسال‌های واقعی سیستم استفاده می‌کنند.
 *
 *  اجرای دوباره بی‌خطر است: هر ردیف با کلید یکتا (dedupeKey / ایمیل+موضوع) گارد شده
 *  و در بار دوم فقط رد می‌شود.
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

const HOUR = 3600_000;
const DAY = 24 * HOUR;
const ago = (ms) => new Date(Date.now() - ms);

/* ── ۱) پیام‌های نمونهٔ صندوق تماس ── */
const SAMPLE_MESSAGES = [
  {
    name: "امیر حسینی",
    email: "amir.hosseini83@gmail.com",
    phone: "09121234567",
    subject: "سوال درباره شرایط برنامه دماوند",
    message:
      "با سلام و احترام.\n" +
      "برای ثبت‌نام در برنامه صعود به قله دماوند از مسیر جنوبی، چه سطح آمادگی بدنی لازم است؟ من تجربه صعود توچال و چند قله منطقهٔ کلاردشت را دارم.\n" +
      "همچنین می‌خواستم بدانم اجارهٔ کفش و کوله در برنامه امکان‌پذیر است یا تجهیزات را باید خودمان تهیه کنیم.\n" +
      "با تشکر",
    createdAt: ago(9 * DAY),
    seenByAdmin: true,
  },
  {
    name: "مریم رضایی",
    email: "m.razavi@example.com",
    phone: "09354488912",
    subject: "درخواست عضویت در گروه",
    message:
      "سلام. چند سال است کوهنوردی می‌کنم (عمدتاً شمال و سبلان) و دوست دارم به فعالیت‌های گروه بپیوندم.\n" +
      "آیا برای عضویت آزمون یا کلاس آموزشی خاصی لازم است؟ هزینهٔ عضویت چقدر است؟\n" +
      "منتظر راهنمایی شما هستم.",
    createdAt: ago(7 * DAY),
    seenByAdmin: true,
  },
  {
    name: "کیوان مرادی",
    email: "keyvan.moradi@outlook.com",
    phone: "09199876543",
    subject: "مشکل در ثبت‌نام آنلاین",
    message:
      "با سلام. موقع ثبت‌نام در برنامه اردوی آموزشی، بعد از زدن دکمهٔ ثبت نهایی، صفحه خطا می‌دهد و کد پیگیری نمی‌گیرم.\n" +
      "سه بار امتحان کردم. لطفاً بررسی کنید که ثبت‌نامم تکراری ثبت نشده باشد.\n" +
      "با گوشی و مرورگر کروم وارد شده‌ام.",
    createdAt: ago(4 * DAY),
    seenByAdmin: true,
  },
  {
    name: "بهزاد فرهادی",
    email: "behzad.farhadi@example.com",
    phone: "09127770981",
    subject: "پیشنهاد برنامه نوروزی — زردکوه بختیاری",
    message:
      "سلام بر گروه آلپ‌نوردان.\n" +
      "پیشنهاد می‌کنم برای نوروز، برنامه صعود به زردکوه بختیاری از درهٔ دزه را بگذارید؛ هم مسیر تماشایی است و هم برای برنامه چندروزه مناسب.\n" +
      "اگر نیاز به هماهنگی با راهنمای محلی باشد، من می‌توانم از قبل هماهنگ کنم.\n" +
      "سپاس از برنامه‌های خوبتان.",
    createdAt: ago(2 * DAY),
    seenByAdmin: false,
  },
  {
    name: "سمانه غلامی",
    email: "s.gholami.univ@example.com",
    phone: "09301230045",
    subject: "هماهنگی اردوی دانشجویی",
    message:
      "با سلام. انجمن کوهنوردی دانشگاه هستیم و برای حدود ۱۸ نفر دانشجو به دنبال اردوی یک‌روزه در تهران (توچال یا بزقوش محلی) هستیم.\n" +
      "آیا گروه امکان برگزاری اردوی اختصاصی با مربی دارد؟ هزینهٔ سرانه تقریبی چقدر می‌شود؟\n" +
      "ترجیحاً آخر هفتهٔ آینده. ممنون از پاسخ‌تان.",
    createdAt: ago(5 * HOUR),
    seenByAdmin: false,
  },
];

/* ── ۲) اعلان‌های نمونه — از هر مدل یکی ──
 * قالب‌ها و آیکون‌ها عین ارسال‌های واقعی سیستم
 * (booking-new / doc-uploaded / wxalert از notify-config و program-notify). */
const SAMPLE_NOTIFICATIONS = [
  {
    /* مدل: اعلان مدیر (system) — ثبت‌نام جدید */
    dedupeKey: "sample-seed:notif:booking-new",
    audience: "admins",
    kind: "system",
    title: "ثبت‌نام جدید در «صعود به قله دماوند از مسیر جنوبی»",
    body: "محمدرضا کاظمی — ۲ نفر (کد پیگیری TN4K9QW2XM)",
    link: "/programs/damavand-south",
    icon: "clipboard-check",
    level: "info",
    actor: "محمدرضا کاظمی",
    createdAt: ago(2 * HOUR),
  },
  {
    /* مدل: هشدار هواشناسی (weather-alert) — فقط مدیران */
    dedupeKey: "sample-seed:notif:wxalert",
    audience: "admins",
    kind: "weather-alert",
    title: "هشدار هواشناسی — صعود به قله دماوند از مسیر جنوبی",
    body: "قلهٔ دماوند — عصر تا شب جمعه: باد ۶۵ km/h (آستانهٔ ۴۵). لطفاً شرایط برنامه را بررسی کنید.",
    link: "/programs/damavand-south",
    icon: "wind",
    level: "warning",
    actor: "سیستم خودکار",
    createdAt: ago(5 * HOUR),
  },
  {
    /* مدل: اعلان مدیر (system) — مدرک جدید برای بررسی */
    dedupeKey: "sample-seed:notif:doc-uploaded",
    audience: "admins",
    kind: "system",
    title: "مدرک جدید از نگار سلطانی",
    body: "«نگار سلطانی» مدرک «تصویر کارت ملی» را برای بررسی ارسال کرد.",
    link: "/cgpanel",
    icon: "file-up",
    level: "info",
    actor: "نگار سلطانی",
    createdAt: ago(1 * DAY),
  },
  {
    /* مدل: پیام مدیر (admin-message) — همهٔ کاربران */
    dedupeKey: "sample-seed:notif:admin-broadcast",
    audience: "all",
    kind: "admin-message",
    title: "جلسهٔ هفتگی گروه از این هفته شنبه‌ها برگزار می‌شود",
    body: "با سلام. جلسهٔ هفتگی گروه از این هفته به‌صورت دائم روزهای شنبه ساعت ۱۸ در دفتر گروه برگزار می‌شود. حضور سرپرستان برنامه‌ها الزامی است.",
    link: "",
    icon: "megaphone",
    level: "info",
    actor: "سید آرمین دریاباری",
    createdAt: ago(2 * DAY),
  },
  {
    /* مدل: برنامه (program) — همهٔ کاربران */
    dedupeKey: "sample-seed:notif:program-date",
    audience: "all",
    kind: "program",
    title: "تغییر تاریخ برنامهٔ «شب‌گردی توچال و قله پلنگ‌چال»",
    body: "به‌دلیل پیش‌بینی بارش، اجرای این برنامه از پنجشنبه این هفته به هفتهٔ آینده موکول شد. جزئیات تکمیلی در صفحهٔ برنامه اعلام می‌شود.",
    link: "/programs/tochal-night",
    icon: "calendar-clock",
    level: "warning",
    actor: "سیستم خودکار",
    createdAt: ago(3 * DAY),
  },
  {
    /* مدل: اعلان مدیر (system) — درخواست لیست انتظار */
    dedupeKey: "sample-seed:notif:waitlist-new",
    audience: "admins",
    kind: "system",
    title: "درخواست لیست انتظار: «صعود به قله علم‌کوه از مسیر هاکل»",
    body: "پویا شریفی (۳ نفر، با خودرو — «سلام، اگر ظرفیت آزاد شد خبرم کنید.») در لیست انتظار ثبت شد — موبایل: ۰۹۱۲۳۳۳۴۴۵۵",
    link: "/programs/alamkuh-hakal",
    icon: "clipboard-check",
    level: "info",
    actor: "پویا شریفی",
    createdAt: ago(4 * DAY),
  },
  {
    /* مدل: پیام مدیر (admin-message) — اعضای ویژهٔ سایت */
    dedupeKey: "sample-seed:notif:admin-specials",
    audience: "specials",
    kind: "admin-message",
    title: "هماهنگی سرپرستان برای برنامه علم‌کوه",
    body: "سرپرستان محترم؛ جلسهٔ هماهنگی برنامه علم‌کوه پنجشنبه ساعت ۱۷ به‌صورت حضوری در دفتر گروه برگزار می‌شود. لطفاً برنامهٔ تجهیزات گروه را همراه داشته باشید.",
    link: "/programs/alamkuh-hakal",
    icon: "megaphone",
    level: "info",
    actor: "سید آرمین دریاباری",
    createdAt: ago(5 * DAY),
  },
];

async function main() {
  /* پیام‌های نمونه — گارد با ایمیل+موضوع */
  let addedMessages = 0;
  for (const m of SAMPLE_MESSAGES) {
    const exists = await db.contactMessage.findFirst({
      where: { email: m.email, subject: m.subject },
      select: { id: true },
    });
    if (exists) continue;
    await db.contactMessage.create({ data: m });
    addedMessages += 1;
  }

  /* اعلان‌های نمونه — گارد با dedupeKey یکتا */
  let addedNotifs = 0;
  for (const n of SAMPLE_NOTIFICATIONS) {
    const { dedupeKey, ...data } = n;
    const exists = await db.notification.findUnique({ where: { dedupeKey }, select: { id: true } });
    if (exists) continue;
    await db.notification.create({
      data: {
        ...data,
        memberId: "",
        channels: "{}",
        delivery: "{}",
        dedupeKey,
      },
    });
    addedNotifs += 1;
  }

  const totalMessages = await db.contactMessage.count();
  const totalNotifs = await db.notification.count();
  console.log(`پیام‌های نمونهٔ تازه: ${addedMessages} (مجموع صندوق: ${totalMessages})`);
  console.log(`اعلان‌های نمونهٔ تازه: ${addedNotifs} (مجموع اعلان‌ها: ${totalNotifs})`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
