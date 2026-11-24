"use client";

import { useEffect } from "react";
import { BellRing, ChevronLeft, Settings2 } from "lucide-react";
import { AppLink as Link } from "@/components/site/app-link";
import { PageBreadcrumb, HOME_CRUMB } from "@/components/site/page-breadcrumb";
import { NotificationInbox } from "@/components/site/notification-inbox";
import { useUi } from "@/lib/store";
import { AuthPromptMenu } from "@/components/site/auth-prompt";

/**
 * صفحهٔ مستقل «صندوق اعلان‌های من» — آدرس اختصاصی (/notifications)
 * برای مرور، فیلتر و مدیریت همهٔ هشدارها، پیام‌ها و اطلاع‌رسانی‌های گروه.
 */
export function NotificationsView() {
  const { user } = useUi();

  useEffect(() => {
    if (!user) useUi.getState().openLogin?.();
  }, [user]);

  if (!user) {
    return (
      <>
        <PageBreadcrumb items={[HOME_CRUMB, { label: "صندوق اعلان‌ها" }]} />
        <div className="mx-auto max-w-[1200px] px-4 md:px-6 pt-6 pb-24 text-center">
          <div className="mx-auto max-w-md rounded-2xl border border-line bg-card p-8">
            <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-forest-tint text-forest-ink">
              <BellRing className="size-7" />
            </span>
            <h1 className="mt-4 text-2xl font-black text-forest-ink">صندوق اعلان‌های من</h1>
            <p className="mt-2 text-sm leading-7 text-smoke">
              برای دیدن هشدارهای هواشناسی، اطلاع‌رسانی برنامه‌ها و پیام‌های مدیران، وارد حساب خود شوید.
            </p>
          </div>
          <AuthPromptMenu />
        </div>
      </>
    );
  }

  return (
    <div className="animate-in-fa">
      <PageBreadcrumb items={[HOME_CRUMB, { label: "صندوق اعلان‌ها" }]} />
      <div className="mx-auto max-w-[960px] px-4 md:px-6 pt-2 pb-14">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
          <div className="flex items-center gap-3.5">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl border border-line bg-card text-sky-brand">
              <BellRing className="size-5.5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-2xl md:text-[30px] font-black text-forest-ink leading-snug">
                صندوق اعلان‌های من
              </h1>
              <p className="mt-0.5 text-sm text-smoke">
                هشدارهای هواشناسی قله‌ها، وضعیت ثبت‌نام‌ها و پیام‌های گروه
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/profile?tab=notifs"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-card px-3.5 text-xs font-bold text-forest-ink transition-colors hover:bg-sand whitespace-nowrap shrink-0"
            >
              <Settings2 className="size-3.5 text-sky-brand" aria-hidden="true" />
              تنظیمات کانال‌های ارسال
            </Link>
            <Link
              href="/profile"
              className="inline-flex h-9 items-center gap-1 rounded-lg px-3 text-xs font-bold text-smoke transition-colors hover:text-forest-ink whitespace-nowrap shrink-0"
            >
              بازگشت به پروفایل
              <ChevronLeft className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
        </header>

        <NotificationInbox />
      </div>
    </div>
  );
}
