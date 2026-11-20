import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { mkdirSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";
import { dataDir } from "@/lib/data-dir";
import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { ADMIN_EMAIL, ADMIN_MANAGER_NAME, ADMIN_PASSWORD } from "@/lib/admin-auth";
import { SESSION_COOKIE, type PanelRole } from "@/lib/roles";
import { defaultDocsFor } from "@/lib/user-docs";
import { parseVisitBrowser, parseVisitDevice, VISIT_BROWSER_LABELS, VISIT_DEVICE_LABELS } from "@/lib/visit-agent";

/**
 * احراز هویت کاربرمحور — جایگزین ورود جداگانه ادمین:
 * - نشست = کوکی httpOnly «cg_session» (توکن امضاشده HMAC) یا هدر Bearer.
 * - رمزها با scrypt هش می‌شوند؛ هیچ رمز خامی ذخیره نمی‌شود.
 * - حساب مدیر اصلی (ADMIN_EMAIL) در اولین نیاز به‌صورت خودکار ساخته می‌شود
 *   (ensureAdminUser) — فقط هنگام «ایجاد» و فقط با ADMIN_PASSWORD از env؛
 *   اگر حساب موجود باشد، رمز آن هرگز بازنویسی نمی‌شود.
 *
 * امنیتی (P0):
 * - مسیر قدیمی «x-admin-key → ops-key → admin» به‌طور کامل حذف شده است؛
 *   هیچ هدر/secret مشترکی نمی‌تواند نقش admin بسازد. نقش فقط از دیتابیس.
 * - AUTH_SECRET کاملاً مستقل از ADMIN_PASSWORD است و مقدار پیش‌فرضِ معلوم ندارد؛
 *   اگر در env نباشد، secret تصادفی ساخته و در .auth-secret (کنار دیتابیس،
 *   resolve از DATABASE_URL — نه cwd) ذخیره می‌شود تا دیپلوی‌های بدون env هم
 *   کرش نکنند و نشست‌ها بین ری‌استارت‌ها معتبر بمانند.
 */

const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 روز

/** حداقل طول رمز عبور حساب‌ها — ساخت و بازنشانی رمز در همه مسیرها. */
export const MIN_PASSWORD_LEN = 8;

/** حداکثر طول معرفی کوتاه کاربر (زیر عکس پروفایل). */
export const MAX_BIO_LEN = 300;

/**
 * Secret امضای نشست — اولویت با environment (AUTH_SECRET مستقل از ADMIN_PASSWORD).
 * اگر env نبود (مثل کانتینر Docker با env_file ناقص)، secret تصادفی یک‌بار ساخته
 * و در «db/.auth-secret» (کنار دیتابیس — در Docker روی volume می‌ماند) ذخیره و
 * در بوت‌های بعدی همان خوانده می‌شود. هیچ مقدار پیش‌فرضِ معلومی در کار نیست؛ فقط
 * محل نگه‌داری به‌جای env، فایل است — امنیت حفظ می‌شود و نصب بدون env کرش نمی‌کند.
 */
function loadOrCreateSessionSecret(): string {
  const fromEnv = process.env.AUTH_SECRET?.trim() ?? "";
  if (fromEnv) return fromEnv;
  // کنار دیتابیس (resolve از DATABASE_URL) — نه process.cwd که در استقرار با
  // /app/db یکی نیست و کلیدِ تازه در هر ری‌استارت ساخته می‌شد (بی‌اعتبار شدن
  // نشست‌ها). با AUTH_SECRET_FILE می‌توان مسیر را صریح مشخص کرد.
  const file = process.env.AUTH_SECRET_FILE?.trim() || join(dataDir(), ".auth-secret");
  try {
    const existing = readFileSync(/*turbopackIgnore: true*/ file, "utf8").trim();
    if (existing) return existing;
  } catch {
    // فایل نیست — پایین ساخته می‌شود
  }
  const generated = randomBytes(48).toString("base64url");
  mkdirSync(/*turbopackIgnore: true*/ dataDir(), { recursive: true });
  writeFileSync(/*turbopackIgnore: true*/ file, `${generated}\n`, { encoding: "utf8", mode: 0o600 });
  console.warn(
    "[auth] AUTH_SECRET در env نیست — secret تصادفی نشست‌ها ساخته و در .auth-secret (کنار دیتابیس) ذخیره شد (بین ری‌استارت‌ها پایدار). برای کنترل صریح، AUTH_SECRET یا AUTH_SECRET_FILE را در env ست کنید."
  );
  return generated;
}

const SESSION_SECRET = loadOrCreateSessionSecret();

/** دسترسی سرور-داخلی به secret (هش کد OTP و امضای نشست) — هرگز به کلاینت نمی‌رود. */
export function getSessionSecret(): string {
  return SESSION_SECRET;
}

export interface SessionPayload {
  uid: string;
  role: string;
  exp: number;
  /** اثرانگشت رمز فعلی — با تغییر رمز، نشست‌های قدیمی بی‌اعتبار می‌شوند */
  pv: string;
  /** شناسهٔ ردیف MemberSession — توکن‌های قدیمی ممکن است نداشته باشند (مهاجرت تنبل) */
  sid?: string;
}

export interface SessionUser {
  id: string;
  fullName: string;
  /** نام — جداگانه و الزامی (بخش «کاربران» پنل) */
  firstName: string;
  /** نام خانوادگی — جداگانه و الزامی */
  lastName: string;
  /** معرفی کوتاه — زیر عکس پروفایل */
  bio: string;
  /** نقش کاربر در گروه (مثل «سرپرست صعود») — نقش نویسندهٔ گزارش/مقاله */
  teamRole: string;
  /** حساب فعال است یا توسط مدیر غیرفعال شده */
  isActive: boolean;
  email: string;
  phone: string;
  role: string;
  avatar: string;
  hasPassword: boolean;
  /** برچسب دلخواه مدیر کنار نام کاربر (خالی = سطح خودکار) */
  label: string;
  /** رنگ پس‌زمینهٔ برچسب (hex؛ خالی = پیش‌فرض) */
  labelColor: string;
  /** موبایل با کد پیامکی تأیید شده */
  phoneVerified: boolean;
  /** ایمیل با کد تأیید شده */
  emailVerified: boolean;
  /** اطلاع‌رسانی برنامه‌های جدید (پیش‌فرض غیرفعال) */
  notifyNewProgram: boolean;
  /** پیامک اطلاع‌رسانی برنامه‌های جدید (پیش‌فرض فعال) */
  notifyNewProgramSms: boolean;
  /** پیامک یادآوری ۸ ساعت پیش از برنامه (پیش‌فرض فعال) */
  notifyReminder: boolean;
  /** ارسال اعلان‌ها به ربات تلگرام — پیش‌فرض فعال (بعد از اتصال ربات) */
  notifyChannelTelegram: boolean;
  /** ارسال اعلان‌ها به ربات بله — پیش‌فرض فعال (بعد از اتصال ربات) */
  notifyChannelBale: boolean;
}

/* ── Name helpers (نام/نام‌خانوادگی جدا، fullName سازگار) ── */

/** ترکیب نام و نام خانوادگی به نام نمایشی — سازگاری با رکوردهای قدیمی. */
export function joinFullName(firstName: string, lastName: string): string {
  return `${firstName.trim()} ${lastName.trim()}`.trim().replace(/\s+/g, " ");
}

/**
 * شکستن نام نمایشی به [نام، نام‌خانوادگی] برای مهاجرت رکوردهای قدیمی:
 * واژهٔ اول = نام، بقیه = نام خانوادگی.
 */
export function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "", lastName: "" };
  if (parts.length === 1) return { firstName: parts[0], lastName: "" };
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}

/* ── Password hashing (scrypt) ── */

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `s1$${salt}$${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [ver, salt, hash] = stored.split("$");
  if (ver !== "s1" || !salt || !hash) return false;
  const candidate = scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

/* ── Session token (HMAC-signed payload) ── */

const b64u = (buf: Buffer | string) =>
  Buffer.from(buf).toString("base64url");
const unb64u = (s: string) => Buffer.from(s, "base64url");

export function signSession(payload: SessionPayload): string {
  const body = b64u(JSON.stringify(payload));
  const sig = createHmac("sha256", SESSION_SECRET).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifySessionToken(token: string | undefined | null): SessionPayload | null {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = createHmac("sha256", SESSION_SECRET).update(body).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(unb64u(body).toString("utf8")) as SessionPayload;
    if (!payload.uid || typeof payload.exp !== "number" || payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

export function passwordFingerprint(passwordHash: string): string {
  return createHmac("sha256", SESSION_SECRET).update(`pw:${passwordHash}`).digest("base64url").slice(0, 22);
}

/* ── نشست‌های ردیف‌دار (بخش «امنیت» پروفایل) ── */

/** سازندهٔ کوکی نشست (نوع بازگشتی cookies.set در Next). */
export type SessionCookie = ReturnType<typeof clearSessionCookie>;

export interface SessionMeta {
  ip?: string;
  userAgent?: string;
}

/** برچسب‌های تحلیل‌شدهٔ دستگاه/مرورگر — خودِ UA خام هرگز ذخیره نمی‌شود. */
function deviceLabels(ua?: string): { device: string; browser: string } {
  return {
    device: VISIT_DEVICE_LABELS[parseVisitDevice(ua)] ?? "نامشخص",
    browser: VISIT_BROWSER_LABELS[parseVisitBrowser(ua)] ?? "دیگر",
  };
}

/** فاصلهٔ به‌روزرسانی lastSeenAt — کمتر از این، نوشتن بی‌مورد است. */
const TOUCH_THROTTLE_MS = 5 * 60_000;

/** sid قطعیِ توکن‌های قدیمی — تابعی از خودِ توکن؛ تغییرناپذیر و قابل اتکا. */
export function legacySessionId(token: string): string {
  return `L${createHash("sha256").update(token).digest("hex").slice(0, 24)}`;
}

/**
 * اعتبارسنجی ردیف نشست برای یک payload امضاشده:
 *  - توکن‌های تازه (با sid): ردیف باید موجود، ابطال‌نشده و با انقضای معتبر
 *    باشد — نبود ردیف یعنی ابطال/پاک‌سازی شده و توکن مرده است.
 *  - توکن‌های قدیمیِ بدون sid: sid از هش خودِ توکن مشتق می‌شود؛ اگر ردیف نبود،
 *    همان‌جا ساخته می‌شود (مهاجرت تنبل — بدون خروج اجباری کاربران فعلی).
 *    ابطال همان ردیف، توکن قدیمی را هم بی‌اعتبار می‌کند.
 * lastSeenAt هم throttle شده به‌روز می‌شود (هر ۵ دقیقه).
 */
async function resolveSessionRow(
  token: string,
  payload: SessionPayload,
  meta: SessionMeta = {}
): Promise<boolean> {
  const now = new Date();
  const sid = payload.sid ?? legacySessionId(token);
  let row = await db.memberSession.findUnique({ where: { id: sid } });
  if (!row) {
    if (payload.sid) return false; // توکن ردیف‌دار بدون ردیف = ابطال/پاک‌شده
    // مهاجرت تنبل توکن قدیمی — رقابت هم‌زمانی با خطای یکتایی بی‌خطر است
    try {
      const labels = deviceLabels(meta.userAgent);
      row = await db.memberSession.create({
        data: {
          id: sid,
          memberId: payload.uid,
          ip: (meta.ip ?? "").slice(0, 45),
          device: labels.device,
          browser: labels.browser,
          createdAt: new Date(Math.max(payload.exp - SESSION_TTL_SECONDS * 1000, Date.now() - SESSION_TTL_SECONDS * 1000)),
          lastSeenAt: now,
          expiresAt: new Date(payload.exp),
        },
      });
    } catch {
      row = await db.memberSession.findUnique({ where: { id: sid } });
      if (!row) return false;
    }
  }
  if (row.memberId !== payload.uid) return false;
  if (row.revokedAt) return false;
  if (row.expiresAt.getTime() <= now.getTime()) return false;
  // به‌روزرسانی throttle شدهٔ «آخرین فعالیت» — غیرمنتظرانه و بی‌صدا
  if (now.getTime() - row.lastSeenAt.getTime() > TOUCH_THROTTLE_MS) {
    void db.memberSession
      .update({ where: { id: sid }, data: { lastSeenAt: now } })
      .catch(() => undefined);
  }
  return true;
}

/**
 * ساخت نشست تازه — ردیف MemberSession + توکن امضاشده با sid.
 * همهٔ مسیرهای ورود/ثبت‌نام/بازنشانی رمز از همین مجرای واحد می‌گذرند.
 */
export async function createSession(
  member: { id: string; role: string; passwordHash: string },
  meta: SessionMeta = {}
): Promise<SessionCookie> {
  const labels = deviceLabels(meta.userAgent);
  const now = Date.now();
  const row = await db.memberSession.create({
    data: {
      memberId: member.id,
      ip: (meta.ip ?? "").slice(0, 45),
      device: labels.device,
      browser: labels.browser,
      lastSeenAt: new Date(now),
      expiresAt: new Date(now + SESSION_TTL_SECONDS * 1000),
    },
  });
  return sessionCookieWithSid(row.id, member, now);
}

/**
 * تمدید همان نشست پس از تغییر رمز — توکن تازه با همان sid (تا نشست فعلی
 * کاربر قطع نشود) و ابطال بقیهٔ ردیف‌ها در مسیر فراخواننده.
 */
export async function renewSession(
  sid: string,
  member: { id: string; role: string; passwordHash: string }
): Promise<SessionCookie> {
  const now = Date.now();
  await db.memberSession.updateMany({
    where: { id: sid, memberId: member.id },
    data: { lastSeenAt: new Date(now), expiresAt: new Date(now + SESSION_TTL_SECONDS * 1000), revokedAt: null },
  });
  return sessionCookieWithSid(sid, member, now);
}

/** توکن + کوکی برای sid مشخص — میان‌یار createSession و renewSession. */
function sessionCookieWithSid(
  sid: string,
  member: { id: string; role: string; passwordHash: string },
  now: number
): SessionCookie {
  const token = signSession({
    uid: member.id,
    role: member.role,
    exp: now + SESSION_TTL_SECONDS * 1000,
    pv: passwordFingerprint(member.passwordHash),
    sid,
  });
  return {
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  };
}

export function clearSessionCookie() {
  return {
    name: SESSION_COOKIE,
    value: "",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: 0,
  };
}

/* ── Reading the session on the server ── */

function bearerToken(req: NextRequest): string | null {
  const header = req.headers.get("authorization") ?? "";
  if (header.toLowerCase().startsWith("bearer ")) return header.slice(7).trim();
  return req.headers.get("x-session-token");
}

/** نشست خام — فقط کوکی امضاشده یا توکن Bearer/x-session-token معتبر؛
 *  هیچ مسیر secret-محور دیگری (مثل x-admin-key) وجود ندارد. */
export function readSession(req: NextRequest): SessionPayload | null {
  const cookie = req.cookies.get(SESSION_COOKIE)?.value;
  const fromCookie = verifySessionToken(cookie);
  if (fromCookie) return fromCookie;
  return verifySessionToken(bearerToken(req));
}

/**
 * کاربر نشست فعلی — نقش همیشه از دیتابیس خوانده می‌شود تا تغییر سطح دسترسی
 * (بخش کاربران) بی‌درنگ اثر کند، نه پس از انقضای توکن.
 * حساب غیرفعال (isActive=false) نشست معتبری ندارد → null (خروج اجباری بی‌درنگ).
 */
export async function getSessionUser(req: NextRequest): Promise<SessionUser | null> {
  const cookie = req.cookies.get(SESSION_COOKIE)?.value;
  const fromCookie = verifySessionToken(cookie);
  if (fromCookie) {
    const user = await userForPayload(fromCookie);
    if (user && (await resolveSessionRow(cookie!, fromCookie, { ip: req.headers.get("x-forwarded-for") ?? undefined, userAgent: req.headers.get("user-agent") ?? undefined }))) {
      return user;
    }
    return null;
  }
  const bearer = bearerToken(req);
  const fromBearer = verifySessionToken(bearer);
  if (fromBearer && (await resolveSessionRow(bearer!, fromBearer, { userAgent: req.headers.get("user-agent") ?? undefined }))) {
    return userForPayload(fromBearer);
  }
  return null;
}

/** کاربرِ نمایشی برای payload معتبر — نقش و وضعیت همیشه از دیتابیس. */
async function userForPayload(session: SessionPayload): Promise<SessionUser | null> {
  const member = await db.member.findUnique({ where: { id: session.uid } });
  if (!member) return null;
  if (member.isActive === false) return null;
  if (session.pv !== passwordFingerprint(member.passwordHash)) return null;
  const firstName = member.firstName?.trim() || splitFullName(member.fullName).firstName;
  const lastName = member.lastName?.trim() || splitFullName(member.fullName).lastName;
  return {
    id: member.id,
    fullName: member.fullName,
    firstName,
    lastName,
    bio: member.bio ?? "",
    teamRole: member.teamRole ?? "",
    isActive: member.isActive,
    email: member.email,
    phone: member.phone,
    role: member.role,
    avatar: member.avatar,
    hasPassword: member.passwordHash !== "",
    label: member.label,
    labelColor: member.labelColor,
    phoneVerified: member.phoneVerified,
    emailVerified: member.emailVerified,
    notifyNewProgram: member.notifyNewProgram,
    notifyNewProgramSms: member.notifyNewProgramSms,
    notifyReminder: member.notifyReminder,
    notifyChannelTelegram: member.notifyChannelTelegram,
    notifyChannelBale: member.notifyChannelBale,
  };
}


/** یافتن حساب با شماره موبایل یا ایمیل (مقایسه ایمیل بدون حساس به بزرگی/کوچکی). */
export async function findMemberByIdentifier(identifier: string) {
  const id = identifier.trim();
  if (!id) return null;
  const byExact = await db.member.findFirst({
    where: { OR: [{ email: id }, { phone: id }] },
  });
  if (byExact) return byExact;
  const lower = id.toLowerCase();
  if (lower.includes("@")) {
    const withPassword = await db.member.findMany({
      where: { passwordHash: { not: "" } },
      select: { id: true, email: true },
    });
    const hit = withPassword.find((m) => m.email.toLowerCase() === lower);
    if (hit) return db.member.findUnique({ where: { id: hit.id } });
  }
  return null;
}

/**
 * رمز ساخت حساب مدیر — اولویت با ADMIN_PASSWORD از env؛ اگر نبود رمز قویِ
 * تصادفی یک‌بار ساخته و در db/.admin-initial-password (کنار دیتابیس/volume)
 * با دسترسی ۶۰۰ ذخیره و در بوت‌های بعدی از همان فایل خوانده می‌شود (idempotent).
 */
function initialAdminPassword(): string {
  if (ADMIN_PASSWORD) return ADMIN_PASSWORD;
  const file = join(process.cwd(), "db", ".admin-initial-password");
  try {
    const existing = readFileSync(/*turbopackIgnore: true*/ file, "utf8").trim();
    if (existing) return existing;
  } catch {
    // ساخته می‌شود
  }
  const generated = randomBytes(18).toString("base64url");
  mkdirSync(/*turbopackIgnore: true*/ join(process.cwd(), "db"), { recursive: true });
  writeFileSync(/*turbopackIgnore: true*/ file, `${generated}\n`, { encoding: "utf8", mode: 0o600 });
  console.warn(
    "[auth] ADMIN_PASSWORD در env نیست — رمز اولیهٔ حساب مدیر ساخته و در db/.admin-initial-password ذخیره شد (فایل را روی سرور بخوانید، وارد شوید و رمز را عوض کنید)."
  );
  return generated;
}

let adminEnsured: Promise<{ id: string }> | null = null;

/**
 * تضمین وجود حساب مدیر اصلی — یک‌بار در طول عمر هر نمونه سرور.
 *
 * رفتار امن:
 * - اگر حساب ادمین موجود باشد: هیچ تغییری داده نمی‌شود (رمز بازنویسی نمی‌شود).
 * - اگر حساب موجود نباشد: رمز ساخت از ADMIN_PASSWORD در env خوانده می‌شود؛
 *   در نبود آن رمز قوی تصادفی ساخته و در db/.admin-initial-password ذخیره
 *   می‌شود تا مدیر بتواند با خواندن همان فایل وارد شود و بعداً رمز را عوض
 *   کند — هیچ رمز پیش‌فرضِ معلومی وجود ندارد.
 * - رمز هرگز لاگ نمی‌شود (فقط مسیر فایل رمز اولیه لاگ می‌شود).
 */
export function ensureAdminUser(): Promise<{ id: string }> {
  adminEnsured ??= (async () => {
    try {
      const existing = await db.member.findFirst({ where: { email: ADMIN_EMAIL } });
      if (existing) return { id: existing.id };
      const { firstName, lastName } = splitFullName(ADMIN_MANAGER_NAME);
      const created = await db.member.create({
        data: {
          fullName: ADMIN_MANAGER_NAME,
          firstName,
          lastName,
          bio: "",
          isActive: true,
          email: ADMIN_EMAIL,
          nationalId: "",
          birthLabel: "",
          phone: "",
          plan: "",
          city: "",
          experience: "",
          trackingCode: "",
          role: "admin" satisfies PanelRole,
          passwordHash: hashPassword(initialAdminPassword()),
          docsJson: await defaultDocsFor(),
        },
        select: { id: true },
      });
      // فقط ایمیل لاگ می‌شود — رمز هرگز
      console.log("[auth] admin account created:", ADMIN_EMAIL);
      return created;
    } catch (e) {
      adminEnsured = null; // دفعه بعد دوباره تلاش شود
      throw e;
    }
  })();
  return adminEnsured;
}
