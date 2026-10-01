import { NextRequest, NextResponse } from "next/server";
import { clearSessionCookie, getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** GET /api/auth/me — کاربر نشست فعلی (برای نوار وضعیت هدر و پنل). */
export async function GET(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) {
    return NextResponse.json({ ok: false, error: "نشستی وجود ندارد." }, { status: 401 });
  }
  return NextResponse.json({ ok: true, user });
}

/** POST /api/auth/me?action=logout — خروج: پاک‌سازی کوکی نشست. */
export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(clearSessionCookie());
  return res;
}
