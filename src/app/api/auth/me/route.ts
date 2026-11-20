import { NextRequest, NextResponse } from "next/server";
import { clearSessionCookie, getSessionUser, readSession } from "@/lib/auth";
import { SESSION_COOKIE } from "@/lib/roles";
import { revokeSessionRow } from "@/lib/sessions";

export const dynamic = "force-dynamic";

/** GET /api/auth/me — کاربر نشست فعلی (برای نوار وضعیت هدر و پنل). */
export async function GET(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) {
    return NextResponse.json({ ok: false, error: "نشستی وجود ندارد." }, { status: 401 });
  }
  return NextResponse.json({ ok: true, user });
}

/** POST /api/auth/me?action=logout — خروج: ابطال ردیف نشست + پاک‌سازی کوکی. */
export async function DELETE(req: NextRequest) {
  // ردیف نشست (اگر هست) ابطال شود تا همان توکن دیگر نپذیرد — حتی پیش از انقضا
  const payload = readSession(req);
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (payload && token) {
    await revokeSessionRow(payload.uid, payload.sid ?? null, token);
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(clearSessionCookie());
  return res;
}
