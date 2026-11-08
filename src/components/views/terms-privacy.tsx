"use client";

import { FileText, LifeBuoy, UserCheck, Database, Cookie } from "lucide-react";
import { RichHtml } from "@/components/site/rich-html";
import { PageBreadcrumb, HOME_CRUMB } from "@/components/site/page-breadcrumb";
import { PageHero } from "./view-helpers";
import { useSettings } from "@/lib/use-settings";

/** Static legal pages — «شرایط استفاده» و «حریم خصوصی» (linked from login modal + newsletter). */

const TERMS: { title: string; body: string[] }[] = [
  {
    title: "پذیرش شرایط",
    body: [
      "استفاده از وب‌سایت و خدمات گروه کوهنوردی آلپ نوردان تهران به معنای پذیرش کامل این شرایط است. ثبت‌نام در هر برنامهٔ صعود یا طبیعت‌گردی به منزلهٔ پذیرش مقررات فنی و ایمنی همان برنامه نیز هست.",
    ],
  },
  {
    title: "عضویت و ثبت‌نام",
    body: [
      "اطلاعات هویتی (نام، شمارهٔ تماس و کد ملی) باید صحیح و به نام شخص ثبت‌نام‌کننده باشد. انتقال ظرفیت به فرد دیگر تنها با هماهنگی سرپرست برنامه امکان‌پذیر است.",
      "گروه حق دارد در شرایط اضطراری جوی یا حوادث طبیعی، برنامه را با اطلاع قبلی لغو یا به تاریخ دیگری منتقل کند.",
    ],
  },
  {
    title: "پرداخت و لغو ثبت‌نام",
    body: [
      "ثبت‌نام پس از واریز وجه به حساب اعلام‌شده و ارسال رسید قطعی می‌شود.",
      "لغو ثبت‌نام تا ۱۵ روز پیش از آغاز برنامه با بازگشت کامل وجه، از ۷ تا ۱۴ روز با بازگشت ۵۰٪ و کمتر از ۷ روز بدون بازگشت (با امکان انتقال اعتبار به برنامهٔ بعدی) انجام می‌شود.",
    ],
  },
  {
    title: "ایمنی و مسئولیت",
    body: [
      "سرپرست برنامه در طول مسیر تصمیم‌گیرندهٔ نهایی است. عدم رعایت توصیه‌های ایمنی، ترک مسیر بدون هماهنگی یا حضور با حال غیرعادی جسمی می‌تواند به حذف از برنامه منجر شود.",
      "بیمهٔ ورزشی معتبر برای همهٔ شرکت‌کنندگان الزامی است.",
    ],
  },
];

const PRIVACY: { title: string; body: string[]; icon: React.ComponentType<{ className?: string }> }[] = [
  {
    icon: Database,
    title: "چه اطلاعاتی جمع می‌کنیم؟",
    body: [
      "تنها اطلاعاتی که برای اجرای برنامه‌ها لازم است: نام، شمارهٔ موبایل، ایمیل (اختیاری) و اطلاعات ثبت‌نام مانند نفرات و توضیحات سلامت. هیچ اطلاعات بانکی روی سرور ذخیره نمی‌شود؛ پرداخت‌ها مستقیماً در شبکهٔ بانکی انجام می‌گیرد.",
    ],
  },
  {
    icon: Cookie,
    title: "آمار بازدید و نشست کاربری",
    body: [
      "بازدید صفحات سایت به‌صورت تجمیعی و بدون ذخیرهٔ IP اندازه‌گیری می‌شود؛ بازدیدکنندهٔ یکتا با کوکی فنی «alenord_vid» (عمر ۴۰۰ روز) و نشست با کوکی «alenord_sid» (۳۰ دقیقه) شمرده می‌شود. آدرس IP فقط برای حساب‌های واردشده و صرفاً برای امنیت و تشخیص سوءاستفاده (مثل تلاش‌های مکرر ورود) نگه‌داری می‌شود، حداکثر تا ۹۰ روز و پس از آن به‌صورت خودکار حذف می‌گردد؛ نمایش آن تنها برای مدیر سایت است. ربات‌ها و بازدیدکنندگان مهمان هیچ IP‌ای ذخیره نمی‌شوند.",
    ],
  },
  {
    icon: Cookie,
    title: "کوکی‌ها و ذخیره‌سازی محلی",
    body: [
      "تنظیمات نمایش (پوستهٔ روشن/تاریک)، علاقه‌مندی‌ها، چک‌لیست تجهیزات و نشست ورود شما فقط در حافظهٔ مرورگر خودتان (localStorage) نگه‌داری می‌شود و با پاک کردن دادهٔ مرورگر حذف می‌شود.",
    ],
  },
  {
    icon: UserCheck,
    title: "استفاده و اشتراک‌گذاری",
    body: [
      "اطلاعات شما فقط برای هماهنگی برنامه، تماس سرپرست و صدور بیمه استفاده می‌شود و به هیچ شخص یا شرکت ثالثی فروخته یا واگذار نمی‌گردد.",
    ],
  },
  {
    icon: LifeBuoy,
    title: "حقوق شما",
    body: [
      "هر زمان که بخواهید می‌توانید حذف حساب، اصلاح داده‌ها یا دریافت خروجی اطلاعات خود را از طریق صفحهٔ تماس درخواست کنید؛ حداکثر ظرف ۷ روز انجام می‌شود.",
    ],
  },
];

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
      <PageBreadcrumb items={[HOME_CRUMB, { label: crumb }]} />
      {/* هیروی یکدست صفحات — همان ساختار تقویم (آیکون/عنوان/زیرعنوان/خط) */}
      <PageHero pageKey={pageKey} defaultSubtitle={lead} />
      <div className="mx-auto max-w-[900px] px-4 md:px-6 py-10 space-y-5">{children}</div>
    </div>
  );
}

export function TermsView() {
  const settings = useSettings();
  // محتوای ویرایش‌شده از پنل ادمین — خالی = بخش‌های پیش‌فرض
  const custom = settings.pageTerms.trim();
  return (
    <PageShell
      pageKey="terms"
      lead="مقررات حاکم بر استفاده از وب‌سایت، عضویت و ثبت‌نام در برنامه‌های گروه کوهنوردی آلپ نوردان تهران. لطفاً پیش از ثبت‌نام این شرایط را با دقت بخوانید."
      crumb="قوانین گروه"
    >
      {custom ? (
        <RichHtml
          html={custom}
          className="bg-card rounded-2xl border border-line p-6 shadow-card [&_h2]:text-forest-ink [&_h2]:text-lg [&_h2]:font-bold [&_p]:text-[14.5px] [&_p]:leading-8 [&_p]:text-ink/85 [&_ul]:list-disc [&_ul]:pe-5 [&_li]:text-[14.5px] [&_li]:leading-8 [&_li]:text-ink/85 [&_a]:text-forest-ink"
        />
      ) : (
        <>
          {TERMS.map((t, i) => (
            <section key={t.title} className="bg-card rounded-2xl border border-line p-6 shadow-card">
              <h2 className="font-bold text-lg text-forest-ink flex items-center gap-2.5">
                <span className="size-8 rounded-lg bg-forest-tint text-forest-ink grid place-items-center text-sm font-extrabold tabular-fa">
                  {String(i + 1).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)])}
                </span>
                {t.title}
              </h2>
              <div className="mt-3 space-y-2.5">
                {t.body.map((p, j) => (
                  <p key={j} className="text-[14.5px] leading-8 text-ink/85">{p}</p>
                ))}
              </div>
            </section>
          ))}
          <p className="text-center text-sm text-smoke pt-2">
            پرسشی دربارهٔ شرایط دارید؟ از <a href="/#/contact" className="text-forest-ink font-bold underline underline-offset-4">صفحهٔ تماس</a> بپرسید.
          </p>
        </>
      )}
    </PageShell>
  );
}

export function PrivacyView() {
  const settings = useSettings();
  const custom = settings.pagePrivacy.trim();
  return (
    <PageShell
      pageKey="privacy"
      lead="شفافیت کامل دربارهٔ اطلاعاتی که جمع‌آوری می‌کنیم، چرا جمع می‌کنیم و چه کارهایی با آن‌ها انجام نمی‌دهیم."
      crumb="حریم خصوصی"
    >
      {custom ? (
        <RichHtml
          html={custom}
          className="bg-card rounded-2xl border border-line p-6 shadow-card [&_h2]:text-forest-ink [&_h2]:text-lg [&_h2]:font-bold [&_p]:text-[14.5px] [&_p]:leading-8 [&_p]:text-ink/85 [&_ul]:list-disc [&_ul]:pe-5 [&_li]:text-[14.5px] [&_li]:leading-8 [&_li]:text-ink/85 [&_a]:text-forest-ink"
        />
      ) : (
        <>
          {PRIVACY.map((s) => (
            <section key={s.title} className="bg-card rounded-2xl border border-line p-6 shadow-card">
              <h2 className="font-bold text-lg text-forest-ink flex items-center gap-2.5">
                <span className="size-9 rounded-lg bg-forest-tint grid place-items-center">
                  <s.icon className="size-4.5 text-forest-ink" />
                </span>
                {s.title}
              </h2>
              <div className="mt-3 space-y-2.5">
                {s.body.map((p, j) => (
                  <p key={j} className="text-[14.5px] leading-8 text-ink/85">{p}</p>
                ))}
              </div>
            </section>
          ))}
          <div className="rounded-2xl border border-line bg-forest-tint p-5 flex items-start gap-3">
            <FileText className="size-5 text-forest-ink shrink-0 mt-0.5" />
            <p className="text-sm leading-7 text-ink/85">
              آخرین بازنگری: تیر ۱۴۰۵ — تغییرات آتی این سند در همین صفحه منتشر می‌شود.
            </p>
          </div>
        </>
      )}
    </PageShell>
  );
}
