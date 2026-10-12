import { createHmac, randomBytes, randomInt, timingSafeEqual } from "crypto";
import { getSessionSecret } from "@/lib/auth";
import { toFa } from "@/lib/fa";

/**
 * کپچای داخلی بدون وابستگی خارجی — لایهٔ اصطکاک روی فرم‌های حساس (ورود،
 * فراموشی رمز، ارسال کد پیامک) وقتی شمارنده‌های ضد سوءاستفاده بالا می‌روند.
 *
 * مدل: سؤال ریاضی ساده («۷ + ۵ = ؟») که به‌صورت SVG با نویز رندر می‌شود +
 * توکن امضاشده (HMAC-SHA256 با AUTH_SECRET) حاوی جواب هش‌شده، شناسهٔ یکتا و
 * انقضا. پاسخ سمت سرور با مقایسهٔ زمان‌ثابت بررسی و توکن بلافاصله تک‌مصرف
 * می‌شود (مجموعهٔ درون‌حافظه‌ای + sweep) تا بازپخش ممکن نباشد.
 *
 * صادقانه دربارهٔ قدرت: این کپچا در برابر OCR ساده مقاومِ نسبی است (گلیف‌های
 * چرخیده + نویز + غیرقابل انتخاب بودن متن) ولی سد اصلی نیست؛ سد اصلی
 * محدودیت نرخ + بن IP است. برای تهدید بالاتر باید reCAPTCHA/Turnstile خارجی
 * گذاشت (نیازمند کلید سایت).
 */

const TOKEN_TTL_MS = 10 * 60_000;

const usedTokens = new Map<string, number>(); // jti -> expMs
let lastSweep = Date.now();

function sweep(now: number) {
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [k, exp] of usedTokens) if (exp <= now) usedTokens.delete(k);
  if (usedTokens.size > 10_000) {
    const keys = [...usedTokens.keys()].slice(0, 2_000);
    for (const k of keys) usedTokens.delete(k);
  }
}

export interface CaptchaChallenge {
  /** توکن امضاشده — همراه پاسخ کاربر به سرور برگردد */
  token: string;
  /** قطعهٔ SVG آمادهٔ رندر (۱۷۰×۶۴) */
  svg: string;
  /** ثانیه تا انقضای توکن */
  expiresInSec: number;
}

function sign(payload: string): string {
  return createHmac("sha256", getSessionSecret()).update(payload).digest("hex");
}

function b64url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

function unB64url(s: string): Buffer {
  return Buffer.from(s, "base64url");
}

/** ساخت چالش جدید — سؤال، جواب و SVG. */
export function issueCaptcha(): CaptchaChallenge {
  const now = Date.now();
  sweep(now);
  const ops = ["+", "−", "×"] as const;
  const op = ops[randomInt(0, ops.length)];
  let a: number;
  let b: number;
  let answer: number;
  if (op === "+") {
    a = randomInt(2, 10);
    b = randomInt(2, 10);
    answer = a + b;
  } else if (op === "−") {
    a = randomInt(4, 13);
    b = randomInt(1, a);
    answer = a - b;
  } else {
    a = randomInt(2, 6);
    b = randomInt(2, 6);
    answer = a * b;
  }
  const jti = randomBytes(8).toString("hex");
  const exp = now + TOKEN_TTL_MS;
  const body = b64url(JSON.stringify({ a: sign(`captcha:${answer}`), j: jti, e: exp }));
  const sig = sign(`captcha:${body}`);
  const token = `${body}.${sig}`;
  return { token, svg: renderSvg(a, op, b), expiresInSec: Math.round(TOKEN_TTL_MS / 1000) };
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** رندر سؤال به SVG با گلیف‌های چرخیده و نویز (متن غیرقابل انتخاب). */
function renderSvg(a: number, op: string, b: number): string {
  const glyphs = [...toFa(a), " ", op, " ", ...toFa(b), " ", "=", " ", "؟"];
  const W = 170;
  const H = 64;
  const palette = ["#1d3a1f", "#2D5016", "#14532d", "#3f6212", "#0f766e"];
  let x = 12;
  const parts: string[] = [];
  for (const g of glyphs) {
    if (g === " ") {
      x += 7;
      continue;
    }
    const y = 34 + randomInt(-7, 8);
    const rot = randomInt(-24, 25);
    const size = randomInt(24, 31);
    const fill = palette[randomInt(0, palette.length)];
    parts.push(
      `<text x="${x}" y="${y}" font-size="${size}" font-weight="bold" fill="${fill}" text-anchor="middle" ` +
        `transform="rotate(${rot} ${x} ${y})" font-family="Vazirmatn, Tahoma, sans-serif">${esc(g)}</text>`
    );
    x += size * 0.62 + randomInt(-2, 4);
  }
  // نویز: خطوط و نقطه‌های تصادفی
  const noise: string[] = [];
  for (let i = 0; i < 4; i++) {
    const x1 = randomInt(0, W);
    const y1 = randomInt(0, H);
    const x2 = randomInt(0, W);
    const y2 = randomInt(0, H);
    noise.push(
      `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#2D5016" stroke-opacity="0.28" stroke-width="${randomInt(1, 3)}"/>`
    );
  }
  for (let i = 0; i < 16; i++) {
    noise.push(
      `<circle cx="${randomInt(0, W)}" cy="${randomInt(0, H)}" r="${randomInt(1, 3)}" fill="#E8A838" fill-opacity="0.5"/>`
    );
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" ` +
    `aria-label="کد امنیتی تصویری" style="user-select:none;-webkit-user-select:none;pointer-events:none">` +
    `<rect width="${W}" height="${H}" rx="10" fill="#f4efe4"/>` +
    noise.join("") +
    parts.join("") +
    `</svg>`
  );
}

export type CaptchaVerifyResult = { ok: true } | { ok: false; reason: "bad_token" | "expired" | "reused" | "mismatch" };

/** بررسی پاسخ — مقایسهٔ زمان‌ثابت روی هش جواب + تک‌مصرف کردن توکن. */
export function verifyCaptcha(token: string, answer: string): CaptchaVerifyResult {
  const now = Date.now();
  sweep(now);
  const parts = String(token ?? "").split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return { ok: false, reason: "bad_token" };
  const [body, sig] = parts as [string, string];
  const a = Buffer.from(sign(`captcha:${body}`), "hex");
  let b: Buffer;
  try {
    b = Buffer.from(sig, "hex");
  } catch {
    return { ok: false, reason: "bad_token" };
  }
  if (a.length !== b.length || !timingSafeEqual(a, b)) return { ok: false, reason: "bad_token" };
  let payload: { a?: string; j?: string; e?: number };
  try {
    payload = JSON.parse(unB64url(body).toString("utf8")) as typeof payload;
  } catch {
    return { ok: false, reason: "bad_token" };
  }
  if (!payload || typeof payload.e !== "number" || typeof payload.j !== "string" || typeof payload.a !== "string") {
    return { ok: false, reason: "bad_token" };
  }
  if (payload.e <= now) return { ok: false, reason: "expired" };
  if (usedTokens.has(payload.j)) return { ok: false, reason: "reused" };

  const given = Number(String(answer ?? "").trim().replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))));
  if (!Number.isInteger(given)) return { ok: false, reason: "mismatch" };
  const x = Buffer.from(sign(`captcha:${given}`), "hex");
  const y = Buffer.from(payload.a, "hex");
  const match = x.length === y.length && timingSafeEqual(x, y);
  // توکن چه درست چه غلط، مصرف می‌شود تا آزمون‌وخطا روی یک توکن ممکن نباشد
  usedTokens.set(payload.j, payload.e);
  if (!match) return { ok: false, reason: "mismatch" };
  return { ok: true };
}

/** فقط برای تست‌ها. */
export function __resetCaptchaForTests(): void {
  usedTokens.clear();
}
