import { NextRequest, NextResponse } from "next/server";
import { getSessionUser, legacySessionId, readSession } from "@/lib/auth";
import { SESSION_COOKIE } from "@/lib/roles";
import { listSessions, revokeOtherSessions, revokeSessionRow } from "@/lib/sessions";
import { logAuthAttempt } from "@/lib/auth-log";
import { getClientIp } from "@/lib/client-ip";
import { toFa } from "@/lib/fa";

export const dynamic = "force-dynamic";

/**
 * GET /api/auth/sessions — فهرست نشست‌های فعال و دستگاه‌های واردشدهٔ کاربر.
 * نشستِ «در حال نمایش» با current=true مشخص می‌شود.
 */
export async function GET(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) {
    return NextResponse.json({ ok: false, error: "ابتدا وارد حساب خود شوید." }, { status: 401 });
  }
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  const payload = readSession(req);
  const currentSid = payload?.sid ?? (token ? legacySessionId(token) : "");
  const sessions = await listSessions(user.id, currentSid);
  return NextResponse.json({ ok: true, sessions, currentSid });
}

/**
 * DELETE /api/auth/sessions — {id} یک نشست غیر از فعلی را ابطال می‌کند؛
 * بدون id همهٔ دستگاه‌های «دیگر» ابطال می‌شوند. نشست فعلی هرگز ابطال نمی‌شود.
 */
export async function DELETE(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) {
    return NextResponse.json({ ok: false, error: "ابتدا وارد حساب خود شوید." }, { status: 401 });
  }
  const body = (await req.json().catch(() => null)) as { id?: string } | null;
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  const payload = readSession(req);
  const currentSid = payload?.sid ?? (token ? legacySessionId(token) : "");

  if (body?.id) {
    if (body.id === currentSid) {
      return NextResponse.json(
        { ok: false, error: "نشست فعلی قابل ابطال نیست — برای خروج از دکمهٔ «خروج» استفاده کنید." },
        { status: 400 }
      );
    }
    const done = await revokeSessionRow(user.id, body.id);
    if (!done) {
      return NextResponse.json(
        { ok: false, error: "نشست یافت نشد یا قبلاً ابطال شده است." },
        { status: 404 }
      );
    }
    await logAuthAttempt({
      event: "session-revoke",
      method: "password",
      username: user.phone || user.email,
      success: true,
      reason: "ابطال یک دستگاه دیگر از تب امنیت",
      ip: getClientIp(req),
      userAgent: req.headers.get("user-agent") ?? "",
    });
    return NextResponse.json({ ok: true, message: "نشست دستگاه موردنظر باطل شد." });
  }

  const count = await revokeOtherSessions(user.id, currentSid);
  if (count > 0) {
    await logAuthAttempt({
      event: "session-revoke",
      method: "password",
      username: user.phone || user.email,
      success: true,
      reason: `خروج از همهٔ دستگاه‌های دیگر (${count} دستگاه)`,
      ip: getClientIp(req),
      userAgent: req.headers.get("user-agent") ?? "",
    });
  }
  return NextResponse.json({
    ok: true,
    message: count > 0 ? `اتصال ${toFa(count)} دستگاه دیگر قطع شد.` : "دستگاه دیگری برای ابطال نبود.",
    count,
  });
}
