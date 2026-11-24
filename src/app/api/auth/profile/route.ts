import { NextRequest, NextResponse } from "next/server";
import { unlink } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { getSessionUser, joinFullName, MAX_BIO_LEN, splitFullName } from "@/lib/auth";
import { UPLOADS_ROOT } from "@/lib/media-thumbs";

export const dynamic = "force-dynamic";

const MAX_AVATAR_BYTES = 300 * 1024; // dataURL فشردهٔ سمت کلاینت

/** فقط فایل‌های آواتار با فرمت استاندارد «av-<hex>.jpg» قابل حذف از دیسک‌اند. */
const AVATAR_FILE_RE = /^\/uploads\/avatars\/(av-[a-f0-9]{6,16}\.jpg)$/;
const AVATAR_DIR = path.join(UPLOADS_ROOT, "avatars");

/**
 * POST /api/auth/profile — ویرایش پروفایل از پنل کاربری.
 * {firstName?, lastName?, fullName?, bio?, avatar?, notifyNewProgram?, notifyNewProgramSms?, notifyReminder?}
 * fullName قدیمی هم پذیرفته می‌شود (به نام/نام‌خانوادگی شکسته می‌شود).
 * موبایل/ایمیل فقط از مسیر تأیید کد (phone/* و email/*) تغییر می‌کنند، نه اینجا.
 */
export async function POST(req: NextRequest) {
  const session = await getSessionUser(req);
  if (!session) {
    return NextResponse.json({ ok: false, error: "ابتدا وارد حساب خود شوید." }, { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as
    | { firstName?: string; lastName?: string; fullName?: string; bio?: string; avatar?: string; notifyNewProgram?: boolean; notifyNewProgramSms?: boolean; notifyReminder?: boolean; notifyChannelTelegram?: boolean; notifyChannelBale?: boolean }
    | null;
  let firstName = typeof body?.firstName === "string" ? body.firstName.trim() : undefined;
  let lastName = typeof body?.lastName === "string" ? body.lastName.trim() : undefined;
  const legacyFull = String(body?.fullName ?? "").trim();
  const bio = typeof body?.bio === "string" ? body.bio.trim().slice(0, MAX_BIO_LEN) : undefined;
  const avatar = typeof body?.avatar === "string" ? body.avatar : undefined;

  if (legacyFull && (firstName === undefined || lastName === undefined)) {
    const split = splitFullName(legacyFull);
    if (firstName === undefined) firstName = split.firstName;
    if (lastName === undefined) lastName = split.lastName;
  }

  if (firstName === undefined && lastName === undefined && !legacyFull && bio === undefined && avatar === undefined && body?.notifyNewProgram === undefined && body?.notifyNewProgramSms === undefined && body?.notifyReminder === undefined && body?.notifyChannelTelegram === undefined && body?.notifyChannelBale === undefined) {
    return NextResponse.json({ ok: false, error: "چیزی برای ذخیره ارسال نشده است." }, { status: 400 });
  }
  if (firstName !== undefined && firstName.length < 2) {
    return NextResponse.json({ ok: false, error: "نام را کامل وارد کنید." }, { status: 400 });
  }
  if (lastName !== undefined && lastName.length < 2) {
    return NextResponse.json({ ok: false, error: "نام خانوادگی را کامل وارد کنید." }, { status: 400 });
  }
  if (avatar !== undefined) {
    // آواتار یا خالی است، یا data-URL قدیمی، یا مسیر فایل آپلودی جدید (/api/avatar)
    if (avatar !== "" && !avatar.startsWith("data:image/") && !avatar.startsWith("/uploads/avatars/")) {
      return NextResponse.json({ ok: false, error: "فقط تصویر مجاز است." }, { status: 400 });
    }
    if (avatar.length > MAX_AVATAR_BYTES) {
      return NextResponse.json({ ok: false, error: "حجم تصویر پروفایل زیاد است." }, { status: 400 });
    }
  }

  const member = await db.member.update({
    where: { id: session.id },
    data: {
      ...(firstName !== undefined || lastName !== undefined
        ? {
            firstName: firstName ?? session.firstName,
            lastName: lastName ?? session.lastName,
            fullName: joinFullName(firstName ?? session.firstName, lastName ?? session.lastName),
          }
        : {}),
      ...(bio !== undefined ? { bio } : {}),
      ...(avatar !== undefined ? { avatar } : {}),
      ...(typeof body?.notifyNewProgram === "boolean" ? { notifyNewProgram: body.notifyNewProgram } : {}),
      ...(typeof body?.notifyNewProgramSms === "boolean" ? { notifyNewProgramSms: body.notifyNewProgramSms } : {}),
      ...(typeof body?.notifyReminder === "boolean" ? { notifyReminder: body.notifyReminder } : {}),
      ...(typeof body?.notifyChannelTelegram === "boolean" ? { notifyChannelTelegram: body.notifyChannelTelegram } : {}),
      ...(typeof body?.notifyChannelBale === "boolean" ? { notifyChannelBale: body.notifyChannelBale } : {}),
    },
  });

  // فایل آواتار قبلی — وقتی عکس حذف یا تعویض می‌شود و دیگر به کاربری ارجاع
  // ندارد، از دیسک پاک می‌شود تا فایل بی‌صاحب روی سرور جمع نشود (خواستهٔ
  // کاربر: حالت پیش‌فرض نباید تصویر آپلودشدهٔ قبلی باشد).
  if (avatar !== undefined && avatar !== session.avatar && AVATAR_FILE_RE.test(session.avatar)) {
    const stillUsed = await db.member.count({ where: { avatar: session.avatar } }).catch(() => 1);
    if (stillUsed === 0) {
      const fileName = AVATAR_FILE_RE.exec(session.avatar)![1];
      await unlink(path.join(AVATAR_DIR, fileName)).catch(() => {});
    }
  }

  return NextResponse.json({
    ok: true,
    user: {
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
      hasPassword: member.passwordHash !== "",
      label: member.label,
      labelColor: member.labelColor,
      phoneVerified: member.phoneVerified,
      emailVerified: member.emailVerified,
      notifyNewProgram: member.notifyNewProgram,
      notifyNewProgramSms: member.notifyNewProgramSms,
      notifyReminder: member.notifyReminder,
      notifyChannelTelegram: member.notifyChannelTelegram,
      notifyChannelBale: member.notifyChannelBale,
    },
  });
}
