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
  const payload = { uid: "sec-test-uid", role: "admin", exp: Date.now() + 60_000 };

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

  test("T3: AUTH_SECRET is independent — tokens derived from ADMIN_PASSWORD are rejected", () => {
    const adminPassword = process.env.ADMIN_PASSWORD ?? "";
    expect(adminPassword.length).toBeGreaterThan(0); // test env sanity
    const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
    // attacker-derived secrets: raw ADMIN_PASSWORD and the legacy derivation
    for (const wrongSecret of [adminPassword, `alpnavardan-session::${adminPassword}`]) {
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

  test("T2: missing AUTH_SECRET must not fall back to a default secret", () => {
    const script = `import "./src/lib/auth.ts"; console.log("BOOTED");`;
    const res = spawnSync("bun", ["-e", script], {
      cwd: path.resolve(import.meta.dir, ".."),
      env: { ...process.env, AUTH_SECRET: "" },
      encoding: "utf8",
    });
    expect(res.stdout.includes("BOOTED")).toBe(false);
    expect(res.status).not.toBe(0);
    expect(`${res.stderr}${res.stdout}`).toContain("AUTH_SECRET is required");
  });

  test("T10: no ADMIN_PASSWORD + no existing admin → bootstrap fails without creating anything", async () => {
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
    expect(res.stdout).not.toContain("CREATED");
    expect(res.stdout).toContain("REJECTED");
    expect(`${res.stderr}`).toContain("ADMIN_PASSWORD is required");
    const ghost = await db.member.findFirst({ where: { email: ghostEmail } });
    expect(ghost).toBeNull();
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
    const [, sig] = adminCookie.split("=")[1].split(".");
    const bad = `${SESSION_COOKIE}=eyJ1aWQiOiJ4In0.${sig}`;
    const res = await api("/api/admin/settings", { headers: { cookie: bad } });
    expect([401, 403]).toContain(res.status);
  });

  test("T8b: expired session cookie is rejected on the HTTP surface", async () => {
    const expired = signSession({
      uid: adminUserId,
      role: "admin",
      exp: Date.now() - 1000,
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
