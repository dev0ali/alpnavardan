import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { mkdirSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";
import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { ADMIN_EMAIL, ADMIN_MANAGER_NAME, ADMIN_PASSWORD } from "@/lib/admin-auth";
import { SESSION_COOKIE, type PanelRole } from "@/lib/roles";
import { defaultDocsFor } from "@/lib/user-docs";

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
 *   اگر در env نباشد، secret تصادفی ساخته و در db/.auth-secret (کنار
 *   دیتابیس/volume) ذخیره می‌شود تا دیپلوی‌های بدون env هم کرش نکنند.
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
  const file = join(process.cwd(), "db", ".auth-secret");
  try {
    const existing = readFileSync(file, "utf8").trim();
    if (existing) return existing;
  } catch {
    // فایل نیست — پایین ساخته می‌شود
  }
  const generated = randomBytes(48).toString("base64url");
  mkdirSync(join(process.cwd(), "db"), { recursive: true });
  writeFileSync(file, `${generated}\n`, { encoding: "utf8", mode: 0o600 });
  console.warn(
    "[auth] AUTH_SECRET در env نیست — secret تصادفی نشست‌ها ساخته و در db/.auth-secret ذخیره شد (بین ری‌استارت‌ها پایدار). برای کنترل صریح، AUTH_SECRET را در env ست کنید."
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

export function sessionCookieFor(member: { id: string; role: string; passwordHash: string }) {
  const token = signSession({
    uid: member.id,
    role: member.role,
    exp: Date.now() + SESSION_TTL_SECONDS * 1000,
    pv: passwordFingerprint(member.passwordHash),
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
  const session = readSession(req);
  if (!session) return null;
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
    const existing = readFileSync(file, "utf8").trim();
    if (existing) return existing;
  } catch {
    // ساخته می‌شود
  }
  const generated = randomBytes(18).toString("base64url");
  mkdirSync(join(process.cwd(), "db"), { recursive: true });
  writeFileSync(file, `${generated}\n`, { encoding: "utf8", mode: 0o600 });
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
