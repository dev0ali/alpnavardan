import { createHmac, timingSafeEqual } from "crypto";
import { getSessionSecret, passwordFingerprint } from "@/lib/auth";

/**
 * ورود دو مرحله‌ای (2FA) — توکنِ «نیمه‌وارد» بین دو مرحله.
 *
 * وقتی عامل اول (رمز عبور یا کد یکبارمصرف) تأیید شد ولی عامل دوم مانده،
 * به‌جای نشست، این توکن کوتاه‌عمر (۵ دقیقه) برمی‌گردد؛ کاربر عامل دوم را
 * می‌فرستد و با همین توکن نشست واقعی صادر می‌شود.
 *
 * - امضا: HMAC-SHA256 با همان secret نشست‌ها، اما در دامنهٔ جدا («p2fa:»)
 *   — توکن نشست نمی‌تواند نقش توکن نیمه‌وارد را بازی کند و برعکس.
 * - pv (اثرانگشت رمز): تغییر رمز در میانهٔ جریان، توکن را بی‌اعتبار می‌کند.
 * - exp: عمر ۵ دقیقه؛ نشست واقعی فقط پس از تأیید عامل دوم ساخته می‌شود.
 */

export const PENDING_2FA_TTL_MS = 5 * 60_000;

/** کدام عامل دوم باقی مانده است. */
export type Pending2faNeeds = "totp" | "password";

export interface Pending2faPayload {
  /** نشانگر نوع توکن — همیشه 1 */
  p2fa: 1;
  uid: string;
  needs: Pending2faNeeds;
  exp: number;
  /** اثرانگشت رمز فعلی — با تغییر رمز توکن می‌میرد */
  pv: string;
}

const b64u = (buf: Buffer) => buf.toString("base64url");
const unb64u = (s: string) => Buffer.from(s, "base64url");

function sign(body: string): string {
  return createHmac("sha256", getSessionSecret()).update(`p2fa:${body}`).digest("base64url");
}

/** ساخت توکن نیمه‌وارد — فقط بعد از تأیید عامل اول صدا زده می‌شود. */
export function signPending2fa(member: { id: string; passwordHash: string }, needs: Pending2faNeeds): string {
  const payload: Pending2faPayload = {
    p2fa: 1,
    uid: member.id,
    needs,
    exp: Date.now() + PENDING_2FA_TTL_MS,
    pv: passwordFingerprint(member.passwordHash),
  };
  const body = b64u(Buffer.from(JSON.stringify(payload), "utf8"));
  return `${body}.${sign(body)}`;
}

/**
 * بازکردن و اعتبارسنجی توکن نیمه‌وارد.
 * برمی‌گرداند: { ok: true, payload } یا { ok: false, reason }.
 * reason «password_changed» یعنی رمز وسط جریان عوض شده — کاربر باید از اول شروع کند.
 */
export function verifyPending2fa(
  token: string,
  member: { id: string; passwordHash: string }
): { ok: true; payload: Pending2faPayload } | { ok: false; reason: "invalid" | "expired" | "password_changed" } {
  const [body, sig] = String(token ?? "").split(".");
  if (!body || !sig) return { ok: false, reason: "invalid" };
  const expected = sign(body);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return { ok: false, reason: "invalid" };
  let payload: Pending2faPayload;
  try {
    payload = JSON.parse(unb64u(body).toString("utf8")) as Pending2faPayload;
  } catch {
    return { ok: false, reason: "invalid" };
  }
  if (payload.p2fa !== 1 || !payload.uid || (payload.needs !== "totp" && payload.needs !== "password")) {
    return { ok: false, reason: "invalid" };
  }
  if (typeof payload.exp !== "number" || payload.exp < Date.now()) return { ok: false, reason: "expired" };
  if (payload.uid !== member.id) return { ok: false, reason: "invalid" };
  if (payload.pv !== passwordFingerprint(member.passwordHash)) return { ok: false, reason: "password_changed" };
  return { ok: true, payload };
}
