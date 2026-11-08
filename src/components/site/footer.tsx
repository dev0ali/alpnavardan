"use client";

import { AppLink as Link } from "@/components/site/app-link";
import {
  Clock3,
  Compass,
  Flag,
  Footprints,
  Globe,
  Instagram,
  Mail,
  MapPin,
  MessageCircle,
  MessagesSquare,
  Mountain,
  Phone,
  Send,
  Sunrise,
  Tent,
  ChevronLeft,
  type LucideIcon,
} from "lucide-react";
import { faToday, toFa } from "@/lib/fa";
import {
  footerTaglineIconKey,
  isValidIranPhone,
  parseFooterConfig,
  renderTemplate,
  whatsappHrefUsable,
  type FooterColumn,
  type FooterContactKey,
  type FooterLinksColumn,
  type FooterSocialKey,
  type SiteSettings,
} from "@/lib/site-settings";
import { useSettings } from "@/lib/use-settings";
import { BrandLogo } from "./header";

/** آیکون‌های لاین پایانی فوتر — همان کلیدهای FOOTER_TAGLINE_ICON_KEYS */
const TAGLINE_ICONS: Record<string, LucideIcon> = {
  mountain: Mountain,
  flag: Flag,
  compass: Compass,
  sunrise: Sunrise,
  footprints: Footprints,
  tent: Tent,
};

/* ── Footer body ── */

type SocialEntry = { key: FooterSocialKey; Icon: typeof Instagram; label: string; href: string };

/** Social links built from تنظیمات سایت — empty entries are dropped.
 *  لینک واتس‌اپ با شمارهٔ ناقص حذف می‌شود (به چت شمارهٔ ناموجود نمی‌رود). */
function socialLinks(s: SiteSettings): SocialEntry[] {
  const links: SocialEntry[] = [
    { key: "instagram", Icon: Instagram, label: "اینستاگرام", href: s.instagram.trim() },
    { key: "telegram", Icon: Send, label: "تلگرام", href: s.telegram.trim() },
    { key: "whatsapp", Icon: MessageCircle, label: "واتس‌اپ", href: whatsappHrefUsable(s.whatsapp) ? s.whatsapp.trim() : "" },
    { key: "bale", Icon: MessagesSquare, label: "بله", href: s.bale.trim() },
  ];
  if (/^https?:\/\//.test(s.otherSocials.trim())) {
    links.push({ key: "other", Icon: Globe, label: "سایر شبکه‌ها", href: s.otherSocials.trim() });
  }
  return links.filter((l) => l.href.length > 0);
}

/** مقدار مؤثر سطر تماس — مقدار ذخیره‌شدهٔ فوتر، وگرنه تنظیمات سایت */
function contactValue(s: SiteSettings, key: FooterContactKey, override: string): string {
  const v = override.trim();
  if (v) return v;
  if (key === "address") return s.address.trim();
  if (key === "phone") return s.phone.trim();
  if (key === "email") return s.email.trim();
  if (key === "domain") return s.domain.trim();
  return s.workingHours.trim();
}

function LinksColumn({ col }: { col: FooterLinksColumn }) {
  const links = col.links.filter((l) => l.label.trim().length > 0);
  return (
    <nav aria-label={col.title}>
      <h3 className="text-white font-bold mb-4">{col.title}</h3>
      {links.length > 0 && (
        <ul className="space-y-2.5 text-sm">
          {links.map((l) => {
            const href = l.href.trim();
            return (
              <li key={l.id}>
                {href ? (
                  <Link href={href} className="inline-flex items-center gap-1 text-white/70 hover:text-sun transition-colors">
                    <ChevronLeft className="size-3.5" />
                    {l.label}
                  </Link>
                ) : (
                  <span className="inline-flex items-center gap-1 text-white/70">
                    <ChevronLeft className="size-3.5" />
                    {l.label}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </nav>
  );
}

export function SiteFooter() {
  const settings = useSettings();
  const year = faToday().split(" ").pop() ?? "۱۴۰۵";
  const allSocials = socialLinks(settings);
  const copyright = renderTemplate(
    settings.copyright.trim() || `© {year} ${settings.clubName} — تمامی حقوق محفوظ است.`,
    year
  );

  // ۴ ستون فوتر از پنل ادمین (صفحه اصلی ← فوتر) — ستون‌های «عدم نمایش» حذف
  // و باقی‌مانده‌ها به ترتیب از راست چیده می‌شوند (چیدمان گرید در RTL).
  const cfg = parseFooterConfig(settings.footerConfig);
  const columns = cfg.columns.filter((c) => c.enabled);
  const gridCls =
    columns.length >= 4
      ? "lg:grid-cols-4"
      : columns.length === 3
        ? "lg:grid-cols-3"
        : columns.length === 2
          ? "sm:grid-cols-2"
          : "";

  return (
    <footer className="bg-forest-dark text-white/85 mt-12 print:hidden">
      <div className="mx-auto max-w-[1200px] px-4 md:px-6 py-14">
        <div className={`grid gap-10 md:grid-cols-2 ${gridCls}`}>
          {columns.map((col) => {
            /* ── ستون درباره — لوگو، عنوان، متن معرفی و شبکه‌های اجتماعی ── */
            if (col.id === "about") {
              const title = col.showTitle ? col.title.trim() || settings.clubName : "";
              const socials = allSocials.filter((l) => col.socials.includes(l.key));
              return (
                <div key={col.id}>
                  {(col.showLogo || title) && (
                    <div className="flex items-center gap-2.5 mb-4">
                      {col.showLogo && <BrandLogo logo={settings.logo} className="h-10 w-10" />}
                      {title && <span className="font-display text-2xl text-white leading-none pt-1.5">{title}</span>}
                    </div>
                  )}
                  {settings.footerDescription.trim() && (
                    <p className="text-sm leading-7 text-white/70">{settings.footerDescription}</p>
                  )}
                  {socials.length > 0 && (
                    <div className="flex items-center gap-2 mt-5">
                      {socials.map(({ key, Icon, label, href }) => (
                        <a
                          key={key}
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
              );
            }
            /* ── ستون تماس با ما ── */
            if (col.id === "contact") {
              const rows = col.rows
                .map((r) => ({ ...r, value: contactValue(settings, r.key, r.value) }))
                .filter((r) => r.enabled && r.value);
              return (
                <div key={col.id}>
                  <h3 className="text-white font-bold mb-4">{col.title}</h3>
                  {rows.length === 0 ? (
                    <p className="text-sm text-white/50">اطلاعات تماس در پنل مدیریت تنظیم نشده است.</p>
                  ) : (
                    <ul className="space-y-3 text-sm text-white/70">
                      {rows.map((r) => {
                        if (r.key === "address") {
                          return (
                            <li key={r.key} className="flex items-start gap-2.5">
                              <MapPin className="size-4 mt-1 text-sun shrink-0" />
                              {r.value}
                            </li>
                          );
                        }
                        if (r.key === "phone") {
                          // شمارهٔ ناقص/نامعتبر → متن ساده بدون لینک تماس (لینک خراب بدتر است)
                          const dialable = isValidIranPhone(r.value);
                          return (
                            <li key={r.key} className="flex items-center gap-2.5">
                              <Phone className="size-4 text-sun shrink-0" />
                              {dialable ? (
                                <a href={`tel:${r.value}`} dir="ltr" className="hover:text-sun transition-colors">
                                  {toFa(r.value)}
                                </a>
                              ) : (
                                <span dir="ltr" title="شماره کامل نیست — از پنل مدیریت اصلاح شود">
                                  {toFa(r.value)}
                                </span>
                              )}
                            </li>
                          );
                        }
                        if (r.key === "email") {
                          return (
                            <li key={r.key} className="flex items-center gap-2.5">
                              <Mail className="size-4 text-sun shrink-0" />
                              <a href={`mailto:${r.value}`} dir="ltr" className="hover:text-sun transition-colors">
                                {r.value}
                              </a>
                            </li>
                          );
                        }
                        if (r.key === "domain") {
                          const bare = r.value.replace(/^https?:\/\//, "").replace(/\/+$/, "");
                          return (
                            <li key={r.key} className="flex items-center gap-2.5">
                              <Globe className="size-4 text-sun shrink-0" />
                              <a href={`https://${bare}`} target="_blank" rel="noreferrer" dir="ltr" className="font-bold hover:text-sun transition-colors">
                                www.{bare}
                              </a>
                            </li>
                          );
                        }
                        return (
                          <li key={r.key} className="flex items-center gap-2.5">
                            <Clock3 className="size-4 text-sun shrink-0" />
                            {r.value}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            }
            /* ── ستون‌های لینکی — دسترسی سریع / خدمات ما ── */
            return <LinksColumn key={col.id} col={col} />;
          })}
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto max-w-[1200px] px-4 md:px-6 h-16 flex flex-col sm:flex-row items-center justify-between gap-2 py-3 sm:py-0">
          <p className="text-[13px] text-white/60">{copyright}</p>
          {settings.footerTagline.trim() && (
            <div className="flex items-center gap-4 text-[13px] text-white/60">
              <span className="flex items-center gap-1.5">
                {(() => {
                  const TagIcon = TAGLINE_ICONS[footerTaglineIconKey(settings.footerTaglineIcon)] ?? Mountain;
                  return <TagIcon className="size-3.5 text-sun" />;
                })()}
                {settings.footerTagline}
              </span>
            </div>
          )}
        </div>
      </div>
    </footer>
  );
}
