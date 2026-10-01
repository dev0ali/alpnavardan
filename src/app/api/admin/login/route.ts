import { NextRequest, NextResponse } from "next/server";
import { ADMIN_TOKEN, ADMIN_USERNAME, ADMIN_MANAGER_NAME } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/login — {username, password} → {ok:true, token, name}
 * ورود پنل مدیریت با یوزر «admin» و رمز عبور ادمینی (user request).
 */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as
    | { username?: string; password?: string }
    | null;

  const username = String(body?.username ?? "").trim().toLowerCase();
  const password = String(body?.password ?? "");

  if (username !== ADMIN_USERNAME || password !== ADMIN_TOKEN) {
    return NextResponse.json(
      { ok: false, error: "نام کاربری یا رمز عبور اشتباه است." },
      { status: 401 }
    );
  }
  return NextResponse.json({ ok: true, token: ADMIN_TOKEN, name: ADMIN_MANAGER_NAME });
}
