import nodemailer from "nodemailer";
import { db } from "@/lib/db";
import { decryptSecret, encryptSecret } from "@/lib/secrets";
import { isValidEmail, isValidPhone, normalizeDigits } from "@/lib/fa";

/**
 * پیکربندی و ارسال ایمیل (SMTP) و پیامک — فقط سمت سرور.
 *
 * ذخیره‌سازی: سطرهای Setting با کلیدهای `smtp.*` و `sms.*`. این کلیدها در
 * SITE_SETTING_KEYS نیستند، پس endpoint عمومی /api/settings هرگز آن‌ها را
 * برنمی‌گرداند. رمزها (smtp.pass، sms.apiKey، sms.password) با AES-256-GCM
 * (کلید مشتق از AUTH_SECRET) رمزنگاری‌شده ذخیره می‌شوند و در پاسخ GET ادمین
 * فقط پرچمِ «ثبت شده/نشده» (hasPass و…) ارسال می‌شود — مقدار رمز هرگز به
 * مرورگر نمی‌رسد. در PUT هم فیلد خالی = «نگه‌داشتن مقدار قبلی».
 *
 * استفاده در هر جای سرور:
 *   import { sendMail, sendSms } from "@/lib/messaging";
 *   await sendMail({ to, subject, text });
 *   await sendSms({ to: "09…", message });
 */

export interface SmtpConfig {
  enabled: boolean;
  host: string;
  port: number;
  encryption: "starttls" | "ssl";
  user: string;
  /** رمزگشایی‌شده — فقط سمت سرور */
  pass: string;
  from: string;
  fromName: string;
}

export interface SmsConfig {
  enabled: boolean;
  provider: "custom" | "kavenegar" | "ghasedak";
  baseUrl: string;
  /** رمزگشایی‌شده — فقط سمت سرور */
  apiKey: string;
  sender: string;
  username: string;
  /** رمزگشایی‌شده — فقط سمت سرور */
  password: string;
}

const SMTP_KEYS = ["enabled", "host", "port", "encryption", "user", "pass", "from", "fromName"] as const;
const SMS_KEYS = ["enabled", "provider", "baseUrl", "apiKey", "sender", "username", "password"] as const;
/** کلیدهایی که مقدارشان رمزنگاری‌شده ذخیره می‌شود */
const SECRET_KEYS = new Set(["smtp.pass", "sms.apiKey", "sms.password"]);

export const SMS_PROVIDERS = ["custom", "kavenegar", "ghasedak"] as const;
export const SMS_PROVIDER_FA: Record<SmsConfig["provider"], string> = {
  custom: "سفارشی (POST با JSON)",
  kavenegar: "کاوه‌نگار (الگوی Kavenegar)",
  ghasedak: "قاصدک (الگوی Ghasedak)",
};

/* کش کوتاه‌مدت مثل getSettings تا ارسال‌های پشت‌سرهم ارزان بماند */
let cache: { smtp: SmtpConfig; sms: SmsConfig; at: number } | null = null;
const TTL_MS = 30_000;

async function readRows(): Promise<Record<string, string>> {
  const rows = await db.setting.findMany({
    where: { OR: [{ key: { startsWith: "smtp." } }, { key: { startsWith: "sms." } }] },
  });
  const out: Record<string, string> = {};
  for (const r of rows) out[r.key] = r.value;
  return out;
}

function parseSmtp(raw: Record<string, string>): SmtpConfig {
  const port = Number.parseInt(raw["smtp.port"] ?? "", 10);
  return {
    enabled: raw["smtp.enabled"] === "1",
    host: (raw["smtp.host"] ?? "").trim(),
    port: Number.isFinite(port) && port > 0 && port <= 65535 ? port : 587,
    encryption: raw["smtp.encryption"] === "ssl" ? "ssl" : "starttls",
    user: (raw["smtp.user"] ?? "").trim(),
    pass: decryptSecret(raw["smtp.pass"] ?? ""),
    from: (raw["smtp.from"] ?? "").trim(),
    fromName: (raw["smtp.fromName"] ?? "").trim(),
  };
}

function parseSms(raw: Record<string, string>): SmsConfig {
  const provider = (raw["sms.provider"] ?? "").trim();
  return {
    enabled: raw["sms.enabled"] === "1",
    provider: (SMS_PROVIDERS as readonly string[]).includes(provider)
      ? (provider as SmsConfig["provider"])
      : "custom",
    baseUrl: (raw["sms.baseUrl"] ?? "").trim().replace(/\/+$/, ""),
    apiKey: decryptSecret(raw["sms.apiKey"] ?? ""),
    sender: normalizeDigits(raw["sms.sender"] ?? "").trim(),
    username: (raw["sms.username"] ?? "").trim(),
    password: decryptSecret(raw["sms.password"] ?? ""),
  };
}

/** خواندن کامل پیکربندی (با رمزهای رمزگشایی‌شده) — فقط برای مصرف سرور. */
export async function getMessagingConfig(): Promise<{ smtp: SmtpConfig; sms: SmsConfig }> {
  if (cache && Date.now() - cache.at < TTL_MS) return { smtp: cache.smtp, sms: cache.sms };
  const raw = await readRows();
  const smtp = parseSmtp(raw);
  const sms = parseSms(raw);
  cache = { smtp, sms, at: Date.now() };
  return { smtp, sms };
}

export function invalidateMessagingCache() {
  cache = null;
}

/* ── نمای ماسک‌شده برای پنل ادمین (بدون هیچ رازی) ── */

export interface SmtpMasked {
  enabled: boolean;
  host: string;
  port: string;
  encryption: "starttls" | "ssl";
  user: string;
  from: string;
  fromName: string;
  hasPass: boolean;
}

export interface SmsMasked {
  enabled: boolean;
  provider: SmsConfig["provider"];
  baseUrl: string;
  sender: string;
  username: string;
  hasApiKey: boolean;
  hasPassword: boolean;
}

export async function getMessagingMasked(): Promise<{ smtp: SmtpMasked; sms: SmsMasked }> {
  const raw = await readRows();
  const smtp = parseSmtp(raw);
  const sms = parseSms(raw);
  return {
    smtp: {
      enabled: smtp.enabled,
      host: smtp.host,
      port: String(raw["smtp.port"] ?? "").trim() || "587",
      encryption: smtp.encryption,
      user: smtp.user,
      from: smtp.from,
      fromName: smtp.fromName,
      hasPass: smtp.pass !== "",
    },
    sms: {
      enabled: sms.enabled,
      provider: sms.provider,
      baseUrl: sms.baseUrl,
      sender: sms.sender,
      username: sms.username,
      hasApiKey: sms.apiKey !== "",
      hasPassword: sms.password !== "",
    },
  };
}

/* ── ذخیره‌سازی (اعتبارسنجی + رمزنگاری اسرار + keep-on-blank) ── */

const FIELD_FA: Record<string, string> = {
  "smtp.enabled": "وضعیت ایمیل",
  "smtp.host": "هاست SMTP",
  "smtp.port": "پورت SMTP",
  "smtp.encryption": "نوع رمزنگاری",
  "smtp.user": "نام کاربری SMTP",
  "smtp.pass": "رمز عبور SMTP",
  "smtp.from": "ایمیل فرستنده",
  "smtp.fromName": "نام فرستنده",
  "sms.enabled": "وضعیت پیامک",
  "sms.provider": "سرویس پیامک",
  "sms.baseUrl": "نشانی API",
  "sms.apiKey": "کلید API",
  "sms.sender": "شماره خط فرستنده",
  "sms.username": "نام کاربری پنل",
  "sms.password": "رمز پنل پیامک",
};

function fail(msg: string): never {
  throw new Error(msg);
}

export async function saveMessaging(patch: {
  smtp?: Partial<Record<(typeof SMTP_KEYS)[number], unknown>>;
  sms?: Partial<Record<(typeof SMS_KEYS)[number], unknown>>;
}): Promise<{ changed: string[] }> {
  const raw = await readRows();
  const changed: string[] = [];
  const ops: { key: string; value: string }[] = [];

  const put = (key: string, value: string, prev: string) => {
    if (value !== prev) {
      ops.push({ key, value });
      changed.push(FIELD_FA[key] ?? key);
    }
  };

  if (patch.smtp) {
    const s = patch.smtp;
    if (s.enabled !== undefined) put("smtp.enabled", s.enabled === true || s.enabled === "1" || s.enabled === "on" ? "1" : "0", raw["smtp.enabled"] ?? "");
    if (s.host !== undefined) put("smtp.host", String(s.host).trim(), (raw["smtp.host"] ?? "").trim());
    if (s.port !== undefined) {
      const p = String(s.port).trim();
      if (p !== "" && (!/^\d+$/.test(p) || Number(p) < 1 || Number(p) > 65535)) fail("پورت SMTP باید عددی بین ۱ تا ۶۵۵۳۵ باشد.");
      put("smtp.port", p, (raw["smtp.port"] ?? "").trim());
    }
    if (s.encryption !== undefined) {
      const e = String(s.encryption).trim();
      if (e !== "starttls" && e !== "ssl") fail("نوع رمزنگاری نامعتبر است.");
      put("smtp.encryption", e, (raw["smtp.encryption"] ?? "").trim());
    }
    if (s.user !== undefined) put("smtp.user", String(s.user).trim(), (raw["smtp.user"] ?? "").trim());
    if (s.pass !== undefined && String(s.pass) !== "") {
      ops.push({ key: "smtp.pass", value: encryptSecret(String(s.pass)) });
      changed.push(FIELD_FA["smtp.pass"]);
    }
    if (s.from !== undefined) {
      const f = String(s.from).trim();
      if (f !== "" && !isValidEmail(f)) fail("ایمیل فرستنده معتبر نیست.");
      put("smtp.from", f, (raw["smtp.from"] ?? "").trim());
    }
    if (s.fromName !== undefined) put("smtp.fromName", String(s.fromName).trim(), (raw["smtp.fromName"] ?? "").trim());
  }

  if (patch.sms) {
    const s = patch.sms;
    if (s.enabled !== undefined) put("sms.enabled", s.enabled === true || s.enabled === "1" || s.enabled === "on" ? "1" : "0", raw["sms.enabled"] ?? "");
    if (s.provider !== undefined) {
      const p = String(s.provider).trim();
      if (!(SMS_PROVIDERS as readonly string[]).includes(p)) fail("سرویس پیامک نامعتبر است.");
      put("sms.provider", p, (raw["sms.provider"] ?? "").trim());
    }
    if (s.baseUrl !== undefined) {
      const u = String(s.baseUrl).trim().replace(/\/+$/, "");
      if (u !== "" && !/^https?:\/\/.+\..+/.test(u)) fail("نشانی API باید با http(s) شروع شود.");
      put("sms.baseUrl", u, (raw["sms.baseUrl"] ?? "").trim());
    }
    if (s.apiKey !== undefined && String(s.apiKey) !== "") {
      ops.push({ key: "sms.apiKey", value: encryptSecret(String(s.apiKey)) });
      changed.push(FIELD_FA["sms.apiKey"]);
    }
    if (s.sender !== undefined) put("sms.sender", normalizeDigits(String(s.sender)).trim(), normalizeDigits(raw["sms.sender"] ?? "").trim());
    if (s.username !== undefined) put("sms.username", String(s.username).trim(), (raw["sms.username"] ?? "").trim());
    if (s.password !== undefined && String(s.password) !== "") {
      ops.push({ key: "sms.password", value: encryptSecret(String(s.password)) });
      changed.push(FIELD_FA["sms.password"]);
    }
  }

  if (ops.length > 0) {
    await db.$transaction(
      ops.map(({ key, value }) =>
        db.setting.upsert({
          where: { key },
          update: { value, updatedAt: new Date() },
          create: { key, value },
        })
      )
    );
    invalidateMessagingCache();
  }
  return { changed };
}

/* ── لاگ پیام‌ها — هر پیامک/ایمیل از هر بخش سایت اینجا ثبت می‌شود ──
 * خواستهٔ کاربر: تاریخ + متن + مقصد + بخش فرستنده در لاگ باشد؛ ارسال‌های
 * خودکار سایت با «سیستم خودکار» ثبت می‌شوند نه «مدیر». ثبت هرگز ارسال را
 * نمی‌شکند (try/catch). */

export type MessageChannel = "sms" | "email";
export type MessageStatus = "sent" | "failed" | "skipped";

/** ثبت یک ارسال در جدول MessageLog — امن برای فراخوانی در همهٔ مسیرها. */
export async function logMessageSend(entry: {
  channel: MessageChannel;
  /** برچسب فارسی بخش فرستنده — مثل «بازیابی رمز عبور» */
  section: string;
  destination: string;
  subject?: string;
  body: string;
  /** فرستنده — پیش‌فرض «سیستم خودکار» */
  actor?: string;
  status: MessageStatus;
  error?: string;
}): Promise<void> {
  try {
    await db.messageLog.create({
      data: {
        channel: entry.channel === "email" ? "email" : "sms",
        section: entry.section.trim().slice(0, 80),
        destination: entry.destination.trim().slice(0, 200),
        subject: (entry.subject ?? "").trim().slice(0, 200),
        body: entry.body.slice(0, 4000),
        actor: (entry.actor ?? "").trim().slice(0, 80) || "سیستم خودکار",
        status: entry.status,
        error: (entry.error ?? "").slice(0, 300),
      },
    });
  } catch (e) {
    console.error("[message-log]", e);
  }
}

/* ── ارسال ایمیل ── */

export interface SendResult {
  ok: boolean;
  /** پیام فارسی مناسب نمایش/لاگ — هرگز شامل راز نیست */
  message: string;
  skipped?: boolean;
}

export async function sendMail(opts: {
  to: string;
  subject: string;
  text?: string;
  html?: string;
  /** برچسب بخش فرستنده برای لاگ — مثل «بازیابی رمز عبور» */
  section?: string;
  /** فرستنده برای لاگ — پیش‌فرض «سیستم خودکار» */
  actor?: string;
}): Promise<SendResult> {
  const result = await sendMailInner(opts);
  await logMessageSend({
    channel: "email",
    section: opts.section ?? "",
    destination: opts.to,
    subject: opts.subject,
    body: opts.text ?? opts.html ?? "",
    actor: opts.actor,
    status: result.skipped ? "skipped" : result.ok ? "sent" : "failed",
    error: result.ok ? "" : result.message,
  });
  return result;
}

async function sendMailInner(opts: {
  to: string;
  subject: string;
  text?: string;
  html?: string;
}): Promise<SendResult> {
  const { smtp } = await getMessagingConfig();
  if (!smtp.enabled) return { ok: false, message: "سرویس ایمیل در تنظیمات فعال نیست.", skipped: true };
  const to = opts.to.trim();
  if (!isValidEmail(to)) return { ok: false, message: "ایمیل مقصد معتبر نیست." };
  if (!smtp.host) return { ok: false, message: "هاست SMTP تنظیم نشده است." };
  if (!smtp.from || !isValidEmail(smtp.from)) return { ok: false, message: "ایمیل فرستنده تنظیم نشده یا معتبر نیست." };
  if (!opts.subject.trim() || (!opts.text?.trim() && !opts.html?.trim())) {
    return { ok: false, message: "موضوع و متن ایمیل الزامی است." };
  }
  try {
    const transporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.encryption === "ssl",
      requireTLS: smtp.encryption === "starttls",
      auth: smtp.user ? { user: smtp.user, pass: smtp.pass } : undefined,
    });
    const info = await transporter.sendMail({
      from: smtp.fromName ? `"${smtp.fromName}" <${smtp.from}>` : smtp.from,
      to,
      subject: opts.subject.trim(),
      text: opts.text?.trim() || undefined,
      html: opts.html?.trim() || undefined,
    });
    return { ok: true, message: `ایمیل ارسال شد (شناسه: ${info.messageId ?? "—"}).` };
  } catch (e) {
    const detail = e instanceof Error ? e.message : "";
    return { ok: false, message: `ارسال ایمیل ناموفق بود.${detail ? ` (${detail.slice(0, 160)})` : ""}` };
  }
}

/* ── ارسال پیامک ── */

async function postJson(url: string, headers: Record<string, string>, body: unknown): Promise<Response> {
  return fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
}

export async function sendSms(opts: {
  to: string;
  message: string;
  /** برچسب بخش فرستنده برای لاگ — مثل «ورود با کد یکبارمصرف» */
  section?: string;
  /** فرستنده برای لاگ — پیش‌فرض «سیستم خودکار» */
  actor?: string;
}): Promise<SendResult> {
  const result = await sendSmsInner(opts);
  await logMessageSend({
    channel: "sms",
    section: opts.section ?? "",
    destination: opts.to,
    body: opts.message,
    actor: opts.actor,
    status: result.skipped ? "skipped" : result.ok ? "sent" : "failed",
    error: result.ok ? "" : result.message,
  });
  return result;
}

async function sendSmsInner(opts: { to: string; message: string }): Promise<SendResult> {
  const { sms } = await getMessagingConfig();
  if (!sms.enabled) return { ok: false, message: "سرویس پیامک در تنظیمات فعال نیست.", skipped: true };
  const to = normalizeDigits(opts.to).trim();
  if (!isValidPhone(to)) return { ok: false, message: "شماره موبایل مقصد معتبر نیست (۰۹xxxxxxxxx)." };
  const message = opts.message.trim();
  if (!message) return { ok: false, message: "متن پیامک خالی است." };
  if (!sms.apiKey && !sms.username) {
    return { ok: false, message: "کلید API یا حساب پنل پیامک تنظیم نشده است." };
  }
  try {
    if (sms.provider === "kavenegar") {
      const base = sms.baseUrl || `https://api.kavenegar.com/v1/${sms.apiKey}`;
      const res = await fetch(`${base}/sms/send.json`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ receptor: to, sender: sms.sender, message }),
        signal: AbortSignal.timeout(15_000),
      });
      const data = (await res.json().catch(() => null)) as { return?: { status?: number; message?: string } } | null;
      if (res.ok && data?.return?.status === 200) return { ok: true, message: "پیامک ارسال شد." };
      return { ok: false, message: `ارسال پیامک ناموفق بود (${data?.return?.message ?? `خطای ${res.status}`}).` };
    }
    if (sms.provider === "ghasedak") {
      const url = sms.baseUrl || "https://api.ghasedak.me/v2/sms/send/simple";
      const res = await postJson(url, { apikey: sms.apiKey }, { receptor: to, linenumber: sms.sender, message });
      const data = (await res.json().catch(() => null)) as { result?: { code?: number; message?: string } } | null;
      if (res.ok && data?.result?.code === 200) return { ok: true, message: "پیامک ارسال شد." };
      return { ok: false, message: `ارسال پیامک ناموفق بود (${data?.result?.message ?? `خطای ${res.status}`}).` };
    }
    // سفارشی: POST سراسری JSON — نگاشت پارامترها را می‌توان همین‌جا با پنل خودتان هماهنگ کرد
    if (!sms.baseUrl) return { ok: false, message: "نشانی API پیامک تنظیم نشده است." };
    const body: Record<string, string> = { sender: sms.sender, receptor: to, message };
    if (sms.username) body.username = sms.username;
    if (sms.password) body.password = sms.password;
    const res = await postJson(
      sms.baseUrl,
      sms.apiKey ? { Authorization: `Bearer ${sms.apiKey}` } : {},
      body
    );
    if (res.ok) return { ok: true, message: "پیامک ارسال شد." };
    return { ok: false, message: `ارسال پیامک ناموفق بود (خطای ${res.status}).` };
  } catch (e) {
    const detail = e instanceof Error ? e.message : "";
    return { ok: false, message: `ارسال پیامک ناموفق بود.${detail ? ` (${detail.slice(0, 120)})` : ""}` };
  }
}
