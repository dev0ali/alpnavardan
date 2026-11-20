import { db } from "@/lib/db";
import { createNotification } from "@/lib/notifications";
import { sendMail, sendSms } from "@/lib/messaging";
import { isValidEmail, isValidPhone } from "@/lib/fa";
import { getSettings } from "@/lib/settings";
import {
  getEmailTemplate,
  getMergedNotifyTypes,
  renderEmailHtml,
  renderTemplate,
  type NotifyTypeDef,
  type NotifyTypeKey,
} from "@/lib/notify-config";

/**
 * دیسپچر مرکزی اعلان‌ها — تک نقطهٔ تصمیم «این رویداد از چه کانال‌هایی برود».
 *
 * همهٔ فراخوانی‌های اعلان (خوش‌آمدگویی، لغو برنامه، وضعیت ثبت‌نام، …) به
 * dispatchNotify می‌رسند؛ این تابع از «نوع ارسال پیام‌ها» (پنل اعلان‌ها)
 * می‌خواند که کدام کانال فعال است و قالب متن هر کانال را با متغیرها
 * ({نام_کوچک}، {نام_برنامه}، …) پر می‌کند و ارسال می‌کند:
 *
 *  - اعلان صندوق (زنگولهٔ سایت) → createNotification
 *  - پیامک → sendSms با قالب پیامک و شمارش ۷۰/۶۷ نویسه‌ای
 *  - ایمیل → sendMail داخل قالب HTML ایمیل (تنظیمات ← ایمیل و SMS ← قالب ایمیل)
 *  - تلگرام/بله → ذخیرهٔ ترجیح؛ ارسال واقعی در مرحلهٔ اتصال ربات فعال می‌شود
 *
 * هرگز throw نمی‌کند — خرابی یک کانال بقیه و مسیر اصلی را خراب نمی‌کند.
 */

export interface NotifyTarget {
  /** شناسهٔ عضو برای اعلان صندوق شخصی */
  memberId?: string;
  /** موبایل برای پیامک */
  phone?: string;
  /** ایمیل برای ارسال ایمیل */
  email?: string;
}

export type ChannelOutcome = "sent" | "failed" | "skipped" | "off";

export interface DispatchResult {
  inbox: boolean;
  sms: ChannelOutcome;
  email: ChannelOutcome;
}

/** متغیرهای سراسری — {نام_گروه} از تنظیمات و {تاریخ_حال} شمسی امروز. */
function todayFa(): string {
  try {
    return new Intl.DateTimeFormat("fa-IR", { dateStyle: "long" }).format(new Date());
  } catch {
    return "";
  }
}

/* کش ۱۰ ثانیه‌ای تعاریف — حلقه‌های اطلاع‌رسانی (لغو برنامه برای ۳۰ نفر) نباید ۳۰ بار DB بخوانند */
let defsCache: { at: number; map: Map<string, NotifyTypeDef> } | null = null;
const DEFS_TTL_MS = 10_000;

async function defsMap(): Promise<Map<string, NotifyTypeDef>> {
  if (defsCache && Date.now() - defsCache.at < DEFS_TTL_MS) return defsCache.map;
  const types = await getMergedNotifyTypes();
  const map = new Map(types.map((t) => [t.key, t]));
  defsCache = { at: Date.now(), map };
  return map;
}

/** بی‌اعتبار کردن کش — بعد از ذخیرهٔ تنظیمات پنل. */
export function invalidateNotifyDefs(): void {
  defsCache = null;
}

export async function dispatchNotify(opts: {
  typeKey: NotifyTypeKey;
  /** مخاطب شخصی (user) — هر فیلد اختیاری است؛ نبودش همان کانال را رد می‌کند */
  target?: NotifyTarget;
  /** اعلان به مدیران (audience=admins) به‌جای مخاطب شخصی */
  audience?: "admins";
  /** مقصد جایگزین پیامک — مثل شمارهٔ سرپرست برای اعلان‌های مدیران */
  smsTo?: string;
  vars?: Record<string, string>;
  link?: string;
  icon?: string;
  level?: "info" | "warning" | "danger";
  /** نوع اعلان صندوق — پیش‌فرض system؛ هشدار هواشناسی weather-alert و … */
  kind?: "weather-alert" | "admin-message" | "program" | "system";
  dedupeKey?: string;
  actor?: string;
}): Promise<DispatchResult> {
  const out: DispatchResult = { inbox: false, sms: "off", email: "off" };
  try {
    const def = (await defsMap()).get(opts.typeKey);
    if (!def) return out;

    const settings = await getSettings().catch(() => null);
    const club = (settings?.clubName || "").trim() || "گروه کوهنوردی";
    const vars: Record<string, string> = {
      "نام_گروه": club,
      "تاریخ_حال": todayFa(),
      ...(opts.vars ?? {}),
    };

    const title = renderTemplate(def.templates.title, vars);
    const body = renderTemplate(def.templates.body, vars);
    const smsText = renderTemplate(def.templates.sms, vars);

    /* ۱) اعلان صندوق */
    if (def.channels.inbox) {
      const memberId = opts.target?.memberId?.trim();
      if (opts.audience === "admins" || memberId) {
        const n = await createNotification({
          audience: opts.audience === "admins" ? "admins" : "user",
          memberId: opts.audience === "admins" ? undefined : memberId,
          kind: opts.kind ?? "system",
          title,
          body,
          link: opts.link,
          icon: opts.icon,
          level: opts.level,
          dedupeKey: opts.dedupeKey,
          actor: opts.actor,
        }).catch(() => null);
        out.inbox = !!n;
      }
      // بدون memberId و بدون حالت admins، صندوق ممکن نیست — همان رد
    }

    /* ۲) پیامک */
    if (def.channels.sms && smsText.trim()) {
      const to = (opts.smsTo ?? opts.target?.phone ?? "").trim();
      if (isValidPhone(to)) {
        const res = await sendSms({
          to,
          message: smsText,
          section: `اعلان: ${def.label}`,
          actor: opts.actor,
        }).catch(() => null);
        out.sms = res?.ok ? "sent" : "failed";
      } else {
        out.sms = "skipped";
      }
    }

    /* ۳) ایمیل — داخل قالب HTML ایمیل */
    if (def.channels.email && (title || body)) {
      const to = (opts.target?.email ?? "").trim();
      if (isValidEmail(to)) {
        const template = await getEmailTemplate();
        const html = renderEmailHtml(template, { title, body, clubName: club });
        const res = await sendMail({
          to,
          subject: title,
          text: body,
          html,
          section: `اعلان: ${def.label}`,
          actor: opts.actor,
        }).catch(() => null);
        out.email = res?.ok ? "sent" : "failed";
      } else {
        out.email = "skipped";
      }
    }

    /* ۴) تلگرام / بله — ترجیح ذخیره است؛ ارسال واقعی پس از اتصال ربات
       (زیرساخت توکن در تنظیمات ← ربات‌ها آماده است؛ chat_id کاربران در
        مرحلهٔ بعد وصل می‌شود). */

    return out;
  } catch {
    return out;
  }
}

/* ── پیام خوش‌آمدگویی — قالبش از «نوع ارسال پیام‌ها» خوانده می‌شود ── */

/**
 * به محض ثبت‌نام (سایت یا ساخت حساب از پنل)، پیام خوش‌آمدگویی طبق قالب
 * تنظیم‌شده ارسال می‌شود. dedupeKey بر پایهٔ شناسهٔ عضو → هر نفر فقط یک‌بار.
 * خطای داخلی بلعیده می‌شود تا ثبت‌نام هرگز به‌خاطر اعلان شکست نخورد.
 */
export async function sendWelcomeNotification(memberId: string, fullName: string): Promise<void> {
  try {
    const first = fullName.trim().split(/\s+/)[0] || "دوست گرامی";
    const last = fullName.trim().split(/\s+/).slice(1).join(" ");
    const member = await db.member.findUnique({
      where: { id: memberId },
      select: { phone: true, email: true },
    }).catch(() => null);
    await dispatchNotify({
      typeKey: "welcome",
      target: { memberId, phone: member?.phone ?? "", email: member?.email ?? "" },
      vars: { "نام_کوچک": first, "نام_خانوادگی": last },
      icon: "megaphone",
      level: "info",
      dedupeKey: `welcome:${memberId}`,
      actor: "خوش‌آمدگویی خودکار",
    });
  } catch {
    /* ثبت‌نام نباید به‌خاطر شکست اعلان خوش‌آمد شکست بخورد */
  }
}

/* ── پیام‌های امنیتی (کد ورود/تایید) — قالب قابل ویرایش، کانال همیشه فعال ── */

/** قالب امنیتی را با کد و اعتبار پر می‌کند — برای sendSms/sendMail مستقیم. */
export async function renderSecurityMessage(
  key: "otp-login" | "phone-verify" | "email-verify" | "password-reset",
  code: string,
  validityMinutes: number | string,
  codeLength?: number
): Promise<{ title: string; body: string; sms: string; html: string; clubName: string }> {
  const def = (await defsMap()).get(key);
  const settings = await getSettings().catch(() => null);
  const club = (settings?.clubName || "").trim() || "گروه کوهنوردی";
  const vars: Record<string, string> = {
    "نام_گروه": club,
    "تاریخ_حال": todayFa(),
    "کد_تایید": code,
    "دقیقه_اعتبار": String(validityMinutes),
    "طول_کد": String(codeLength ?? [...code].length),
  };
  const title = renderTemplate(def?.templates.title ?? "", vars);
  const body = renderTemplate(def?.templates.body ?? "", vars);
  const sms = renderTemplate(def?.templates.sms ?? "", vars);
  const template = await getEmailTemplate();
  const html = renderEmailHtml(template, { title, body, clubName: club });
  return { title, body, sms, html, clubName: club };
}
