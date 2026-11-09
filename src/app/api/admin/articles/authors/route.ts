import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { guardAdmin, apiErr } from "@/lib/admin-helpers";
import { authorRoleFor } from "@/lib/roles";
import { previewSrc } from "@/lib/media-preview";

export const dynamic = "force-dynamic";

/**
 * فهرست نویسنده‌های قابل انتخاب برای محتوا — همهٔ کاربران فعال سایت.
 * فقط مدیر می‌تواند ببیند؛ ویرایشگر نویسندهٔ محتوا روی حساب خودش قفل است
 * و نیازی به این فهرست ندارد.
 * نقش نویسنده (متن کنار نام در سایت) از «لیبل» کاربر برداشته می‌شود؛
 * اگر لیبل خالی باشد، از نقش گروهی/عمومی (authorRoleFor).
 */
export async function GET(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;

  try {
    const members = await db.member.findMany({
      where: { isActive: true },
      select: { id: true, fullName: true, label: true, role: true, teamRole: true, avatar: true },
      orderBy: [{ fullName: "asc" }],
    });
    const authors = members
      .filter((m) => m.fullName?.trim())
      .map((m) => ({
        id: m.id,
        name: m.fullName.trim(),
        /** نقش نمایشی — اولویت با لیبل کنار نام کاربر */
        role: m.label?.trim() || authorRoleFor(m.role, m.teamRole),
        /** عکس پروفایل — از مسیر پویا برای پنل (تازهٔ همیشه) */
        avatar: m.avatar ? previewSrc(m.avatar) : "",
      }));
    return NextResponse.json({ ok: true, authors });
  } catch (e) {
    console.error("[admin-article-authors:GET]", e);
    return apiErr("خطا در خواندن فهرست نویسنده‌ها.", 500);
  }
}
