"use client";

import { useCallback, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertCircle,
  AlertTriangle,
  Bot,
  Building2,
  ChevronDown,
  CloudSun,
  Globe,
  Image as ImageIcon,
  Loader2,
  Mail,
  Phone,
  RotateCcw,
  Save,
  Share2,
  LifeBuoy,
  type LucideIcon,
} from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { AdminLoading, Field } from "@/components/admin/admin-ui";
import { Input } from "@/components/ui/input";
import { adminApi } from "@/components/admin/api";
import { MessagingSettingsTab, type MessagingTabApi } from "@/components/admin/messaging-settings";
import { BackupSettingsTab } from "@/components/admin/backup-settings";
import { BotsSettingsTab } from "@/components/admin/bots-settings-tab";
import { WeatherSettingsTab } from "@/components/views/admin/sections/weather-tab";
import { SeoSettingsTab } from "@/components/admin/seo-settings-tab";
import { refreshSettings } from "@/lib/use-settings";
import { cn } from "@/lib/utils";
import {
  iranPhoneProblem,
  isValidIranPhone,
  parseWeatherDisplay,
  SITE_SETTING_KEYS,
  waNumberFrom,
  type SiteSettings,
  type WeatherDisplayConfig,
} from "@/lib/site-settings";
import { previewSrc } from "@/lib/media-preview";

/**
 * تنظیمات سایت — single source of truth for brand identity, contact info,
 * socials, footer text and SEO. Backed by GET/PUT /api/admin/settings
 * (Setting rows in DB merged over SITE_SETTINGS_DEFAULTS on the server).
 */

type TabKey = "identity" | "contact" | "socials" | "seo" | "weather" | "messaging" | "bots" | "backup";

const TABS: { key: TabKey; label: string; icon: LucideIcon }[] = [
  { key: "identity", label: "هویت برند", icon: Building2 },
  { key: "contact", label: "تماس", icon: Phone },
  { key: "socials", label: "شبکه‌های اجتماعی", icon: Share2 },
  { key: "seo", label: "SEO", icon: Globe },
  { key: "weather", label: "هواشناسی", icon: CloudSun },
  { key: "messaging", label: "ایمیل و SMS", icon: Mail },
  { key: "bots", label: "ربات‌ها", icon: Bot },
  { key: "backup", label: "پشتیبانی و بازیابی", icon: LifeBuoy },
];

/* ── local field widgets ── */

/** Labeled text input forced to LTR (URLs, phone numbers, handles). */
function LtrField({
  label,
  value,
  onChange,
  placeholder,
  hint,
  error,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  hint?: string;
  /** هشدار قرمز زیر فیلد — مثل شمارهٔ ناقص؛ خالی = بدون خطا */
  error?: string;
}) {
  return (
    <Field label={label} hint={hint}>
      <Input
        dir="ltr"
        className={cn("text-left", error && "border-bad focus-visible:ring-bad/30")}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={!!error}
      />
      {error ? (
        <p className="mt-1.5 flex items-start gap-1.5 rounded-lg bg-bad-tint px-2.5 py-2 text-[11px] font-medium leading-5 text-bad">
          <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      ) : null}
    </Field>
  );
}

/** Labeled multi-line input. */
function AreaField({
  label,
  value,
  onChange,
  rows = 3,
  hint,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  rows?: number;
  hint?: string;
  placeholder?: string;
}) {
  return (
    <Field label={label} hint={hint}>
      <Textarea rows={rows} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

/** Tiny live thumbnail with graceful fallback when the URL is empty/broken. */
function UrlThumb({ src }: { src: string }) {
  const [broken, setBroken] = useState(false);
  const [lastSrc, setLastSrc] = useState(src);
  // prop change → reset the error flag during render (React-recommended pattern)
  if (lastSrc !== src) {
    setLastSrc(src);
    setBroken(false);
  }
  return (
    <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-xl border border-line bg-card">
      {src && !broken ? (
        <img src={previewSrc(src)} alt="پیش‌نمایش" className="size-10 object-contain" onError={() => setBroken(true)} />
      ) : (
        <ImageIcon className="size-4 text-smoke/70" />
      )}
    </span>
  );
}

/** URL field with a live preview thumbnail (logo / favicon). */
function UrlImageField({
  label,
  value,
  onChange,
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
}) {
  return (
    <Field label={label} hint={hint}>
      <div className="flex items-center gap-3">
        <Input dir="ltr" className="text-left" value={value} placeholder="/logo.svg یا https://…" onChange={(e) => onChange(e.target.value)} />
        <UrlThumb src={value} />
      </div>
    </Field>
  );
}

/* ── the section ── */

export function SettingsSection() {
  const { data, isPending, dataUpdatedAt, refetch } = useQuery({
    queryKey: ["admin-settings"],
    // درخواست اول گاهی به‌دلیل سرد بودن مسیر/اتصال شکست می‌خورد (خطای «بارگذاری
    // تنظیمات ممکن نشد» فقط در باز شدن اول) — دو تلاش بی‌صدا و بعد تلاش نهایی
    // با اعلام خطا؛ نتیجه: باز شدن اول بدون خطا (خواستهٔ کاربر).
    queryFn: async () => {
      type Res = { ok: boolean; settings: SiteSettings } | null;
      let res: Res = await adminApi<NonNullable<Res>>("/api/admin/settings", { silent: true });
      if (!res?.settings) {
        await new Promise((r) => setTimeout(r, 900));
        res = await adminApi<NonNullable<Res>>("/api/admin/settings", { silent: true });
      }
      if (!res?.settings) {
        await new Promise((r) => setTimeout(r, 1500));
        res = await adminApi<NonNullable<Res>>("/api/admin/settings");
      }
      return res;
    },
    retry: false,
  });

  if (isPending) return <AdminLoading label="در حال بارگذاری تنظیمات…" />;

  // adminApi already toasted the failure — show a retry card
  if (!data?.settings) {
    return (
      <div className="rounded-2xl border border-line bg-card p-10 text-center shadow-card">
        <AlertTriangle className="mx-auto size-10 text-bad/70" />
        <p className="mt-3 text-sm font-bold text-forest-ink">بارگذاری تنظیمات ممکن نشد.</p>
        <p className="mt-1 text-xs leading-6 text-smoke">ارتباط با سرور برقرار نشد یا دسترسی منقضی شده است.</p>
        <Button variant="outline" size="sm" className="mt-4" onClick={() => void refetch()}>
          <RotateCcw className="size-4" />
          تلاش دوباره
        </Button>
      </div>
    );
  }

  // key = dataUpdatedAt → editor re-seeds its draft whenever fresh data lands
  return <SettingsEditor key={dataUpdatedAt} initial={data.settings} />;
}

/** Editable form — remounts (via key) whenever the server snapshot changes. */
function SettingsEditor({ initial }: { initial: SiteSettings }) {
  const queryClient = useQueryClient();
  const [loaded, setLoaded] = useState<SiteSettings>(initial);
  const [draft, setDraft] = useState<SiteSettings>(initial);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<TabKey>("identity");
  // زیرباکس‌های تب هواشناسی (نمایش آب و هوا) — کامپوننت استخراج‌شدهٔ weather-tab
  const patchWxDisplay = (mut: (c: WeatherDisplayConfig) => WeatherDisplayConfig) =>
    setDraft((d) => ({ ...d, weatherDisplay: JSON.stringify(mut(parseWeatherDisplay(d.weatherDisplay))) }));
  // تب «ایمیل و SMS» فرم و API جدا دارد (PUT /api/admin/messaging) —
  // نوار ذخیرهٔ بیرونیِ همین فایل آن را ذخیره می‌کند تا دو دکمه موازی نباشد.
  const msgApiRef = useRef<MessagingTabApi | null>(null);
  const [msgDirty, setMsgDirty] = useState(false);
  const [msgSaving, setMsgSaving] = useState(false);
  const isMessaging = tab === "messaging";
  const handleMsgStatus = useCallback(({ isDirty: d, saving: s }: { isDirty: boolean; saving: boolean }) => {
    setMsgDirty((prev) => (prev === d ? prev : d));
    setMsgSaving((prev) => (prev === s ? prev : s));
  }, []);

  /** Dirty tracking — any keystroke away from the loaded snapshot. */
  const isDirty = JSON.stringify(loaded) !== JSON.stringify(draft);

  const patch = (key: keyof SiteSettings, value: string) =>
    setDraft((d) => ({ ...d, [key]: value }));

  const reset = () => {
    setDraft(loaded);
    toast.info("تغییرات به حالت قبل برگشت.");
  };

  const save = async () => {
    if (!isDirty || saving) return;
    setSaving(true);
    // send only whitelisted keys (server re-filters anyway)
    const body: Record<string, string> = {};
    for (const key of SITE_SETTING_KEYS) body[key] = draft[key] ?? "";
    const res = await adminApi<{ ok: boolean; settings: SiteSettings }>("/api/admin/settings", {
      method: "PUT",
      body,
    });
    if (res?.settings) {
      setLoaded(res.settings);
      setDraft(res.settings);
      toast.success("تنظیمات ذخیره شد.", { description: "تغییرات بلافاصله در سراسر سایت اعمال شد." });
      // keep the query cache in sync + live-refresh brand strings on the public site
      queryClient.setQueryData(["admin-settings"], res);
      refreshSettings();
    }
    setSaving(false);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-line bg-card shadow-card">
        {/* header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-5">
          <div>
            <p className="text-sm font-extrabold text-forest-ink">هویت و تنظیمات سایت</p>
            <p className="mt-0.5 text-[11px] text-smoke">
              این مقادیر در هدر، صفحهٔ تماس، مودال ورود و متادیتای سایت استفاده می‌شوند؛ فوتر از بخش «سفارشی‌سازی سایت» اداره می‌شود.
            </p>
          </div>
          {(isDirty || msgDirty) && (
            <span className="rounded-full bg-sun-tint px-3 py-1 text-[11px] font-bold text-sun-deep">تغییرات ذخیره‌نشده</span>
          )}
        </div>

        <Tabs value={tab} onValueChange={(v) => setTab(v as TabKey)} dir="rtl" className="gap-0">
          {/* tab bar — horizontally scrollable on mobile */}
          <div className="no-scrollbar overflow-x-auto px-4 pt-3 sm:px-5">
            <TabsList className="h-auto w-max max-w-none gap-1 bg-sand/70 p-1">
              {TABS.map(({ key, label, icon: Icon }) => (
                <TabsTrigger
                  key={key}
                  value={key}
                  className="gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-bold data-[state=active]:bg-card data-[state=active]:text-forest-ink data-[state=active]:shadow-sm"
                >
                  <Icon className="size-3.5" />
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>

          <div className="px-4 pb-6 pt-4 sm:px-5">
            {/* ── هویت برند ── */}
            <TabsContent value="identity" className="mt-0 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="نام کامل گروه" hint="در هدر دسکتاپ، فوتر، گواهی‌ها و متادیتا نمایش داده می‌شود.">
                  <Input value={draft.clubName} onChange={(e) => patch("clubName", e.target.value)} />
                </Field>
                <Field label="نام کوتاه گروه" hint="در هدر موبایل، عنوان سئو و متن‌های فشرده استفاده می‌شود.">
                  <Input value={draft.clubShortName} onChange={(e) => patch("clubShortName", e.target.value)} />
                </Field>
              </div>
              <Field label="شعار گروه">
                <Input value={draft.slogan} onChange={(e) => patch("slogan", e.target.value)} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <UrlImageField
                  label="آدرس تصویر لوگو"
                  value={draft.logo}
                  onChange={(v) => patch("logo", v)}
                  hint="مسیر داخلی (مثل /logo.svg) یا URL کامل تصویر مربع."
                />
                <UrlImageField
                  label="آدرس فاوآیکون"
                  value={draft.favicon}
                  onChange={(v) => patch("favicon", v)}
                  hint="آیکون کنار عنوان صفحه در مرورگر."
                />
              </div>
            </TabsContent>

            {/* ── تماس ── */}
            <TabsContent value="contact" className="mt-0 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="نام سرپرست">
                  <Input value={draft.supervisorName} onChange={(e) => patch("supervisorName", e.target.value)} />
                </Field>
                <LtrField
                  label="شماره تماس"
                  value={draft.phone}
                  onChange={(v) => patch("phone", v)}
                  placeholder="09xxxxxxxxx"
                  hint="موبایل ۱۱ رقم (۰۹…) یا ثابت با کد شهر — در فوتر و صفحهٔ تماس نمایش داده می‌شود."
                  error={iranPhoneProblem(draft.phone) || undefined}
                />
                <LtrField label="ایمیل" value={draft.email} onChange={(v) => patch("email", v)} placeholder="info@example.ir" />
                <Field label="ساعات کاری">
                  <Input value={draft.workingHours} onChange={(e) => patch("workingHours", e.target.value)} />
                </Field>
              </div>
              <Field label="نشانی دفتر" hint="در فوتر و صفحهٔ تماس با ما نمایش داده می‌شود.">
                <Input value={draft.address} onChange={(e) => patch("address", e.target.value)} />
              </Field>
            </TabsContent>

            {/* ── شبکه‌های اجتماعی ── */}
            <TabsContent value="socials" className="mt-0 space-y-4">
              <p className="rounded-xl bg-sand/60 px-3.5 py-2.5 text-[11px] leading-5 text-smoke">
                هر فیلد را خالی بگذارید تا آیکون آن از فوتر و صفحهٔ تماس حذف شود. لینک‌ها با آدرس کامل وارد شوند (https://…).
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <LtrField
                  label="واتس‌اپ"
                  value={draft.whatsapp}
                  onChange={(v) => patch("whatsapp", v)}
                  placeholder="https://wa.me/9891…"
                  hint="لینک مستقیم wa.me با شمارهٔ کامل (+98 و بعد ۱۰ رقم)."
                  error={
                    /wa\.me|api\.whatsapp/.test(draft.whatsapp.trim()) && waNumberFrom(draft.whatsapp) && !isValidIranPhone(waNumberFrom(draft.whatsapp))
                      ? `شمارهٔ واتس‌اپ ناقص است — لینک به چت شمارهٔ ناموجود می‌رود؛ شمارهٔ کامل را از تنظیمات تماس وارد کنید.`
                      : undefined
                  }
                />
                <LtrField label="تلگرام" value={draft.telegram} onChange={(v) => patch("telegram", v)} placeholder="https://t.me/…" />
                <LtrField label="اینستاگرام" value={draft.instagram} onChange={(v) => patch("instagram", v)} placeholder="https://instagram.com/…" />
                <LtrField label="بله" value={draft.bale} onChange={(v) => patch("bale", v)} placeholder="https://ble.ir/…" />
                <LtrField
                  label="سایر شبکه‌ها"
                  value={draft.otherSocials}
                  onChange={(v) => patch("otherSocials", v)}
                  hint="لینک یک شبکه دیگر (آپارات، یوتیوب و…)."
                />
              </div>
            </TabsContent>

            {/* ── SEO — سه زیرتب: تنظیمات عمومی / Sitemap / Robots.txt ── */}
            <TabsContent value="seo" className="mt-0">
              <SeoSettingsTab draft={draft} patch={patch} />
            </TabsContent>

            {/* ── هواشناسی — تب استخراج‌شده: ترجمه + نمایش آب و هوا + سامانه هشدار ── */}
            <TabsContent value="weather" className="mt-0">
              <WeatherSettingsTab draft={draft} patch={patch} patchWxDisplay={patchWxDisplay} />
            </TabsContent>

            {/* ── ایمیل و SMS ── */}
            <TabsContent value="messaging" className="mt-0">
              <MessagingSettingsTab apiRef={msgApiRef} onStatus={handleMsgStatus} />
            </TabsContent>

            {/* ── ربات‌ها — از بخش اعلان‌ها به تنظیمات منتقل شد ── */}
            <TabsContent value="bots" className="mt-0">
              <BotsSettingsTab />
            </TabsContent>

            {/* ── پشتیبانی و بازیابی ── */}
            <TabsContent value="backup" className="mt-0">
              <BackupSettingsTab />
            </TabsContent>
          </div>
        </Tabs>
      </div>

      {/* sticky save bar — روی تب‌های خودکفا (ربات‌ها/پشتیبانی) نمایش داده نمی‌شود؛
          روی تب «ایمیل و SMS» همین نوار، تنظیمات پیام‌رسانی را ذخیره می‌کند */}
      <div className={`sticky bottom-4 z-20 ${tab === "backup" || tab === "bots" ? "hidden" : ""}`}>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-card/95 px-4 py-3 shadow-card backdrop-blur">
          <p className="text-xs text-smoke">
            {(isMessaging && tab === "messaging" ? msgDirty : isDirty)
              ? "تغییرات ذخیره‌نشده دارید."
              : "همهٔ تغییرات ذخیره شده‌اند."}
            {isMessaging && isDirty && (
              <span className="mr-1 text-sun-deep">(تب‌های دیگر هم تغییر ذخیره‌نشده دارند.)</span>
            )}
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={((isMessaging && tab === "messaging") ? !msgDirty || msgSaving : !isDirty || saving)}
              onClick={() => (isMessaging && tab === "messaging" ? msgApiRef.current?.reset() : reset())}
            >
              <RotateCcw className="size-4" />
              انصراف
            </Button>
            <Button
              size="sm"
              className="bg-forest hover:bg-forest-deep"
              disabled={((isMessaging && tab === "messaging") ? !msgDirty || msgSaving : !isDirty || saving)}
              onClick={() => void (isMessaging && tab === "messaging" ? msgApiRef.current?.save() : save())}
            >
              {((isMessaging && tab === "messaging") ? msgSaving : saving) ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
              {((isMessaging && tab === "messaging") ? msgSaving : saving) ? "در حال ذخیره…" : "ذخیره تغییرات"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
