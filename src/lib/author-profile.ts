import { db } from "@/lib/db";

/**
 * پروفایل نویسنده برای صفحه‌های عمومی گزارش/مقاله — از پروفایل اعضای گروه:
 * - عکس پروفایل کاربر (avatar) — همیشه تازه است؛ تغییر عکس در پنل کاربران
 *   بی‌درنگ در همهٔ گزارش‌ها/مقالات دیده می‌شود.
 * - نقش نمایشی نویسنده — اولویت با «لیبل کنار نام کاربر» (برچسب دلخواه
 *   مدیر)؛ اگر خالی باشد «نقش کاربر در گروه» (teamRole) نشان داده می‌شود.
 *   همان اولویتی که فهرست نویسندگان پنل و کارت‌های سایت رعایت می‌کنند.
 *
 * تطبیق با نام نمایشی (fullName) انجام می‌شود چون محتواها فقط نام را نگه
 * می‌دارند؛ اگر عضوی با این نام نبود، هیچ چیزی تغییر نمی‌کند.
 */
export interface AuthorProfile {
  avatar: string;
  /** نقش نمایشی نویسنده — لیبل کنار نام کاربر، وگرنه نقش گروهی */
  teamRole: string;
}

export async function authorProfiles(names: string[]): Promise<Map<string, AuthorProfile>> {
  const uniq = [...new Set(names.map((n) => n.trim()).filter(Boolean))];
  if (uniq.length === 0) return new Map();
  const members = await db.member.findMany({
    where: { fullName: { in: uniq } },
    select: { fullName: true, avatar: true, teamRole: true, label: true },
  });
  return new Map(
    members.map((m) => [
      m.fullName,
      {
        avatar: m.avatar ?? "",
        // لیبل کنار نام کاربر مقدم است؛ در نبودش نقش گروهی کاربر
        teamRole: m.label?.trim() || m.teamRole?.trim() || "",
      },
    ])
  );
}

/**
 * عکس پروفایل نویسندگان دیدگاه — با شناسهٔ حساب (ownerId) تطبیق داده می‌شود
 * تا حتی با نام نمایشیِ مشترک، عکسِ درستِ هر دیدگاه نشان داده شود.
 */
export async function memberAvatarsById(ids: string[]): Promise<Map<string, string>> {
  const uniq = [...new Set(ids.map((i) => i.trim()).filter(Boolean))];
  if (uniq.length === 0) return new Map();
  const members = await db.member.findMany({
    where: { id: { in: uniq } },
    select: { id: true, avatar: true },
  });
  return new Map(members.map((m) => [m.id, m.avatar ?? ""]));
}
