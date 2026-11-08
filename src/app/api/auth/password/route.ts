import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser, hashPassword, readSession, renewSession, createSession, verifyPassword, MIN_PASSWORD_LEN, legacySessionId } from "@/lib/auth";
import { revokeOtherSessions } from "@/lib/sessions";
import { SESSION_COOKIE } from "@/lib/roles";
import { toFa } from "@/lib/fa";

export const dynamic = "force-dynamic";

/**
 * POST /api/auth/password — تغییر/تنظیم رمز عبور از تب «امنیت» پروفایل.
 * {next} — فقط رمز تازه؛ نشست معتبر، خودش احراز هویت است.
 *
 * با تغییر رمز: همهٔ دستگاه‌های دیگر فوراً بی‌اعتبار می‌شوند (اثرانگشت رمز
 * عوض می‌شود و ردیف نشست‌های دیگر هم ابطال می‌شود)؛ همین نشست فعلی با
 * توکن تازه و همان شناسه ادامه می‌دهد تا کاربر از تب امنیت خارج نشود.
 */
export async function POST(req: NextRequest) {
  const session = await getSessionUser(req);
  if (!session) {
    return NextResponse.json({ ok: false, error: "ابتدا وارد حساب خود شوید." }, { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as { next?: string } | null;
  const next = String(body?.next ?? "");

  if (next.length < MIN_PASSWORD_LEN) {
    return NextResponse.json({ ok: false, error: `رمز عبور جدید باید دست‌کم ${toFa(MIN_PASSWORD_LEN)} نویسه باشد.` }, { status: 400 });
  }

  const member = await db.member.findUnique({ where: { id: session.id } });
  if (!member) {
    return NextResponse.json({ ok: false, error: "حساب یافت نشد." }, { status: 404 });
  }

  if (member.passwordHash) {
    if (verifyPassword(next, member.passwordHash)) {
      return NextResponse.json({ ok: false, error: "رمز جدید نباید با رمز فعلی یکسان باشد." }, { status: 400 });
    }
  }

  const updated = await db.member.update({ where: { id: member.id }, data: { passwordHash: hashPassword(next) } });

  // نشست فعلی (از توکن درخواست) پیدا شود — sid تازه یا sid مشتق توکن قدیمی
  const payload = readSession(req);
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  const currentSid = payload?.sid ?? (token ? legacySessionId(token) : "");
  let others = 0;
  if (currentSid) {
    others = await revokeOtherSessions(member.id, currentSid);
  }

  const res = NextResponse.json({
    ok: true,
    message:
      member.passwordHash
        ? others > 0
          ? `رمز عبور تغییر کرد و اتصال ${toFa(others)} دستگاه دیگر قطع شد.`
          : "رمز عبور با موفقیت تغییر کرد."
        : "رمز عبور برای حساب شما تنظیم شد.",
  });
  if (currentSid) {
    res.cookies.set(await renewSession(currentSid, updated));
  } else {
    // بدون کوکی (مثلاً Bearer اسکریپتی) — نشست تازه صادر می‌شود
    res.cookies.set(await createSession(updated, { userAgent: req.headers.get("user-agent") ?? undefined }));
  }
  return res;
}
