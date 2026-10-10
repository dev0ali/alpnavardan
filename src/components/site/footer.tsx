"use client";

import { AppLink as Link } from "@/components/site/app-link";
import { Instagram, Send, MessageCircle, Globe, Mail, Phone, MapPin, Clock3, ChevronLeft, Mountain } from "lucide-react";
import { faToday, toFa } from "@/lib/fa";
import { renderTemplate, staticPageSlug, type SiteSettings } from "@/lib/site-settings";
import { useSettings } from "@/lib/use-settings";
import { BrandLogo } from "./header";

/* ── Footer body ── */

/** Social links built from تنظیمات سایت — empty entries are dropped. */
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

export function SiteFooter() {
  const settings = useSettings();
  const year = faToday().split(" ").pop() ?? "۱۴۰۵";
  const socials = socialLinks(settings);
  const copyright = renderTemplate(
    settings.copyright.trim() || `© {year} ${settings.clubName} — تمامی حقوق محفوظ است.`,
    year
  );
  const contactRows = [
    { key: "address", show: !!settings.address.trim() },
    { key: "phone", show: !!settings.phone.trim() },
    { key: "email", show: !!settings.email.trim() },
    { key: "domain", show: !!settings.domain.trim() },
    { key: "hours", show: !!settings.workingHours.trim() },
  ].filter((r) => r.show);
  return (
    <footer className="bg-forest-dark text-white/85 mt-24 print:hidden">
      <div className="mx-auto max-w-[1200px] px-4 md:px-6 py-14">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          {/* درباره */}
          <div>
            <div className="flex items-center gap-2.5 mb-4">
              <BrandLogo logo={settings.logo} className="h-10 w-10" />
              <span className="font-display text-2xl text-white leading-none pt-1.5">{settings.clubName}</span>
            </div>
            {settings.footerDescription.trim() && (
              <p className="text-sm leading-7 text-white/70">{settings.footerDescription}</p>
            )}
            {socials.length > 0 && (
              <div className="flex items-center gap-2 mt-5">
                {socials.map(({ Icon, label, href }) => (
                  <a
                    key={label}
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={label}
                    title={label}
                    className="size-10 grid place-items-center rounded-full bg-white/10 hover:bg-sun hover:text-ink-on-sun transition-colors"
                  >
                    <Icon className="size-4.5" />
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* دسترسی سریع */}
          <nav aria-label="دسترسی سریع">
            <h3 className="text-white font-bold mb-4">دسترسی سریع</h3>
            <ul className="space-y-2.5 text-sm">
              {[
                ["صفحه اصلی", "/"],
                ["برنامه‌ها", "/programs"],
                ["تقویم برنامه سفر", "/calendar"],
                ["قله‌ها", "/peaks"],
                ["مقالات", "/articles"],
                ["گالری تصاویر", "/gallery"],
                ["درباره ما", `/${staticPageSlug(settings, "about")}`],
              ].map(([label, href]) => (
                <li key={href}>
                  <Link href={href} className="inline-flex items-center gap-1 text-white/70 hover:text-sun transition-colors">
                    <ChevronLeft className="size-3.5" />
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* خدمات ما */}
          <nav aria-label="خدمات ما">
            <h3 className="text-white font-bold mb-4">خدمات ما</h3>
            <ul className="space-y-2.5 text-sm">
              {["برنامه‌های صعود", "مدرسه کوهنوردی", "اجاره تجهیزات", "مشاوره مسیر"].map((s) => (
                <li key={s}>
                  <Link href="/programs" className="inline-flex items-center gap-1 text-white/70 hover:text-sun transition-colors">
                    <ChevronLeft className="size-3.5" />
                    {s}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* تماس با ما — همهٔ مقادیر از تنظیمات سایت */}
          <div>
            <h3 className="text-white font-bold mb-4">تماس با ما</h3>
            {contactRows.length === 0 ? (
              <p className="text-sm text-white/50">اطلاعات تماس در پنل مدیریت تنظیم نشده است.</p>
            ) : (
              <ul className="space-y-3 text-sm text-white/70">
                {contactRows.some((r) => r.key === "address") && (
                  <li className="flex items-start gap-2.5">
                    <MapPin className="size-4 mt-1 text-sun shrink-0" />
                    {settings.address}
                  </li>
                )}
                {contactRows.some((r) => r.key === "phone") && (
                  <li className="flex items-center gap-2.5">
                    <Phone className="size-4 text-sun shrink-0" />
                    <a href={`tel:${settings.phone.trim()}`} dir="ltr" className="hover:text-sun transition-colors">
                      {toFa(settings.phone.trim())}
                    </a>
                  </li>
                )}
                {contactRows.some((r) => r.key === "email") && (
                  <li className="flex items-center gap-2.5">
                    <Mail className="size-4 text-sun shrink-0" />
                    <a href={`mailto:${settings.email.trim()}`} dir="ltr" className="hover:text-sun transition-colors">
                      {settings.email.trim()}
                    </a>
                  </li>
                )}
                {contactRows.some((r) => r.key === "domain") && (
                  <li className="flex items-center gap-2.5">
                    <Globe className="size-4 text-sun shrink-0" />
                    <a href={`https://${settings.domain.trim()}`} target="_blank" rel="noreferrer" dir="ltr" className="font-bold hover:text-sun transition-colors">
                      www.{settings.domain.trim()}
                    </a>
                  </li>
                )}
                {contactRows.some((r) => r.key === "hours") && (
                  <li className="flex items-center gap-2.5">
                    <Clock3 className="size-4 text-sun shrink-0" />
                    {settings.workingHours}
                  </li>
                )}
              </ul>
            )}
          </div>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto max-w-[1200px] px-4 md:px-6 h-16 flex flex-col sm:flex-row items-center justify-between gap-2 py-3 sm:py-0">
          <p className="text-[13px] text-white/60">{copyright}</p>
          {settings.slogan.trim() && (
            <div className="flex items-center gap-4 text-[13px] text-white/60">
              <span className="flex items-center gap-1.5">
                <Mountain className="size-3.5 text-sun" />
                {settings.slogan}
              </span>
            </div>
          )}
        </div>
      </div>
    </footer>
  );
}
