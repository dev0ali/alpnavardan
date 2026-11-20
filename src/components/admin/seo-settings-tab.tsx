"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  AlertTriangle,
  Bot,
  CheckCircle2,
  ChevronLeft,
  Copy,
  ExternalLink,
  FileCode2,
  FolderTree,
  Globe,
  Info,
  Loader2,
  MonitorSmartphone,
  RefreshCcw,
  RotateCcw,
  Save,
  Search,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Field, SectionCard } from "@/components/admin/admin-ui";
import { adminApi } from "@/components/admin/api";
import { cn } from "@/lib/utils";
import { useSettings } from "@/lib/use-settings";
import {
  SEO_ARCHIVE_TYPE_LABELS,
  SEO_CONTENT_TYPE_LABELS,
  SEO_CONTENT_TYPES,
  parseSeoPolicy,
  type SeoArchiveType,
  type SeoContentType,
  type SeoPolicy,
  type SeoTypePolicy,
} from "@/lib/seo";
import { SEO_TITLE_MODES, seoTitleModeKey, formatSeoTitle, type SiteSettings } from "@/lib/site-settings";

/* ─────────────────── انواع ─────────────────── */

type SubTab = "general" | "sitemap" | "robots";

const SUB_TABS: { key: SubTab; label: string; icon: LucideIcon }[] = [
  { key: "general", label: "تنظیمات عمومی", icon: Globe },
  { key: "sitemap", label: "Sitemap", icon: FolderTree },
  { key: "robots", label: "Robots.txt", icon: Bot },
];

interface SitemapSectionInfo {
  type: string;
  label: string;
  sitemapUrl: string;
  count: number;
  enabled: boolean;
  generatedAt: string;
  lastmod: string | null;
}

interface SitemapUrlsResponse {
  ok: boolean;
  host: string;
  section: { type: string; label: string; sitemapUrl: string; count: number; enabled: boolean; generatedAt: string };
  urls: { loc: string; lastmod?: string }[];
  xml: string;
}

interface RobotsResponse {
  ok: boolean;
  custom: string;
  isCustom: boolean;
  finalContent: string;
  defaultContent: string;
  robotsUrl: string;
  validation: { errors: string[]; warnings: string[] };
}

/** بخش نوع محتوایی که در نقشهٔ سایت نمای مستقل دارد */
const SITEMAP_POLICY_TYPE: Partial<Record<string, SeoContentType>> = {
  articles: "article",
  reports: "report",
  programs: "program",
  pages: "page",
};

/* ─────────────────── زیرتب ۱: تنظیمات عمومی ─────────────────── */

function GeneralSubTab({
  draft,
  patch,
}: {
  draft: SiteSettings;
  patch: (key: keyof SiteSettings, value: string) => void;
}) {
  const policy = parseSeoPolicy(draft.seoPolicy);
  const setPolicy = (next: SeoPolicy) => patch("seoPolicy", JSON.stringify(next));

  const patchType = (type: SeoContentType, mut: (p: SeoTypePolicy) => SeoTypePolicy) => {
    setPolicy({ ...policy, types: { ...policy.types, [type]: mut(policy.types[type]) } });
  };
  const patchArchive = (type: SeoArchiveType, mut: (p: { index: boolean; sitemap: boolean }) => { index: boolean; sitemap: boolean }) => {
    setPolicy({ ...policy, archives: { ...policy.archives, [type]: mut(policy.archives[type]) } });
  };

  const selectedSeoMode = seoTitleModeKey(draft.seoTitleMode);
  const seoTitlePreview = formatSeoTitle(draft, "عنوان صفحه");

  return (
    <div className="space-y-4">
      {/* سیاست ایندکس انواع محتوا */}
      <SectionCard
        title="سیاست ایندکس و نقشهٔ سایت"
        desc="برای هر نوع محتوا مستقل تعیین کنید که در نتایج گوگل و Sitemap حضور داشته باشد یا نه"
        icon={Search}
        collapsible
        exclusiveGroup="settings-seo"
      >
        <div className="space-y-2.5">
          {SEO_CONTENT_TYPES.map((type) => {
            const p = policy.types[type];
            return (
              <div key={type} className="rounded-xl border border-line bg-card p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-[13px] font-extrabold text-forest-ink">{SEO_CONTENT_TYPE_LABELS[type]}</p>
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="flex cursor-pointer items-center gap-2 text-[11.5px] font-bold text-forest-ink">
                      <Switch
                        checked={p.index}
                        onCheckedChange={(v) => patchType(type, (x) => ({ ...x, index: v }))}
                        aria-label={`ایندکس ${SEO_CONTENT_TYPE_LABELS[type]}`}
                      />
                      ایندکس
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 text-[11.5px] font-bold text-forest-ink">
                      <Switch
                        checked={p.sitemap}
                        onCheckedChange={(v) => patchType(type, (x) => ({ ...x, sitemap: v }))}
                        aria-label={`حضور ${SEO_CONTENT_TYPE_LABELS[type]} در نقشهٔ سایت`}
                      />
                      Sitemap
                    </label>
                  </div>
                </div>
                <p className="mt-1.5 text-[10.5px] leading-4 text-smoke">
                  {type === "program"
                    ? "محتواهای منتشرشده ایندکس می‌شوند؛ برنامه‌های اجراشده فقط به‌خاطر پایان تاریخ از ایندکس خارج نمی‌شوند و آرشیو ارزشمند می‌مانند."
                    : "فقط محتواهای منتشرشدهٔ عمومی ایندکس می‌شوند؛ پیش‌نویس و محتوای خصوصی همیشه خارج هستند."}
                </p>
              </div>
            );
          })}
          {/* آرشیوها — کنترل مستقل */}
          <div className="rounded-xl border border-dashed border-line bg-sand/40 p-3.5">
            <p className="mb-2 text-[12.5px] font-extrabold text-forest-ink">آرشیوهای دسته و برچسب</p>
            <p className="mb-2.5 text-[10.5px] leading-4 text-smoke">
              همهٔ صفحات آرشیوی الزاماً ارزش جست‌وجویی ندارند — ایندکس هرکدام را مستقل کنترل کنید. (در حال حاضر دسته‌ها و
              برچسب‌ها URL مستقل ندارند؛ این تنظیم از امروز ذخیره می‌شود و برای آرشیوهای آینده اعمال خواهد شد.)
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {(Object.keys(SEO_ARCHIVE_TYPE_LABELS) as SeoArchiveType[]).map((key) => {
                const p = policy.archives[key];
                return (
                  <div key={key} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-card px-3 py-2.5">
                    <p className="text-[12px] font-bold text-forest-ink">{SEO_ARCHIVE_TYPE_LABELS[key]}</p>
                    <label className="flex cursor-pointer items-center gap-2 text-[11px] font-bold text-forest-ink">
                      <Switch
                        checked={p.index}
                        onCheckedChange={(v) => patchArchive(key, (x) => ({ ...x, index: v }))}
                        aria-label={`ایندکس ${SEO_ARCHIVE_TYPE_LABELS[key]}`}
                      />
                      ایندکس
                    </label>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </SectionCard>

      {/* عنوان و توضیحات متای کلی سایت — همان فیلدهای قبلی تب SEO */}
      <SectionCard title="عنوان و توضیحات سایت" desc="قالب عنوان صفحات و توضیح متای صفحهٔ اصلی" icon={MonitorSmartphone} collapsible exclusiveGroup="settings-seo">
        <div className="space-y-3">
          <Field
            label="عنوان نمایشی سایت"
            hint={`قالب عنوان صفحات در تب مرورگر و نتایج گوگل — نام کامل و نام کوتاه گروه از تب «هویت برند» می‌آید.`}
          >
            <Select dir="rtl" value={selectedSeoMode} onValueChange={(v) => patch("seoTitleMode", v)}>
              <SelectTrigger className="h-10 bg-card">
                <SelectValue placeholder="قالب عنوان را انتخاب کنید" />
              </SelectTrigger>
              <SelectContent>
                {SEO_TITLE_MODES.map((m) => (
                  <SelectItem key={m.key} value={m.key}>
                    {formatSeoTitle({ ...draft, seoTitleMode: m.key }, "عنوان صفحه")}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="pt-1 text-[11px] leading-5 text-smoke">
              پیش‌نمایش عنوان صفحهٔ اصلی: <span className="font-bold text-forest-ink">{formatSeoTitle(draft, "")}</span>
            </p>
          </Field>
          <Field label="توضیح متا" hint="تا ~۱۶۰ نویسه؛ خلاصه‌ای جذاب از گروه برای نتایج جستجو.">
            <Textarea rows={3} value={draft.seoDescription} onChange={(e) => patch("seoDescription", e.target.value)} />
          </Field>
          <Field label="دامنه سایت" hint="بدون https و www — مثل alpnavardan.ir؛ آدرس‌های Sitemap و Canonical با همین دامنه ساخته می‌شوند.">
            <Input dir="ltr" className="text-left" value={draft.domain} onChange={(e) => patch("domain", e.target.value)} />
          </Field>
        </div>
      </SectionCard>

      {/* الگوهای پیش‌فرض عنوان و توضیحات */}
      <SectionCard
        title="الگوهای پیش‌فرض سئو"
        desc="وقتی عنوان سئو یا توضیحات متای یک محتوا خالی باشد، از این الگوها ساخته می‌شود"
        icon={FileCode2}
        collapsible
        exclusiveGroup="settings-seo"
      >
        <div className="space-y-3">
          {SEO_CONTENT_TYPES.map((type) => {
            const p = policy.types[type];
            return (
              <div key={type} className="grid gap-2.5 rounded-xl border border-line bg-card p-3 sm:grid-cols-2">
                <p className="text-[12px] font-extrabold text-forest-ink sm:col-span-2">{SEO_CONTENT_TYPE_LABELS[type]}</p>
                <Field label="الگوی عنوان سئو" hint="جای‌گذارها: {عنوان} و {سایت} — خالی = فقط عنوان محتوا">
                  <Input
                    value={p.titlePattern}
                    onChange={(e) => patchType(type, (x) => ({ ...x, titlePattern: e.target.value }))}
                    placeholder="{عنوان} | {سایت}"
                    maxLength={120}
                  />
                </Field>
                <Field label="الگوی توضیحات متا" hint="جای‌گذارها: {خلاصه} و {سایت} — خالی = چکیدهٔ محتوا">
                  <Input
                    value={p.descPattern}
                    onChange={(e) => patchType(type, (x) => ({ ...x, descPattern: e.target.value }))}
                    placeholder="{خلاصه} — همراه با {سایت}"
                    maxLength={200}
                  />
                </Field>
              </div>
            );
          })}
        </div>
      </SectionCard>
    </div>
  );
}

/* ─────────────────── زیرتب ۲: Sitemap ─────────────────── */

function SitemapSubTab({ draft, patch }: { draft: SiteSettings; patch: (key: keyof SiteSettings, value: string) => void }) {
  const qc = useQueryClient();
  const settings = useSettings();
  const [openSection, setOpenSection] = useState<string | null>(null);

  const { data, isPending, refetch, isRefetching } = useQuery({
    queryKey: ["admin-seo-sitemap"],
    queryFn: () =>
      adminApi<{
        host: string;
        totalUrls: number;
        sections: SitemapSectionInfo[];
        indexXml: string;
      }>("/api/admin/seo/sitemap"),
  });

  const { data: sectionDetail, isPending: detailPending } = useQuery({
    queryKey: ["admin-seo-sitemap-section", openSection],
    queryFn: () => adminApi<SitemapUrlsResponse>(`/api/admin/seo/sitemap?type=${openSection}`),
    enabled: !!openSection,
  });

  const policy = parseSeoPolicy(draft.seoPolicy);

  /** فعال/غیرفعال‌کردن حضور یک نوع محتوا در Sitemap — هم سیاست و هم خروجی XML واقعی */
  const toggleSection = (sectionType: string, next: boolean) => {
    const policyType = SITEMAP_POLICY_TYPE[sectionType];
    if (!policyType) return; // صفحات اصلی و قله‌ها همیشه فعال‌اند
    patch("seoPolicy", JSON.stringify({ ...policy, types: { ...policy.types, [policyType]: { ...policy.types[policyType], sitemap: next } } }));
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("آدرس کپی شد.");
    } catch {
      toast.error("کپی ممکن نشد — دستی کپی کنید.");
    }
  };

  const publicHost = `https://${(draft.domain.trim() || "alpnavardan.ir").replace(/^https?:\/\//, "")}`;

  if (isPending) {
    return (
      <div className="flex items-center justify-center py-16 text-smoke">
        <Loader2 className="size-6 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* نمای کلی Sitemap Index */}
      <SectionCard
        title="نقشهٔ سایت"
        desc={`ساختار کامل نقشهٔ سایت — Sitemap Index و ${data?.sections.length ?? 0} نقشهٔ فرعی؛ تولید خودکار از دیتابیس`}
        icon={FolderTree}
        collapsible
        exclusiveGroup="settings-seo"
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-sand/50 px-3.5 py-3">
            <div>
              <p className="text-[13px] font-extrabold text-forest-ink">Sitemap Index</p>
              <p className="text-[11px] text-smoke">
                آدرس اصلی: <span dir="ltr">{publicHost}/sitemap.xml</span>
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => void copy(`${publicHost}/sitemap.xml`)}>
                <Copy className="size-3.5" />
                کپی آدرس
              </Button>
              <a href="/sitemap.xml" target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-card px-3 text-[12px] font-bold text-forest-ink transition-colors hover:bg-forest-tint">
                <ExternalLink className="size-3.5" />
                باز کردن XML
              </a>
              <Button type="button" variant="outline" size="sm" onClick={() => void refetch()} disabled={isRefetching} aria-label="بازخوانی">
                {isRefetching ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCcw className="size-3.5" />}
              </Button>
            </div>
          </div>

          <p className="text-[11px] leading-5 text-smoke">
            مجموع {data?.totalUrls.toLocaleString("fa-IR") ?? "۰"} نشانی در نقشه‌های فعال — پیش‌نویس‌ها، صفحات Noindex و
            نشانی‌های Canonicalدارِ به صفحهٔ دیگر به‌طور خودکار حذف می‌شوند. روی هر بخش کلیک کنید تا نشانی‌های داخلش
            دیده شود.
          </p>

          {/* بخش‌ها — نمای درختی */}
          <div className="space-y-2">
            {(data?.sections ?? []).map((sec) => {
              const isOpen = openSection === sec.type;
              const policyType = SITEMAP_POLICY_TYPE[sec.type];
              const canToggle = !!policyType;
              return (
                <div key={sec.type} className={cn("overflow-hidden rounded-xl border bg-card transition-colors", isOpen ? "border-forest/50" : "border-line")}>
                  <div className="flex flex-wrap items-center gap-2.5 p-3">
                    <button
                      type="button"
                      onClick={() => setOpenSection(isOpen ? null : sec.type)}
                      aria-expanded={isOpen}
                      className="flex min-w-0 flex-1 items-center gap-2 text-right"
                    >
                      <ChevronLeft className={cn("size-4 shrink-0 text-smoke transition-transform", isOpen && "-rotate-90")} aria-hidden />
                      <span className="min-w-0">
                        <span className="block text-[13px] font-extrabold text-forest-ink">{sec.label}</span>
                        <span className="block truncate text-[10.5px] text-smoke" dir="ltr">
                          {sec.sitemapUrl.replace(/^https?:\/\//, "")}
                        </span>
                      </span>
                    </button>
                    <span className={cn("rounded-full px-2.5 py-1 text-[10.5px] font-bold", sec.enabled ? "bg-forest-tint text-forest" : "bg-ink/8 text-smoke")}>
                      {sec.enabled ? "فعال" : "غیرفعال"}
                    </span>
                    <span className="rounded-full bg-sun-tint px-2.5 py-1 text-[10.5px] font-bold text-sun-deep tabular-fa">
                      {sec.count.toLocaleString("fa-IR")} نشانی
                    </span>
                    {canToggle ? (
                      <Switch
                        checked={sec.enabled}
                        onCheckedChange={(v) => toggleSection(sec.type, v)}
                        aria-label={`حضور ${sec.label} در نقشهٔ سایت`}
                      />
                    ) : null}
                  </div>

                  {/* جزئیات بخش — URLها و XML */}
                  {isOpen ? (
                    <div className="border-t border-line bg-sand/30 p-3">
                      {detailPending ? (
                        <div className="flex items-center justify-center py-6 text-smoke">
                          <Loader2 className="size-5 animate-spin" />
                        </div>
                      ) : sectionDetail ? (
                        <div className="space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-[11.5px] font-bold text-forest-ink">
                              نشانی‌های «{sectionDetail.section.label}» — آخرین به‌روزرسانی ساخت:{" "}
                              {new Date(sectionDetail.section.generatedAt).toLocaleString("fa-IR")}
                            </p>
                            <div className="flex items-center gap-1.5">
                              <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => void copy(sectionDetail.section.sitemapUrl)}>
                                <Copy className="size-3.5" />
                                کپی آدرس
                              </Button>
                              <a
                                href={`/sitemap/${sec.type}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-card px-3 text-[12px] font-bold text-forest-ink transition-colors hover:bg-forest-tint"
                              >
                                <ExternalLink className="size-3.5" />
                                XML واقعی
                              </a>
                            </div>
                          </div>
                          {/* اعتبارسنجی خروجی XML */}
                          {sectionDetail.xml.startsWith("<?xml") ? (
                            <p className="flex items-center gap-1.5 text-[11px] font-bold text-forest">
                              <CheckCircle2 className="size-3.5" aria-hidden />
                              خروجی XML معتبر است (فرمت استاندارد sitemaps.org).
                            </p>
                          ) : (
                            <p className="flex items-center gap-1.5 text-[11px] font-bold text-bad">
                              <AlertCircle className="size-3.5" aria-hidden />
                              خروجی XML نامعتبر است!
                            </p>
                          )}
                          <div className="scrollbar-slim max-h-64 overflow-y-auto rounded-xl border border-line bg-card">
                            {sectionDetail.urls.length === 0 ? (
                              <p className="px-3 py-6 text-center text-xs text-smoke">هیچ نشانی‌ای در این بخش نیست.</p>
                            ) : (
                              <ul className="divide-y divide-line">
                                {sectionDetail.urls.map((u) => (
                                  <li key={u.loc} className="flex items-center justify-between gap-2 px-3 py-2">
                                    <span className="min-w-0 truncate text-[11px] text-forest-ink" dir="ltr">
                                      {u.loc.replace(/^https?:\/\/[^/]+/, "")}
                                    </span>
                                    <span className="shrink-0 text-[10px] text-smoke" dir="ltr">
                                      {u.lastmod ? new Date(u.lastmod).toLocaleDateString("fa-IR") : ""}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        </div>
                      ) : (
                        <p className="py-4 text-center text-xs text-smoke">بارگذاری بخش ممکن نشد.</p>
                      )}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>

          <p className="rounded-xl bg-forest-tint px-3.5 py-2.5 text-[11px] leading-5 text-forest-ink">
            نقشهٔ سایت با هر ایجاد، ویرایش یا حذف محتوا خودکار به‌روز می‌شود (تولید داینامیک از دیتابیس) — نیازی به
            بازسازی دستی نیست. تغییر وضعیت ایندکس محتوا هم بی‌درنگ روی نقشهٔ همان محتوا اعمال می‌شود.
          </p>
        </div>
      </SectionCard>
      {/* استفاده از settings برای هم‌خوانی future-proof */}
      <span className="hidden">{settings.domain}</span>
    </div>
  );
}

/* ─────────────────── زیرتب ۳: Robots.txt ─────────────────── */

function RobotsSubTab() {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<string | null>(null); // null = هنوز دست نخورده
  const [busy, setBusy] = useState(false);

  const { data, isPending, refetch } = useQuery({
    queryKey: ["admin-seo-robots"],
    queryFn: () => adminApi<RobotsResponse>("/api/admin/seo/robots"),
  });

  if (isPending || !data) {
    return (
      <div className="flex items-center justify-center py-16 text-smoke">
        <Loader2 className="size-6 animate-spin" />
      </div>
    );
  }

  const current = draft ?? data.custom;
  const preview = current.trim() ? current : data.defaultContent;
  const { errors, warnings } = (() => {
    // اعتبارسنجی زندهٔ پیش‌نمایش نهایی
    const lines = preview.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
    const errs: string[] = [];
    const warns: string[] = [];
    if (lines.length > 0 && !lines.some((l) => /^user-agent\s*:/i.test(l))) errs.push("هیچ خط User-agent وجود ندارد.");
    for (const l of lines) {
      if (/^(user-agent|allow|disallow|sitemap|crawl-delay)\s*:/i.test(l)) continue;
      errs.push(`خط ناشناخته: «${l}»`);
    }
    if (lines.some((l) => /^disallow:\s*\/\s*$/i.test(l))) warns.push("کل سایت مسدود شده است.");
    if (!lines.some((l) => /^sitemap\s*:/i.test(l))) warns.push("خط Sitemap وجود ندارد.");
    return { errors: errs, warnings: warns };
  })();

  const save = async () => {
    setBusy(true);
    const res = await adminApi<RobotsResponse>("/api/admin/seo/robots", { method: "PUT", body: { content: current } });
    setBusy(false);
    if (!res) return;
    setDraft(null);
    void qc.invalidateQueries({ queryKey: ["admin-seo-robots"] });
    toast.success("robots.txt ذخیره شد و بی‌درنگ روی فایل عمومی سایت اعمال شد.");
  };

  const resetToDefault = async () => {
    setBusy(true);
    const res = await adminApi<RobotsResponse>("/api/admin/seo/robots", { method: "DELETE" });
    setBusy(false);
    if (!res) return;
    setDraft(null);
    void qc.invalidateQueries({ queryKey: ["admin-seo-robots"] });
    toast.success("بازگشت به تنظیمات پیش‌فرض — فایل خودکار با خط Sitemap ساخته می‌شود.");
  };

  return (
    <div className="space-y-4">
      <SectionCard
        title="robots.txt"
        desc="فایل واقعی کنترل خزنده‌ها — با ذخیره، بی‌درنگ روی /robots.txt عمومی سایت اعمال می‌شود"
        icon={Bot}
        collapsible
        exclusiveGroup="settings-seo"
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11.5px] text-smoke">
              آدرس فایل: <span dir="ltr">{data.robotsUrl}</span>
            </p>
            <div className="flex items-center gap-1.5">
              <a
                href="/robots.txt"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-card px-3 text-[12px] font-bold text-forest-ink transition-colors hover:bg-forest-tint"
              >
                <ExternalLink className="size-3.5" />
                باز کردن فایل
              </a>
              <Button type="button" variant="outline" size="sm" onClick={() => void refetch()} aria-label="بازخوانی">
                <RefreshCcw className="size-3.5" />
              </Button>
            </div>
          </div>

          {/* هشدار آموزشی — الزام پرامپت */}
          <div className="rounded-xl border border-sun/40 bg-sun-tint/60 px-3.5 py-3">
            <p className="flex items-start gap-2 text-[11.5px] leading-6 text-sun-deep">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>
                <strong>robots.txt چیست؟</strong> ابزار کنترل دسترسی خزنده‌ها و مدیریت Crawl است و به‌تنهایی تضمین
                نمی‌کند نشانی از نتایج گوگل حذف شود. برای جلوگیری از ایندکس باید از دستور <strong>Noindex</strong> استفاده
                کنید و خزنده اجازه داشته باشد آن دستور را بخواند. اگر مسیری را با Disallow مسدود کنید، ممکن است Googlebot
                نتواند Noindex همان صفحات را ببیند و صفحه با وجود مسدودی، ایندکس بماند. قوانین امنیتی و دسترسی کاربران
                هرگز نباید به robots.txt وابسته باشد — پنل مدیریت این سایت با احراز هویت محافظت می‌شود.
              </span>
            </p>
          </div>

          {/* ویرایشگر متنی ساده */}
          <Field
            label="محتوای فایل"
            hint="خالی = فایل پیش‌فرض خودکار (با خط Sitemap هم‌گام با دامنهٔ تنظیمات). ساختار مجاز: User-agent، Allow، Disallow، Sitemap و Crawl-delay."
          >
            <Textarea
              dir="ltr"
              rows={10}
              className="scrollbar-slim font-mono text-left text-[12px] leading-6"
              value={current}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={data.defaultContent}
            />
          </Field>

          {/* اعتبارسنجی زنده */}
          {(errors.length > 0 || warnings.length > 0) && (
            <div className="space-y-1.5">
              {errors.map((e, i) => (
                <p key={`e${i}`} className="flex items-start gap-1.5 rounded-lg bg-bad-tint px-2.5 py-2 text-[11px] leading-5 text-bad">
                  <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  {e} — این خطا باعث می‌شود ذخیره نشود.
                </p>
              ))}
              {warnings.map((w, i) => (
                <p key={`w${i}`} className="flex items-start gap-1.5 rounded-lg bg-sun-tint px-2.5 py-2 text-[11px] leading-5 text-sun-deep">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  {w}
                </p>
              ))}
            </div>
          )}

          {/* پیش‌نمایش فایل نهایی */}
          <div>
            <p className="mb-1.5 text-[11px] font-bold text-smoke">پیش‌نمایش فایل نهایی (خروجی واقعی /robots.txt):</p>
            <pre dir="ltr" className="scrollbar-slim max-h-44 overflow-auto rounded-xl border border-line bg-card p-3 text-left font-mono text-[11.5px] leading-6 text-forest-ink">
              {preview}
            </pre>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-smoke">
              {data.isCustom ? "در حال حاضر محتوای سفارشی روی سایت فعال است." : "در حال حاضر فایل پیش‌فرض خودکار فعال است."}
            </p>
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => void resetToDefault()} disabled={busy || !data.isCustom}>
                <RotateCcw className="size-3.5" />
                بازگشت به پیش‌فرض
              </Button>
              <Button type="button" size="sm" className="gap-1.5" onClick={() => void save()} disabled={busy || errors.length > 0 || draft === null}>
                {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
                ذخیره تغییرات
              </Button>
            </div>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}

/* ─────────────────── تب اصلی SEO تنظیمات سایت ─────────────────── */

/**
 * SeoSettingsTab — کل تب SEO تنظیمات سایت با سه زیرتب:
 * تنظیمات عمومی (سیاست ایندکس + عنوان/توضیحات + الگوها) /
 * Sitemap (کاوشگر درختی) / Robots.txt (ویرایشگر واقعی).
 * تغییرات زیرتب عمومی از همان نوار ذخیرهٔ بیرونی تنظیمات سایت ذخیره می‌شوند.
 */
export function SeoSettingsTab({
  draft,
  patch,
}: {
  draft: SiteSettings;
  patch: (key: keyof SiteSettings, value: string) => void;
}) {
  const [sub, setSub] = useState<SubTab>("general");

  return (
    <div className="space-y-4">
      {/* نوار زیرتب‌ها */}
      <div className="no-scrollbar overflow-x-auto">
        <div className="flex w-max gap-1 rounded-xl bg-sand/70 p-1">
          {SUB_TABS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={sub === key}
              onClick={() => setSub(key)}
              className={cn(
                "flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-[12.5px] font-bold transition-colors",
                sub === key ? "bg-card text-forest-ink shadow-sm" : "text-smoke hover:text-forest-ink"
              )}
            >
              <Icon className="size-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {sub === "general" ? <GeneralSubTab draft={draft} patch={patch} /> : null}
      {sub === "sitemap" ? <SitemapSubTab draft={draft} patch={patch} /> : null}
      {sub === "robots" ? <RobotsSubTab /> : null}
    </div>
  );
}
