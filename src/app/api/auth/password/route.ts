import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser, hashPassword, verifyPassword, MIN_PASSWORD_LEN } from "@/lib/auth";
import { toFa } from "@/lib/fa";

export const dynamic = "force-dynamic";

/**
 * POST /api/auth/password — تغییر/تنظیم رمز عبور از پنل کاربری.
 * {current?, next} — اگر حساب رمز دارد، «current» الزامی است.
 */
export async function POST(req: NextRequest) {
  const session = await getSessionUser(req);
  if (!session) {
    return NextResponse.json({ ok: false, error: "ابتدا وارد حساب خود شوید." }, { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as { current?: string; next?: string } | null;
  const current = String(body?.current ?? "");
  const next = String(body?.next ?? "");

  if (next.length < MIN_PASSWORD_LEN) {
    return NextResponse.json({ ok: false, error: `رمز عبور جدید باید دست‌کم ${toFa(MIN_PASSWORD_LEN)} نویسه باشد.` }, { status: 400 });
  }

  const member = await db.member.findUnique({ where: { id: session.id } });
  if (!member) {
    return NextResponse.json({ ok: false, error: "حساب یافت نشد." }, { status: 404 });
  }

  if (member.passwordHash) {
    if (!current || !verifyPassword(current, member.passwordHash)) {
      return NextResponse.json({ ok: false, error: "رمز عبور فعلی درست نیست." }, { status: 403 });
    }
    if (verifyPassword(next, member.passwordHash)) {
      return NextResponse.json({ ok: false, error: "رمز جدید نباید با رمز فعلی یکسان باشد." }, { status: 400 });
    }
  }

  await db.member.update({ where: { id: member.id }, data: { passwordHash: hashPassword(next) } });
  return NextResponse.json({
    ok: true,
    message: member.passwordHash ? "رمز عبور با موفقیت تغییر کرد." : "رمز عبور برای حساب شما تنظیم شد.",
  });
}
