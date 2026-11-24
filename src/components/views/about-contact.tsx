"use client";

import { useState } from "react";
import Image from "next/image";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { previewSrc } from "@/lib/media-preview";
import {
  ArrowLeft,
  Award,
  ChevronLeft,
  Clock3,
  Flag,
  Globe,
  Headset,
  HelpCircle,
  Instagram,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquareText,
  Mountain,
  Phone,
  Send,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { PageHero } from "./view-helpers";
import { RichHtml } from "@/components/site/rich-html";
import { CaptchaBox, type CaptchaValue } from "@/components/site/captcha-box";
import { HOME_CRUMB } from "@/components/site/page-breadcrumb";
import { AppLink } from "@/components/site/app-link";
import { CountUp, Reveal, SectionHeader } from "@/components/site/ui-bits";
import { UnderHeroBox, type UnderHeroStat } from "@/components/site/under-hero";
import { toFa, isValidEmail, normalizeDigits } from "@/lib/fa";
import { IMAGES } from "@/lib/images";
import { useSettings } from "@/lib/use-settings";
import { isValidIranPhone, whatsappHrefUsable, type SiteSettings } from "@/lib/site-settings";
import { useSeoMeta } from "@/lib/use-seo-meta";
import type { SeoData } from "@/lib/seo";
import { PAGE_SEEDS } from "@/lib/static-pages";
import type { SiteStats } from "@/lib/types";

/* ── About ──
 * محتوای متن صفحه از تنظیمات (pageAbout) می‌آید — خالی = متن پیش‌فرض PAGE_SEEDS.about.
 * ادیتور پنل هم با همین متن باز می‌شود؛ یعنی ویرایشگر و صفحهٔ عمومی همیشه یکی‌اند. */

/** @handle از نشانی کانال (t.me/xxx، ble.ir/xxx، یا خودِ «@xxx») — برای نمایش کوتاه در باکس تماس. */
function channelHandle(raw: string): string {
  const v = raw.trim();
  if (!v) return "";
  if (v.startsWith("@")) return v;
  const m = v.match(/(?:t\.me|telegram\.me|ble\.ir|bale\.ai|bale\.ir)\/(?:s\/)?@?([A-Za-z0-9_]{3,})/i);
  if (m) return `@${m[1]}`;
  if (/^https?:\/\//i.test(v)) return "";
  return v;
}

/** Social links from تنظیمات سایت — empty entries dropped.
 *  واتس‌اپ با شمارهٔ ناقص حذف می‌شود (چت شمارهٔ ناموجود باز نمی‌شود). */
function socialLinks(s: SiteSettings): { Icon: typeof Instagram; label: string; href: string }[] {
  const links = [
    { Icon: Instagram, label: "اینستاگرام", href: s.instagram.trim() },
    { Icon: Send, label: "تلگرام", href: s.telegram.trim() },
    { Icon: MessageCircle, label: "واتس‌اپ", href: whatsappHrefUsable(s.whatsapp) ? s.whatsapp.trim() : "" },
  ];
  if (/^https?:\/\//.test(s.otherSocials.trim())) {
    links.push({ Icon: Globe, label: "سایر شبکه‌ها", href: s.otherSocials.trim() });
  }
  return links.filter((l) => l.href.length > 0);
}

/* ── باکس آمار شناور زیر هیرو ── */
function AboutStats() {
  const { data: stats } = useQuery({
    queryKey: ["stats"],
    queryFn: () => fetch("/api/stats").then((r) => r.json() as Promise<SiteStats>),
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });

  const items: UnderHeroStat[] = [
    {
      icon: Flag,
      value: stats ? <CountUp value={stats.successfulClimbs} plus /> : "—",
      label: "صعود موفق",
    },
    {
      icon: Mountain,
      value: stats ? <CountUp value={stats.peaksClimbed} plus /> : "—",
      label: "قله صعودشده",
    },
    {
      icon: Users,
      value: stats ? <CountUp value={stats.activeMembers} plus /> : "—",
      label: "عضو فعال",
    },
    {
      icon: Award,
      value: stats ? <CountUp value={stats.yearsExperience} plus /> : "—",
      label: "سال تجربه",
    },
  ];

  return (
    <UnderHeroBox stats={items} liftClassName="-mt-10 md:-mt-12" />
  );
}

/* ── دعوت پایانی ── */
function AboutCta() {
  const settings = useSettings();
  return (
    <section className="mx-auto max-w-[1200px] px-4 pb-16 md:px-6 md:pb-20">
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-l from-[#071a2f] via-[#0a2340] to-[#0e2e4f] px-6 py-10 text-white shadow-card-hover md:px-12 md:py-14">
        <div className="absolute inset-0 opacity-20" aria-hidden="true">
          <Image src={previewSrc(IMAGES.reports.damavandGroup)} alt="" fill sizes="100vw" className="object-cover" />
        </div>
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-l from-[#071a2f]/90 via-[#0a2340]/80 to-[#0e2e4f]/70" />
        <div className="relative grid items-center gap-7 md:grid-cols-[1fr_auto]">
          <div>
            <span className="inline-flex items-center gap-2 text-[13px] font-bold text-sun">
              <span aria-hidden="true" className="h-[2px] w-6 rounded-full bg-sun" />
              همراه ما شوید
            </span>
            <h2 className="mt-3 text-[24px] font-bold leading-snug md:text-[30px]">
              قدم بعدی را با {settings.clubShortName || "ما"} بردارید
            </h2>
            <p className="mt-2 max-w-xl text-[13.5px] leading-7 text-white/75 md:text-sm">
              برنامه‌های پیش‌رو را ببینید یا برای عضویت و همکاری با ما گفت‌وگو کنید؛ مسیر بعدی،
              شاید همین نزدیکی باشد.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <AppLink
              href="/programs"
              className="inline-flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl bg-sun px-6 text-sm font-bold text-ink-on-sun transition-all duration-200 hover:-translate-y-0.5 hover:bg-sun-deep"
            >
              مشاهدهٔ برنامه‌ها
              <ArrowLeft className="size-4" aria-hidden="true" />
            </AppLink>
            <AppLink
              href="/contact"
              className="inline-flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/30 bg-white/10 px-6 text-sm font-bold text-white backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/20"
            >
              گفت‌وگو با ما
            </AppLink>
          </div>
        </div>
      </div>
    </section>
  );
}

export function AboutView() {
  const settings = useSettings();
  /* محتوای صفحهٔ درباره ما — همیشه همان متنی که در ادیتور پنل «صفحات» است:
     ویرایش ذخیره‌شده یا متن پیش‌فرض PAGE_SEEDS (ادیتور هم با همین پیش‌فرض باز می‌شود) */
  const html = settings.pageAbout.trim() || PAGE_SEEDS.about;

  return (
    <div className="animate-in-fa">
      <PageHero pageKey="about" overlap="sm" defaultTitle={`درباره ${settings.clubName}`} breadcrumbItems={[HOME_CRUMB, { label: `درباره ${settings.clubName}` }]} />

      <AboutStats />

      <section className="mx-auto max-w-[980px] px-4 pt-14 pb-16 md:px-6 md:pt-16 md:pb-20">
        <article className="relative overflow-hidden rounded-3xl border border-line bg-card shadow-card">
          <div aria-hidden="true" className="h-1.5 bg-gradient-to-l from-sun via-lake to-forest" />
          <RichHtml
            html={html}
            className="px-6 py-8 text-ink/85 md:px-10 md:py-12 [&_h2]:mt-6 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-forest-ink [&_blockquote]:text-[14.5px] [&_blockquote]:leading-8 [&_img]:mb-4 [&_li]:mb-1.5 [&_li]:text-[14.5px] [&_li]:leading-8 [&_li]:text-ink/85 [&_p]:text-[14.5px] [&_p]:leading-8 [&_ul]:list-disc [&_ul]:pe-5 [&_a]:text-forest-ink"
          />
        </article>
      </section>

      <AboutCta />
    </div>
  );
}

/* ── Contact ── */
const SUBJECTS = ["ثبت‌نام برنامه", "پشتیبانی عضویت", "همکاری", "سایر"];

/* پرسش‌های پرتکرار از تنظیمات (pageContact) — خالی = متن پیش‌فرض PAGE_SEEDS.contact؛
 * همان چیزی که در ادیتور پنل «صفحات ← تماس با ما» ویرایش می‌شود */
function ContactFaq() {
  const settings = useSettings();
  const html = settings.pageContact.trim() || PAGE_SEEDS.contact;
  return (
    <Reveal>
      <div className="overflow-hidden rounded-3xl border border-line bg-card shadow-card">
        <RichHtml
          html={html}
          className="px-5 py-6 md:px-8 md:py-7 [&_h3]:mt-5 [&_h3]:flex [&_h3]:items-center [&_h3]:gap-2.5 [&_h3]:text-[15px] [&_h3]:font-bold [&_h3]:text-forest-ink [&_p]:text-[13.5px] [&_p]:leading-8 [&_p]:text-smoke [&_ul]:list-disc [&_ul]:pe-5 [&_li]:text-[13.5px] [&_li]:leading-8 [&_li]:text-smoke [&_a]:text-forest-ink"
        />
      </div>
    </Reveal>
  );
}

/* ── اطلاعات تماس کنار فرم ── */
function ContactInfoCard({ Icon, title, body, href, ltr }: { Icon: typeof Phone; title: string; body: string; href?: string; ltr?: boolean }) {
  const content = (
    <>
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-forest-tint text-forest-ink transition-colors duration-200 group-hover:bg-forest group-hover:text-white">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-bold text-ink">{title}</span>
        <span
          className="mt-1 block text-[12.5px] leading-6 text-smoke"
          dir={ltr ? "ltr" : undefined}
          style={ltr ? { textAlign: "right" } : undefined}
        >
          {body}
        </span>
      </span>
      {href ? <ChevronLeft className="size-4 shrink-0 text-smoke transition-transform duration-200 group-hover:-translate-x-0.5 group-hover:text-forest-ink" aria-hidden="true" /> : null}
    </>
  );

  return href ? (
    <a href={href} className="group flex gap-3.5 rounded-2xl border border-line bg-card p-4 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-forest/30 hover:shadow-card-hover">
      {content}
    </a>
  ) : (
    <div className="group flex gap-3.5 rounded-2xl border border-line bg-card p-4 shadow-card">{content}</div>
  );
}

export function ContactView() {
  const settings = useSettings();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [subject, setSubject] = useState(SUBJECTS[0]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  // کپچای تصویری — از ابتدا الزامی است
  const [captcha, setCaptcha] = useState<CaptchaValue | null>(null);
  const [captchaKey, setCaptchaKey] = useState(0);

  /* سئوی صفحهٔ تماس — رکورد عمومی SeoMeta (contentType=page, contentId=contact)؛
     همان رکوردی که تب SEO فرم «صفحات ← تماس با ما» ویرایش می‌کند */
  const { data: seoData } = useQuery({
    queryKey: ["page-seo", "contact"],
    queryFn: () => fetch("/api/seo?type=page&id=contact").then((r) => r.json() as Promise<{ seo: SeoData | null }>),
    staleTime: 60_000,
    retry: 1,
  });
  useSeoMeta({
    type: "page",
    seo: seoData?.seo,
    title: "تماس با ما",
    description: settings.pageContactExcerpt.trim() || `راه‌های ارتباط با ${settings.clubName} — تلفن، ایمیل، شبکه‌های اجتماعی و فرم ارسال پیام`,
    path: "/contact",
    published: true,
    breadcrumbTrail: [
      { name: "خانه", url: "/" },
      { name: "تماس با ما", url: "/contact" },
    ],
    schema: { kind: "webpage" },
  });

  const submit = async () => {
    if (!name.trim() || !isValidEmail(email) || message.trim().length < 10) {
      toast.error("نام، ایمیل معتبر و پیام (حداقل ۱۰ نویسه) الزامی است.");
      return;
    }
    if (!captcha?.answer) {
      toast.error("پاسخ کد امنیتی را وارد کنید.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          phone: normalizeDigits(phone),
          subject,
          message,
          captcha,
        }),
      });
      const data = await res.json().catch(() => null);
      if (data?.ok) {
        toast.success(data.message);
        setName("");
        setEmail("");
        setPhone("");
        setMessage("");
        setCaptcha(null);
        // چالش تازه برای پیام بعدی
        setCaptchaKey((k) => k + 1);
      } else {
        toast.error(data?.error ?? "ارسال پیام انجام نشد.");
        // توکن کپچا تک‌مصرف است — چالش تازه لازم است
        if (data?.captchaRequired || data?.banned) {
          setCaptcha(null);
          setCaptchaKey((k) => k + 1);
        }
      }
    } catch {
      toast.error("ارتباط با سرور برقرار نشد.");
    } finally {
      setLoading(false);
    }
  };

  const telHref = isValidIranPhone(settings.phone) ? `tel:${normalizeDigits(settings.phone).replace(/[^\d+]/g, "")}` : undefined;
  const mailHref = isValidEmail(settings.email) ? `mailto:${settings.email.trim()}` : undefined;
  const mapHref = settings.address.trim()
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(settings.address)}`
    : undefined;
  const telegramHref = settings.telegram.trim() || undefined;
  const baleHref = settings.bale.trim() || undefined;

  /* خانه‌های باکس تماس — همیشه همین چهار خانه، با مقدارهای «تنظیمات سایت ← شبکه‌های اجتماعی»
     (تلگرام و بله از همان‌جا خوانده می‌شوند؛ مقدار خالی با «—» نمایش داده می‌شود) */
  const contactCells: UnderHeroStat[] = [
    { icon: Phone, label: "تماس تلفنی", value: toFa(settings.phone) || "—", href: telHref, ltr: true },
    { icon: Mail, label: "ایمیل", value: settings.email.trim() || "—", href: mailHref, ltr: true },
    {
      icon: Send,
      label: "کانال تلگرام",
      value: channelHandle(settings.telegram) || "—",
      href: telegramHref,
      ltr: true,
    },
    {
      icon: MessageCircle,
      label: "کانال بله",
      value: channelHandle(settings.bale) || "—",
      href: baleHref,
      ltr: true,
    },
  ];

  const socials = socialLinks(settings);

  return (
    <div className="animate-in-fa">
      <PageHero pageKey="contact" overlap="sm" defaultSubtitle={`پاسخ‌گوی شما هستیم؛ ${settings.workingHours}`} breadcrumbItems={[HOME_CRUMB, { label: "تماس با ما" }]} />

      {/* ── باکس یکپارچهٔ راه‌های ارتباطی — شناور روی لبهٔ هیرو ── */}
      <UnderHeroBox stats={contactCells} liftClassName="-mt-10 md:-mt-12" />

      <div className="mx-auto grid max-w-[1200px] items-start gap-6 px-4 pt-10 md:px-6 md:pt-14 lg:grid-cols-[1fr_380px] lg:gap-8">
        {/* فرم تماس */}
        <section
          id="contact-form"
          aria-label="فرم تماس"
          className="order-1 overflow-hidden rounded-3xl border border-line bg-card shadow-card"
        >
          <div aria-hidden="true" className="h-1.5 bg-gradient-to-l from-sun via-lake to-forest" />
          <div className="p-6 md:p-8">
            <div className="flex items-start gap-4">
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-forest-tint text-forest-ink">
                <MessageSquareText className="size-6" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-xl text-forest-ink md:text-2xl">ارسال پیام</h2>
                <p className="mt-1.5 text-[13px] leading-6 text-smoke">
                  فرم را پر کنید؛ در اولین فرصت در ساعات پاسخگویی به شما بازمی‌گردیم.
                </p>
              </div>
            </div>

            <form
              className="mt-7"
              onSubmit={(e) => {
                e.preventDefault();
                void submit();
              }}
            >
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="ct-name">
                    نام و نام خانوادگی <span className="text-bad" aria-hidden="true">*</span>
                  </Label>
                  <Input
                    id="ct-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="h-11 rounded-xl"
                    placeholder="نام شما"
                    autoComplete="name"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="ct-email">
                    ایمیل <span className="text-bad" aria-hidden="true">*</span>
                  </Label>
                  <Input
                    id="ct-email"
                    type="email"
                    dir="ltr"
                    className="h-11 rounded-xl text-left"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="ct-phone">
                    شماره تماس <span className="text-[11px] font-normal text-smoke">(اختیاری)</span>
                  </Label>
                  <Input
                    id="ct-phone"
                    inputMode="numeric"
                    dir="ltr"
                    className="h-11 rounded-xl text-left"
                    value={toFa(phone)}
                    onChange={(e) => setPhone(normalizeDigits(e.target.value).replace(/[^\d+]/g, ""))}
                    placeholder="۰۹۱۲…"
                    autoComplete="tel"
                  />
                </div>
                <div className="space-y-2">
                  <Label>موضوع</Label>
                  <Select dir="rtl" value={subject} onValueChange={setSubject}>
                    <SelectTrigger className="h-11 rounded-xl" aria-label="موضوع پیام">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SUBJECTS.map((s) => (
                        <SelectItem key={s} value={s}>
                          {s}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <div className="flex items-end justify-between gap-3">
                    <Label htmlFor="ct-msg">
                      پیام شما <span className="text-bad" aria-hidden="true">*</span>
                    </Label>
                    <span className="text-[11px] text-smoke">حداقل ۱۰ نویسه</span>
                  </div>
                  <Textarea
                    id="ct-msg"
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    className="min-h-32 rounded-xl"
                    placeholder="پیام خود را بنویسید…"
                  />
                </div>
                {/* کپچای تصویری — همیشه نمایش داده می‌شود و برای ارسال لازم است */}
                <div className="sm:col-span-2">
                  <CaptchaBox onChange={setCaptcha} resetKey={captchaKey} />
                </div>
              </div>

              <div className="mt-6 flex flex-col gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
                <p className="inline-flex items-center gap-2 text-[11.5px] text-smoke">
                  <ShieldCheck className="size-4 shrink-0 text-ok" aria-hidden="true" />
                  اطلاعات شما محفوظ است و فقط برای پاسخ‌گویی استفاده می‌شود.
                </p>
                <Button
                  type="submit"
                  disabled={loading}
                  className="h-12 w-full cursor-pointer rounded-xl bg-forest px-8 text-base font-bold text-white hover:bg-forest-deep sm:w-auto"
                >
                  {loading ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Send className="size-4" aria-hidden="true" />}
                  {loading ? "در حال ارسال…" : "ارسال پیام"}
                </Button>
              </div>
            </form>
          </div>
        </section>

        {/* ستون اطلاعات تماس */}
        <aside className="order-2 space-y-4 lg:sticky lg:top-28">
          <div className="rounded-3xl border border-line bg-card p-5 shadow-card">
            <div className="flex items-center gap-2.5">
              <Headset className="size-5 text-forest-ink" aria-hidden="true" />
              <h3 className="text-[15px] font-bold text-forest-ink">راه‌های ارتباطی</h3>
            </div>
            <div className="mt-4 space-y-3">
              {[
                { Icon: MapPin, title: "آدرس", body: settings.address, href: mapHref, ltr: false },
                { Icon: Phone, title: "تلفن", body: toFa(settings.phone), href: telHref, ltr: true },
                { Icon: Mail, title: "ایمیل", body: settings.email, href: mailHref, ltr: true },
                { Icon: Clock3, title: "ساعت پاسخگویی", body: settings.workingHours, href: undefined, ltr: false },
              ]
                .filter((c) => c.body.trim().length > 0)
                .map((c) => (
                  <ContactInfoCard key={c.title} {...c} />
                ))}
            </div>
          </div>

          {socials.length > 0 && (
            <div className="rounded-3xl border border-line bg-card p-5 shadow-card">
              <h3 className="text-[15px] font-bold text-forest-ink">ما را دنبال کنید</h3>
              <p className="mt-1 text-[12px] leading-6 text-smoke">گزارش‌ها و برنامه‌های تازه، اول از همه در شبکه‌های ما.</p>
              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                {socials.map(({ Icon, label, href }) => (
                  <a
                    key={label}
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={label}
                    title={label}
                    className="grid size-11 cursor-pointer place-items-center rounded-xl bg-forest-tint text-forest-ink transition-colors duration-200 hover:bg-forest hover:text-white"
                  >
                    <Icon className="size-4.5" aria-hidden="true" />
                  </a>
                ))}
              </div>
            </div>
          )}

          <div className="relative overflow-hidden rounded-3xl border border-sun/25 bg-sun-tint/70 p-5">
            <span aria-hidden="true" className="pointer-events-none absolute -left-6 -top-8 text-[80px] font-black leading-none text-sun/15">
              ؟
            </span>
            <div className="relative">
              <span className="inline-flex items-center gap-2 text-[12px] font-bold text-sun-deep">
                <HelpCircle className="size-4" aria-hidden="true" />
                پیش از تماس
              </span>
              <p className="mt-2 text-[13px] leading-7 text-ink/80">
                شاید پاسخ سؤال شما در بخش پرسش‌های پرتکرار پایین همین صفحه باشد.
              </p>
              <a
                href="#contact-faq"
                className="mt-3 inline-flex cursor-pointer items-center gap-1 text-[12.5px] font-bold text-forest-ink hover:underline hover:underline-offset-4"
              >
                مشاهدهٔ پرسش‌ها
                <ChevronLeft className="size-4" aria-hidden="true" />
              </a>
            </div>
          </div>
        </aside>
      </div>

      {/* ── پرسش‌های پرتکرار ── */}
      <section id="contact-faq" className="mt-8 scroll-mt-24 border-y border-line bg-sand/60 py-16 md:py-20">
        <div className="mx-auto max-w-[900px] px-4 md:px-6">
          <SectionHeader
            center
            kicker="پیش از تماس"
            title="پرسش‌های پرتکرار"
            subtitle="شاید پاسخ شما همین‌جا باشد؛ اگر نبود، فرم بالا در دسترس است."
          />
          <Reveal>
            <ContactFaq />
          </Reveal>
          <p className="mt-6 text-center text-[12.5px] text-smoke">
            پاسخ خود را پیدا نکردید؟ از فرم همین صفحه پیام بفرستید یا با ما تماس بگیرید.
          </p>
        </div>
      </section>
    </div>
  );
}
