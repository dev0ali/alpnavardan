"use client";

/**
 * باکس نویسنده — مشترک بین صفحهٔ گزارش سفر و صفحهٔ مقاله.
 *
 * عکس و نام از «پروفایل واقعی» نویسنده در پنل کاربران خوانده می‌شود
 * (`authorAvatar` / `authorTeamRole`)؛ اگر نویسنده عضو سایت نباشد، حروف اول
 * نام به‌عنوان جایگزین نشان داده می‌شود.
 */

import { InitialsAvatar } from "@/components/site/ui-bits";
import { cn } from "@/lib/utils";

export function AuthorCard({
  name,
  role,
  avatar,
  className,
}: {
  /** نام نویسنده (نام کامل عضو) */
  name: string;
  /** نقش نویسنده در گروه — از پروفایل اعضا */
  role?: string;
  /** عکس پروفایل — از پروفایل اعضا */
  avatar?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-4 rounded-3xl border border-line bg-card p-6 shadow-card",
        className
      )}
    >
      <InitialsAvatar name={name} size={56} src={avatar} />
      <div className="min-w-0">
        <div className="text-xs text-smoke">نویسنده</div>
        <div className="truncate font-extrabold text-forest-ink">{name}</div>
        {role ? <div className="truncate text-sm text-smoke">{role}</div> : null}
      </div>
    </div>
  );
}
