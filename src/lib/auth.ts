import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { ADMIN_EMAIL, ADMIN_MANAGER_NAME, ADMIN_TOKEN, isAdmin } from "@/lib/admin-auth";
import { SESSION_COOKIE, type PanelRole } from "@/lib/roles";
import { defaultDocsFor } from "@/lib/user-docs";

/**
 * احراز هویت کاربرمحور — جایگزین ورود جداگانه ادمین:
 * - نشست = کوکی httpOnly «cg_session» (توکن امضاشده HMAC) یا هدر Bearer.
 * - رمزها با scrypt هش می‌شوند؛ هیچ رمز خامی ذخیره نمی‌شود.
 * - حساب مدیر اصلی (arminkooh@alpnavardan.ir) در اولین نیاز به‌صورت خودکار
 *   ساخته می‌شود (ensureAdminUser) — فقط هنگام «ایجاد»، تا تغییر رمز از
 *   پنل کاربری بازنویسی نشود.
 */

const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 روز
const SESSION_SECRET =
  process.env.AUTH_SECRET ?? `alpnavardan-session::${ADMIN_TOKEN}`;

export interface SessionPayload {
  uid: string;
  role: string;
  exp: number;
}

export interface SessionUser {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: string;
  avatar: string;
  hasPassword: boolean;
  /** برچسب دلخواه مدیر کنار نام کاربر (خالی = سطح خودکار) */
  label: string;
  /** رنگ پس‌زمینهٔ برچسب (hex؛ خالی = پیش‌فرض) */
  labelColor: string;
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

export function sessionCookieFor(member: { id: string; role: string }) {
  const token = signSession({
    uid: member.id,
    role: member.role,
    exp: Date.now() + SESSION_TTL_SECONDS * 1000,
  });
  return {
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true,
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

/** نشست خام — کوکی، سپس Bearer، سپس کلید قدیمی ops (x-admin-key → نقش admin). */
export function readSession(req: NextRequest): SessionPayload | null {
  const cookie = req.cookies.get(SESSION_COOKIE)?.value;
  const fromCookie = verifySessionToken(cookie);
  if (fromCookie) return fromCookie;
  const fromBearer = verifySessionToken(bearerToken(req));
  if (fromBearer) return fromBearer;
  if (isAdmin(req)) return { uid: "ops-key", role: "admin", exp: 0 };
  return null;
}

/**
 * کاربر نشست فعلی — نقش همیشه از دیتابیس خوانده می‌شود تا تغییر سطح دسترسی
 * (بخش کاربران) بی‌درنگ اثر کند، نه پس از انقضای توکن.
 */
export async function getSessionUser(req: NextRequest): Promise<SessionUser | null> {
  const session = readSession(req);
  if (!session) return null;
  if (session.uid === "ops-key") {
    return {
      id: "ops-key",
      fullName: ADMIN_MANAGER_NAME,
      email: ADMIN_EMAIL,
      phone: "",
      role: "admin",
      avatar: "",
      hasPassword: true,
      label: "",
      labelColor: "",
    };
  }
  const member = await db.member.findUnique({ where: { id: session.uid } });
  if (!member) return null;
  return {
    id: member.id,
    fullName: member.fullName,
    email: member.email,
    phone: member.phone,
    role: member.role,
    avatar: member.avatar,
    hasPassword: member.passwordHash !== "",
    label: member.label,
    labelColor: member.labelColor,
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

let adminEnsured: Promise<{ id: string }> | null = null;

/** تضمین وجود حساب مدیر اصلی — یک‌بار در طول عمر هر نمونه سرور. */
export function ensureAdminUser(): Promise<{ id: string }> {
  adminEnsured ??= (async () => {
    try {
      const existing = await db.member.findFirst({ where: { email: ADMIN_EMAIL } });
      if (existing) return { id: existing.id };
      const created = await db.member.create({
        data: {
          fullName: ADMIN_MANAGER_NAME,
          email: ADMIN_EMAIL,
          nationalId: "",
          birthLabel: "",
          phone: "",
          plan: "",
          city: "",
          experience: "",
          trackingCode: "",
          role: "admin" satisfies PanelRole,
          passwordHash: hashPassword(ADMIN_TOKEN),
          docsJson: await defaultDocsFor(),
        },
        select: { id: true },
      });
      console.log("[auth] admin account created:", ADMIN_EMAIL);
      return created;
    } catch (e) {
      adminEnsured = null; // دفعه بعد دوباره تلاش شود
      throw e;
    }
  })();
  return adminEnsured;
}
