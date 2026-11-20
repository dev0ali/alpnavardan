"use client";

import { useState } from "react";
import Image from "next/image";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  Award,
  BookOpen,
  CalendarDays,
  ChevronLeft,
  Clock3,
  Compass,
  Flag,
  Globe,
  Headset,
  HelpCircle,
  Instagram,
  Leaf,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquareText,
  Mountain,
  Phone,
  Quote,
  Send,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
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
import type { SiteStats } from "@/lib/types";

/* ── About ── */
const STORY = [
  { year: "۱۳۸۸", title: "آغاز راه", text: "با یک گروه هشت‌نفره و یک آرزوی مشترک؛ نخستین قدم‌ها در دامنه‌های البرز.", Icon: Flag },
  { year: "۱۳۹۲", title: "ثبت رسمی گروه", text: "رسمیت یافتن گروه و نخستین صعود گروهی به قلهٔ دماوند.", Icon: Compass },
  { year: "۱۳۹۷", title: "مدرسهٔ کوهنوردی", text: "راه‌اندازی مدرسهٔ کوهنوردی آلپ نوردان؛ آموزش، پیش از هر صعود.", Icon: BookOpen },
  { year: "۱۴۰۲", title: "هزار همراه", text: "عبور از مرز هزار عضو فعال و تشکیل خانواده‌ای بزرگ از همراهان کوهستان.", Icon: Users },
  { year: "۱۴۰۴", title: "فراتر از قله‌ها", text: "توسعهٔ برنامه‌های طبیعت‌گردی در سراسر ایران؛ از جنگل‌های شمال تا کویرهای مرکزی.", Icon: Mountain },
];

const VALUES = [
  {
    Icon: ShieldCheck,
    title: "ایمنی",
    text: "اولویت بی‌قید و شرط ما در همهٔ برنامه‌هاست؛ از انتخاب مسیر تا بازگشت سالم به خانه.",
  },
  {
    Icon: BookOpen,
    title: "آموزش",
    text: "هر صعود یک کلاس درس در دامنهٔ طبیعت است؛ دانش کوهستان را با هم می‌سازیم.",
  },
  {
    Icon: Leaf,
    title: "احترام به طبیعت",
    text: "اثر پا از خود به جا نمی‌گذاریم؛ کوهستان را برای نفر بعدی هم دست‌نخورده نگه می‌داریم.",
  },
];

const INTRO_FEATURES = [
  { Icon: CalendarDays, title: "برنامه‌ریزی حرفه‌ای", text: "مسیر، زمان‌بندی و سرپرست مشخص برای هر برنامه" },
  { Icon: ShieldCheck, title: "ایمنی در اولویت", text: "سرپرستان آموزش‌دیده و تجهیزات بازرسی‌شده" },
  { Icon: Leaf, title: "کوهستان پاک", text: "اصول طبیعت‌گردی مسئولانه در تمام سفرها" },
];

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

/* ── معرفی گروه + کلاژ تصویر ── */
function AboutIntro() {
  const settings = useSettings();
  return (
    <section className="mx-auto max-w-[1200px] px-4 pt-16 md:px-6 md:pt-24">
      <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">
        <Reveal>
          <div className="relative overflow-hidden rounded-3xl border border-line bg-card p-6 shadow-card md:p-8 lg:p-9">
            <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-sun via-lake to-forest" />
            <span className="inline-flex select-none items-center gap-2 text-[13px] font-bold text-lake">
              <span aria-hidden="true" className="h-[2px] w-6 rounded-full bg-lake/80" />
              دربارهٔ {settings.clubShortName || settings.clubName}
            </span>
            <h2 className="mt-3 text-[26px] leading-[1.45] text-forest-ink md:text-[34px]">
              گروهی برای رفتن، یاد گرفتن
              <br className="hidden sm:block" /> و سالم برگشتن
            </h2>
            <p className="mt-4 max-w-xl text-[14.5px] leading-8 text-ink/80 md:text-[15px]">
              {settings.clubName} از سال ۱۳۸۸ با یک گروه کوچک آغاز شد؛ امروز خانواده‌ای از همراهان
              کوهستان هستیم که در کنار هم مسیرها را می‌شناسیم، مهارت می‌آموزیم و قله‌ها را با احترام
              به طبیعت تجربه می‌کنیم.
            </p>

            <ul className="mt-7 space-y-3.5">
              {INTRO_FEATURES.map(({ Icon, title, text }) => (
                <li key={title} className="flex items-start gap-3.5">
                  <span className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-xl bg-forest-tint text-forest-ink">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block text-[14px] font-bold text-ink">{title}</span>
                    <span className="mt-0.5 block text-[12.5px] leading-6 text-smoke">{text}</span>
                  </span>
                </li>
              ))}
            </ul>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <AppLink
                href="/programs"
                className="inline-flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl bg-forest px-6 text-sm font-bold text-white transition-colors duration-200 hover:bg-forest-deep"
              >
                مشاهدهٔ برنامه‌ها
                <ArrowLeft className="size-4" aria-hidden="true" />
              </AppLink>
              <AppLink
                href="/contact"
                className="inline-flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-line bg-sand/60 px-6 text-sm font-bold text-forest-ink transition-colors duration-200 hover:border-forest/40 hover:bg-forest-tint"
              >
                تماس با ما
              </AppLink>
            </div>
          </div>
        </Reveal>

        <Reveal delay={0.1} className="relative mx-auto w-full max-w-[460px] pb-10 lg:pb-0">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-6 -top-6 size-28 rounded-full bg-sun/20 blur-3xl"
          />
          <div className="relative aspect-[4/5] overflow-hidden rounded-[28px] border-4 border-card shadow-card-hover">
            <Image
              src={IMAGES.aboutHero}
              alt={`اعضای ${settings.clubName} در مسیر صعود`}
              fill
              sizes="(max-width: 1024px) 90vw, 460px"
              className="object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#04121f]/60 via-transparent to-transparent" />
            <span className="absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-black/25 px-3 py-1.5 text-[11.5px] font-bold text-white backdrop-blur-md">
              <Mountain className="size-3.5 text-sun" aria-hidden="true" />
              از ۱۳۸۸ تا امروز
            </span>
          </div>

          <div className="absolute -bottom-0 -left-2 aspect-[4/3] w-40 overflow-hidden rounded-2xl border-4 border-card shadow-card md:w-48 lg:-left-8">
            <Image
              src={IMAGES.reports.damavandGroup}
              alt="گروه کوهنوردی در کنار هم"
              fill
              sizes="192px"
              className="object-cover"
            />
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ── خط زمانی داستان ── */
function AboutStory() {
  const settings = useSettings();
  return (
    <section className="mt-16 border-y border-line bg-sand/60 py-16 md:mt-24 md:py-20">
      <div className="mx-auto grid max-w-[1200px] gap-12 px-4 md:px-6 lg:grid-cols-[1fr_380px] lg:gap-12">
        <div>
          <SectionHeader
            kicker="مسیر ما"
            title={`داستان ${settings.clubShortName || "گروه"}`}
            subtitle="ایستگاه‌هایی که ما را به امروز رساندند"
          />

          <ol className="relative space-y-5 border-r-2 border-forest/15 pr-7 md:pr-8">
            {STORY.map(({ year, title, text, Icon }, i) => (
              <Reveal key={year} delay={i * 0.04}>
                <li className="relative">
                  <span
                    aria-hidden="true"
                    className="absolute -right-[9px] top-8 size-4 rounded-full border-[3px] border-sand bg-sun"
                  />
                  <div className="group rounded-2xl border border-line bg-card p-5 shadow-card transition-all duration-300 hover:-translate-y-0.5 hover:shadow-card-hover md:p-6">
                    <div className="flex items-center gap-3">
                      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-forest-tint text-forest-ink transition-colors duration-200 group-hover:bg-forest group-hover:text-white">
                        <Icon className="size-4.5" aria-hidden="true" />
                      </span>
                      <span className="rounded-full bg-sun-tint px-2.5 py-0.5 text-[11.5px] font-bold text-sun-deep tabular-fa">
                        {year}
                      </span>
                      <h3 className="text-[15px] font-bold text-forest-ink md:text-base">{title}</h3>
                    </div>
                    <p className="mt-3 pr-12 text-[13px] leading-7 text-smoke md:text-[13.5px]">{text}</p>
                  </div>
                </li>
              </Reveal>
            ))}
          </ol>
        </div>

        <div className="lg:sticky lg:top-28 lg:self-start">
          <Reveal delay={0.06}>
            <figure className="relative aspect-[4/5] overflow-hidden rounded-3xl shadow-card">
              <Image
                src={IMAGES.programs.alamkuhHakal}
                alt="صعود گروهی در ارتفاعات"
                fill
                sizes="(max-width: 1024px) 90vw, 380px"
                className="object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#04121f]/90 via-[#04121f]/25 to-transparent" />
              <figcaption className="absolute inset-x-5 bottom-6 text-white">
                <Quote className="size-7 text-sun" aria-hidden="true" />
                <p className="mt-2.5 text-[14.5px] font-medium leading-7">
                  کوه فقط یک مقصد نیست؛ مدرسه‌ای است که آدم‌ها را می‌سازد.
                </p>
                <span className="mt-3 block text-[11.5px] text-white/70">
                  — {settings.clubName}
                </span>
              </figcaption>
            </figure>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/* ── ارزش‌ها ── */
function AboutValues() {
  return (
    <section className="mx-auto max-w-[1200px] px-4 py-16 md:px-6 md:py-20">
      <SectionHeader
        center
        kicker="اصول ما"
        title="ارزش‌هایی که با ما بالا می‌روند"
        subtitle="هر برنامه، پیش از آن‌که یک صعود باشد، یک تعهد است."
      />
      <div className="mt-9 grid grid-cols-1 gap-5 md:grid-cols-3 md:gap-6">
        {VALUES.map(({ Icon, title, text }, i) => (
          <Reveal key={title} delay={i * 0.06}>
            <article className="group relative h-full overflow-hidden rounded-3xl border border-line bg-card p-6 shadow-card transition-all duration-300 hover:-translate-y-1 hover:border-forest/25 hover:shadow-card-hover md:p-7">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -left-4 -top-7 select-none text-[96px] font-black leading-none text-forest/[0.06]"
              >
                {toFa(i + 1)}
              </span>
              <span className="relative grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-forest to-forest-deep text-white shadow-card">
                <Icon className="size-7" aria-hidden="true" />
              </span>
              <h3 className="relative mt-5 text-lg font-bold text-forest-ink">{title}</h3>
              <p className="relative mt-2 text-[13.5px] leading-7 text-smoke">{text}</p>
              <span aria-hidden="true" className="relative mt-6 block h-1 w-10 rounded-full bg-sun transition-all duration-300 group-hover:w-16" />
            </article>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/* ── اعتبارنامه‌ها ── */
function AboutCertifications() {
  const items = [
    "دارای مجوز رسمی فدراسیون کوهنوردی و ورزش‌های صعودی",
    "عضویت انجمن راهنمایان کوهستان",
  ];
  return (
    <section className="mx-auto max-w-[1200px] px-4 pb-16 md:px-6 md:pb-20">
      <div className="rounded-3xl border border-line bg-gradient-to-l from-sun-tint/70 via-card to-card p-6 shadow-card md:p-8">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <Award className="size-5 text-sun-deep" aria-hidden="true" />
            <h2 className="text-lg font-bold text-forest-ink">اعتبارنامه‌های ما</h2>
          </div>
          <span className="text-[12px] text-smoke">مجوزها و عضویت‌های رسمی گروه</span>
        </div>
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          {items.map((c) => (
            <div
              key={c}
              className="flex items-center gap-4 rounded-2xl border border-line bg-card p-4 shadow-card transition-colors duration-200 hover:border-sun/50 md:p-5"
            >
              <span className="grid size-12 shrink-0 place-items-center rounded-full bg-sun-tint text-sun-deep">
                <ShieldCheck className="size-6" aria-hidden="true" />
              </span>
              <p className="flex-1 text-[13.5px] font-bold leading-7 text-ink">{c}</p>
              <span className="hidden shrink-0 rounded-full bg-ok-tint px-2.5 py-1 text-[10.5px] font-bold text-ok sm:inline">
                معتبر
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ── دعوت پایانی ── */
function AboutCta() {
  const settings = useSettings();
  return (
    <section className="mx-auto max-w-[1200px] px-4 pb-16 md:px-6 md:pb-20">
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-l from-[#071a2f] via-[#0a2340] to-[#0e2e4f] px-6 py-10 text-white shadow-card-hover md:px-12 md:py-14">
        <div className="absolute inset-0 opacity-20" aria-hidden="true">
          <Image src={IMAGES.reports.damavandGroup} alt="" fill sizes="100vw" className="object-cover" />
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
  const hasCustomContent = settings.pageAbout.trim().length > 0;

  return (
    <div className="animate-in-fa">
      <PageHero pageKey="about" overlap="sm" defaultTitle={`درباره ${settings.clubName}`} breadcrumbItems={[HOME_CRUMB, { label: `درباره ${settings.clubName}` }]} />

      <AboutStats />

      {hasCustomContent ? (
        <section className="mx-auto max-w-[980px] px-4 pt-14 pb-16 md:px-6 md:pt-16 md:pb-20">
          <article className="relative overflow-hidden rounded-3xl border border-line bg-card shadow-card">
            <div aria-hidden="true" className="h-1.5 bg-gradient-to-l from-sun via-lake to-forest" />
            <RichHtml
              html={settings.pageAbout}
              className="px-6 py-8 text-ink/85 md:px-10 md:py-12 [&_h2]:mt-6 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-forest-ink [&_li]:mb-1.5 [&_li]:text-[14.5px] [&_li]:leading-8 [&_li]:text-ink/85 [&_p]:text-[14.5px] [&_p]:leading-8 [&_ul]:list-disc [&_ul]:pe-5 [&_a]:text-forest-ink"
            />
          </article>
        </section>
      ) : (
        <>
          <AboutIntro />
          <AboutStory />
          <AboutValues />
          <AboutCertifications />
        </>
      )}

      <AboutCta />
    </div>
  );
}

/* ── Contact ── */
const SUBJECTS = ["ثبت‌نام برنامه", "پشتیبانی عضویت", "همکاری", "سایر"];

const FAQ = [
  {
    q: "چطور در برنامه‌های گروه ثبت‌نام کنم؟",
    a: "ابتدا در سایت عضو شوید، سپس از صفحهٔ «برنامه‌ها» برنامهٔ موردنظر را انتخاب کنید و ظرفیت خود را رزرو کنید. اگر در ثبت‌نام آنلاین به مشکلی خوردید، همین فرم را با موضوع «ثبت‌نام برنامه» بفرستید.",
  },
  {
    q: "برای کوهنوردی مبتدی هم برنامه دارید؟",
    a: "بله. برنامه‌های آموزشی و طبیعت‌گردی با سطح آسان و متوسط برای شروع طراحی شده‌اند. سطح سختی و پیش‌نیازهای هر برنامه در صفحهٔ همان برنامه مشخص شده است.",
  },
  {
    q: "تجهیزات لازم را باید خودم تهیه کنم؟",
    a: "تجهیزات شخصی (پوشاک، کفش و کوله) بر عهدهٔ خود شماست؛ در صفحهٔ هر برنامه فهرست تجهیزات پیشنهادی آمده است. برای تجهیزات مشترک و فنی، سرپرست برنامه پیش از حرکت هماهنگی لازم را انجام می‌دهد.",
  },
  {
    q: "اگر برنامه‌ای لغو یا جابه‌جا شود چه می‌شود؟",
    a: "هرگونه تغییر یا لغو از طرف گروه، از طریق پیامک و اطلاع‌رسانی سایت به ثبت‌نام‌شدگان اعلام می‌شود. شرایط لغو از طرف شرکت‌کننده نیز در صفحهٔ همان برنامه توضیح داده شده است.",
  },
  {
    q: "برای همکاری یا پیشنهاد با چه کسی در ارتباط باشم؟",
    a: "خوشحال می‌شویم بشنویم. فرم همین صفحه را با موضوع «همکاری» بفرستید یا از راه‌های ارتباطی کنار فرم پیام بدهید؛ در اولین فرصت پاسخ می‌دهیم.",
  },
];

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
            <Accordion
              type="single"
              collapsible
              className="overflow-hidden rounded-3xl border border-line bg-card px-5 shadow-card md:px-7"
            >
              {FAQ.map((item, i) => (
                <AccordionItem key={item.q} value={`faq-${i}`} className="border-line">
                  <AccordionTrigger className="cursor-pointer gap-3 py-5 text-right text-[14px] font-bold text-ink hover:text-forest-ink hover:no-underline md:text-[15px]">
                    <span className="flex items-center gap-3">
                      <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-forest-tint text-[11px] font-bold text-forest-ink tabular-fa">
                        {toFa(i + 1)}
                      </span>
                      {item.q}
                    </span>
                  </AccordionTrigger>
                  <AccordionContent className="pb-5 pr-10 text-[13px] leading-8 text-smoke md:text-[13.5px]">
                    {item.a}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </Reveal>
          <p className="mt-6 text-center text-[12.5px] text-smoke">
            پاسخ خود را پیدا نکردید؟ از فرم همین صفحه پیام بفرستید یا با ما تماس بگیرید.
          </p>
        </div>
      </section>
    </div>
  );
}
