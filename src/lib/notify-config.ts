import { db } from "@/lib/db";

/**
 * پیکربندی «نوع ارسال پیام‌ها» — رجیستری همهٔ اعلان‌های سایت.
 *
 * هر نوع اعلان (خوش‌آمدگویی، لغو برنامه، تغییر تاریخ، وضعیت ثبت‌نام، …)
 * اینجا تعریف می‌شود: کانال‌های پیش‌فرض (اعلان صندوق / پیامک / ایمیل /
 * تلگرام / بله)، قالب متنی هر کانال و متغیرهای قابل استفاده.
 *
 * ذخیره‌سازی: سطر Setting با کلید «notifyConfig» — JSON پراکنده
 * ({ [typeKey]: { channels?, templates? } }) که روی پیش‌فرض‌ها merge
 * می‌شود؛ و سطر «emailTemplate» برای قالب HTML ایمیل.
 *
 * قالب‌ها با متغیرهای فارسی آکولاددار پر می‌شوند: {نام_کوچک}، {نام_برنامه}…
 * متغیرهای سراسری که همیشه در دسترس‌اند: {نام_گروه} و {تاریخ_حال}.
 */

/* ── انواع و اینترفیس‌ها ── */

export interface NotifyChannels {
  /** اعلان صندوق (زنگولهٔ سایت) */
  inbox: boolean;
  sms: boolean;
  email: boolean;
  telegram: boolean;
  bale: boolean;
}

export interface NotifyTemplates {
  /** عنوان اعلان صندوق و موضوع پایهٔ ایمیل */
  title: string;
  /** متن اعلان صندوق و بدنهٔ پایهٔ ایمیل */
  body: string;
  /** متن پیامک — شمارش بخش بر اساس قاعدهٔ ۷۰/۶۷ نویسهٔ فارسی */
  sms: string;
}

export type NotifyAudience = "user" | "admins";
export type NotifyGroup = "member" | "admin" | "security";

export interface NotifyTypeDef {
  key: string;
  label: string;
  desc: string;
  audience: NotifyAudience;
  group: NotifyGroup;
  channels: NotifyChannels;
  templates: NotifyTemplates;
  /** متغیرهای قابل استفاده در قالب‌های همین نوع (بدون آکولاد) */
  vars: string[];
  /** پیام امنیتی (کد ورود/تایید) — کانال‌ها همیشه روشن و غیرقابل‌تغییر */
  lockedChannels?: boolean;
}

/* ── متغیرهای سراسری — در هر قالبی قابل استفاده‌اند ── */

export const GLOBAL_NOTIFY_VARS = ["نام_گروه", "تاریخ_حال"];

/* ── قالب پیش‌فرض ایمیل — HTML راست‌به‌چپ با هدر سبز جنگلی ── */

export const DEFAULT_EMAIL_TEMPLATE = `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f2efe6;font-family:Tahoma,'Segoe UI',Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f2efe6;padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e3ded0;">
        <tr><td style="background:#2D5016;padding:22px 28px;text-align:center;">
          <div style="color:#ffffff;font-size:20px;font-weight:bold;letter-spacing:0.5px;">{نام_گروه}</div>
        </td></tr>
        <tr><td style="padding:28px;">
          <h2 style="margin:0 0 14px;color:#2D5016;font-size:18px;line-height:1.8;">{عنوان}</h2>
          <div style="color:#3f3f46;font-size:14px;line-height:2.1;white-space:pre-line;">{متن}</div>
        </td></tr>
        <tr><td style="background:#f7f5ee;padding:16px 28px;text-align:center;color:#8a8a8a;font-size:12px;line-height:1.9;">
          این پیام به‌صورت خودکار از سوی {نام_گروه} ارسال شده است.
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

/* ── رجیستری انواع اعلان ── */

const noBots = { telegram: false, bale: false } as const;

export const NOTIFY_TYPES: NotifyTypeDef[] = [
  /* ── الف) اعلان‌های کاربران ── */
  {
    key: "welcome",
    label: "خوش‌آمدگویی کاربر جدید",
    desc: "به‌محض ثبت‌نام در سایت یا ساخت حساب از پنل، در صندوق اعلانات کاربر تازه‌وارد می‌نشیند.",
    audience: "user",
    group: "member",
    channels: { inbox: true, sms: false, email: false, ...noBots },
    templates: {
      title: "{نام_کوچک} عزیز، به {نام_گروه} خوش آمدید!",
      body:
        "سلام {نام_کوچک} {نام_خانوادگی} عزیز، حساب شما با موفقیت ساخته شد و از این پس عضو خانوادهٔ {نام_گروه} هستید.\n" +
        "برنامه‌های کوهنوردی، هشدارهای هواشناسی و اطلاعیه‌های گروه از طریق زنگولهٔ اعلانات (بالا کنار پروفایل) به شما می‌رسد.\n" +
        "پیشنهاد می‌کنیم پروفایل خود را کامل کنید، مدارک لازم را بارگذاری کنید و برنامه‌های پیش‌رو را ببینید. حضور شما برای ما ارزشمند است — قله‌ها منتظر شما هستند!",
      sms: "{نام_گروه}: {نام_کوچک} عزیز، خوش آمدید! حساب شما ساخته شد. قله‌ها منتظر شما هستند.",
    },
    vars: ["نام_کوچک", "نام_خانوادگی"],
  },
  {
    key: "program-open",
    label: "شروع ثبت‌نام برنامه",
    desc: "وقتی وضعیت برنامه «در حال ثبت‌نام» می‌شود، به کاربرانی که در حالت «به‌زودی» درخواست اطلاع‌رسانی داده بودند خبر می‌رود.",
    audience: "user",
    group: "member",
    channels: { inbox: true, sms: true, email: true, ...noBots },
    templates: {
      title: "شروع ثبت‌نام: «{نام_برنامه}»",
      body:
        "ثبت‌نام برنامه‌ای که درخواست اطلاع‌رسانی آن را داده بودید آغاز شد — برای ثبت‌نام و دیدن جزئیات به صفحهٔ برنامه مراجعه کنید.\n" +
        "ظرفیت برنامه محدود است و جاها به‌ترتیب ثبت‌نام تکمیل می‌شوند.",
      sms: "{نام_گروه}: ثبت‌نام برنامه «{نام_برنامه}» آغاز شد. برای ثبت‌نام به صفحهٔ برنامه مراجعه کنید.",
    },
    vars: ["نام_کوچک", "نام_برنامه", "لینک_برنامه", "تاریخ_رفت_برنامه"],
  },
  {
    key: "program-capacity",
    label: "بازشدن ظرفیت برنامه",
    desc: "وقتی ظرفیت برنامه‌ای که کاربر در لیست انتظار آن ثبت‌شده آزاد شود (لغو ثبت‌نام یا افزایش ظرفیت)، به او خبر داده می‌شود. اعلان فقط خبر می‌دهد و ظرفیتی رزرو نمی‌کند.",
    audience: "user",
    group: "member",
    channels: { inbox: true, sms: false, email: true, ...noBots },
    templates: {
      title: "ظرفیت برنامهٔ «{نام_برنامه}» باز شد",
      body:
        "ظرفیت برنامهٔ «{نام_برنامه}» که در لیست انتظار آن بودید آزاد شد — در صورت تمایل همین حالا از صفحهٔ برنامه ثبت‌نام کنید.\n" +
        "این اعلان صرفاً جهت اطلاع است و ظرفیتی برای شما رزرو نشده است؛ ثبت‌نام به‌ترتیبِ ثبت درخواست انجام می‌شود.",
      sms: "{نام_گروه}: ظرفیت برنامه «{نام_برنامه}» باز شد. ثبت‌نام به‌ترتیب درخواست است و ظرفیتی رزرو نشده — لطفاً در صورت تمایل از سایت اقدام کنید.",
    },
    vars: ["نام_کوچک", "نام_برنامه", "لینک_برنامه"],
  },
  {
    key: "program-date",
    label: "تغییر تاریخ برنامه",
    desc: "اگر تاریخ حرکت یا برگشت برنامه‌ای که کاربران در آن ثبت‌نام کرده‌اند تغییر کند، به ثبت‌نام‌شده‌های فعال اطلاع داده می‌شود.",
    audience: "user",
    group: "member",
    channels: { inbox: true, sms: true, email: true, ...noBots },
    templates: {
      title: "تغییر تاریخ برنامهٔ «{نام_برنامه}»",
      body:
        "تاریخ اجرای برنامهٔ «{نام_برنامه}» تغییر کرد — تاریخ جدید حرکت: {تاریخ_رفت_برنامه}.\n" +
        "ثبت‌نام شما معتبر است و نیازی به اقدام جدید نیست؛ در صورت عدم امکان حضور، می‌توانید از صفحهٔ برنامه انصراف دهید.",
      sms: "{نام_گروه}: تاریخ برنامه «{نام_برنامه}» به {تاریخ_رفت_برنامه} تغییر کرد. ثبت‌نام شما معتبر است.",
    },
    vars: ["نام_کوچک", "نام_برنامه", "تاریخ_رفت_برنامه", "تاریخ_برگشت_برنامه", "کدپیگیری_رزرو_کاربر", "لینک_برنامه"],
  },
  {
    key: "program-date-waitlist",
    label: "تغییر تاریخ برنامه (لیست انتظار)",
    desc: "اگر تاریخ برنامه‌ای که کاربر در لیست انتظار آن ثبت شده تغییر کند، به او اطلاع داده می‌شود — متن جدا از پیام ثبت‌نام‌شده‌ها (لیست‌انتظاری هنوز ثبت‌نام نکرده است).",
    audience: "user",
    group: "member",
    channels: { inbox: true, sms: true, email: true, ...noBots },
    templates: {
      title: "تغییر تاریخ برنامهٔ «{نام_برنامه}»",
      body:
        "تاریخ اجرای برنامهٔ «{نام_برنامه}» که در لیست انتظار آن هستید تغییر کرد — تاریخ جدید حرکت: {تاریخ_رفت_برنامه}.\n" +
        "ظرفیت برنامه محدود است و به‌ترتیب ثبت‌نام تکمیل می‌شود؛ در صورت تمایل به شرکت، از صفحهٔ برنامه اقدام کنید.",
      sms: "{نام_گروه}: تاریخ برنامه «{نام_برنامه}» به {تاریخ_رفت_برنامه} تغییر کرد. در صورت تمایل از صفحهٔ برنامه اقدام کنید.",
    },
    vars: ["نام_برنامه", "تاریخ_رفت_برنامه", "تاریخ_برگشت_برنامه", "لینک_برنامه"],
  },
  {
    key: "program-cancel",
    label: "لغو برنامه",
    desc: "وقتی وضعیت برنامه به «لغو شده» تغییر می‌کند، به ثبت‌نام‌شده‌های فعال و درخواست‌دهنده‌های اطلاع‌رسانی خبر می‌رود و ثبت‌نام‌ها لغو می‌شوند.",
    audience: "user",
    group: "member",
    channels: { inbox: true, sms: true, email: false, ...noBots },
    templates: {
      title: "لغو برنامهٔ «{نام_برنامه}»",
      body:
        "برنامهٔ «{نام_برنامه}» لغو شد؛ ثبت‌نام شما (کد پیگیری {کدپیگیری_رزرو_کاربر}) لغو گردید.\n" +
        "پشتیبانی گروه در صورت نیاز با شما هماهنگ می‌کند. برای برنامه‌های جایگزین می‌توانید به صفحهٔ برنامه‌ها سر بزنید.",
      sms: "همنورد {نام_کوچک} عزیز! برنامه {نام_برنامه}، لغو گردید. با سپاس {نام_گروه}",
    },
    vars: ["نام_کوچک", "نام_خانوادگی", "نام_برنامه", "کدپیگیری_رزرو_کاربر", "لینک_برنامه"],
  },
  {
    key: "program-cancel-requesters",
    label: "لغو برنامه (درخواست‌دهنده‌های اطلاع‌رسانی)",
    desc: "وقتی برنامه‌ای لغو می‌شود، به کاربرانی که «خبرم کن» یا «لیست انتظار» آن را درخواست کرده بودند خبر می‌رود — بدون کد پیگیری و نام کوچک (ثبت‌نامی ندارند).",
    audience: "user",
    group: "member",
    channels: { inbox: true, sms: true, email: false, ...noBots },
    templates: {
      title: "لغو برنامهٔ «{نام_برنامه}»",
      body:
        "برنامهٔ «{نام_برنامه}» که درخواست اطلاع‌رسانی آن را داده بودید لغو شد.\n" +
        "برای برنامه‌های جایگزین می‌توانید به صفحهٔ برنامه‌ها سر بزنید.",
      sms: "{نام_گروه}: برنامه {نام_برنامه} لغو گردید. با سپاس",
    },
    vars: ["نام_برنامه", "لینک_برنامه"],
  },
  {
    key: "booking-status",
    label: "تغییر وضعیت ثبت‌نام (تایید/رد)",
    desc: "وقتی مدیر وضعیت ثبت‌نام کاربر را در برنامه‌ای تغییر دهد (تاییدشده، در حال بررسی یا لغوشده)، به کاربر اطلاع داده می‌شود.",
    audience: "user",
    group: "member",
    channels: { inbox: true, sms: true, email: true, ...noBots },
    templates: {
      title: "وضعیت ثبت‌نام «{نام_برنامه}»: {وضعیت_رزرو_کاربر}",
      body:
        "وضعیت ثبت‌نام شما در برنامهٔ «{نام_برنامه}» (کد پیگیری {کدپیگیری_رزرو_کاربر}) توسط مدیریت به «{وضعیت_رزرو_کاربر}» تغییر کرد.\n" +
        "تاریخ حرکت برنامه: {تاریخ_رفت_برنامه}. برای جزئیات و اقدامات بیشتر (پرداخت، انصراف، همراهان) به صفحهٔ برنامه مراجعه کنید.",
      sms: "{نام_گروه}: وضعیت ثبت‌نام شما در برنامه «{نام_برنامه}»: {وضعیت_رزرو_کاربر} (کد پیگیری {کدپیگیری_رزرو_کاربر}).",
    },
    vars: ["نام_کوچک", "نام_برنامه", "وضعیت_رزرو_کاربر", "کدپیگیری_رزرو_کاربر", "تاریخ_رفت_برنامه", "لینک_برنامه"],
  },
  {
    key: "comment-status",
    label: "تایید/رد دیدگاه کاربر",
    desc: "وقتی دیدگاه کاربر روی گزارش یا مقاله‌ای توسط مدیریت تایید یا رد شود، به نویسندهٔ دیدگاه اطلاع داده می‌شود.",
    audience: "user",
    group: "member",
    channels: { inbox: true, sms: false, email: false, ...noBots },
    templates: {
      title: "دیدگاه شما {وضعیت_دیدگاه} شد",
      body:
        "دیدگاه شما روی «{نام_محتوا}» توسط مدیریت {وضعیت_دیدگاه} شد.\n" +
        "از همراهی شما در غنی‌تر شدن محتوای سایت سپاسگزاریم — دیدگاه‌های شما تجربهٔ کاربران بعدی را بهتر می‌کند.",
      sms: "",
    },
    vars: ["نام_کوچک", "وضعیت_دیدگاه", "نام_محتوا"],
  },
  {
    key: "doc-sent",
    label: "مدرک ارسالی برای کاربر",
    desc: "وقتی مدیر از پنل کاربران مدرکی (مثل گواهی یا کارت عضویت) برای حساب کاربر می‌فرستد.",
    audience: "user",
    group: "member",
    channels: { inbox: true, sms: false, email: false, ...noBots },
    templates: {
      title: "مدرک «{نام_مدرک}» برای شما ارسال شد",
      body: "مدیریت گروه مدرک «{نام_مدرک}» را برای حساب شما ارسال کرد — از پروفایل، بخش مدارک، قابل دریافت است.",
      sms: "",
    },
    vars: ["نام_کوچک", "نام_مدرک"],
  },
  {
    key: "booking-reminder",
    label: "یادآور صعود (۸ ساعت قبل)",
    desc: "هشت ساعت پیش از شروع برنامه، به ثبت‌نام‌شده‌های فعال یادآوری ارسال می‌شود (خودکار، هر روز).",
    audience: "user",
    group: "member",
    channels: { inbox: true, sms: true, email: false, ...noBots },
    templates: {
      title: "یادآور صعود: «{نام_برنامه}»",
      body:
        "برنامهٔ «{نام_برنامه}» به‌زودی ({تاریخ_رفت_برنامه}) آغاز می‌شود.\n" +
        "این یادآوری برای آمادگی بیشتر شماست — مدارک، تجهیزات و آب‌وغذای خود را از قبل آماده کنید. کد پیگیری ثبت‌نام: {کدپیگیری_رزرو_کاربر}.",
      sms: "یادآوری {نام_گروه}: برنامهٔ «{نام_برنامه}» {تاریخ_رفت_برنامه} آغاز می‌شود. کد پیگیری: {کدپیگیری_رزرو_کاربر}",
    },
    vars: ["نام_کوچک", "نام_برنامه", "تاریخ_رفت_برنامه", "کدپیگیری_رزرو_کاربر"],
  },
  {
    key: "admin-broadcast",
    label: "پیام دستی مدیر به کاربران",
    desc: "همان باکس «ارسال پیام به کاربران» بالای همین صفحه — متن و مخاطب را خودتان انتخاب می‌کنید؛ این تنظیمات فقط پیش‌فرض کانال‌های همراه آن است.",
    audience: "user",
    group: "member",
    channels: { inbox: true, sms: false, email: false, ...noBots },
    templates: {
      title: "",
      body: "",
      sms: "",
    },
    vars: [],
  },
  /* ── ب) اعلان‌های مدیران ── */
  {
    key: "booking-new",
    label: "ثبت‌نام جدید",
    desc: "هر بار کاربری در برنامه‌ای ثبت‌نام می‌کند، به مدیران پنل اطلاع داده می‌شود.",
    audience: "admins",
    group: "admin",
    channels: { inbox: true, sms: false, email: false, ...noBots },
    templates: {
      title: "ثبت‌نام جدید در «{نام_برنامه}»",
      body: "{نام_کاربر} — {تعداد_نفر} نفر (کد پیگیری {کدپیگیری_رزرو_کاربر})",
      sms: "{نام_گروه}: ثبت‌نام جدید در برنامه «{نام_برنامه}» — {نام_کاربر} ({تعداد_نفر} نفر، کد {کدپیگیری_رزرو_کاربر}).",
    },
    vars: ["نام_کاربر", "نام_برنامه", "تعداد_نفر", "کدپیگیری_رزرو_کاربر"],
  },
  {
    key: "waitlist-new",
    label: "درخواست ثبت‌نام (برنامه: تکمیل ظرفیت)",
    desc: "وقتی کاربری در برنامهٔ «تکمیل ظرفیت» روی «ثبت در لیست انتظار» می‌زند، به مدیران اطلاع داده می‌شود (پیامک پیش‌فرض روشن).",
    audience: "admins",
    group: "admin",
    channels: { inbox: true, sms: true, email: false, ...noBots },
    templates: {
      title: "درخواست لیست انتظار: «{نام_برنامه}»",
      body: "{نام_کاربر} ({تعداد_نفر} نفر{وضعیت_خودرو}{توضیحات}) در لیست انتظار «{نام_برنامه}» ثبت شد — موبایل: {موبایل_کاربر}",
      sms: "{نام_گروه}: درخواست لیست انتظار «{نام_برنامه}» — {نام_کاربر}، {تعداد_نفر} نفر، {موبایل_کاربر}{وضعیت_خودرو}",
    },
    vars: ["نام_برنامه", "نام_کاربر", "موبایل_کاربر", "تعداد_نفر", "وضعیت_خودرو", "توضیحات", "لینک_پنل"],
  },
  {
    key: "notify-request-new",
    label: "درخواست ثبت‌نام (برنامه: به‌زودی)",
    desc: "وقتی کاربری در برنامهٔ «به‌زودی» روی «خبرم کن» می‌زند، به مدیران اطلاع داده می‌شود (پیامک پیش‌فرض خاموش).",
    audience: "admins",
    group: "admin",
    channels: { inbox: true, sms: false, email: false, ...noBots },
    templates: {
      title: "درخواست اطلاع از شروع ثبت‌نام: «{نام_برنامه}»",
      body: "{نام_کاربر} می‌خواهد با شروع ثبت‌نام «{نام_برنامه}» مطلع شود — موبایل: {موبایل_کاربر}",
      sms: "{نام_گروه}: {نام_کاربر} درخواست اطلاع از شروع ثبت‌نام «{نام_برنامه}» را دارد ({موبایل_کاربر}).",
    },
    vars: ["نام_برنامه", "نام_کاربر", "موبایل_کاربر", "لینک_پنل"],
  },
  {
    key: "booking-cancelled",
    label: "انصراف از برنامه",
    desc: "وقتی کاربری ثبت‌نام خود را لغو می‌کند، به مدیران اطلاع داده می‌شود (پیامک به شمارهٔ تماس تنظیمات سایت می‌رود).",
    audience: "admins",
    group: "admin",
    channels: { inbox: true, sms: true, email: false, ...noBots },
    templates: {
      title: "انصراف از برنامهٔ «{نام_برنامه}»",
      body: "{نام_کاربر} انصراف داد — {تعداد_نفر} نفر ظرفیت آزاد شد (کد پیگیری {کدپیگیری_رزرو_کاربر}).",
      sms: "{نام_گروه}: {نام_کاربر} ({تعداد_نفر} نفر، کد {کدپیگیری_رزرو_کاربر}) از برنامه «{نام_برنامه}» انصراف داد. ظرفیت آزاد شد.",
    },
    vars: ["نام_کاربر", "نام_برنامه", "تعداد_نفر", "کدپیگیری_رزرو_کاربر"],
  },
  {
    key: "doc-uploaded",
    label: "مدرک جدید برای بررسی",
    desc: "وقتی کاربری مدرکی (مثل تصویر کارت ملی یا بیمه) در پروفایل خود بارگذاری می‌کند، به مدیران اطلاع داده می‌شود.",
    audience: "admins",
    group: "admin",
    channels: { inbox: true, sms: false, email: false, ...noBots },
    templates: {
      title: "مدرک جدید از {نام_کاربر}",
      body: "«{نام_کاربر}» مدرک «{نام_مدرک}» را برای بررسی ارسال کرد.",
      sms: "",
    },
    vars: ["نام_کاربر", "نام_مدرک"],
  },
  {
    key: "wxalert",
    label: "هشدار هواشناسی برنامه",
    desc: "وقتی شرایط جوی قلهٔ یک برنامهٔ فعال از آستانهٔ تنظیم‌شده عبور کند، به مدیران هشدار داده می‌شود.",
    audience: "admins",
    group: "admin",
    channels: { inbox: true, sms: false, email: false, ...noBots },
    templates: {
      title: "هشدار هواشناسی — {نام_برنامه}",
      body: "قلهٔ {نام_قله} — {بازه_زمانی} {تاریخ_هشدار}: {شرایط_هوا}. لطفاً شرایط برنامه را بررسی کنید.",
      sms: "",
    },
    vars: ["نام_برنامه", "نام_قله", "بازه_زمانی", "تاریخ_هشدار", "شرایط_هوا"],
  },
  /* ── ج) پیام‌های امنیتی — قالب قابل ویرایش، کانال همیشه فعال ── */
  {
    key: "otp-login",
    label: "کد ورود یکبارمصرف",
    desc: "کد ۶ رقمی ورود با موبایل — همیشه با پیامک ارسال می‌شود و قابل غیرفعال‌کردن نیست.",
    audience: "user",
    group: "security",
    channels: { inbox: false, sms: true, email: false, ...noBots },
    templates: {
      title: "کد ورود {نام_گروه}",
      body: "کد ورود شما: {کد_تایید}\nاعتبار: {دقیقه_اعتبار} دقیقه. اگر شما این درخواست را نداده‌اید، این پیام را نادیده بگیرید.",
      sms: "کد ورود {نام_گروه}: {کد_تایید}\nاعتبار: {دقیقه_اعتبار} دقیقه",
    },
    vars: ["کد_تایید", "دقیقه_اعتبار"],
    lockedChannels: true,
  },
  {
    key: "phone-verify",
    label: "کد تایید موبایل",
    desc: "کد تایید شمارهٔ موبایل هنگام ثبت‌نام — همیشه با پیامک ارسال می‌شود.",
    audience: "user",
    group: "security",
    channels: { inbox: false, sms: true, email: false, ...noBots },
    templates: {
      title: "کد تایید موبایل {نام_گروه}",
      body: "کد تایید موبایل شما: {کد_تایید} — اعتبار {دقیقه_اعتبار} دقیقه",
      sms: "کد تأیید موبایل {نام_گروه}: {کد_تایید} — اعتبار {دقیقه_اعتبار} دقیقه",
    },
    vars: ["کد_تایید", "دقیقه_اعتبار"],
    lockedChannels: true,
  },
  {
    key: "email-verify",
    label: "کد تایید ایمیل",
    desc: "کد ۶ رقمی تایید ایمیل — همیشه با ایمیل ارسال می‌شود.",
    audience: "user",
    group: "security",
    channels: { inbox: false, sms: false, email: true, ...noBots },
    templates: {
      title: "کد تأیید ایمیل {نام_گروه}",
      body: "کد {طول_کد} رقمی تأیید ایمیل شما: {کد_تایید}\nاعتبار: {دقیقه_اعتبار} دقیقه. اگر شما این درخواست را نداده‌اید، این پیام را نادیده بگیرید.",
      sms: "",
    },
    vars: ["کد_تایید", "دقیقه_اعتبار", "طول_کد"],
    lockedChannels: true,
  },
  {
    key: "password-reset",
    label: "کد بازیابی رمز عبور",
    desc: "کد ۸ رقمی بازیابی رمز عبور — همیشه با ایمیل ارسال می‌شود.",
    audience: "user",
    group: "security",
    channels: { inbox: false, sms: false, email: true, ...noBots },
    templates: {
      title: "کد بازیابی رمز عبور {نام_گروه}",
      body: "کد {طول_کد} رقمی بازیابی رمز عبور شما: {کد_تایید}\nاعتبار: {دقیقه_اعتبار} دقیقه. اگر شما این درخواست را نداده‌اید، این پیام را نادیده بگیرید.",
      sms: "",
    },
    vars: ["کد_تایید", "دقیقه_اعتبار", "طول_کد"],
    lockedChannels: true,
  },
];

export type NotifyTypeKey = (typeof NOTIFY_TYPES)[number]["key"];

/* ── ذخیره‌سازی ── */

const CONFIG_KEY = "notifyConfig";
const EMAIL_TEMPLATE_KEY = "emailTemplate";

/** بخشی که مدیر برای یک نوع ذخیره کرده — روی پیش‌فرض merge می‌شود. */
export interface NotifyTypeOverride {
  channels?: Partial<NotifyChannels>;
  templates?: Partial<NotifyTemplates>;
}

export type NotifyConfigMap = Record<string, NotifyTypeOverride>;

async function readSetting(key: string): Promise<string> {
  try {
    const row = await db.setting.findUnique({ where: { key } });
    return row?.value ?? "";
  } catch {
    return "";
  }
}

/** پیکربندی خام ذخیره‌شدهٔ مدیر (پراکنده). */
export async function getRawNotifyConfig(): Promise<NotifyConfigMap> {
  const raw = await readSetting(CONFIG_KEY);
  try {
    const v = JSON.parse(raw);
    if (v && typeof v === "object" && !Array.isArray(v)) return v as NotifyConfigMap;
  } catch {
    /* دادهٔ خراب → پیش‌فرض‌ها */
  }
  return {};
}

/** تعریف‌های کامل = پیش‌فرض‌ها + بازنویسی مدیر. */
export function mergeNotifyTypes(map: NotifyConfigMap): NotifyTypeDef[] {
  return NOTIFY_TYPES.map((t) => {
    const o = map[t.key];
    if (!o) return t;
    return {
      ...t,
      channels: { ...t.channels, ...(o.channels ?? {}) },
      templates: { ...t.templates, ...(o.templates ?? {}) },
    };
  });
}

/** خواندن تعاریف کامل (بدون کش — برای پنل). */
export async function getMergedNotifyTypes(): Promise<NotifyTypeDef[]> {
  return mergeNotifyTypes(await getRawNotifyConfig());
}

/** قالب ایمیل — خالی = پیش‌فرض. */
export async function getEmailTemplate(): Promise<string> {
  const raw = await readSetting(EMAIL_TEMPLATE_KEY);
  return raw.trim() || DEFAULT_EMAIL_TEMPLATE;
}

/** ذخیرهٔ پچ — merge روی مقادیر ذخیره‌شده (بدنهٔ خالی هر کلید = حذف override). */
export async function saveNotifyConfig(patch: {
  config?: NotifyConfigMap;
  emailTemplate?: string;
}): Promise<void> {
  const ops: Promise<unknown>[] = [];
  if (patch.config !== undefined) {
    const current = await getRawNotifyConfig();
    const next: NotifyConfigMap = { ...current };
    for (const [key, val] of Object.entries(patch.config)) {
      const hasAny =
        val && (Object.keys(val.channels ?? {}).length > 0 || Object.keys(val.templates ?? {}).length > 0);
      if (hasAny) next[key] = val;
      else delete next[key];
    }
    ops.push(
      db.setting.upsert({
        where: { key: CONFIG_KEY },
        update: { value: JSON.stringify(next), updatedAt: new Date() },
        create: { key: CONFIG_KEY, value: JSON.stringify(next) },
      })
    );
  }
  if (typeof patch.emailTemplate === "string") {
    ops.push(
      db.setting.upsert({
        where: { key: EMAIL_TEMPLATE_KEY },
        update: { value: patch.emailTemplate, updatedAt: new Date() },
        create: { key: EMAIL_TEMPLATE_KEY, value: patch.emailTemplate },
      })
    );
  }
  if (ops.length > 0) await Promise.all(ops);
}

/* ── رندر قالب ── */

/** جایگزینی متغیرهای {نام_متغیر} — متغیر ناشناخته دست‌نخورده می‌ماند. */
export function renderTemplate(tpl: string, vars: Record<string, string>): string {
  if (!tpl) return "";
  return tpl.replace(/\{([^{}\n]+)\}/g, (whole, name: string) => {
    const v = vars[name.trim()];
    return v === undefined ? whole : v;
  });
}

/* ── شمارش پیامک — قاعدهٔ UCS-2 (فارسی): ۷۰ نویسه = ۱ بخش؛ چندبخشی = ۶۷ نویسه در هر بخش ── */

export function smsCharCount(text: string): number {
  return [...text].length;
}

export function smsParts(text: string): number {
  const len = smsCharCount(text);
  if (len === 0) return 0;
  return len <= 70 ? 1 : Math.ceil(len / 67);
}

/** رندر قالب ایمیل با متغیرهای {عنوان}، {متن} و {نام_گروه}. */
export function renderEmailHtml(template: string, vars: { title: string; body: string; clubName: string }): string {
  return renderTemplate(template, {
    "عنوان": vars.title,
    "متن": vars.body,
    "نام_گروه": vars.clubName,
  });
}
