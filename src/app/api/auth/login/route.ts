import { NextRequest, NextResponse } from "next/server";
import { ensureAdminUser, findMemberByIdentifier, sessionCookieFor, verifyPassword } from "@/lib/auth";
import { normalizeDigits } from "@/lib/fa";
import { isPanelRole } from "@/lib/roles";

export const dynamic = "force-dynamic";

/**
 * POST /api/auth/login — ورود با رمز عبور از صفحه ورود/ثبت‌نام سایت.
 * {identifier: email|phone, password} → کوکی نشست + اطلاعات کاربر.
 * حساب مدیر اصلی (arminkooh@alpnavardan.ir) در اولین فراخوانی ساخته می‌شود.
 */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as
    | { identifier?: string; password?: string }
    | null;

  const identifier = String(body?.identifier ?? "").trim();
  const password = String(body?.password ?? "");
  if (!identifier || !password) {
    return NextResponse.json(
      { ok: false, error: "ایمیل/شماره موبایل و رمز عبور الزامی است." },
      { status: 400 }
    );
  }

  await ensureAdminUser();

  const normalized = normalizeDigits(identifier).trim();
  const member = await findMemberByIdentifier(normalized);
  if (!member || !member.passwordHash || !verifyPassword(password, member.passwordHash)) {
    return NextResponse.json(
      { ok: false, error: "ایمیل/شماره موبایل یا رمز عبور اشتباه است." },
      { status: 401 }
    );
  }
  if (member.isActive === false) {
    return NextResponse.json(
      { ok: false, error: "حساب کاربری شما غیرفعال شده است — با مدیر گروه تماس بگیرید." },
      { status: 403 }
    );
  }

  const user = {
    id: member.id,
    fullName: member.fullName,
    firstName: member.firstName,
    lastName: member.lastName,
    bio: member.bio,
    isActive: member.isActive,
    email: member.email,
    phone: member.phone,
    role: member.role,
    avatar: member.avatar,
    hasPassword: true,
    label: member.label,
    labelColor: member.labelColor,
  };
  const res = NextResponse.json({ ok: true, user, isPanel: isPanelRole(member.role) });
  res.cookies.set(sessionCookieFor(member));
  return res;
}
