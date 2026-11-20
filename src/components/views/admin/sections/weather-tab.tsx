"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ChevronDown,
  ChevronUp,
  CloudSun,
  Gauge,
  ListTree,
  Loader2,
  Pencil,
  Trash2,
  TriangleAlert,
  Users,
  Wind,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Field, MiniIconBtn, useExclusiveOpen } from "@/components/admin/admin-ui";
import { adminApi } from "@/components/admin/api";
import { cn } from "@/lib/utils";
import { toFa } from "@/lib/fa";
import {
  clampWeatherDisplayCacheHours,
  parseWeatherDisplay,
  parseWeatherTranslateKeys,
  WEATHER_DISPLAY_PROVIDERS,
  type SiteSettings,
  type WeatherDisplayConfig,
  type WeatherDisplayProvider,
} from "@/lib/site-settings";

/**
 * تب «هواشناسی» تنظیمات سایت — سه باکس:
 *
 * ۱) سیستم ترجمهٔ خلاصه وضعیت هوا — کشویی، پیش‌فرض بسته (مثل قبل).
 * ۲) نمایش آب و هوا — کشویی، پیش‌فرض بسته؛ زیرباکس‌ها به سبک «هیرو صفحات».
 *    بخش ۱ («نوع نمایش آب و هوا») مرجع واحد انتخاب سرویس‌دهنده است: یکی برای
 *    میهمانان و یکی برای اعضای وارد‌شده. بقیهٔ ردیف‌ها فقط کش کرولر و نمای
 *    پیش‌فرض تب‌ها را تنظیم می‌کنند + دکمهٔ پاک‌کردن دستی کش کرولر.
 * ۳) سامانه اعلام وضعیت هشدار — کشویی، پیش‌فرض بسته؛ ذخیرهٔ فوری با API خودش.
 */

/* ── دیالوگ ویرایش مشترک ── */

function EditDialog({
  title,
  icon,
  onClose,
  children,
  onSave,
}: {
  title: string;
  icon: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  onSave: () => void;
}) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-[calc(100%-2rem)] min-[72rem]:max-w-2xl overflow-y-auto" dir="rtl">
        <DialogHeader className="text-right">
          <DialogTitle className="flex items-center gap-2 font-display text-xl text-forest-ink">
            {icon}
            {title}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3">{children}</div>
        <DialogFooter className="gap-2">
          <Button type="button" onClick={onSave} className="min-w-28">
            ذخیره
          </Button>
          <Button type="button" variant="ghost" onClick={onClose}>
            انصراف
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** ردیف سفید سبک هیرو صفحات — آیکون + خلاصه + دکمهٔ ویرایش. */
function HeroRow({
  icon,
  title,
  lines,
  onEdit,
}: {
  icon: React.ReactNode;
  title: string;
  lines: React.ReactNode;
  onEdit: () => void;
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-line bg-card p-2.5">
      <span className="ap-icon grid size-10 shrink-0 place-items-center rounded-xl bg-forest-tint text-forest-ink">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-forest-ink">{title}</p>
        <div className="mt-0.5 space-y-0.5 text-[11px] leading-5 text-smoke">{lines}</div>
      </div>
      <MiniIconBtn icon={Pencil} title="ویرایش" onClick={onEdit} />
    </div>
  );
}

/** انتخاب ارائه‌دهنده — مشترک بین دیالوگها (برچسب و راهنما قابل‌تنظیم). */
function ProviderSelect({
  value,
  onChange,
  label = "ارائه‌دهنده",
  hint,
}: {
  value: WeatherDisplayProvider;
  onChange: (v: WeatherDisplayProvider) => void;
  label?: string;
  hint?: string;
}) {
  return (
    <Field label={label} hint={hint}>
      <Select dir="rtl" value={value} onValueChange={(v) => onChange(v as WeatherDisplayProvider)}>
        <SelectTrigger className="h-10 bg-card">
          <SelectValue placeholder="انتخاب ارائه‌دهنده" />
        </SelectTrigger>
        <SelectContent>
          {WEATHER_DISPLAY_PROVIDERS.map((p) => (
            <SelectItem key={p.value} value={p.value}>
              {p.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

const providerLabel = (v: WeatherDisplayProvider): string =>
  WEATHER_DISPLAY_PROVIDERS.find((p) => p.value === v)?.label ?? v;

export function WeatherSettingsTab({
  draft,
  patch,
  patchWxDisplay,
}: {
  draft: SiteSettings;
  patch: (key: keyof SiteSettings, value: string) => void;
  patchWxDisplay: (mut: (c: WeatherDisplayConfig) => WeatherDisplayConfig) => void;
}) {
  /* ── باکس ۱: ترجمه — کشویی، پیش‌فرض بسته ── */
  const [weatherBoxOpen, setWeatherBoxOpen] = useExclusiveOpen("settings-weather");

  /* ── باکس ۲: نمایش آب و هوا — کشویی، پیش‌فرض بسته (خواستهٔ کاربر) ── */
  const [wxDisplayOpen, setWxDisplayOpen] = useExclusiveOpen("settings-weather");
  const [editing, setEditing] = useState<null | "audience" | "home" | "detail">(null);
  const [cacheClearing, setCacheClearing] = useState(false);

  const wxDisplay = parseWeatherDisplay(draft.weatherDisplay);


  /* ── مدارک Lara — لودبالانسر ۴ کلیدی ── */
  const weatherExtraKeys = parseWeatherTranslateKeys(draft.weatherTranslateKeys);
  const weatherKeyPair = (i: number): { id: string; secret: string } =>
    i === 0
      ? { id: draft.weatherTranslateId, secret: draft.weatherTranslateSecret }
      : (weatherExtraKeys[i - 1] ?? { id: "", secret: "" });
  const setWeatherKeyPair = (i: number, field: "id" | "secret", value: string) => {
    if (i === 0) {
      patch(field === "id" ? "weatherTranslateId" : "weatherTranslateSecret", value);
      return;
    }
    const next = weatherExtraKeys.map((k, j) => (j === i - 1 ? { ...k, [field]: value } : k));
    patch("weatherTranslateKeys", JSON.stringify(next));
  };

  /* ── باکس ۳: سامانه اعلام وضعیت هشدار — ذخیرهٔ فوری با API خودش ── */
  const [alertBoxOpen, setAlertBoxOpen] = useExclusiveOpen("settings-weather");
  const [alertEditing, setAlertEditing] = useState(false);
  const alertQuery = useQuery({
    queryKey: ["admin-weather-alert"],
    queryFn: () => adminApi<{ ok: boolean; config: { enabled: boolean; windKmh: number; rainEnabled: boolean; rainMm: number } }>("/api/admin/weather-alert"),
    staleTime: 30_000,
  });
  const alertCfg = alertQuery.data?.config ?? { enabled: false, windKmh: 35, rainEnabled: true, rainMm: 10 };

  /** پاک‌کردن دستی همهٔ کش‌های کرولر mountain-forecast (خواستهٔ کاربر). */
  const clearCaches = async () => {
    if (cacheClearing) return;
    setCacheClearing(true);
    const res = await adminApi<{ ok: boolean; cleared: number }>("/api/admin/weather-cache", { method: "POST" });
    if (res?.ok) {
      toast.success("کش کرولر پاک شد.", {
        description: `${toFa(res.cleared)} ورودی حذف شد — درخواست بعدی هر قله کرول تازه انجام می‌دهد و چیدمانِ ستون‌ها عیناً همانِ منبع می‌شود.`,
      });
    }
    setCacheClearing(false);
  };

  const savedHint = "برای اعمال در سایت، «ذخیره تغییرات» پایین صفحه را بزنید.";

  return (
    <div className="mt-0 space-y-4">
      {/* ── باکس ۱: سیستم ترجمهٔ خلاصه وضعیت هوا ── */}
      <div className="ap-acc rounded-2xl border border-line bg-sand/40">
        <button
          type="button"
          onClick={() => setWeatherBoxOpen((o) => !o)}
          aria-expanded={weatherBoxOpen}
          className="flex w-full items-start gap-3 p-4 text-right"
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-sky-brand/10">
            <CloudSun className="size-4.5 text-sky-brand" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-extrabold text-forest-ink">سیستم ترجمه خلاصه وضعیت هوا</span>
            <span className="mt-1 block text-[11px] leading-5 text-smoke">
              باکس‌های «خلاصه وضعیت هوا» در تب «هواشناسی دقیق کوهستان» با همین سرویس ترجمه می‌شوند؛ اگر ترجمه شکست بخورد، همان متن انگلیسی نمایش داده می‌شود.
            </span>
          </span>
          <span className="mt-1 shrink-0 text-smoke">
            {weatherBoxOpen ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
          </span>
        </button>

        {weatherBoxOpen && (
          <div className="space-y-4 border-t border-line px-4 pb-4 pt-4">
            <Field label="ترجمه‌گر" hint="laratranslate سروری است؛ Google Translate خودکار و بدون API در مرورگرِ بازدیدکننده ترجمه می‌کند.">
              <Select
                dir="rtl"
                value={draft.weatherTranslateProvider || "google"}
                onValueChange={(v) => patch("weatherTranslateProvider", v)}
              >
                <SelectTrigger className="h-10 bg-card">
                  <SelectValue placeholder="انتخاب ترجمه‌گر" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="laratranslate">laratranslate — Lara Translate (سرور)</SelectItem>
                  <SelectItem value="google">Google Translate — خودکار در مرورگر (بدون API)</SelectItem>
                </SelectContent>
              </Select>
            </Field>

            {(draft.weatherTranslateProvider || "google") === "laratranslate" ? (
              <div className="space-y-3">
                <p className="rounded-xl bg-card px-3.5 py-2.5 text-[11px] leading-5 text-smoke">
                  تا ۴ جفت مدارک Lara می‌توانید وارد کنید — به‌صورت لودبالانسر عمل می‌کنند: اگر کلید ۱ به هر دلیلی ترجمه نداد، سرور خودکار سراغ کلید ۲ و بعد ۳ و نهایتاً ۴ می‌رود.
                </p>
                {[0, 1, 2, 3].map((i) => {
                  const pair = weatherKeyPair(i);
                  const filled = pair.id.trim() !== "" || pair.secret.trim() !== "";
                  return (
                    <div key={i} className="rounded-xl border border-line bg-card p-3">
                      <p className="mb-2.5 text-[12px] font-bold text-forest-ink">
                        کلید {toFa(i + 1)}
                        {i === 0 ? " — اصلی" : ""}
                        {!filled && i > 0 ? " (اختیاری — خالی بماند نادیده گرفته می‌شود)" : ""}
                      </p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Field label="شناسه (ID)">
                          <Input
                            dir="ltr"
                            className="text-left bg-card"
                            value={pair.id}
                            placeholder="AU…"
                            onChange={(e) => setWeatherKeyPair(i, "id", e.target.value)}
                          />
                        </Field>
                        <Field label="رمز (Secret)">
                          <Input
                            dir="ltr"
                            className="text-left bg-card"
                            value={pair.secret}
                            placeholder="…"
                            onChange={(e) => setWeatherKeyPair(i, "secret", e.target.value)}
                          />
                        </Field>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="rounded-xl bg-card px-3.5 py-2.5 text-[11px] leading-5 text-smoke">
                ترجمهٔ خودکار در مرورگر: سرور هیچ ترجمه و API‌ای انجام نمی‌دهد؛ متن انگلیسی همان‌جا در مرورگرِ بازدیدکننده به فارسی برمی‌گردد.
              </p>
            )}
          </div>
        )}
      </div>

      {/* ── باکس ۲: نمایش آب و هوا — پیش‌فرض بسته + ردیف‌های سبک هیرو (خواستهٔ کاربر) ── */}
      <div className="ap-acc rounded-2xl border border-line bg-sand/40">
        <button
          type="button"
          onClick={() => setWxDisplayOpen((o) => !o)}
          aria-expanded={wxDisplayOpen}
          className="flex w-full items-start gap-3 p-4 text-right"
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-lake/10">
            <Gauge className="size-4.5 text-lake" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-extrabold text-forest-ink">نمایش آب و هوا</span>
            <span className="mt-1 block text-[11px] leading-5 text-smoke">
              سرویس‌دهندهٔ واحد آب‌وهوای سایت بر اساس میهمان/عضو، بازهٔ کش کرولر، نمای پیش‌فرض تب‌ها و پاک‌کردن دستی کش.
            </span>
          </span>
          <span className="mt-1 shrink-0 text-smoke">
            {wxDisplayOpen ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
          </span>
        </button>

        {wxDisplayOpen && (
          <div className="space-y-2.5 border-t border-line px-4 pb-4 pt-4">
            {/* ۱ — نوع نمایش آب و هوا (مرجع واحد سرویس‌دهنده) */}
            <HeroRow
              icon={<Users className="size-4.5" />}
              title="۱ — نوع نمایش آب و هوا (سرویس‌دهندهٔ میهمان و اعضا)"
              lines={
                <>
                  <p>میهمانان (بدون ورود): {providerLabel(wxDisplay.audience.guest)}</p>
                  <p>اعضای وارد‌شده: {providerLabel(wxDisplay.audience.member)}</p>
                  <p>این انتخاب روی همهٔ باکس‌های آب‌وهوای سایت، کرول خودکار و دسترسی تب دقیق اعمال می‌شود.</p>
                </>
              }
              onEdit={() => setEditing("audience")}
            />

            {/* ۲ — پنجرهٔ صعود (صفحهٔ اصلی) */}
            <HeroRow
              icon={<CloudSun className="size-4.5" />}
              title="۲ — پنجرهٔ صعود (صفحهٔ اصلی)"
              lines={
                <>
                  <p>سرویس‌دهنده: از بخش ۱ (نوع نمایش آب و هوا)</p>
                  <p>کرول خودکار هر {toFa(wxDisplay.home.cacheHours)} ساعت — قله‌ها از بخش‌های صفحهٔ اصلی انتخاب می‌شوند.</p>
                </>
              }
              onEdit={() => setEditing("home")}
            />

            {/* ۳ — باکس وضعیت آب و هوا */}
            <HeroRow
              icon={<Wind className="size-4.5" />}
              title="۳ — باکس وضعیت آب و هوا (صفحهٔ قله و برنامه)"
              lines={
                <>
                  <p>سرویس‌دهنده: از بخش ۱ (نوع نمایش آب و هوا)</p>
                  <p>نمای پیش‌فرض: {wxDisplay.detail.defaultView === "precise" ? "هواشناسی دقیق کوهستان" : "هواشناسی عمومی"}</p>
                </>
              }
              onEdit={() => setEditing("detail")}
            />

            {/* دکمهٔ پاک‌کردن کش کرولر (خواستهٔ کاربر) */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-line bg-card px-3.5 py-3">
              <div className="min-w-0">
                <p className="text-[12px] font-bold text-forest-ink">پاک‌کردن دستی کش کرولر mountain-forecast</p>
                <p className="mt-0.5 text-[11px] leading-5 text-smoke">
                  همهٔ کش‌های درون‌حافظه‌ای کرولر خالی می‌شوند؛ درخواست بعدی هر قله کرول تازه انجام می‌دهد و ستون‌های جدول دقیقاً مثل منبع به‌روز می‌شوند.
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                className="shrink-0 gap-1.5 border-bad/40 text-bad hover:bg-bad-tint"
                disabled={cacheClearing}
                onClick={() => void clearCaches()}
              >
                {cacheClearing ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
                پاک‌کردن کش
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* ── باکس ۳: سامانه اعلام وضعیت هشدار (خواستهٔ کاربر) ── */}
      <div className="ap-acc rounded-2xl border border-line bg-sand/40">
        <button
          type="button"
          onClick={() => setAlertBoxOpen((o) => !o)}
          aria-expanded={alertBoxOpen}
          className="flex w-full items-start gap-3 p-4 text-right"
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-sun/10">
            <TriangleAlert className="size-4.5 text-sun-deep" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2 text-sm font-extrabold text-forest-ink">
              سامانه اعلام وضعیت هشدار
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[10px] font-bold",
                  alertCfg.enabled ? "bg-ok-tint text-ok" : "bg-sand text-smoke"
                )}
              >
                {alertCfg.enabled ? "فعال" : "غیرفعال"}
              </span>
            </span>
            <span className="mt-1 block text-[11px] leading-5 text-smoke">
              پایش باد و بارش قله‌های برنامه‌های «در حال ثبت‌نام» و «تکمیل ظرفیت» — از ۴۸ ساعت پیش از شروع تا پایان اجرا؛ هشدارها به صندوق اعلانات مدیران می‌روند.
            </span>
          </span>
          <span className="mt-1 shrink-0 text-smoke">
            {alertBoxOpen ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
          </span>
        </button>

        {alertBoxOpen && (
          <div className="space-y-2.5 border-t border-line px-4 pb-4 pt-4">
            <HeroRow
              icon={<Wind className="size-4.5" />}
              title="تنظیمات هشدار هواشناسی"
              lines={
                <>
                  <p>وضعیت: {alertCfg.enabled ? "روشن — پایش فعال است" : "خاموش (پیش‌فرض)"}</p>
                  <p>
                    آستانهٔ باد: {toFa(alertCfg.windKmh)} km/h — بارش:{" "}
                    {alertCfg.rainEnabled ? `${toFa(alertCfg.rainMm)}mm` : "بررسی نمی‌شود"}
                  </p>
                  <p>گیرنده: فقط صندوق اعلانات مدیران — با هر به‌روزرسانی کشِ برنامه بررسی می‌شود.</p>
                </>
              }
              onEdit={() => setAlertEditing(true)}
            />
            <p className="rounded-xl bg-card px-3.5 py-2.5 text-[11px] leading-5 text-smoke">
              با روشن بودن این سامانه، قلهٔ برنامه‌های نزدیک با بازهٔ کش خودشان در کرول خودکار بررسی می‌شوند؛ عبور باد یا بارش از آستانه، برای هر بازهٔ روز فقط یک‌بار هشدار می‌سازد (ضدتکرار).
            </p>
          </div>
        )}
      </div>

      {/* ── دیالوگ ۱: نوع نمایش آب و هوا (مرجع واحد) ── */}
      {editing === "audience" && (
        <AudienceDialog
          cfg={wxDisplay.audience}
          onClose={() => setEditing(null)}
          onSave={(next) => {
            patchWxDisplay((c) => ({ ...c, audience: next }));
            setEditing(null);
            toast.success("نوع نمایش آب و هوا به‌روزرسانی شد.", { description: savedHint });
          }}
        />
      )}

      {/* ── دیالوگ ۲: پنجرهٔ صعود ── */}
      {editing === "home" && (
        <HomeDialog
          cfg={wxDisplay.home}
          onClose={() => setEditing(null)}
          onSave={(next) => {
            patchWxDisplay((c) => ({ ...c, home: next }));
            setEditing(null);
            toast.success("بخش پنجرهٔ صعود به‌روزرسانی شد.", { description: savedHint });
          }}
        />
      )}

      {/* ── دیالوگ ۳: باکس وضعیت ── */}
      {editing === "detail" && (
        <DetailDialog
          cfg={wxDisplay.detail}
          onClose={() => setEditing(null)}
          onSave={(next) => {
            patchWxDisplay((c) => ({ ...c, detail: next }));
            setEditing(null);
            toast.success("بخش باکس وضعیت آب و هوا به‌روزرسانی شد.", { description: savedHint });
          }}
        />
      )}

      {/* ── دیالوگ هشدار — ذخیرهٔ فوری ── */}
      {alertEditing && (
        <WeatherAlertDialog
          cfg={alertCfg}
          onClose={() => setAlertEditing(false)}
          onSaved={() => {
            setAlertEditing(false);
            void alertQuery.refetch();
          }}
        />
      )}
    </div>
  );
}

/* ── دیالوگ بخش‌ها ── */

function AudienceDialog({
  cfg,
  onClose,
  onSave,
}: {
  cfg: WeatherDisplayConfig["audience"];
  onClose: () => void;
  onSave: (next: WeatherDisplayConfig["audience"]) => void;
}) {
  const [guest, setGuest] = useState(cfg.guest);
  const [member, setMember] = useState(cfg.member);
  return (
    <EditDialog
      title="نوع نمایش آب و هوا (میهمان و اعضا)"
      icon={<Users className="size-5 text-forest" />}
      onClose={onClose}
      onSave={() => onSave({ guest, member })}
    >
      <p className="rounded-xl bg-sand/60 px-3.5 py-2.5 text-[11px] leading-5 text-smoke">
        این تنها مرجع انتخاب سرویس‌دهنده در کل سایت است. برای میهمانان (بدون حساب) و اعضای وارد‌شده جداگانه انتخاب کنید؛ نتیجه روی پنجرهٔ صعود، باکس وضعیت هوای صفحهٔ قله و برنامه، کارت‌های جدولی، کرول خودکار و دسترسی تب «هواشناسی دقیق کوهستان» اعمال می‌شود.
      </p>
      <ProviderSelect
        label="سرویس‌دهندهٔ میهمانان (غیر ثبت‌نام‌ی)"
        hint="پیش‌فرض: Open-Meteo. با انتخاب mountain-forecast، میهمانها هم جدول دقیق و تب «هواشناسی دقیق کوهستان» را میبینند."
        value={guest}
        onChange={setGuest}
      />
      <ProviderSelect
        label="سرویس‌دهندهٔ اعضا (وارد‌شده)"
        hint="پیش‌فرض: کرولر mountain-forecast — جدول دقیق ۶ روزه با کش خودکار."
        value={member}
        onChange={setMember}
      />
      <p className="rounded-xl bg-card px-3.5 py-2.5 text-[11px] leading-5 text-smoke">
        <ListTree className="ml-1 inline size-3.5 align-[-2px]" />
        OpenWeatherMap و MeteoSource بدون کلید تنظیمشده به Open-Meteo برمیگردند. برای اعمال در سایت، «ذخیره تغییرات» پایین صفحه را بزنید.
      </p>
    </EditDialog>
  );
}

function HomeDialog({
  cfg,
  onClose,
  onSave,
}: {
  cfg: WeatherDisplayConfig["home"];
  onClose: () => void;
  onSave: (next: WeatherDisplayConfig["home"]) => void;
}) {
  const [cacheHours, setCacheHours] = useState(cfg.cacheHours);
  return (
    <EditDialog
      title="ویرایش پنجرهٔ صعود (صفحهٔ اصلی)"
      icon={<CloudSun className="size-5 text-forest" />}
      onClose={onClose}
      onSave={() => onSave({ cacheHours: clampWeatherDisplayCacheHours(cacheHours) })}
    >
      <p className="rounded-xl bg-sand/60 px-3.5 py-2.5 text-[11px] leading-5 text-smoke">
        قله‌های این بخش همانجا که بوده انتخاب می‌شوند: بخش‌های صفحهٔ اصلی ← ویرایش بخش «پنجرهٔ صعود». سرویس‌دهنده از بخش ۱ («نوع نمایش آب و هوا») خوانده می‌شود و اینجا فقط بازهٔ کش کرولر تنظیم می‌شود.
      </p>
      <Field
        label="بازهٔ کش / کرول خودکار (ساعت)"
        hint="فقط وقتی سرویس‌دهندهٔ همان مخاطب mountain-forecast باشد اعمال می‌شود. پیش‌فرض ۴ ساعت؛ کرول خودکار بدون ترجمه انجام می‌شود."
      >
        <Input
          type="number"
          min={1}
          max={168}
          dir="ltr"
          className="bg-card"
          value={String(cacheHours)}
          onChange={(e) => setCacheHours(clampWeatherDisplayCacheHours(e.target.value))}
        />
      </Field>
    </EditDialog>
  );
}

function DetailDialog({
  cfg,
  onClose,
  onSave,
}: {
  cfg: WeatherDisplayConfig["detail"];
  onClose: () => void;
  onSave: (next: WeatherDisplayConfig["detail"]) => void;
}) {
  const [defaultView, setDefaultView] = useState(cfg.defaultView);
  return (
    <EditDialog
      title="ویرایش باکس وضعیت آب و هوا"
      icon={<Wind className="size-5 text-forest" />}
      onClose={onClose}
      onSave={() => onSave({ defaultView })}
    >
      <p className="rounded-xl bg-sand/60 px-3.5 py-2.5 text-[11px] leading-5 text-smoke">
        این باکس در صفحهٔ قله‌ها و صفحهٔ برنامه‌ها نشسته و یکی است. سرویس‌دهنده از بخش ۱ («نوع نمایش آب و هوا») می‌آید: در حالت mountain-forecast جدول دقیق جایگزین باکس عمومی می‌شود و اگر قله لینک mountain-forecast نداشته باشد، باکس خودکار به Open-Meteo برمی‌گردد.
      </p>
      <Field
        label="نمای پیش‌فرض (وقتی هر دو تب موجودند)"
        hint="پیش‌فرض: هواشناسی دقیق کوهستان. میهمانی که سرویس‌دهندهاش mountain-forecast نیست، همیشه روی تب عمومی شروع می‌کند."
      >
        <Select dir="rtl" value={defaultView} onValueChange={(v) => setDefaultView(v === "general" ? "general" : "precise")}>
          <SelectTrigger className="h-10 bg-card">
            <SelectValue placeholder="انتخاب نمای پیش‌فرض" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="precise">هواشناسی دقیق کوهستان</SelectItem>
            <SelectItem value="general">هواشناسی عمومی</SelectItem>
          </SelectContent>
        </Select>
      </Field>
    </EditDialog>
  );
}

/* ── دیالوگ هشدار — ذخیرهٔ فوری با /api/admin/weather-alert ── */

function WeatherAlertDialog({
  cfg,
  onClose,
  onSaved,
}: {
  cfg: { enabled: boolean; windKmh: number; rainEnabled: boolean; rainMm: number };
  onClose: () => void;
  onSaved: () => void;
}) {
  const [enabled, setEnabled] = useState(cfg.enabled);
  const [windKmh, setWindKmh] = useState(cfg.windKmh);
  const [rainEnabled, setRainEnabled] = useState(cfg.rainEnabled);
  const [rainMm, setRainMm] = useState(cfg.rainMm);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (saving) return;
    setSaving(true);
    const res = await adminApi<{ ok: boolean; config: typeof cfg }>("/api/admin/weather-alert", {
      method: "PUT",
      body: { enabled, windKmh, rainEnabled, rainMm },
    });
    setSaving(false);
    if (res?.ok) {
      toast.success(
        enabled ? "سامانه هشدار فعال شد." : "سامانه هشدار خاموش شد.",
        { description: enabled ? `آستانهٔ باد ${toFa(windKmh)} km/h${rainEnabled ? ` و بارش ${toFa(rainMm)}mm` : ""} — هشدارها در صندوق اعلانات مدیران.` : undefined }
      );
      onSaved();
    }
  };

  return (
    <EditDialog
      title="تنظیمات سامانه اعلام وضعیت هشدار"
      icon={<TriangleAlert className="size-5 text-sun-deep" />}
      onClose={onClose}
      onSave={() => void save()}
    >
      <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-card px-3.5 py-3">
        <div className="min-w-0">
          <p className="text-[12.5px] font-bold text-forest-ink">فعال‌سازی سامانه</p>
          <p className="mt-0.5 text-[11px] leading-5 text-smoke">
            پیش‌فرض خاموش. با روشن شدن، قله‌های برنامه‌های «در حال ثبت‌نام» و «تکمیل ظرفیت» از ۴۸ ساعت پیش از شروع تا پایان اجرا پایش می‌شوند.
          </p>
        </div>
        <Switch checked={enabled} onCheckedChange={setEnabled} dir="ltr" />
      </div>
      <Field label="آستانهٔ سرعت باد (km/h)" hint="عبور باد هر بازه (صبح/ظهر/شب) از این مقدار، هشدار می‌سازد — پیش‌فرض ۳۵.">
        <Input
          type="number"
          min={1}
          max={150}
          dir="ltr"
          className="bg-card"
          value={String(windKmh)}
          onChange={(e) => setWindKmh(Math.min(150, Math.max(1, Math.round(Number(e.target.value) || 35))))}
        />
      </Field>
      <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-card px-3.5 py-3">
        <div className="min-w-0">
          <p className="text-[12.5px] font-bold text-forest-ink">بررسی بارش هم فعال باشد</p>
          <p className="mt-0.5 text-[11px] leading-5 text-smoke">پارامتر بارندگی — پیش‌فرض روشن.</p>
        </div>
        <Switch checked={rainEnabled} onCheckedChange={setRainEnabled} dir="ltr" />
      </div>
      <Field label="آستانهٔ بارش (mm)" hint="عبور بارش هر بازه از این مقدار، هشدار می‌سازد — پیش‌فرض ۱۰.">
        <Input
          type="number"
          min={1}
          max={200}
          dir="ltr"
          className="bg-card"
          value={String(rainMm)}
          disabled={!rainEnabled}
          onChange={(e) => setRainMm(Math.min(200, Math.max(1, Math.round(Number(e.target.value) || 10))))}
        />
      </Field>
      <p className="rounded-xl bg-card px-3.5 py-2.5 text-[11px] leading-5 text-smoke">
        ذخیرهٔ این باکس فوری است (نیازی به «ذخیرهٔ تغییرات» پایین صفحه ندارد). هر بازهٔ هر روزِ هر برنامه فقط یک‌بار هشدار می‌گیرد و نتیجه در صندوق اعلانات مدیران (زنگولهٔ هدر) می‌نشیند.
      </p>
      {saving && <p className="text-[11px] text-smoke flex items-center gap-1.5"><Loader2 className="size-3.5 animate-spin" /> در حال ذخیره…</p>}
    </EditDialog>
  );
}
