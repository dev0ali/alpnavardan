/// <reference types="bun-types" />
/**
 * Security regression tests — OTP login hardening + bookings authorization.
 *
 * Run:  bun test tests/otp-bookings.test.ts
 * (requires the dev server on http://localhost:3000 for the integration cases)
 *
 * Never prints real secret values; uses throwaway members/bookings and
 * cleans up after itself.
 */
import { describe, test, expect, afterAll } from "bun:test";

import { issueOtp, verifyOtp, OtpError } from "../src/lib/otp";
import { passwordFingerprint, signSession } from "../src/lib/auth";
import { db } from "../src/lib/db";
import { SESSION_COOKIE } from "../src/lib/roles";
import { rateLimit, __resetRateLimitsForTests } from "../src/lib/rate-limit";

const BASE = process.env.TEST_BASE_URL ?? "http://localhost:3000";

/**
 * IP یکتای هر اجرا — کول‌داون تدریجی پیامک و سقف «شماره‌های یکتا در ۲۴ ساعت»
 * روی IP کلاینت کلید می‌خورند و در حافظهٔ سرور dev بین اجراها انباشته می‌شوند.
 * با IP یکتا در هر اجرا، شمارنده‌ها همیشه صفر شروع می‌شوند و تست‌ها
 * قطعی (deterministic) می‌مانند. (سرور dev بدون ALP_TRUSTED_PROXY_HOPS،
 * اولین ورودی x-forwarded-for را IP کلاینت می‌گیرد.)
 */
const TEST_IP = `203.0.${100 + (Date.now() % 100)}.${1 + Math.floor(Math.random() * 254)}`;

async function api(
  pathUrl: string,
  init: RequestInit & { headers?: Record<string, string> } = {}
): Promise<Response> {
  return fetch(`${BASE}${pathUrl}`, {
    ...init,
    headers: { "x-forwarded-for": TEST_IP, ...init.headers },
  });
}

const jsonHeaders = { "content-type": "application/json" };

const uniqueEmail = (p: string) =>
  `${p}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@invalid.local`;
const uniquePhone = () =>
  `09${String(Math.floor(100000000 + Math.random() * 899999999))}`;

const tempMemberIds: string[] = [];
const tempBookingIds: string[] = [];
const otpKeys: string[] = [];

async function makeMember(
  phone: string,
  role: "member" | "editor" | "admin" = "member",
  passwordHash = ""
) {
  const created = await db.member.create({
    data: {
      fullName: "SEC-TEST کاربر موقت",
      email: uniqueEmail("mb"),
      nationalId: "",
      birthLabel: "",
      phone,
      plan: "",
      city: "",
      experience: "",
      trackingCode: "",
      role,
      passwordHash,
      docsJson: "[]",
    },
    select: { id: true },
  });
  tempMemberIds.push(created.id);
  return created;
}

afterAll(async () => {
  for (const id of tempBookingIds.splice(0)) {
    await db.booking.deleteMany({ where: { id } }).catch(() => {});
  }
  for (const id of tempMemberIds.splice(0)) {
    await db.member.deleteMany({ where: { id } }).catch(() => {});
  }
  for (const key of otpKeys.splice(0)) {
    await db.otpChallenge.deleteMany({ where: { identifierKey: key } }).catch(() => {});
  }
  // اعلان‌های جانبی ثبت‌نام/انصرافِ «SEC TEST» — تا پنل مدیر از نویز تست پر نشود
  const secNotifs = await db.notification
    .findMany({ where: { body: { contains: "SEC TEST" } }, select: { id: true } })
    .catch(() => [] as { id: string }[]);
  if (secNotifs.length > 0) {
    const ids = secNotifs.map((n) => n.id);
    await db.notificationRead.deleteMany({ where: { notificationId: { in: ids } } }).catch(() => {});
    await db.notification.deleteMany({ where: { id: { in: ids } } }).catch(() => {});
  }
});

/* ── A. Unit: rate limiter ── */

describe("rate limit (lib)", () => {
  test("allows under the limit and blocks over it", () => {
    __resetRateLimitsForTests();
    const key = `rl-test-${Date.now()}`;
    for (let i = 0; i < 3; i++) expect(rateLimit(key, 3, 60_000).ok).toBe(true);
    const blocked = rateLimit(key, 3, 60_000);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);
  });
});

/* ── B. Unit: OTP core ── */

describe("OTP core (lib)", () => {
  test("issues a 6-digit code, verifies once, single-use", async () => {
    const key = uniqueEmail("otp-test");
    otpKeys.push(key);
    const { code } = await issueOtp(key);
    expect(code).toMatch(/^\d{6}$/);
    expect(await verifyOtp(key, code)).toEqual({ ok: true });
    // تک‌مصرف — کد درست دومین بار هم کار نمی‌کند
    const second = await verifyOtp(key, code);
    expect(second.ok).toBe(false);
  });

  test("wrong codes burn attempts; after max attempts the challenge dies", async () => {
    const key = uniqueEmail("otp-test");
    otpKeys.push(key);
    const { code } = await issueOtp(key);
    for (let i = 0; i < 4; i++) {
      expect((await verifyOtp(key, "000000")).ok).toBe(false);
    }
    const fifth = await verifyOtp(key, "000000");
    expect(fifth).toEqual({ ok: false, reason: "too_many_attempts" });
    // چالش مرده — حتی کد درست هم پذیرفته نمی‌شود
    const sixth = await verifyOtp(key, code);
    expect(sixth.ok).toBe(false);
  });

  test("resend cooldown is enforced per identifier", async () => {
    const key = uniqueEmail("otp-test");
    otpKeys.push(key);
    await issueOtp(key);
    try {
      await issueOtp(key);
      throw new Error("expected cooldown error");
    } catch (e) {
      expect(e).toBeInstanceOf(OtpError);
      expect((e as OtpError).code).toBe("cooldown");
    }
  });
});

/* ── C. Integration: OTP HTTP surface ── */

describe("OTP HTTP (integration)", () => {
  // هر تستی که «درخواست کد» می‌دهد IP یکتای خودش را می‌گیرد — کول‌داون
  // تدریجی پیامک (سیاست ۲۰۲۶-۱۱-۰۸) بعد از هر ارسال، همان IP را چند دقیقه
  // قفل می‌کند؛ با IP تازه هر تست از صفر شروع می‌شود.
  const freshIp = () => `198.51.${100 + (Date.now() % 100)}.${1 + Math.floor(Math.random() * 254)}`;
  const noSessionCookie = (res: Response) => {
    const cookies = res.headers.getSetCookie?.() ?? [];
    return cookies.every((c) => !c.startsWith("cg_session="));
  };

  test("request step never returns a session, user, or the code", async () => {
    const phone = uniquePhone();
    await makeMember(phone, "member", ""); // حساب بدون رمز
    otpKeys.push(phone);
    const res = await api("/api/auth/otp", {
      method: "POST",
      headers: { ...jsonHeaders, "x-forwarded-for": freshIp() },
      body: JSON.stringify({ identifier: phone }),
    });
    expect(res.status).toBe(200); // dev delivery via server log
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.ok).toBe(true);
    expect(body.user).toBeUndefined();
    expect(body.code).toBeUndefined();
    // کوکی «دستگاه» ضد سوءاستفاده مجاز است؛ اما هیچ کوکی نشست نباید ست شود
    expect(noSessionCookie(res)).toBe(true);
  });

  test("password-protected account may request a code, but never gets a session", async () => {
    const phone = uniquePhone();
    await makeMember(phone, "member", "s1$aa$bb"); // حساب رمزدار
    otpKeys.push(phone);
    const res = await api("/api/auth/otp", {
      method: "POST",
      headers: { ...jsonHeaders, "x-forwarded-for": freshIp() },
      body: JSON.stringify({ identifier: phone }),
    });
    // سیاست ۲۰۲۶-۱۱-۰۸: حساب‌های رمزدار هم می‌توانند کد بگیرند (انتخاب
    // روش ورود با کاربر است)؛ مرز امنیتی همان است: نشست/کد لو نمی‌رود
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.ok).toBe(true);
    expect(body.user).toBeUndefined();
    expect(body.code).toBeUndefined();
    expect(noSessionCookie(res)).toBe(true);
  });

  test("verify with a wrong code → 401 and no cookie", async () => {
    const phone = uniquePhone();
    await makeMember(phone, "member", "");
    otpKeys.push(phone);
    await issueOtp(phone);
    const res = await api("/api/auth/otp", {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ identifier: phone, code: "000000" }),
    });
    expect(res.status).toBe(401);
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  test("full happy path: real code → verify → working session", async () => {
    const phone = uniquePhone();
    const m = await makeMember(phone, "member", "");
    otpKeys.push(phone);
    const { code } = await issueOtp(phone);
    const res = await api("/api/auth/otp", {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ identifier: phone, code }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok?: boolean; user?: { id?: string } };
    expect(body.ok).toBe(true);
    expect(body.user?.id).toBe(m.id);
    const cookie = res.headers.get("set-cookie") ?? "";
    expect(cookie).toContain(SESSION_COOKIE);
    const token = cookie.match(new RegExp(`${SESSION_COOKIE}=([^;]+)`))![1];
    const me = await api("/api/auth/me", {
      headers: { cookie: `${SESSION_COOKIE}=${token}` },
    });
    expect(me.ok).toBe(true);
  });

  test("verify hammering is rate-limited (429)", async () => {
    const phone = uniquePhone();
    await makeMember(phone, "member", "");
    otpKeys.push(phone);
    await issueOtp(phone);
    let saw429 = false;
    for (let i = 0; i < 12; i++) {
      const r = await api("/api/auth/otp", {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({ identifier: phone, code: "999999" }),
      });
      if (r.status === 429) {
        saw429 = true;
        break;
      }
    }
    expect(saw429).toBe(true);
  });
});

/* ── D. Integration: bookings authorization ── */

describe("bookings authorization (integration)", () => {
  test("GET without a session → 401", async () => {
    const res = await api(`/api/bookings?phone=${uniquePhone()}`);
    expect(res.status).toBe(401);
  });

  test("member cannot read another phone's bookings → 403", async () => {
    const ownPhone = uniquePhone();
    const m = await makeMember(ownPhone, "member", "");
    const token = signSession({ uid: m.id, role: "member", exp: Date.now() + 60_000, pv: passwordFingerprint("") });
    const res = await api(`/api/bookings?phone=${uniquePhone()}`, {
      headers: { "x-session-token": token },
    });
    expect(res.status).toBe(403);
  });

  test("member sees own phone bookings → 200", async () => {
    const phone = uniquePhone();
    const m = await makeMember(phone, "member", "");
    const b = await db.booking.create({
      data: {
        programSlug: "sec-test-program",
        fullName: "SEC TEST",
        phone,
        email: "",
        guests: 1,
        note: "",
        trackingCode: "SECTEST01",
      },
      select: { id: true },
    });
    tempBookingIds.push(b.id);
    const token = signSession({ uid: m.id, role: "member", exp: Date.now() + 60_000, pv: passwordFingerprint("") });
    const res = await api(`/api/bookings?phone=${phone}`, {
      headers: { "x-session-token": token },
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { total?: number; items?: unknown[] };
    expect(body.total).toBe(1);
    expect(Array.isArray(body.items)).toBe(true);
  });

  test("editor (panel role) can view any phone → 200", async () => {
    const ed = await makeMember(uniquePhone(), "editor", "");
    const token = signSession({ uid: ed.id, role: "editor", exp: Date.now() + 60_000, pv: passwordFingerprint("") });
    const res = await api(`/api/bookings?phone=${uniquePhone()}`, {
      headers: { "x-session-token": token },
    });
    expect(res.status).toBe(200);
  });
});

/* ── E. Integration: tracking codes + cancel (session-based, فاز ۱/۲) ── */

describe("booking tracking code + cancel (integration)", () => {
  test("new bookings get strong codes; cancel + idempotent re-cancel work", async () => {
    const nowIso = new Date().toISOString();
    const candidates = await db.program.findMany({
      where: { startISO: { gte: nowIso } },
      orderBy: { createdAt: "desc" },
      take: 20,
    });
    // فقط برنامهٔ «در حال ثبت‌نام» — جدیدترین برنامهٔ آینده ممکن است «به‌زودی»
    // باشد که ثبت‌نامش باز نیست و API با 409 رد می‌کند (خطای داده‌ای، نه کد).
    const program = candidates.find((p) => p.status === "در حال ثبت‌نام" && p.capacity - p.booked >= 1);
    if (!program) {
      console.log("[sec-test] no open future program — skipping");
      return;
    }
    const phone = uniquePhone();
    const m = await makeMember(phone);
    const token = signSession({ uid: m.id, role: "member", exp: Date.now() + 60_000, pv: passwordFingerprint("") });
    const auth = { ...jsonHeaders, cookie: `${SESSION_COOKIE}=${token}` };
    const res = await api("/api/booking", {
      method: "POST",
      headers: auth,
      body: JSON.stringify({
        programSlug: program.slug,
        firstName: "SEC",
        lastName: "TEST",
        phone,
        email: "sec-test@invalid.local",
        note: "sec-test",
      }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { trackingCode?: string };
    const code = body.trackingCode ?? "";
    expect(code).toHaveLength(10);
    expect(code).not.toMatch(/[0O1IL]/);
    const row = await db.booking.findFirst({ where: { trackingCode: code, phone }, select: { id: true } });
    if (row) tempBookingIds.push(row.id);

    const cancel = await api("/api/booking/cancel", {
      method: "POST",
      headers: auth,
      body: JSON.stringify({ trackingCode: code }),
    });
    expect(cancel.status).toBe(200);
    const again = await api("/api/booking/cancel", {
      method: "POST",
      headers: auth,
      body: JSON.stringify({ trackingCode: code }),
    });
    expect(again.status).toBe(200);
    expect(((await again.json()) as { alreadyCancelled?: boolean }).alreadyCancelled).toBe(true);
  });

  test("cancel brute force is rate-limited per session user (429)", async () => {
    const phone = uniquePhone();
    const m = await makeMember(phone);
    const token = signSession({ uid: m.id, role: "member", exp: Date.now() + 60_000, pv: passwordFingerprint("") });
    let saw429 = false;
    for (let i = 0; i < 10; i++) {
      const r = await api("/api/booking/cancel", {
        method: "POST",
        headers: { ...jsonHeaders, cookie: `${SESSION_COOKIE}=${token}` },
        body: JSON.stringify({ trackingCode: "WRONGCODE99" }),
      });
      if (r.status === 429) {
        saw429 = true;
        break;
      }
    }
    expect(saw429).toBe(true);
  });
});
