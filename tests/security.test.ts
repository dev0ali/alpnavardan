/// <reference types="bun-types" />
/**
 * Security regression tests — P0 auth hardening.
 *
 * Run:  bun run test        (requires the dev server on http://localhost:3000
 *                            for the integration cases, and .env with real
 *                            values for the credential cases)
 *
 * These tests NEVER print real secret values; they only reference env values
 * at runtime and assert behavioral outcomes.
 */
import { describe, test, expect, beforeAll, afterAll } from "bun:test";
import { createHmac } from "crypto";
import { spawnSync } from "child_process";
import { mkdtempSync, readFileSync } from "fs";
import { tmpdir } from "os";
import path from "path";

import {
  signSession,
  verifySessionToken,
  verifyPassword,
  hashPassword,
  ensureAdminUser,
  passwordFingerprint,
} from "../src/lib/auth";
import { db } from "../src/lib/db";
import { SESSION_COOKIE } from "../src/lib/roles";

const BASE = process.env.TEST_BASE_URL ?? "http://localhost:3000";

/* ── helpers ── */

async function api(
  pathUrl: string,
  init: RequestInit & { headers?: Record<string, string> } = {}
): Promise<Response> {
  return fetch(`${BASE}${pathUrl}`, { ...init, headers: { ...init.headers } });
}

const uniqueEmail = () => `sec-test-${Date.now()}-${Math.floor(Math.random() * 1e6)}@invalid.local`;

const tempUserIds: string[] = [];
async function makeTempUser(role: "member" | "editor") {
  const email = uniqueEmail();
  const created = await db.member.create({
    data: {
      fullName: "SEC-TEST کاربر موقت",
      email,
      nationalId: "",
      birthLabel: "",
      phone: "",
      plan: "",
      city: "",
      experience: "",
      trackingCode: "",
      role,
      passwordHash: "",
      docsJson: "[]",
    },
    select: { id: true, email: true },
  });
  tempUserIds.push(created.id);
  return created;
}

async function cleanupTempUsers() {
  for (const id of tempUserIds.splice(0)) {
    await db.member.deleteMany({ where: { id } }).catch(() => {});
  }
}

/* ── A. Unit: session-token integrity (independent of the dev server) ── */

describe("session token integrity", () => {
  const payload = { uid: "sec-test-uid", role: "admin", exp: Date.now() + 60_000, pv: passwordFingerprint("") };

  test("T7: tampered token payload is rejected", () => {
    const token = signSession(payload);
    const [body, sig] = token.split(".");
    const tamperedBody = Buffer.from(
      Buffer.from(body, "base64url").toString("utf8").replace("admin", "editor")
    ).toString("base64url");
    expect(verifySessionToken(`${tamperedBody}.${sig}`)).toBeNull();
    // tampered signature is rejected too
    const badSig = sig.slice(0, -2) + (sig.endsWith("AA") ? "BB" : "AA");
    expect(verifySessionToken(`${body}.${badSig}`)).toBeNull();
  });

  test("T8: expired token is rejected", () => {
    const expired = signSession({ ...payload, exp: Date.now() - 1000 });
    expect(verifySessionToken(expired)).toBeNull();
  });

  test("T3: session secret is independent — tokens derived from attacker-guessable secrets are rejected", () => {
    const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
    // attacker-derived secrets: common guesses and the legacy ADMIN_PASSWORD derivation
    // — none of them may ever validate a token (the real secret lives in
    //   AUTH_SECRET / db/.auth-secret and is never derived from a password).
    for (const wrongSecret of ["admin", "password", "changeme", "secret", "alpnavardan-session::admin"]) {
      const forgedSig = createHmac("sha256", wrongSecret).update(body).digest("base64url");
      expect(verifySessionToken(`${body}.${forgedSig}`)).toBeNull();
    }
    // sanity: the real signer still works
    expect(verifySessionToken(signSession(payload))).not.toBeNull();
  });
});

/* ── B. Unit: admin bootstrap safety (DB-backed, non-destructive) ── */

describe("ensureAdminUser safety", () => {
  test("T9: existing admin account is never overwritten", async () => {
    const before = await db.member.findFirst({
      where: { role: "admin" },
      select: { id: true, passwordHash: true, fullName: true, role: true },
    });
    expect(before).not.toBeNull();
    await ensureAdminUser();
    const after = await db.member.findUnique({
      where: { id: before!.id },
      select: { passwordHash: true, fullName: true, role: true },
    });
    expect(after!.passwordHash).toBe(before!.passwordHash);
    expect(after!.role).toBe(before!.role);
    expect(after!.fullName).toBe(before!.fullName);
  });

  test("T2: missing AUTH_SECRET with no secret file → a fresh RANDOM secret is generated (never a known default)", () => {
    // طراحی فعلی (فاز ۱): AUTH_SECRET از env یا فایل کنار دیتابیس؛ در نبود هر دو،
    // secret تصادفی قوی ساخته و در فایل ذخیره می‌شود — هیچ مقدار پیش‌فرضِ معلومی
    // در کار نیست. این تست همان ویژگی امنیتی را از مسیر خالی (بدون env و فایل)
    // راستی‌آزمایی می‌کند: بوت می‌شود، فایل ساخته می‌شود و دو بوتِ مستقل secretهای
    // متفاوت می‌سازند (یعنی تصادفی است، نه ثابت/پیش‌فرض).
    const boot = (dataDir: string) => {
      const script = `import { getSessionSecret } from "./src/lib/auth.ts"; console.log("BOOTED:" + getSessionSecret().length);`;
      return spawnSync("bun", ["-e", script], {
        cwd: path.resolve(import.meta.dir, ".."),
        env: { ...process.env, AUTH_SECRET: "", AUTH_SECRET_FILE: "", DATA_DIR: dataDir },
        encoding: "utf8",
      });
    };
    const dirA = mkdtempSync(path.join(tmpdir(), "alp-t2a-"));
    const dirB = mkdtempSync(path.join(tmpdir(), "alp-t2b-"));
    const a = boot(dirA);
    const b = boot(dirB);
    // هر دو بوت موفق و secret غیرخالی
    expect(a.stdout).toContain("BOOTED:");
    expect(b.stdout).toContain("BOOTED:");
    // فایل secret در محل داده ساخته شده و محتوایش قوی و تصادفی است
    const secretA = readFileSync(path.join(dirA, ".auth-secret"), "utf8").trim();
    const secretB = readFileSync(path.join(dirB, ".auth-secret"), "utf8").trim();
    expect(secretA.length).toBeGreaterThanOrEqual(32);
    expect(secretB.length).toBeGreaterThanOrEqual(32);
    // دو بوت مستقل → دو secret متفاوت (تصادفی، نه پیش‌فرض ثابت)
    expect(secretA).not.toBe(secretB);
    for (const weak of ["changeme", "secret", "dev-secret", "alpnavardan"]) {
      expect(secretA).not.toBe(weak);
      expect(secretB).not.toBe(weak);
    }
  });

  test("T10: no ADMIN_PASSWORD → bootstrap auto-generates a strong password (never a default one)", async () => {
    // طراحی فعلی (فاز ۱): در نبود ADMIN_PASSWORD رمز قوی تصادفی ساخته و در
    // db/.admin-initial-password ذخیره می‌شود — هیچ رمز پیش‌فرضِ معلومی وجود ندارد.
    const ghostEmail = uniqueEmail();
    const script = `
      process.env.ADMIN_EMAIL = ${JSON.stringify(ghostEmail)};
      import("./src/lib/auth.ts").then(async (m) => {
        try { await m.ensureAdminUser(); console.log("CREATED"); }
        catch (e) { console.error(String(e?.message ?? e)); console.log("REJECTED"); }
        process.exit(0);
      });
    `;
    const res = spawnSync("bun", ["-e", script], {
      cwd: path.resolve(import.meta.dir, ".."),
      env: { ...process.env, ADMIN_PASSWORD: "", DATABASE_URL: process.env.DATABASE_URL },
      encoding: "utf8",
    });
    expect(res.stdout).toContain("CREATED");
    expect(res.stdout).not.toContain("REJECTED");
    const ghost = await db.member.findFirst({ where: { email: ghostEmail } });
    expect(ghost).not.toBeNull();
    // رمزِ ساخته‌شده واقعی است (هش غیرخالی) — نه رمز پیش‌فرض خالی/معروف
    expect(ghost!.passwordHash).not.toBe("");
    expect(verifyPassword("admin", ghost!.passwordHash)).toBe(false);
    expect(verifyPassword("password", ghost!.passwordHash)).toBe(false);
    tempUserIds.push(ghost!.id); // پاک‌سازی
  });
});

/* ── C. Integration: HTTP surface of the running dev server ── */

describe("admin API access control (integration)", () => {
  let adminCookie = "";
  let adminUserId = "";

  beforeAll(async () => {
    // sanity: dev server must be up
    const ping = await fetch(BASE);
    expect(ping.status).toBeLessThan(500);

    if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD) {
      // بدون اعتبارنامهٔ env فقط تست‌های بدون لاگین اجرا می‌شوند
      console.log("[sec-test] ADMIN_EMAIL/ADMIN_PASSWORD not set — skipping cookie-based cases");
      return;
    }

    // T4: real session login (credentials come from env — never printed)
    const login = await api("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        identifier: process.env.ADMIN_EMAIL ?? "",
        password: process.env.ADMIN_PASSWORD ?? "",
      }),
    });
    expect(login.status).toBe(200);
    const setCookie = login.headers.get("set-cookie") ?? "";
    const match = setCookie.match(new RegExp(`${SESSION_COOKIE}=([^;]+)`));
    expect(match).not.toBeNull();
    adminCookie = `${SESSION_COOKIE}=${match![1]}`;
    const who = (await login.json()) as { user?: { id?: string } };
    adminUserId = who.user?.id ?? "";
    expect(adminUserId).not.toBe("");
  }, 30_000);

  afterAll(async () => {
    await cleanupTempUsers();
  });

  test("T4: valid cg_session cookie grants admin API access", async () => {
    if (!adminCookie) return; // بدون اعتبارنامهٔ env اجرا نمی‌شود
    const res = await api("/api/admin/settings", { headers: { cookie: adminCookie } });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok?: boolean };
    expect(body.ok).toBe(true);
  });

  test("T1: x-admin-key header can never create admin access", async () => {
    const knownSecret = process.env.ADMIN_PASSWORD ?? ""; // the previously-known value
    const attempts = [
      { "x-admin-key": knownSecret },
      { "x-admin-key": "anything-else" },
      { "x-admin-key": "" },
    ];
    for (const headers of attempts) {
      const res = await api("/api/admin/settings", { headers });
      expect([401, 403]).toContain(res.status);
      const resUsers = await api("/api/admin/users", { headers });
      expect([401, 403]).toContain(resUsers.status);
    }
  });

  test("T5: member role is denied on admin APIs", async () => {
    const member = await makeTempUser("member");
    const token = signSession({ uid: member.id, role: "member", exp: Date.now() + 60_000, pv: passwordFingerprint("") });
    const res = await api("/api/admin/settings", { headers: { "x-session-token": token } });
    expect([401, 403]).toContain(res.status);
  });

  test("T6: editor is denied on users/settings/audit", async () => {
    const editor = await makeTempUser("editor");
    const token = signSession({ uid: editor.id, role: "editor", exp: Date.now() + 60_000, pv: passwordFingerprint("") });
    for (const route of ["/api/admin/users", "/api/admin/settings", "/api/admin/audit"]) {
      const res = await api(route, { headers: { "x-session-token": token } });
      expect(res.status).toBe(403);
    }
  });

  test("H: DB role wins over token role claim (forged admin claim on editor uid)", async () => {
    const editor = await makeTempUser("editor");
    const forged = signSession({ uid: editor.id, role: "admin", exp: Date.now() + 60_000, pv: passwordFingerprint("") });
    const res = await api("/api/admin/users", { headers: { "x-session-token": forged } });
    expect(res.status).toBe(403);
  });

  test("T7b: tampered session cookie is rejected on the HTTP surface", async () => {
    if (!adminCookie) return; // بدون اعتبارنامهٔ env اجرا نمی‌شود
    const [, sig] = adminCookie.split("=")[1].split(".");
    const bad = `${SESSION_COOKIE}=eyJ1aWQiOiJ4In0.${sig}`;
    const res = await api("/api/admin/settings", { headers: { cookie: bad } });
    expect([401, 403]).toContain(res.status);
  });

  test("T8b: expired session cookie is rejected on the HTTP surface", async () => {
    if (!adminUserId) return; // بدون اعتبارنامهٔ env اجرا نمی‌شود
    const expired = signSession({
      uid: adminUserId,
      role: "admin",
      exp: Date.now() - 1000,
      pv: passwordFingerprint(""),
    });
    const res = await api("/api/admin/settings", {
      headers: { cookie: `${SESSION_COOKIE}=${expired}` },
    });
    expect([401, 403]).toContain(res.status);
  });

  test("sanity: scrypt password verify round-trips and rejects wrong passwords", () => {
    const hash = hashPassword("correct-horse-battery");
    expect(verifyPassword("correct-horse-battery", hash)).toBe(true);
    expect(verifyPassword("wrong", hash)).toBe(false);
  });
});
