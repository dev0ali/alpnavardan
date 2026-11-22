"use client";

import { RichHtml } from "@/components/site/rich-html";
import { HOME_CRUMB } from "@/components/site/page-breadcrumb";
import { PageHero } from "./view-helpers";
import { useSettings } from "@/lib/use-settings";
import { PAGE_SEEDS } from "@/lib/static-pages";

/** Static legal pages — «شرایط استفاده» و «حریم خصوصی» (linked from login modal + newsletter). */

function PageShell({
  pageKey,
  lead,
  crumb,
  children,
}: {
  /** کلید هیرو — terms یا privacy (از پنل «هیرو صفحات» تنظیم می‌شود) */
  pageKey: "terms" | "privacy";
  lead: string;
  crumb: string;
  children: React.ReactNode;
}) {
  return (
    <div className="animate-in-fa">
      {/* هیروی یکدست صفحات — همان ساختار تقویم (آیکون/عنوان/زیرعنوان/خط) */}
      <PageHero pageKey={pageKey} defaultSubtitle={lead} breadcrumbItems={[HOME_CRUMB, { label: crumb }]} />
      <div className="mx-auto max-w-[900px] px-4 md:px-6 py-10 space-y-5">{children}</div>
    </div>
  );
}

export function TermsView() {
  const settings = useSettings();
  /* محتوای ویرایش‌شده از پنل — خالی = متن پیش‌فرض PAGE_SEEDS (همان چیزی که ادیتور نشان می‌دهد) */
  const html = settings.pageTerms.trim() || PAGE_SEEDS.terms;
  return (
    <PageShell
      pageKey="terms"
      lead="مقررات حاکم بر استفاده از وب‌سایت، عضویت و ثبت‌نام در برنامه‌های گروه کوهنوردی آلپ نوردان تهران. لطفاً پیش از ثبت‌نام این شرایط را با دقت بخوانید."
      crumb="قوانین گروه"
    >
      <RichHtml
        html={html}
        className="bg-card rounded-2xl border border-line p-6 shadow-card [&_h2]:text-forest-ink [&_h2]:text-lg [&_h2]:font-bold [&_p]:text-[14.5px] [&_p]:leading-8 [&_p]:text-ink/85 [&_ul]:list-disc [&_ul]:pe-5 [&_li]:text-[14.5px] [&_li]:leading-8 [&_li]:text-ink/85 [&_a]:text-forest-ink"
      />
      <p className="text-center text-sm text-smoke pt-2">
        پرسشی دربارهٔ شرایط دارید؟ از <a href="/#/contact" className="text-forest-ink font-bold underline underline-offset-4">صفحهٔ تماس</a> بپرسید.
      </p>
    </PageShell>
  );
}

export function PrivacyView() {
  const settings = useSettings();
  /* محتوای ویرایش‌شده از پنل — خالی = متن پیش‌فرض PAGE_SEEDS (همان چیزی که ادیتور نشان می‌دهد) */
  const html = settings.pagePrivacy.trim() || PAGE_SEEDS.privacy;
  return (
    <PageShell
      pageKey="privacy"
      lead="شفافیت کامل دربارهٔ اطلاعاتی که جمع‌آوری می‌کنیم، چرا جمع می‌کنیم و چه کارهایی با آن‌ها انجام نمی‌دهیم."
      crumb="حریم خصوصی"
    >
      <RichHtml
        html={html}
        className="bg-card rounded-2xl border border-line p-6 shadow-card [&_h2]:text-forest-ink [&_h2]:text-lg [&_h2]:font-bold [&_p]:text-[14.5px] [&_p]:leading-8 [&_p]:text-ink/85 [&_ul]:list-disc [&_ul]:pe-5 [&_li]:text-[14.5px] [&_li]:leading-8 [&_li]:text-ink/85 [&_a]:text-forest-ink"
      />
    </PageShell>
  );
}
