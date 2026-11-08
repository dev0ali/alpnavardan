"use client";

import { useEffect } from "react";
import { BellRing } from "lucide-react";
import { PageBreadcrumb, HOME_CRUMB } from "@/components/site/page-breadcrumb";
import { NotificationInbox } from "@/components/site/notification-inbox";
import { useUi } from "@/lib/store";
import { AuthPromptMenu } from "@/components/site/auth-prompt";

/**
 * صفحهٔ مستقل «صندوق اعلان‌های من» — مثل پروفایل، آدرس اختصاصی دارد
 * (/notifications) و تجربهٔ کامل خواندن اعلان‌ها همین‌جاست. زنگولهٔ هدر و
 * توست اعلانِ جدید به این صفحه لینک می‌شوند.
 */
export function NotificationsView() {
  const { user } = useUi();

  // مهمان که به این آدرس بیاید، فرم ورود/ثبت‌نام همین صفحه باز می‌شود.
  useEffect(() => {
    if (!user) useUi.getState().openLogin?.();
  }, [user]);

  if (!user) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 md:px-6 pt-10 pb-24 text-center">
        <PageBreadcrumb items={[HOME_CRUMB, { label: "صندوق اعلان‌ها" }]} />
        <div className="mt-14">
          <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-forest-tint text-forest-ink">
            <BellRing className="size-7" />
          </span>
          <h1 className="mt-4 text-[26px] text-forest-ink">صندوق اعلان‌های من</h1>
          <p className="mx-auto mt-2 max-w-md text-sm leading-7 text-smoke">
            برای دیدن هشدارهای هواشناسی، اطلاع‌رسانی برنامه‌ها و پیام‌های مدیران، وارد حساب خود شوید.
          </p>
        </div>
        <AuthPromptMenu />
      </div>
    );
  }

  return (
    <div className="animate-in-fa">
      <PageBreadcrumb items={[HOME_CRUMB, { label: "صندوق اعلان‌ها" }]} />
      <div className="mx-auto max-w-[900px] px-4 md:px-6 pt-10">
        <div className="flex flex-wrap items-center gap-3 mb-8">
          <span className="size-12 rounded-2xl bg-lake-tint text-lake grid place-items-center">
            <BellRing className="size-6" />
          </span>
          <div>
            <h1 className="text-[28px] md:text-[34px] text-forest-ink leading-snug">صندوق اعلان‌های من</h1>
            <p className="text-smoke text-sm mt-0.5">هشدارها، اطلاع‌رسانی‌ها و پیام‌های سایت — همه در یک‌جا.</p>
          </div>
        </div>
        <NotificationInbox />
      </div>
    </div>
  );
}
