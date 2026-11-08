"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Image as ImageIcon,
  Info,
  Loader2,
  Monitor,
  Search,
  Smartphone,
  Sparkles,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Field, SectionCard } from "@/components/admin/admin-ui";
import { MediaPicker } from "@/components/admin/media-picker";
import { adminApi } from "@/components/admin/api";
import { cn } from "@/lib/utils";
import { useSettings } from "@/lib/use-settings";
import { formatSeoTitle } from "@/lib/site-settings";
import {
  analyzeSeo,
  estimatePixelWidth,
  isSeoEmpty,
  seoScore,
  EMPTY_SEO,
  SEO_CONTENT_TYPE_LABELS,
  TITLE_PX_GOOD,
  TITLE_PX_MAX,
  DESC_PX_GOOD,
  DESC_PX_MAX,
  type SeoCheck,
  type SeoContentType,
  type SeoData,
} from "@/lib/seo";
import { previewSrc } from "@/lib/media-preview";

/* ─────────────────── بارگذاری رکورد سئو (فرم‌های محتوا) ─────────────────── */

/**
 * useSeoRecord — رکورد سئوی ذخیره‌شدهٔ یک محتوا را می‌خواند (null = تنظیم
 * دستی ندارد). محتوای ذخیره‌نشده (id=null) هرگز fetch نمی‌شود.
 */
export function useSeoRecord(contentType: SeoContentType, contentId: string | null) {
  const { data, isLoading } = useQuery({
    queryKey: ["seo-meta", contentType, contentId],
    queryFn: () =>
      adminApi<{ seo: SeoData | null }>(
        `/api/admin/seo?contentType=${contentType}&contentId=${encodeURIComponent(contentId ?? "")}`
      ),
    enabled: !!contentId,
    staleTime: 30_000,
  });
  return { seo: contentId ? (data?.seo ?? null) : null, isLoading: !!contentId && isLoading };
}

/* ─────────────────── پیش‌نمایش گوگل (Snippet Preview) ─────────────────── */

/** برش تقریبی متن بر اساس پیکسل — همان کاری که گوگل با عنوان و توضیحات می‌کند */
function truncateToPx(text: string, maxPx: number): string {
  let px = 0;
  let out = "";
  for (const ch of text) {
    const w = ch === " " ? 5 : /[ilj|!.,';:`]/.test(ch) ? 4 : /[mwMW]/.test(ch) ? 15 : 9;
    if (px + w > maxPx) return `${out.trimEnd()}…`;
    px += w;
    out += ch;
  }
  return out;
}

function GooglePreview({
  siteName,
  domain,
  url,
  title,
  description,
  image,
  mobile,
}: {
  siteName: string;
  domain: string;
  url: string;
  title: string;
  description: string;
  image?: string;
  mobile: boolean;
}) {
  const t = truncateToPx(title || "عنوان صفحه", mobile ? 480 : 580);
  const d = truncateToPx(description || "توضیحات متا صفحه — با تکمیل فیلدهای سئو همین‌جا زنده به‌روز می‌شود.", mobile ? 820 : 960);
  return (
    <div
      dir="ltr"
      className={cn(
        "rounded-xl border border-line bg-white p-4 shadow-sm",
        mobile ? "max-w-[420px]" : "max-w-[640px]"
      )}
      style={{ fontFamily: "Arial, 'Vazirmatn', sans-serif" }}
    >
      <div className="flex items-center gap-2.5">
        <span className="grid size-7 shrink-0 place-items-center rounded-full border border-line bg-slate-50 text-[10px] font-bold text-slate-600">
          {siteName.trim().slice(0, 2) || "آن"}
        </span>
        <div className="min-w-0 leading-tight">
          <p className="truncate text-[13px] text-[#202124]">{siteName}</p>
          <p className="truncate text-[12px] text-[#4d5156]" dir="ltr">
            {domain} › {decodeURIComponent(url).replace(/^\//, "").split("/").join(" › ")}
          </p>
        </div>
      </div>
      <p
        className={cn("mt-1.5 cursor-pointer leading-snug", mobile ? "text-[18px]" : "text-[20px]")}
        style={{ color: "#1a0dab" }}
      >
        {t}
      </p>
      {mobile && image ? (
        <div className="mt-2 overflow-hidden rounded-lg border border-line">
          <img src={previewSrc(image)} alt="" className="h-36 w-full object-cover" />
        </div>
      ) : null}
      <p className={cn("mt-1 leading-normal", mobile ? "text-[14px] line-clamp-3" : "text-[14px] line-clamp-2")} style={{ color: "#4d5156" }}>
        {d}
      </p>
    </div>
  );
}

/* ─────────────────── نوار محدودیت طول (پیکسل تقریبی) ─────────────────── */

function LengthBar({ px, good, max, label }: { px: number; good: number; max: number; label: string }) {
  const pct = Math.min(100, Math.round((px / max) * 100));
  const state = px <= good ? "good" : px <= max ? "ok" : "bad";
  return (
    <div className="mt-1.5">
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-sand">
        <div
          className={cn("h-full rounded-full transition-all", state === "good" ? "bg-forest" : state === "ok" ? "bg-sun-deep" : "bg-bad")}
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className={cn("mt-1 text-[10.5px] leading-4", state === "good" ? "text-forest" : state === "ok" ? "text-sun-deep" : "text-bad")}>
        {label}
      </p>
    </div>
  );
}

/* ─────────────────── تحلیل سئو ─────────────────── */

function CheckRow({ check }: { check: SeoCheck }) {
  const [open, setOpen] = useState(false);
  const Icon: LucideIcon = check.status === "good" ? CheckCircle2 : check.status === "ok" ? AlertTriangle : XCircle;
  const color = check.status === "good" ? "text-forest" : check.status === "ok" ? "text-sun-deep" : "text-bad";
  return (
    <div className="rounded-xl border border-line bg-card">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-2.5 px-3 py-2.5 text-right"
      >
        <Icon className={cn("size-4.5 shrink-0", color)} aria-hidden />
        <span className="flex-1 text-[12.5px] font-bold text-forest-ink">{check.title}</span>
        <ChevronDown className={cn("size-4 shrink-0 text-smoke transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      {open ? (
        <p className="border-t border-line px-3 py-2.5 text-[12px] leading-6 text-smoke">{check.detail}</p>
      ) : null}
    </div>
  );
}

/* ─────────────────── تب SEO مشترک ─────────────────── */

/**
 * SeoTab — تب SEO مشترک همهٔ فرم‌های محتوا (مقاله / گزارش سفر / برنامه / صفحه).
 * کامپوننت کنترل‌شده است: value/onChange؛ ذخیرهٔ نهایی همراه ذخیرهٔ محتوا توسط
 * فرم انجام می‌شود (PUT /api/admin/seo). مدل داده برای همهٔ انواع محتوا یکی است.
 */
export function SeoTab({
  contentType,
  contentId,
  value,
  onChange,
  fallbackTitle,
  fallbackDesc,
  fallbackImage,
  slug,
  contentHtml,
  published,
  pathPrefix,
}: {
  contentType: SeoContentType;
  /** شناسهٔ محتوا (برای حذف خودش از بررسی یکتایی عبارت کلیدی) */
  contentId?: string | null;
  value: SeoData;
  onChange: (v: SeoData) => void;
  /** عنوان اصلی محتوا — fallback عنوان سئو */
  fallbackTitle: string;
  /** چکیدهٔ محتوا — fallback توضیحات متا */
  fallbackDesc: string;
  /** کاور محتوا — fallback تصویر OG */
  fallbackImage?: string;
  /** اسلاگ فعلی فرم — برای پیش‌نمایش نشانی و تحلیل */
  slug: string;
  /** متن کامل محتوا (HTML) — برای تحلیل سئو */
  contentHtml: string;
  /** وضعیت انتشار — پیش‌نویس ایندکس نمی‌شود */
  published: boolean;
  /** پیشوند مسیر عمومی محتوا — مثل /articles */
  pathPrefix: string;
}) {
  const settings = useSettings();
  const [mobile, setMobile] = useState(false);
  const [ogPicker, setOgPicker] = useState(false);
  const set = <K extends keyof SeoData>(key: K, v: SeoData[K]) => onChange({ ...value, [key]: v });

  const domain = settings.domain.trim() || "alpnavardan.ir";
  const path = `${pathPrefix}/${slug || "your-slug"}`;
  const effTitle = formatSeoTitle(settings, value.seoTitle.trim() || fallbackTitle.trim() || "عنوان محتوا");
  const effDesc = value.metaDescription.trim() || fallbackDesc.trim();
  const ogImage = value.ogImage.trim() || fallbackImage?.trim() || "";

  /* یکتایی عبارت کلیدی — فقط وقتی عبارت پر شده باشد از سرور پرسیده می‌شود */
  const kp = value.focusKeyphrase.trim();
  const { data: kpData } = useQuery({
    queryKey: ["seo-keyphrase", kp],
    queryFn: () =>
      adminApi<{ duplicates: number }>(
        `/api/admin/seo/keyphrase?phrase=${encodeURIComponent(kp)}&excludeType=${contentType}${contentId ? `&excludeId=${encodeURIComponent(contentId)}` : ""}`
      ),
    enabled: kp.length >= 2,
    staleTime: 60_000,
  });

  const checks = useMemo(
    () =>
      analyzeSeo({
        keyphrase: value.focusKeyphrase,
        seoTitle: value.seoTitle.trim() || fallbackTitle,
        metaDescription: value.metaDescription.trim() || fallbackDesc,
        slug,
        h1: fallbackTitle,
        contentHtml,
        keyphraseDuplicates: kp ? kpData?.duplicates : undefined,
        siteDomain: domain,
      }),
    [value.focusKeyphrase, value.seoTitle, value.metaDescription, fallbackTitle, fallbackDesc, slug, contentHtml, kp, kpData, domain]
  );
  const score = seoScore(checks);
  const goodCount = checks.filter((c) => c.status === "good").length;
  const okCount = checks.filter((c) => c.status === "ok").length;
  const badCount = checks.filter((c) => c.status === "bad").length;

  const titlePx = estimatePixelWidth(value.seoTitle.trim() || fallbackTitle);
  const descPx = estimatePixelWidth(value.metaDescription.trim() || fallbackDesc);

  return (
    <div className="space-y-4">
      {/* پیش‌نمایش گوگل — دسکتاپ/موبایل با به‌روزرسانی زنده */}
      <SectionCard
        title="پیش‌نمایش گوگل"
        desc="نتیجهٔ جست‌وجو همان‌طور که کاربر در گوگل می‌بیند — با هر تغییری زنده به‌روز می‌شود"
        icon={Search}
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex rounded-xl border border-line bg-sand/60 p-1">
              <button
                type="button"
                onClick={() => setMobile(false)}
                aria-pressed={!mobile}
                className={cn(
                  "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-bold transition-colors",
                  !mobile ? "bg-card text-forest-ink shadow-sm" : "text-smoke"
                )}
              >
                <Monitor className="size-3.5" />
                دسکتاپ
              </button>
              <button
                type="button"
                onClick={() => setMobile(true)}
                aria-pressed={mobile}
                className={cn(
                  "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-bold transition-colors",
                  mobile ? "bg-card text-forest-ink shadow-sm" : "text-smoke"
                )}
              >
                <Smartphone className="size-3.5" />
                موبایل
              </button>
            </div>
            <p className="text-[10.5px] leading-4 text-smoke">
              پیش‌نمایش تقریبی است؛ گوگل ممکن است در نتایج واقعی عنوان یا توضیحات متفاوتی نمایش دهد.
            </p>
          </div>
          <div className="flex justify-center overflow-x-auto p-1">
            <GooglePreview
              siteName={settings.clubName || "آلپ نوردان تهران"}
              domain={domain}
              url={path}
              title={effTitle}
              description={effDesc}
              image={ogImage}
              mobile={mobile}
            />
          </div>
        </div>
      </SectionCard>

      {/* فیلدهای اصلی سئو */}
      <SectionCard title="تنظیمات سئو" desc={`تنظیمات اختصاصی این محتوا (${SEO_CONTENT_TYPE_LABELS[contentType]}) — خالی = مقدار خودکار از محتوا`} icon={Sparkles}>
        <div className="space-y-3">
          <Field
            label="عنوان سئو (SEO Title)"
            hint="خالی = عنوان اصلی محتوا با قالب «عنوان نمایشی سایت». برش گوگل بر اساس پیکسل است نه تعداد حرف."
          >
            <Input
              value={value.seoTitle}
              onChange={(e) => set("seoTitle", e.target.value)}
              placeholder={fallbackTitle || "عنوان سئو…"}
              maxLength={120}
            />
            <LengthBar
              px={titlePx}
              good={TITLE_PX_GOOD}
              max={TITLE_PX_MAX}
              label={`عرض تقریبی ${titlePx.toLocaleString("fa-IR")} پیکسل — تا ~۵۸۰ پیکسل کامل نمایش داده می‌شود`}
            />
          </Field>

          <Field
            label="توضیحات متا (Meta Description)"
            hint="خالی = چکیدهٔ محتوا. متن جذاب و دقیق بنویسید؛ همان چیزی که در نتایج گوگل دیده می‌شود."
          >
            <Textarea
              rows={3}
              value={value.metaDescription}
              onChange={(e) => set("metaDescription", e.target.value)}
              placeholder={fallbackDesc.slice(0, 160) || "توضیحات متا…"}
              maxLength={320}
            />
            <LengthBar
              px={descPx}
              good={DESC_PX_GOOD}
              max={DESC_PX_MAX}
              label={`عرض تقریبی ${descPx.toLocaleString("fa-IR")} پیکسل (${(value.metaDescription.trim() || fallbackDesc).length.toLocaleString("fa-IR")} نویسه)`}
            />
          </Field>

          <Field label="عبارت کلیدی کانونی (Focus Keyphrase)" hint="عبارتی که کاربر در گوگل جست‌وجو می‌کند؛ تحلیل سئو بر اساس همین عبارت انجام می‌شود.">
            <Input
              value={value.focusKeyphrase}
              onChange={(e) => set("focusKeyphrase", e.target.value)}
              placeholder="مثلاً: صعود زمستانی دماوند"
              maxLength={80}
            />
            {kp.length >= 2 && kpData ? (
              <p className={cn("mt-1 text-[11px] leading-5", kpData.duplicates === 0 ? "text-forest" : "text-sun-deep")}>
                {kpData.duplicates === 0
                  ? "این عبارت کلیدی در صفحهٔ دیگری از سایت استفاده نشده است."
                  : `این عبارت در ${kpData.duplicates.toLocaleString("fa-IR")} صفحهٔ دیگر هم استفاده شده — بهتر است هر صفحه عبارت متمایزی داشته باشد.`}
              </p>
            ) : null}
          </Field>

          <Field label="نشانی استاندارد (Canonical URL)" hint={`خالی = آدرس خود همین صفحه (${domain}${pathPrefix}/…). فقط وقتی پر کنید که محتوای تکراری از منبع دیگری است.`}>
            <Input
              dir="ltr"
              className="text-left"
              value={value.canonicalUrl}
              onChange={(e) => set("canonicalUrl", e.target.value)}
              placeholder={`https://${domain}${pathPrefix}/…`}
            />
          </Field>

          {/* ایندکس / فالو */}
          <div className="grid gap-2.5 sm:grid-cols-2">
            <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-card px-3.5 py-2.5">
              <div>
                <p className="text-xs font-bold text-forest-ink">اجازهٔ ایندکس (Index)</p>
                <p className="text-[11px] leading-4 text-smoke">
                  {published ? "خاموش = Noindex؛ از نتایج گوگل و نقشهٔ سایت حذف می‌شود." : "محتوای منتشرنشده همیشه Noindex است."}
                </p>
              </div>
              <Switch checked={value.indexable} onCheckedChange={(v) => set("indexable", v)} aria-label="وضعیت ایندکس" />
            </div>
            <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-card px-3.5 py-2.5">
              <div>
                <p className="text-xs font-bold text-forest-ink">دنبال‌کردن لینک‌ها (Follow)</p>
                <p className="text-[11px] leading-4 text-smoke">خاموش = Nofollow؛ لینک‌های این صفحه اعتبار منتقل نمی‌کنند.</p>
              </div>
              <Switch checked={value.followLinks} onCheckedChange={(v) => set("followLinks", v)} aria-label="وضعیت فالو" />
            </div>
          </div>
          {!published ? (
            <p className="flex items-start gap-2 rounded-xl bg-sun-tint px-3 py-2.5 text-[11.5px] leading-5 text-sun-deep">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
              این محتوا منتشرنشده (پیش‌نویس) است — چه این سوییچ روشن باشد چه خاموش، تا انتشار ایندکس نمی‌شود و وارد
              نقشهٔ سایت نمی‌شود.
            </p>
          ) : null}
        </div>
      </SectionCard>

      {/* Open Graph — نمایش در شبکه‌های اجتماعی */}
      <SectionCard title="اوپن‌گراف (Open Graph)" desc="نمایش کارت این صفحه در تلگرام، واتس‌اپ و شبکه‌های اجتماعی" icon={ImageIcon}>
        <div className="space-y-3">
          <Field label="عنوان OG" hint="خالی = عنوان سئو">
            <Input value={value.ogTitle} onChange={(e) => set("ogTitle", e.target.value)} placeholder={effTitle} maxLength={120} />
          </Field>
          <Field label="توضیحات OG" hint="خالی = توضیحات متا">
            <Textarea rows={2} value={value.ogDescription} onChange={(e) => set("ogDescription", e.target.value)} placeholder={effDesc.slice(0, 200) || "توضیحات اوپن‌گراف…"} maxLength={300} />
          </Field>
          <Field label="تصویر OG" hint="خالی = کاور محتوا؛ پیشنهاد: تصویر افقی با نسبت ۱.۹۱:۱ (مثل ۱۲۰۰×۶۳۰)">
            <div className="flex items-center gap-2">
              <Input dir="ltr" className="flex-1 text-left" value={value.ogImage} onChange={(e) => set("ogImage", e.target.value)} placeholder="/images/… یا https://…" />
              <Button type="button" variant="outline" size="sm" className="shrink-0 gap-1.5" onClick={() => setOgPicker(true)}>
                <ImageIcon className="size-4" />
                انتخاب از رسانه‌ها
              </Button>
            </div>
            {ogImage ? <img src={previewSrc(ogImage)} alt="پیش‌نمایش تصویر OG" className="mt-2 max-h-36 rounded-xl border border-line object-cover" /> : null}
          </Field>
        </div>
      </SectionCard>

      {/* تحلیل سئو */}
      <SectionCard title="تحلیل سئو" desc="بررسی محتوا بر اساس عبارت کلیدی کانونی — راهنمای بهینه‌سازی، نه تضمین رتبه" icon={CheckCircle2}>
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-sand/50 px-3.5 py-3">
            <div className="flex items-center gap-3">
              <div
                className={cn(
                  "grid size-14 shrink-0 place-items-center rounded-full border-[3px] text-sm font-extrabold",
                  score >= 67 ? "border-forest text-forest" : score >= 34 ? "border-sun-deep text-sun-deep" : "border-bad text-bad"
                )}
                aria-hidden
              >
                {score.toLocaleString("fa-IR")}
              </div>
              <div>
                <p className="text-[13px] font-extrabold text-forest-ink">امتیاز تحلیل سئو</p>
                <p className="text-[11px] leading-5 text-smoke">
                  {goodCount.toLocaleString("fa-IR")} مورد مناسب، {okCount.toLocaleString("fa-IR")} مورد قابل بهبود،{" "}
                  {badCount.toLocaleString("fa-IR")} مورد مشکل‌دار — روی هر مورد کلیک کنید تا توضیح و راهکارش باز شود.
                </p>
              </div>
            </div>
            {isSeoEmpty(value) ? (
              <p className="max-w-56 text-[11px] leading-5 text-smoke">
                هنوز هیچ تنظیم دستی‌ای وارد نشده؛ محتوا با مقادیر خودکار (عنوان و چکیدهٔ محتوا) تحلیل شده است.
              </p>
            ) : null}
          </div>
          <div className="space-y-2">
            {checks.map((c) => (
              <CheckRow key={c.id} check={c} />
            ))}
          </div>
          <p className="text-[10.5px] leading-5 text-smoke">
            این امتیاز صرفاً راهنمای بهینه‌سازی محتواست و تضمینی برای رتبه در گوگل نیست. تحلیل برای زبان و نگارش فارسی
            (نیم‌فاصله و علائم) تنظیم شده است.
          </p>
        </div>
      </SectionCard>

      <MediaPicker
        open={ogPicker}
        onOpenChange={setOgPicker}
        onPick={(url) => {
          if (typeof url === "string") set("ogImage", url);
        }}
        title="انتخاب تصویر OG"
      />
    </div>
  );
}

/** مقدار پیش‌فرض برای فرم‌های جدید — صادرشده برای راحتی فرم‌ها */
export { EMPTY_SEO };
