"use client";

import { useState } from "react";
import Image from "next/image";
import { toast } from "sonner";
import { useQuery } from "@tanstack/react-query";
import { ShieldCheck, BookOpen, Leaf, Award, Users2, Loader2, MapPin, Phone, Mail, Clock3, Instagram, Send, MessageCircle, Globe } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { InitialsAvatar } from "@/components/site/ui-bits";
import { SectionHeaderlessHero } from "./view-helpers";
import { RichHtml } from "@/components/site/rich-html";
import { toFa, isValidEmail, normalizeDigits } from "@/lib/fa";
import { IMAGES } from "@/lib/images";
import { useSettings } from "@/lib/use-settings";
import type { SiteSettings } from "@/lib/site-settings";

/* ── About ── */
const STORY = [
  { year: "۱۳۸۸", text: "آغاز فعالیت با یک گروه ۸ نفره" },
  { year: "۱۳۹۲", text: "ثبت رسمی گروه و نخستین صعود گروهی دماوند" },
  { year: "۱۳۹۷", text: "راه‌اندازی مدرسه کوهنوردی آلپ نوردان" },
  { year: "۱۴۰۲", text: "عبور از مرز ۱٬۰۰۰ عضو فعال" },
  { year: "۱۴۰۴", text: "توسعه برنامه‌های طبیعت‌گردی سراسر کشور" },
];

const VALUES = [
  { Icon: ShieldCheck, title: "ایمنی", text: "اولویت بی‌قید و شرط ما در همه برنامه‌هاست." },
  { Icon: BookOpen, title: "آموزش", text: "هر صعود یک کلاس درس در دامنه طبیعت است." },
  { Icon: Leaf, title: "احترام به طبیعت", text: "اثر پا از خود به جا نمی‌گذاریم." },
];

const TEAM_FALLBACK = [
  { id: "f1", name: "سید آرمین دریاباری", role: "سرپرست ارشد گروه", bio: "", image: "" },
  { id: "f2", name: "الهام الیاسی", role: "سرپرست بخش بانوان گروه، عضو دائم گروه", bio: "", image: "" },
  { id: "f3", name: "شیوا خیراندیش", role: "عضو دائم گروه، مسئول تولید محتوا", bio: "", image: "" },
  { id: "f4", name: "دانا فرجی", role: "عضو دائم گروه، مسئول تدارکات و لجستیک", bio: "", image: "" },
  { id: "f5", name: "اروین", role: "نماینده گروه در فدراسیون", bio: "", image: "" },
  { id: "f6", name: "علیرضا", role: "عضو دائم گروه، ادمین سایت", bio: "", image: "" },
];

/** Social links from تنظیمات سایت — empty entries dropped. */
function socialLinks(s: SiteSettings): { Icon: typeof Instagram; label: string; href: string }[] {
  const links = [
    { Icon: Instagram, label: "اینستاگرام", href: s.instagram.trim() },
    { Icon: Send, label: "تلگرام", href: s.telegram.trim() },
    { Icon: MessageCircle, label: "واتس‌اپ", href: s.whatsapp.trim() },
  ];
  if (/^https?:\/\//.test(s.otherSocials.trim())) {
    links.push({ Icon: Globe, label: "سایر شبکه‌ها", href: s.otherSocials.trim() });
  }
  return links.filter((l) => l.href.length > 0);
}

export function AboutView() {
  const settings = useSettings();
  // اعضای تیم — admin-managed via /api/team (falls back to a local list)
  const { data: teamData } = useQuery({
    queryKey: ["team"],
    queryFn: () => fetch("/api/team").then((r) => r.json() as Promise<{ items: { id: string; name: string; role: string; bio: string; image: string }[] }>),
  });
  const team = teamData?.items?.length ? teamData.items : TEAM_FALLBACK;
  return (
    <div className="animate-in-fa">
      <SectionHeaderlessHero title={`درباره ${settings.clubName}`} subtitle="پانزده سال هم‌قدم، از پای کوه تا قله." imageKey="aboutHero" />

      {settings.pageAbout.trim() ? (
        <section className="mx-auto max-w-[900px] px-4 md:px-6 pt-10">
          <RichHtml
            html={settings.pageAbout}
            className="bg-card rounded-2xl border border-line p-6 md:p-8 shadow-card [&_h2]:text-forest-ink [&_h2]:text-xl [&_h2]:font-bold [&_h2]:mt-6 [&_p]:text-[14.5px] [&_p]:leading-8 [&_p]:text-ink/85 [&_ul]:list-disc [&_ul]:pe-5 [&_li]:text-[14.5px] [&_li]:leading-8 [&_li]:text-ink/85 [&_li]:mb-1.5 [&_a]:text-forest-ink"
          />
        </section>
      ) : (
        <>
      {/* Story timeline — markers on the RIGHT */}
      <section className="mx-auto max-w-[1200px] px-4 md:px-6 pt-12 grid lg:grid-cols-[1fr_420px] gap-10 items-start">
        <div>
          <h2 className="text-[26px] md:text-[32px] text-forest-ink mb-7">داستان ما</h2>
          <ol className="relative border-r-2 border-forest/25 pr-6 space-y-7">
            {STORY.map((s) => (
              <li key={s.year} className="relative">
                <span className="absolute -right-[41px] top-0.5 size-8 rounded-full bg-forest text-white grid place-items-center text-xs font-bold shadow-card">
                  {s.year}
                </span>
                <div className="bg-card rounded-xl border border-line p-4 shadow-card">
                  <p className="font-bold text-[15px] leading-8">{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className="lg:sticky lg:top-36">
          <div className="relative rounded-2xl overflow-hidden shadow-card aspect-[4/3]">
            <Image src={IMAGES.aboutHero} alt={`تیم ${settings.clubName} در مسیر`} fill sizes="(max-width:1024px) 100vw, 420px" className="object-cover" />
          </div>
        </div>
      </section>

      {/* Values */}
      <section className="mx-auto max-w-[1200px] px-4 md:px-6 pt-14">
        <h2 className="text-[26px] md:text-[32px] text-forest-ink mb-7 text-center">ارزش‌های ما</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {VALUES.map(({ Icon, title, text }) => (
            <div key={title} className="bg-forest-tint rounded-2xl p-6 text-center">
              <span className="size-14 rounded-2xl bg-forest text-white grid place-items-center mx-auto">
                <Icon className="size-7" />
              </span>
              <h3 className="font-bold text-lg text-forest-ink mt-4">{title}</h3>
              <p className="text-sm text-smoke leading-7 mt-2">{text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Certifications */}
      <section className="mx-auto max-w-[1200px] px-4 md:px-6 pt-12">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {["دارای مجوز رسمی فدراسیون کوهنوردی و ورزش‌های صعودی", "عضویت انجمن راهنمایان کوهستان"].map((c) => (
            <div key={c} className="bg-card border border-line rounded-2xl p-5 flex items-center gap-4 shadow-card">
              <span className="size-12 rounded-full bg-sun-tint text-sun-deep grid place-items-center shrink-0">
                <Award className="size-6" />
              </span>
              <p className="text-sm font-bold leading-7">{c}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Stats */}
      <section className="mx-auto max-w-[1200px] px-4 md:px-6 pt-12">
        <div className="bg-forest rounded-2xl py-10 px-6 grid grid-cols-2 lg:grid-cols-4 gap-6 text-center text-white">
          {[
            ["۱۵", "سال تجربه"],
            ["۲۵۰+", "صعود موفق"],
            ["۱۲۰۰+", "عضو فعال"],
            ["۹۶٪", "رضایت همراهان"],
          ].map(([v, l]) => (
            <div key={l}>
              <div className="font-display text-4xl text-sun leading-none pt-1.5">{v}</div>
              <div className="text-sm text-white/75 mt-2">{l}</div>
            </div>
          ))}
        </div>
      </section>

      </>
      )}

      {/* Team — اعضای گروه */}
      <section className="mx-auto max-w-[1200px] px-4 md:px-6 pt-14">
        <h2 className="text-[26px] md:text-[32px] text-forest-ink mb-7 text-center">اعضای گروه</h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
          {team.map((m) => (
            <div key={m.id} className="bg-card rounded-2xl border border-line py-7 px-4 text-center shadow-card">
              {m.image ? (
                <Image src={m.image} alt={m.name} width={84} height={84} className="size-[84px] rounded-full object-cover mx-auto ring-4 ring-forest-tint" />
              ) : (
                <InitialsAvatar name={m.name} size={84} ring />
              )}
              <h3 className="font-bold mt-4">{m.name}</h3>
              <p className="text-sm text-forest-ink mt-1">{m.role}</p>
              {m.bio && <p className="text-[12.5px] text-smoke mt-2 leading-6 line-clamp-3">{m.bio}</p>}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

/* ── Contact ── */
const SUBJECTS = ["ثبت‌نام برنامه", "پشتیبانی عضویت", "همکاری", "سایر"];

const FAQ = [
  { q: "چگونه در برنامه‌ها ثبت‌نام کنم؟", a: "از صفحه برنامه‌ها برنامه موردنظر را انتخاب و روی «جزئیات و ثبت‌نام» بزنید؛ فرم ثبت‌نام را تکمیل کنید تا کارشناسان ما برای تکمیل فرایند با شما تماس بگیرند." },
  { q: "آیا تجهیزات اجاره داده می‌شود؟", a: "بله، تجهیزات فنی (کرامپون، کلنگ، هارنس و کلاه‌ایمنی) با تخفیف ویژه اعضا قابل اجاره است؛ رزرو تجهیزات هنگام ثبت‌نام انجام می‌شود." },
  { q: "شرایط عضویت ویژه چیست؟", a: "طرح ویژه شامل تخفیف ۲۰٪ همه برنامه‌ها، بیمه ورزشی سالانه، اولویت ثبت‌نام و مشاوره تخصصی مسیر است؛ جزئیات کامل در صفحه عضویت آمده است." },
  { q: "آیا برنامه‌های اختصاصی شرکت‌ها برگزار می‌کنید؟", a: "بله، برای سازمان‌ها و گروه‌های خصوصی برنامه‌های اختصاصی با مسیر و تاریخ دلخواه طراحی می‌کنیم؛ از طریق فرم تماس موضوع «همکاری» را انتخاب کنید." },
];

export function ContactView() {
  const settings = useSettings();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [subject, setSubject] = useState(SUBJECTS[0]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (!name.trim() || !isValidEmail(email) || message.trim().length < 10) {
      toast.error("نام، ایمیل معتبر و پیام (حداقل ۱۰ نویسه) الزامی است.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, phone: normalizeDigits(phone), subject, message }),
      });
      const data = await res.json();
      if (data.ok) {
        toast.success(data.message);
        setName("");
        setEmail("");
        setPhone("");
        setMessage("");
      } else {
        toast.error(data.error ?? "ارسال پیام انجام نشد.");
      }
    } catch {
      toast.error("ارتباط با سرور برقرار نشد.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="animate-in-fa">
      <SectionHeaderlessHero title="تماس با ما" subtitle={`پاسخ‌گوی شما هستیم؛ ${settings.workingHours}`} imageKey="contactHero" />

      <div className="mx-auto max-w-[1200px] px-4 md:px-6 pt-10 grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-8 items-start">
        {/* Form 60% (right) */}
        <section aria-label="فرم تماس" className="bg-card rounded-2xl border border-line shadow-card p-6 md:p-8 order-1">
          <h2 className="text-2xl text-forest-ink mb-6">ارسال پیام</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="ct-name">نام و نام خانوادگی</Label>
              <Input id="ct-name" value={name} onChange={(e) => setName(e.target.value)} className="h-11" placeholder="نام شما" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ct-email">ایمیل</Label>
              <Input id="ct-email" type="email" dir="ltr" className="text-left h-11" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ct-phone">شماره تماس</Label>
              <Input id="ct-phone" inputMode="numeric" dir="ltr" className="text-left h-11" value={toFa(phone)} onChange={(e) => setPhone(e.target.value.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))))} placeholder="۰۹۱۲…" />
            </div>
            <div className="space-y-1.5">
              <Label>موضوع</Label>
              <Select dir="rtl" value={subject} onValueChange={setSubject}>
                <SelectTrigger className="h-11" aria-label="موضوع پیام">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SUBJECTS.map((s) => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="ct-msg">پیام شما</Label>
              <Textarea id="ct-msg" value={message} onChange={(e) => setMessage(e.target.value)} className="h-32" placeholder="پیام خود را بنویسید…" />
            </div>
          </div>
          <Button onClick={submit} disabled={loading} className="mt-5 h-12 px-8 bg-forest hover:bg-forest-deep text-base">
            {loading && <Loader2 className="size-4 animate-spin" />}
            ارسال پیام
          </Button>
        </section>

        {/* Info cards 40% (left) — از تنظیمات سایت */}
        <aside className="space-y-4 order-2">
          {[
            { Icon: MapPin, title: "آدرس", body: settings.address, ltr: false },
            { Icon: Phone, title: "تلفن", body: toFa(settings.phone), ltr: true },
            { Icon: Mail, title: "ایمیل", body: settings.email, ltr: true },
            { Icon: Clock3, title: "ساعت پاسخگویی", body: settings.workingHours, ltr: false },
          ]
            .filter((c) => c.body.trim().length > 0)
            .map(({ Icon, title, body, ltr }) => (
              <div key={title} className="bg-card rounded-2xl border border-line p-5 flex gap-4 shadow-card">
                <span className="size-11 rounded-xl bg-forest-tint text-forest-ink grid place-items-center shrink-0">
                  <Icon className="size-5" />
                </span>
                <div>
                  <h3 className="font-bold text-[15px]">{title}</h3>
                  <p className="text-sm text-smoke leading-7 mt-1" dir={ltr ? "ltr" : undefined} style={ltr ? { textAlign: "right" } : undefined}>
                    {body}
                  </p>
                </div>
              </div>
            ))}
          {socialLinks(settings).length > 0 && (
            <div className="bg-card rounded-2xl border border-line p-5 shadow-card">
              <h3 className="font-bold text-[15px]">ما را دنبال کنید</h3>
              <div className="flex flex-wrap items-center gap-2.5 mt-3">
                {socialLinks(settings).map(({ Icon, label, href }) => (
                  <a
                    key={label}
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={label}
                    title={label}
                    className="size-11 grid place-items-center rounded-xl bg-forest-tint text-forest-ink hover:bg-forest hover:text-white transition-colors"
                  >
                    <Icon className="size-4.5" />
                  </a>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Map full-bleed-ish */}
      <div className="mx-auto max-w-[1200px] px-4 md:px-6 pt-10">
        <div className="rounded-2xl overflow-hidden border border-line h-[320px] relative bg-gradient-to-br from-forest-tint via-sand to-lake-tint">
          <svg viewBox="0 0 600 320" className="absolute inset-0 w-full h-full opacity-60" aria-hidden="true">
            <path d="M0,80 L600,60" stroke="var(--chart-grid)" strokeWidth="8" />
            <path d="M0,180 L600,200" stroke="var(--chart-grid)" strokeWidth="12" />
            <path d="M150,0 L170,320" stroke="var(--chart-grid)" strokeWidth="10" />
            <path d="M420,0 L400,320" stroke="var(--chart-grid)" strokeWidth="6" />
            <rect x="200" y="90" width="70" height="50" rx="6" fill="var(--sand)" />
            <rect x="460" y="110" width="90" height="60" rx="6" fill="var(--sand)" />
            <rect x="90" y="210" width="60" height="45" rx="6" fill="var(--sand)" />
          </svg>
          <div className="absolute inset-0 grid place-items-center">
            <div className="bg-card rounded-2xl shadow-card-hover px-6 py-5 text-center border border-line">
              <Users2 className="size-7 text-forest-ink mx-auto" />
              <p className="font-bold mt-2">دفتر {settings.clubName}</p>
              <p className="text-sm text-smoke mt-1">{settings.address}</p>
              <span className="inline-block mt-2 text-xs text-smoke">نقشه نمایشی — در نسخه نهایی به نقشه تعاملی متصل می‌شود</span>
            </div>
          </div>
        </div>
      </div>

      {/* FAQ */}
      <div className="mx-auto max-w-[1200px] px-4 md:px-6 pt-12 pb-2">
        <h2 className="text-2xl text-forest-ink mb-5">سوال‌های پرتکرار</h2>
        <Accordion type="single" collapsible className="bg-card rounded-2xl border border-line px-5">
          {FAQ.map((f, i) => (
            <AccordionItem key={i} value={`cfaq-${i}`} className="border-line last:border-0">
              <AccordionTrigger className="text-right text-[15px] font-bold hover:text-forest-ink hover:no-underline py-4">
                {f.q}
              </AccordionTrigger>
              <AccordionContent className="text-sm leading-8 text-smoke">{f.a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </div>
  );
}
