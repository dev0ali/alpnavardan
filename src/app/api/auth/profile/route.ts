import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

const MAX_AVATAR_BYTES = 300 * 1024; // dataURL فشردهٔ سمت کلاینت

/**
 * POST /api/auth/profile — ویرایش پروفایل از پنل کاربری.
 * {fullName?, avatar?} → اطلاعات به‌روزشده حساب.
 */
export async function POST(req: NextRequest) {
  const session = await getSessionUser(req);
  if (!session) {
    return NextResponse.json({ ok: false, error: "ابتدا وارد حساب خود شوید." }, { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as { fullName?: string; avatar?: string } | null;
  const fullName = String(body?.fullName ?? "").trim();
  const avatar = typeof body?.avatar === "string" ? body.avatar : undefined;

  if (!fullName && avatar === undefined) {
    return NextResponse.json({ ok: false, error: "چیزی برای ذخیره ارسال نشده است." }, { status: 400 });
  }
  if (fullName && fullName.length < 3) {
    return NextResponse.json({ ok: false, error: "نام و نام خانوادگی را کامل وارد کنید." }, { status: 400 });
  }
  if (avatar !== undefined) {
    if (avatar !== "" && !avatar.startsWith("data:image/")) {
      return NextResponse.json({ ok: false, error: "فقط تصویر مجاز است." }, { status: 400 });
    }
    if (avatar.length > MAX_AVATAR_BYTES) {
      return NextResponse.json({ ok: false, error: "حجم تصویر پروفایل زیاد است." }, { status: 400 });
    }
  }

  const member = await db.member.update({
    where: { id: session.id },
    data: {
      ...(fullName ? { fullName } : {}),
      ...(avatar !== undefined ? { avatar } : {}),
    },
  });

  return NextResponse.json({
    ok: true,
    user: {
      id: member.id,
      fullName: member.fullName,
      email: member.email,
      phone: member.phone,
      role: member.role,
      avatar: member.avatar,
      hasPassword: member.passwordHash !== "",
      label: member.label,
      labelColor: member.labelColor,
    },
  });
}
