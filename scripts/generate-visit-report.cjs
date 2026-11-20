#!/usr/bin/env node
/**
 * گزارش نهایی ۱۱ بندی — «تحلیل بازدید سایت» نسخهٔ ۲ (فارسی، RTL)
 * خروجی: download/گزارش-نهایی-تحلیل-بازدید-سایت.docx
 *
 * ساختار طبق مهارت docx:
 *  - جلد با دستور R1 (پاراگراف خالص) و پالت DS-1، جدول پوشش 16838 با allNoBorders
 *  - فهرست مطالب در سکشن جدا + بدنه با شماره‌گذاری از ۱
 *  - تیترها با HeadingLevel، بدنه فارسی راست‌به‌چپ (bidirectional + rtl runs)
 */
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  Header, Footer, AlignmentType, HeadingLevel, PageNumber, PageBreak,
  BorderStyle, WidthType, ShadingType, VerticalAlign, TableOfContents,
  NumberFormat, SectionType,
} = require("docx");
const fs = require("fs");

/* ─── پالت DS-1 (Deep Sea) ─── */
const P = {
  bg: "0B1C2C", titleColor: "FFFFFF", subtitleColor: "B0B8C0",
  metaColor: "90989F", footerColor: "687078", accent: "529286",
  primary: "0B1C2C", body: "1F2A36", secondary: "506070",
  table: { headerBg: "529286", headerText: "FFFFFF", innerLine: "BECFCC", surface: "E8ECEB" },
};

/* ─── فونت فارسی ─── */
const FA = { ascii: "Tahoma", hAnsi: "Tahoma", cs: "Tahoma", eastAsia: "Tahoma" };

/* ─── سازنده‌های مشترک ─── */
const NB = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const allNoBorders = { top: NB, bottom: NB, left: NB, right: NB, insideHorizontal: NB, insideVertical: NB };

function faRun(text, opts = {}) {
  return new TextRun({
    text, font: FA, rightToLeft: true,
    size: opts.size ?? 22, sizeComplexScript: opts.size ?? 22,
    bold: opts.bold ?? false, boldComplexScript: opts.bold ?? false,
    color: opts.color ?? P.body,
  });
}

function heading(text, level) {
  const size = level === HeadingLevel.HEADING_1 ? 30 : 25;
  return new Paragraph({
    heading: level,
    bidirectional: true,
    alignment: AlignmentType.RIGHT,
    spacing: { before: level === HeadingLevel.HEADING_1 ? 360 : 240, after: 140, line: 312 },
    children: [faRun(text, { size, bold: true, color: P.primary })],
  });
}

function body(text, opts = {}) {
  return new Paragraph({
    bidirectional: true,
    alignment: AlignmentType.JUSTIFIED,
    spacing: { line: 312, after: opts.after ?? 120 },
    children: [faRun(text)],
  });
}

function bullet(text) {
  return new Paragraph({
    bidirectional: true,
    alignment: AlignmentType.JUSTIFIED,
    indent: { right: 360 },
    spacing: { line: 312, after: 80 },
    children: [faRun("•  " + text)],
  });
}

/* سلول جدول فارسی */
function cell(text, opts = {}) {
  return new TableCell({
    verticalAlign: VerticalAlign.CENTER,
    shading: opts.fill ? { type: ShadingType.CLEAR, fill: opts.fill, color: "auto" } : undefined,
    margins: { top: 80, bottom: 80, left: 120, right: 120 },
    children: [new Paragraph({
      bidirectional: true,
      alignment: opts.center ? AlignmentType.CENTER : AlignmentType.RIGHT,
      spacing: { line: 312 },
      children: [faRun(text, { size: opts.size ?? 19, bold: opts.bold ?? false, color: opts.color ?? P.body })],
    })],
  });
}

function faTable(headers, rows, widths) {
  const line = { style: BorderStyle.SINGLE, size: 4, color: P.table.innerLine };
  const accent = { style: BorderStyle.SINGLE, size: 8, color: P.table.accentLine ?? P.accent };
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    visuallyRightToLeft: true,
    borders: { top: accent, bottom: accent, left: NB, right: NB, insideHorizontal: line, insideVertical: line },
    rows: [
      new TableRow({
        tableHeader: true, cantSplit: true,
        children: headers.map((h, i) => cell(h, { fill: P.table.headerBg, color: P.table.headerText, bold: true, center: true })),
      }),
      ...rows.map((r, ri) => new TableRow({
        cantSplit: true,
        children: r.map((c) => cell(String(c), { fill: ri % 2 === 1 ? P.table.surface : undefined })),
      })),
    ],
  });
}

/* ─── محاسبهٔ چیدمان جلد (طبق design-system) ─── */
function calcCoverSpacing(params) {
  const { titleLineCount = 1, titlePt = 36, hasSubtitle = false, hasEnglishLabel = false,
    metaLineCount = 0, fixedHeight = 800, pageHeight = 16838 } = params;
  const SAFETY = 1200;
  const usableHeight = pageHeight - SAFETY;
  const titleHeight = titleLineCount * (titlePt * 23 + 200);
  const subtitleHeight = hasSubtitle ? (12 * 23 + 600) : 0;
  const englishLabelHeight = hasEnglishLabel ? (9 * 23 + 600) : 0;
  const metaHeight = metaLineCount * (10 * 23 + 100);
  const implicitParaHeight = 3 * 300;
  const contentHeight = titleHeight + subtitleHeight + englishLabelHeight + metaHeight + fixedHeight + implicitParaHeight;
  const safeRemaining = Math.max(usableHeight - contentHeight, 400);
  const FOOTER_MIN = 800;
  const rawTop = Math.floor(safeRemaining * 0.45);
  const rawBottom = Math.floor(safeRemaining * 0.45);
  const bottomSpacing = Math.max(rawBottom, FOOTER_MIN);
  const topSpacing = Math.max(rawTop - Math.max(0, FOOTER_MIN - rawBottom), 400);
  return { topSpacing, bottomSpacing };
}

/* ─── جلد R1 — اقتباس راست‌به‌چپ (پاراگراف خالص، بدون جدول تودرتو) ─── */
function buildCoverR1RTL(config) {
  const padL = 800, padR = 1200;
  const titlePt = 34;
  const titleLines = config.titleLines;
  const spacing = calcCoverSpacing({
    titleLineCount: titleLines.length, titlePt,
    hasSubtitle: true, hasEnglishLabel: true,
    metaLineCount: config.metaLines.length, fixedHeight: 400,
  });

  const accentRight = { style: BorderStyle.SINGLE, size: 8, color: P.accent, space: 12 };
  const children = [];

  children.push(new Paragraph({ spacing: { before: spacing.topSpacing } }));

  // برچسب لاتین با خط زیرین آبی‌سبز
  children.push(new Paragraph({
    bidirectional: true, alignment: AlignmentType.RIGHT,
    indent: { left: padL, right: padR }, spacing: { after: 500 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: P.accent, space: 8 } },
    children: [new TextRun({ text: config.englishLabel.split("").join("  "), size: 18, color: P.accent, font: FA, characterSpacing: 40 })],
  }));

  // عنوان اصلی
  for (let i = 0; i < titleLines.length; i++) {
    children.push(new Paragraph({
      bidirectional: true, alignment: AlignmentType.RIGHT,
      indent: { right: padR, left: padL },
      spacing: { after: i < titleLines.length - 1 ? 100 : 300, line: Math.ceil(titlePt * 23), lineRule: "atLeast" },
      children: [new TextRun({ text: titleLines[i], size: titlePt * 2, bold: true, rightToLeft: true, boldComplexScript: true, sizeComplexScript: titlePt * 2, color: P.titleColor, font: FA })],
    }));
  }

  // زیرعنوان
  children.push(new Paragraph({
    bidirectional: true, alignment: AlignmentType.RIGHT,
    indent: { right: padR, left: padL }, spacing: { after: 800 },
    children: [faRun(config.subtitle, { size: 24, color: P.subtitleColor })],
  }));

  // سطرهای اطلاعات با حاشیهٔ راست
  for (const line of config.metaLines) {
    children.push(new Paragraph({
      bidirectional: true, alignment: AlignmentType.RIGHT,
      indent: { right: padR + 200, left: padL }, spacing: { after: 80 },
      border: { right: accentRight },
      children: [faRun(line, { size: 24, color: P.metaColor })],
    }));
  }

  children.push(new Paragraph({ spacing: { before: spacing.bottomSpacing } }));

  // پانوشت جلد با خط بالایی
  children.push(new Paragraph({
    bidirectional: true, alignment: AlignmentType.RIGHT,
    indent: { left: padL, right: padR },
    border: { top: { style: BorderStyle.SINGLE, size: 2, color: P.accent, space: 8 } },
    spacing: { before: 200 },
    children: [
      faRun(config.footerRight, { size: 16, color: P.footerColor }),
      new TextRun({ text: "                                        ", font: FA }),
      new TextRun({ text: config.footerLeft, size: 16, color: P.footerColor, font: FA }),
    ],
  }));

  // جدول پوشش ۱۶۸۳۸ — یک سطر، ارتفاع دقیق
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: allNoBorders,
    rows: [new TableRow({
      height: { value: 16838, rule: "exact" },
      children: [new TableCell({
        borders: allNoBorders,
        shading: { type: ShadingType.CLEAR, fill: P.bg, color: "auto" },
        verticalAlign: VerticalAlign.TOP,
        margins: { top: 0, bottom: 0, left: 0, right: 0 },
        children,
      })],
    })],
  });
}

/* ═════════════════ محتوا ═════════════════ */

const cover = buildCoverR1RTL({
  titleLines: ["گزارش نهایی پیاده‌سازی", "سامانهٔ تحلیل بازدید سایت — نسخهٔ ۲"],
  englishLabel: "VISIT ANALYTICS V2",
  subtitle: "بازطراحی کامل گزارش بازدیدها با شمارش کوکی‌محور، بدون IP خام",
  metaLines: [
    "پروژه: وب‌سایت انجمن کوهنوردی آلپ نوردان تهران",
    "بازهٔ اجرا: ۴ نوامبر ۲۰۲۶ (۱۳ آبان ۱۴۰۵)",
    "وضعیت: پیاده‌سازی کامل — ۱۶ تست از ۱۶ تست موفق",
  ],
  footerRight: "آلپ نوردان تهران — پنل مدیریت",
  footerLeft: "نسخهٔ ۲.۰",
});

const tocSection = [
  new Paragraph({
    bidirectional: true, alignment: AlignmentType.CENTER,
    spacing: { before: 240, after: 240 },
    children: [faRun("فهرست مطالب", { size: 32, bold: true, color: P.primary })],
  }),
  new TableOfContents("فهرست مطالب", { hyperlink: true, headingStyleRange: "1-1" }),
  new Paragraph({
    bidirectional: true, alignment: AlignmentType.CENTER,
    spacing: { before: 200 },
    children: [
      faRun("برای بروزرسانی شمارهٔ صفحه‌ها، روی فهرست راست‌کلیک کرده و «Update Field» را انتخاب کنید.", { size: 16, color: P.secondary }),
    ],
  }),
];

const bodyChildren = [];

/* ─── ۱) خلاصهٔ مدیریتی ─── */
bodyChildren.push(heading("۱. خلاصهٔ مدیریتی", HeadingLevel.HEADING_1));
bodyChildren.push(body("سامانهٔ گزارش بازدید وب‌سایت انجمن کوهنوردی آلپ نوردان تهران به‌طور کامل بازطراحی و پیاده‌سازی شد. در نسخهٔ قبلی، بازدیدکنندهٔ یکتا با IP خام شمرده می‌شد، نشست و ربات و منبع ورود وجود نداشت و گزارش با انتقال حداکثر ۵۰ هزار ردیف خام به حافظه ساخته می‌شد — یعنی هم دقت آماری پایین بود، هم ریسک حریم خصوصی وجود داشت و هم مقیاس‌پذیری گزارش محدود بود."));
bodyChildren.push(body("در نسخهٔ جدید، بازدیدکنندهٔ یکتا با کوکی اول‌شخص (first-party) شناسایی می‌شود که مستقل از IP است؛ نشست به‌صورت پنجرهٔ ۳۰ دقیقه‌ای غیرفعالی تعریف شده؛ ربات‌ها جداگانه فلگ و شمرده می‌شوند؛ منبع ورود بازدیدکنندگان ثبت می‌گردد و همهٔ تجمیع‌ها در پایگاه‌داده (SQL) انجام می‌شود. ستون‌های IP خام و User-Agent خام از دیتابیس حذف شده‌اند و داده‌های تاریخی ۱۳۰ ردیفی به‌صورت شبه‌نام‌گذاری‌شده (هش نمک‌دار) مهاجرت یافتند."));
bodyChildren.push(body("نتیجهٔ نهایی: هر ۱۶ تست تعریف‌شده پاس شد، داشبورد جدید با نمودار سه‌سری (Legend و Tooltip)، فیلتر تاریخ تهران، تفکیک ربات و خروجی CSV در مرورگر راستی‌آزمایی شد و کل تغییرات در یک کامیت مستند ثبت گردید."));

/* ─── ۲) معماری و مدل داده ─── */
bodyChildren.push(heading("۲. معماری و مدل دادهٔ جدید PageVisit", HeadingLevel.HEADING_1));
bodyChildren.push(body("مدل PageVisit در اسکیمای Prisma از شش فیلد قدیمی به یازده فیلد جدید ارتقا یافت. جدول زیر فیلدهای جدید و نقش هر یک را نشان می‌دهد:"));
bodyChildren.push(faTable(
  ["فیلد", "نوع", "شرح"],
  [
    ["path", "String", "مسیر نرمال صفحه — مثل programs/damavand-south یا رشتهٔ خالی برای خانه"],
    ["visitorId", "String", "شناسهٔ بازدیدکننده از کوکی alenord_vid — مبنای شمارش یکتا"],
    ["sessionId", "String", "شناسهٔ نشست از کوکی alenord_sid — پنجرهٔ ۳۰ دقیقه‌ای"],
    ["userId / actor", "String", "عضو واردشده و نام نمایشی او؛ خالی = «مهمان»"],
    ["isBot", "Boolean", "ربات/خزنده بودن — مبنای تفکیک ترافیک ربات"],
    ["device", "String", "دسکتاپ / موبایل / تبلت / نامشخص — تحلیل‌شده از User-Agent"],
    ["browser", "String", "کروم / فایرفاکس / سافاری / اِج / … / ربات / سایر"],
    ["referrer", "String", "direct / internal / legacy / دامنهٔ ارجاع‌دهنده (فقط hostname)"],
    ["createdAt", "DateTime", "زمان ثبت به‌صورت epoch-milliseconds در SQLite"],
  ]
));
bodyChildren.push(body("پنج ایندکس جدید ([createdAt]، [path, createdAt]، [visitorId, createdAt]، [sessionId]، [isBot, createdAt]) ساخته شد تا همهٔ کوئری‌های گزارش از ایندکس استفاده کنند. ایندکس قدیمی userId حذف شد چون شمارش یکتا دیگر مبتنی بر حساب کاربری نیست.", { after: 200 }));

/* ─── ۳) حریم خصوصی ─── */
bodyChildren.push(heading("۳. حریم خصوصی — حذف کامل IP خام", HeadingLevel.HEADING_1));
bodyChildren.push(body("اصول طراحی «حریم خصوصی اول» در تمام لایه‌ها اعمال شد. در نسخهٔ قبلی، IP خام و User-Agent خامِ هر بازدید در دیتابیس ذخیره می‌شد؛ هر دو ستون در این نسخه حذف شدند و چنین داده‌ای دیگر در هیچ مسیری ثبت نمی‌گردد:"));
bodyChildren.push(bullet("IP کلاینت فقط به‌صورت گذرا برای محدودساز نرخ (۱۲۰ درخواست در دقیقه، حافظهٔ فرّار) استفاده می‌شود و هرگز روی دیسک نمی‌نشیند."));
bodyChildren.push(bullet("User-Agent در لحظهٔ ثبت تحلیل و فقط برچسب نهایی آن (نوع دستگاه و مرورگر و ربات بودن) ذخیره می‌شود؛ خودِ رشتهٔ خام دور ریخته می‌شود."));
bodyChildren.push(bullet("از referrer فقط «نام میزبان» (مثل google.com) ارسال و ذخیره می‌شود — مسیر و کوئری‌استرینگ هرگز از مرورگر خارج نمی‌شود."));
bodyChildren.push(bullet("داده‌های تاریخی ۱۳۰ ردیفی با شبه‌نام‌گذاری HMAC-SHA256 نمک‌دار (با db/.auth-secret) مهاجرت داده شدند تا یکتایی آماری حفظ شود ولی بازسازی IP ممکن نباشد."));
bodyChildren.push(bullet("جدول پشتیبان مهاجرت (PageVisit_v1_backup) پس از راستی‌آزمایی، برای عدم باقی‌ماندن IP خام در فایل دیتابیس حذف شد؛ تاریخچهٔ git هنوز snapshot های قبل از مهاجرت را دارد."));
bodyChildren.push(bullet("فهرست بازدیدکنندگان در پنل به‌جای IP، فقط هشت نویسهٔ اول شناسهٔ کوکی را نشان می‌دهد (مثل #a1b2c3d4)."));

/* ─── ۴) کوکی‌ها ─── */
bodyChildren.push(heading("۴. شناسهٔ بازدیدکننده و نشست ۳۰ دقیقه‌ای", HeadingLevel.HEADING_1));
bodyChildren.push(body("دو کوکی اول‌شخص در API ثبت بازدید (‎/api/track-visit) تعریف شد که هر دو httpOnly و SameSite=Lax هستند و در حالت production فلگ Secure می‌گیرند:"));
bodyChildren.push(faTable(
  ["کوکی", "عمر", "کارکرد"],
  [
    ["alenord_vid", "۴۰۰ روز (سقف قانونی IETF 6265bis)", "شناسهٔ پایدار بازدیدکننده — مبنای شمارش یکتا؛ مستقل از IP و تعویض شبکه"],
    ["alenord_sid", "۱۸۰۰ ثانیه — لغزنده", "شناسهٔ نشست؛ هر بازدید داخل پنجره، عمرش را دوباره به ۳۰ دقیقه تمدید می‌کند"],
  ]
));
bodyChildren.push(body("منطق نشست: اگر بازدیدکننده بیش از ۳۰ دقیقه غیرفعال بماند، کوکی نشست منقضی می‌شود و بازدید بعدی نشست تازه‌ای می‌گیرد — همان تعریف استاندارد Google Analytics. مقادیر هر دو کوکی، UUID تصادفی ۳۲ نویسه‌ای hex است و اعتبارسنجی می‌شود؛ مقدار نامعتبر مانند نبودِ کوکی تلقّی شده و شناسهٔ تازه صادر می‌گردد.", { after: 200 }));

/* ─── ۵) ربات‌ها ─── */
bodyChildren.push(heading("۵. تشخیص و تفکیک ربات‌ها", HeadingLevel.HEADING_1));
bodyChildren.push(body("تابع isVisitBot در ماژول visit-agent با بیش از ۳۵ الگوی شناخته‌شده، خزنده‌ها و کلاینت‌های خودکار را تشخیص می‌دهد: خانوادهٔ bot/spider/crawler (Googlebot، Bingbot، AhrefsBot، …)، ابزارهای خط فرمان و کتابخانه‌ای (curl، wget، python-requests، okhttp، axios، …) و مرورگرهای headless (Puppeteer، Playwright، PhantomJS، HeadlessChrome)."));
bodyChildren.push(body("مرورگرهای درون‌برنامه‌ای که انسان واقعی از آن‌ها استفاده می‌کند (واتس‌اپ، تلگرام، اینستاگرام) عمداً ربات شمرده نمی‌شوند تا آمار انسانی متورم نشود. ردیف‌های ربات با isBot=true ثبت می‌شوند و در پنل سه حالت نمایش وجود دارد: «بدون ربات‌ها» (پیش‌فرض)، «شامل ربات‌ها» و «فقط ربات‌ها». به ربات‌ها کوکی داده نمی‌شود و شناسهٔ پایدارشان هش User-Agent است (‎bot:sha256…‎) تا یک رباتِ تکرارشونده، یک بازدیدکننده شمرده شود نه میلیون‌ها."));
bodyChildren.push(body("در راستی‌آزمایی مرورگر، مرورگر headless خودکار دقیقاً درست تشخیص و در حالت «فقط ربات‌ها» به‌صورت جداگانه نمایش داده شد (۹۳ ردیف ربات = ۹۱ ردیف تاریخی + ۲ بازدید مرورگر تست)."));

/* ─── ۶) منبع ورود ─── */
bodyChildren.push(heading("۶. ثبت منبع ورود (Referrer)", HeadingLevel.HEADING_1));
bodyChildren.push(body("ردیاب سمت کلاینت در هر بازدید فقط نام میزبان document.referrer را ارسال می‌کند و تابع parseVisitReferrer سمت سرور آن را دسته‌بندی می‌کند: «ورود مستقیم» (بدون referrer — بوکمارک یا تایپ مستقیم)، «ناوبری داخل سایت» (دامنهٔ خودمان — از آمار منابع کنار گذاشته می‌شود)، دامنهٔ خارجی (مثل google.com یا t.me یا instagram.com) و «دادهٔ قدیمی» برای ردیف‌های مهاجرت‌شده. کارت «منابع ورود» در داشبورد، پربازدیدترین دامنه‌های ارجاع‌دهنده را با تعداد بازدیدکنندهٔ یکتا نشان می‌دهد."));

/* ─── ۷) زمان تهران ─── */
bodyChildren.push(heading("۷. بسته‌بندی روزانه به وقت تهران (DST-Safe)", HeadingLevel.HEADING_1));
bodyChildren.push(body("کتابخانهٔ جدید src/lib/tehran-time.ts تبدیل‌های «روز تقویمی تهران» را متمرکز می‌کند: tehranToday، tehranMidnightUtc (لحظهٔ UTCِ نیمه‌شب تهرانِ یک تاریخ)، tehranDayOf و tehranDayShift. هیچ آفست زمانی هاردکد نشده — همهٔ تبدیل‌ها از Intl با تایم‌زون Asia/Tehran انجام می‌شود تا اگر قوانین ساعت تابستانی ایران تغییر کند، محاسبات خودکار با دیتابیس تایم‌زون سیستم همگام بمانند."));
bodyChildren.push(body("گزارش‌ها بر اساس روز تهران بسته‌بندی می‌شوند نه UTC — یعنی «امروز» و «۷ روز اخیر» دقیقاً از نیمه‌شب رسمی تهران آغاز می‌شوند و شمارش امروزِ پنل تا همین لحظه به‌روز است. تست T8 و T9 به‌ترتیب صحت آفست +۳:۳۰ زمستانی و سازگاری نیمه‌شب تابستانی با Intl را تأیید کردند."));

/* ─── ۸) کوئری‌های تجمیعی ─── */
bodyChildren.push(heading("۸. کوئری‌های تجمیعی — رفع محدودیت ۵۰ هزار رکورد", HeadingLevel.HEADING_1));
bodyChildren.push(body("نسخهٔ قبلی تا ۵۰ هزار ردیف خام را select کرده و در جاوااسکریپت تجمیع می‌کرد؛ با رشد ترافیک، هم حافظه و هم زمان پاسخ به مشکل می‌خورد و آمار از مرز ۵۰ هزار رکورد به بعد ناقص می‌شد. در نسخهٔ جدید تمام تجمیع‌ها با COUNT، COUNT DISTINCT و GROUP BY در خود SQLite انجام می‌شود:"));
bodyChildren.push(bullet("جمع کل بازه (بازدید صفحه، یکتا، نشست، عضو/میهمان یکتا) با یک کوئری تجمیعی."));
bodyChildren.push(bullet("سری روزانه: ابتدا گروه‌بندی ساعتی در UTC (حداکثر ۲۴×N سطر)، سپس تاش هر ساعت به روز تهران با Intl — خروجی با تعداد «جفت‌های متمایز» رشد می‌کند نه تعداد ردیف‌های خام."));
bodyChildren.push(bullet("یکتایی روزانه از جفت‌های (ساعت × بازدیدکننده × نشست) متمایز ساخته می‌شود — یک ربات با یک میلیون درخواست در یک ساعت فقط یک ردیف تجمیع است."));
bodyChildren.push(bullet("صفحات پربازدید، دستگاه‌ها، مرورگرها و منابع ورود هرکدام با یک GROUP BY جدا و سقف خروجی مشخص (۱۲ و ۸ ردیف)."));
bodyChildren.push(bullet("فهرست بازدیدکنندگان: پیش‌فرتِش SQL روی visitorId (۱۵ نفر برتر) و کوئری جزئیات فقط برای همان ۱۵ شناسه."));
bodyChildren.push(bullet("بازهٔ گزارش با from/to دلخواه (تقویم تهران، سقف ۳۶۶ روز) یا انتخاب سریع امروز/۷/۳۰/۹۰ روز."));

/* ─── ۹) داشبورد و CSV ─── */
bodyChildren.push(heading("۹. داشبورد پنل و خروجی CSV", HeadingLevel.HEADING_1));
bodyChildren.push(body("تب «بازدیدهای سایت» در بخش گزارش فعالیت‌های پنل مدیریت کاملاً بازطراحی شد. عناصر جدید:"));
bodyChildren.push(bullet("چهار کارت شاخص: بازدید صفحه، بازدیدکنندهٔ یکتا، نشست‌ها (با میانگین صفحه در هر نشست) و ربات‌ها."));
bodyChildren.push(bullet("نوار «امروز (تهران)» با آمار زندهٔ امروز و تفکیک عضو/میهمان یکتا."));
bodyChildren.push(bullet("نمودار روزانهٔ سه‌سری با Legend و Tooltip فارسی: بازدیدکنندهٔ یکتا (آبی)، نشست (سبز) و بازدید صفحه (خط‌چین خاکستری)."));
bodyChildren.push(bullet("کارت‌های دستگاه، مرورگر، صفحات پربازدید، منابع ورود و فهرست بازدیدکنندگان اخیر با چیپ‌های دستگاه/مرورگر/صفحه و برچسب «ربات»."));
bodyChildren.push(bullet("فیلتر سه‌حالتهٔ ربات و فیلتر بازهٔ زمانی (سریع + بازهٔ دلخواه با انتخابگر تاریخ) و دکمهٔ بروزرسانی."));
bodyChildren.push(bullet("دکمهٔ دانلود CSV: سری روزانهٔ همان فیلترهای جاری را با BOM (برای نمایش درست فارسی در اکسل)، سرستون فارسی و سطر جمع کل برمی‌گرداند (نام فایل visit-report-<از>_<تا>.csv)."));

/* ─── ۱۰) مهاجرت ─── */
bodyChildren.push(heading("۱۰. مهاجرت داده و بازگشت‌پذیری", HeadingLevel.HEADING_1));
bodyChildren.push(body("مهاجرت با اسکریپت مستند scripts/migrate-visit-analytics.mjs انجام شد که کاملاً idempotent است (اجرای چندباره بی‌اثر) و تمام مراحل را در سرآیند مستند می‌کند:"));
bodyChildren.push(bullet("گام ۱ — افزودن شش ستون جدید با ALTER TABLE (بدون از دست رفتن هیچ ردیفی)."));
bodyChildren.push(bullet("گام ۲ — استخراج device/browser/isBot از User-Agent قدیمی با همان توابع runtime (import مستقیم از src/lib/visit-agent.ts) تا آمار گذشته و آینده هم‌خوان بمانند."));
bodyChildren.push(bullet("گام ۳ — شبه‌نام‌گذاری بازدیدکننده‌های تاریخی: هش نمک‌دارِ userId (اعضا) یا IP (میهمانان)؛ ردیف‌های بی‌هویت هرکدام یک بازدیدکنندهٔ مجزا."));
bodyChildren.push(bullet("گام ۴ — نشست تاریخی = همان شناسهٔ بازدیدکننده (بازسازی نشست گذشته ممکن نیست؛ هر بازدیدکنندهٔ قدیمی دقیقاً یک نشست شمرده می‌شود — مستند و صادقانه)."));
bodyChildren.push(bullet("گام ۵ — حذف ستون‌های ip و userAgent با prisma db push پس از استخراج کامل داده‌ها."));
bodyChildren.push(body("نتیجهٔ مهاجرت: ۱۳۰ ردیف، ۴ بازدیدکنندهٔ یکتای تاریخی، ۹۱ ردیف ربات شناسایی و منتقل شد. snapshot کامل جدول قدیمی (PageVisit_v1_backup) برای بازگشت‌پذیری گرفته شد و پس از تأیید صحت آمار و تست‌ها، به دلیل نگه‌داشتن IP خام حذف گردید؛ بازگشت اضطراری همچنان از طریق تاریخچهٔ git (اسنپ‌شات‌های ساعتی دیتابیس) ممکن است. دو اسکریپت تست بکاپ/ریستور قدیمی (phase2_backup_cycle.ts و test-restore-roundtrip.ts) نیز با اسکیمای جدید هماهنگ شدند."));

/* ─── ۱۱) تست‌ها ─── */
bodyChildren.push(heading("۱۱. تست‌ها و نتیجهٔ نهایی", HeadingLevel.HEADING_1));
bodyChildren.push(body("مجموعهٔ ۱۶ تست مشخص در scripts/visit-analytics-test.mjs نوشته و اجرا شد — هر ۱۶ تست موفق:"));
bodyChildren.push(faTable(
  ["#", "تست", "نتیجه"],
  [
    ["T1", "تفکیک دستگاه: تبلت/موبایل (iPad، iPhone، Android)", "✓"],
    ["T2", "تفکیک دستگاه: دسکتاپ (Windows NT، Macintosh)", "✓"],
    ["T3", "مرورگر اِج قبل از کروم (Edg/)", "✓"],
    ["T4", "مرورگر سامسونگ قبل از کروم (SamsungBrowser)", "✓"],
    ["T5", "isVisitBot: Googlebot درست، کروم/آیفون غلط", "✓"],
    ["T6", "isVisitBot: curl / python-requests / HeadlessChrome", "✓"],
    ["T7", "منبع ورود: خالی/داخلی/خارجی/قدیمی", "✓"],
    ["T8", "نیمه‌شب تهران زمستان = 2026-11-03T20:30:00Z", "✓"],
    ["T9", "نیمه‌شب تهران تابستان — سازگار با Intl", "✓"],
    ["T10", "جابه‌جایی روز شمسی + پرش سال + مرز ساعت", "✓"],
    ["T11", "ثبت بازدید انسانی: فلگ‌ها، تحلیل‌ها، کوکی‌ها، نبود ستون IP", "✓"],
    ["T12", "پیوستگی بازدیدکننده و نشست در درخواست دوم", "✓"],
    ["T13", "ربات: ثبت isBot=1، بدون کوکی، شناسهٔ پایدار هش UA", "✓"],
    ["T14", "مستثنا بودن مسیر پنل مدیریت (cgpanel)", "✓"],
    ["T15", "گزارش ادمین: 401 بدون احراز + ساختار کامل + بازهٔ ۷ روزه", "✓"],
    ["T16", "CSV: BOM، سرستون فارسی، بازهٔ دلخواه، سطر جمع", "✓"],
  ]
));
bodyChildren.push(body("راستی‌آزمایی مرورگر نیز انجام شد: بازدید واقعی از سایت ثبت شد، مرورگر headless به‌درستی «ربات» تشخیص داده شد، نشست ادمین پنل باز و داشبورد با دادهٔ واقعی رندر شد، فیلتر ربات و بازهٔ دلخواه و لینک CSV بررسی و از داشبورد تمام‌صفحه اسکرین‌شات تهیه و با مدل بینایی کنترل شد (نبود هم‌پوشانی، متن شکسته، مقدار undefined/NaN). داده‌های دموی تست بصری پس از تأیید پاک‌سازی شدند.", { after: 160 }));
bodyChildren.push(body("فایل‌های تغییر‌یافته و جدید در یک کامیت ثبت شدند: اسکیمای Prisma، دو API مسیر (track-visit و admin/visits)، دو کتابخانه (visit-agent و tehran-time جدید)، ردیاب کلاینت، تب logs پنل، سه اسکریپت (مهاجرت، تست ۱۶گانه، دموی seed) و دو اسکریپت بکاپ هماهنگ‌شده. بستهٔ سورس نهایی (zip) نیز با همین وضعیت بازسازی شده است."));

/* ═════════════════ سند ═════════════════ */

const pageFooter = new Footer({
  children: [new Paragraph({
    alignment: AlignmentType.CENTER,
    children: [new TextRun({ children: [PageNumber.CURRENT], size: 18, font: FA, color: P.secondary })],
  })],
});

const doc = new Document({
  creator: "آلپ نوردان تهران",
  title: "گزارش نهایی تحلیل بازدید سایت — نسخهٔ ۲",
  styles: {
    default: {
      document: {
        run: { font: FA, size: 22, color: P.body },
        paragraph: { spacing: { line: 312 } },
      },
    },
  },
  features: { updateFields: true },
  sections: [
    // ─── جلد (بدون حاشیه) ───
    {
      properties: { page: { margin: { top: 0, bottom: 0, left: 0, right: 0 } } },
      children: [cover],
    },
    // ─── فهرست (شماره‌گذاری رومی) ───
    {
      properties: {
        type: SectionType.NEXT_PAGE,
        page: { margin: { top: 1440, bottom: 1440, left: 1701, right: 1417 }, pageNumbers: { start: 1, formatType: NumberFormat.LOWER_ROMAN } },
      },
      footers: { default: pageFooter },
      children: tocSection,
    },
    // ─── بدنه (شماره‌گذاری از ۱) ───
    {
      properties: {
        type: SectionType.NEXT_PAGE,
        page: { margin: { top: 1440, bottom: 1440, left: 1701, right: 1417 }, pageNumbers: { start: 1, formatType: NumberFormat.DECIMAL } },
      },
      footers: { default: pageFooter },
      children: bodyChildren,
    },
  ],
});

Packer.toBuffer(doc).then((buf) => {
  const out = "download/گزارش-نهایی-تحلیل-بازدید-سایت.docx";
  fs.writeFileSync(out, buf);
  console.log("✓ ساخته شد:", out, `(${Math.round(buf.length / 1024)} KB)`);
});
