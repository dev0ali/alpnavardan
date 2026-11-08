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
import { Field } from "@/components/admin/admin-ui";
import { adminApi } from "@/components/admin/api";
import { cn } from "@/lib/utils";
import { toFa } from "@/lib/fa";
import {
  clampWeatherDisplayCacheHours,
  parseWeatherDisplay,
  parseWeatherTranslateKeys,
  WEATHER_DISPLAY_PEAKS_MAX,
  WEATHER_DISPLAY_PROVIDERS,
  type SiteSettings,
  type WeatherDisplayConfig,
  type WeatherDisplayProvider,
} from "@/lib/site-settings";

/**
 * تب «هواشناسی» تنظیمات سایت — سه باکس (خواستهٔ کاربر):
 *
 * ۱) سیستم ترجمهٔ خلاصه وضعیت هوا — کشویی، پیش‌فرض بسته (مثل قبل).
 * ۲) نمایش آب و هوا — کشویی، پیش‌فرض بسته (خواستهٔ کاربر)؛ زیرباکس‌ها به سبک
 *    «هیرو صفحات»: ردیف‌های سفید با خلاصه و دکمهٔ «ویرایش» که همهٔ آپشن‌های
 *    همان بخش را در یک دیالوگ باز می‌کند + ردیف دسترسی تب دقیق (فقط اعضا /
 *    نمای پیش‌فرض) + دکمهٔ پاک‌کردن دستی کش کرولر.
 * ۳) سامانه اعلام وضعیت هشدار — کشویی، پیش‌فرض بسته؛ سوییچ روشن/خاموش،
 *    آستانهٔ باد و بارش؛ ذخیرهٔ فوری با API خودش (مستقل از نوار ذخیره).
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
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-forest-tint text-forest-ink">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-forest-ink">{title}</p>
        <div className="mt-0.5 space-y-0.5 text-[11px] leading-5 text-smoke">{lines}</div>
      </div>
      <Button size="sm" variant="outline" className="shrink-0 gap-1.5" onClick={onEdit}>
        <Pencil className="size-3.5" />
        ویرایش
      </Button>
    </div>
  );
}

/** انتخاب ارائه‌دهنده — مشترک بین دیالوگ‌ها. */
function ProviderSelect({
  value,
  onChange,
}: {
  value: WeatherDisplayProvider;
  onChange: (v: WeatherDisplayProvider) => void;
}) {
  return (
    <Field label="ارائه‌دهنده">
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
  const [weatherBoxOpen, setWeatherBoxOpen] = useState(false);

  /* ── باکس ۲: نمایش آب و هوا — کشویی، پیش‌فرض بسته (خواستهٔ کاربر) ── */
  const [wxDisplayOpen, setWxDisplayOpen] = useState(false);
  const [editing, setEditing] = useState<null | "home" | "peaksPage" | "detail" | "precise">(null);
  const [cacheClearing, setCacheClearing] = useState(false);

  const wxDisplay = parseWeatherDisplay(draft.weatherDisplay);

  // فهرست قله‌ها برای انتخاب‌گر «قله‌های نمایشی صفحهٔ قله‌ها»
  const wxPeaksQuery = useQuery({
    queryKey: ["peaks", "wx-display"],
    queryFn: () =>
      fetch("/api/peaks")
        .then((r) => r.json() as Promise<{ items: { name: string; height: number; province: string }[] }>)
        .then((d) => (d.items ?? []).filter((p) => p.name)),
    enabled: wxDisplayOpen,
    staleTime: 5 * 60 * 1000,
  });
  const wxPeakOptions = wxPeaksQuery.data ?? [];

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
  const [alertBoxOpen, setAlertBoxOpen] = useState(false);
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
        description: `${toFa(res.cleared)} ورودی حذف شد — درخواست بعدی هر قله کرول تازه انجام می‌دهد (پشتیبان صبحِ امروز در دیتابیس محفوظ است).`,
      });
    }
    setCacheClearing(false);
  };

  const savedHint = "برای اعمال در سایت، «ذخیره تغییرات» پایین صفحه را بزنید.";

  return (
    <div className="mt-0 space-y-4">
      {/* ── باکس ۱: سیستم ترجمهٔ خلاصه وضعیت هوا ── */}
      <div className="rounded-2xl border border-line bg-sand/40">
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
      <div className="rounded-2xl border border-line bg-sand/40">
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
              ارائه‌دهندهٔ باکس‌های آب‌وهوای سایت، دسترسی تب «هواشناسی دقیق کوهستان» و پاک‌کردن دستی کش کرولر.
            </span>
          </span>
          <span className="mt-1 shrink-0 text-smoke">
            {wxDisplayOpen ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
          </span>
        </button>

        {wxDisplayOpen && (
          <div className="space-y-2.5 border-t border-line px-4 pb-4 pt-4">
            {/* ۱ — پنجرهٔ صعود (صفحهٔ اصلی) */}
            <HeroRow
              icon={<CloudSun className="size-4.5" />}
              title="۱ — پنجرهٔ صعود (صفحهٔ اصلی)"
              lines={
                <>
                  <p>ارائه‌دهنده: {providerLabel(wxDisplay.home.provider)}</p>
                  {wxDisplay.home.provider === "mountain-forecast" && (
                    <p>کرول خودکار هر {toFa(wxDisplay.home.cacheHours)} ساعت — قله‌ها از بخش‌های صفحهٔ اصلی انتخاب می‌شوند.</p>
                  )}
                </>
              }
              onEdit={() => setEditing("home")}
            />

            {/* ۲ — صفحهٔ قله‌ها */}
            <HeroRow
              icon={<Gauge className="size-4.5" />}
              title="۲ — قله‌های نمایشی صفحهٔ قله‌ها"
              lines={
                <>
                  <p>ارائه‌دهنده: {providerLabel(wxDisplay.peaksPage.provider)}</p>
                  <p>
                    {wxDisplay.peaksPage.peaks.length > 0
                      ? `${toFa(wxDisplay.peaksPage.peaks.length)} قلهٔ انتخابی: ${wxDisplay.peaksPage.peaks.join("، ")}`
                      : "بدون انتخاب — اولین ۵ قلهٔ بانک (به ترتیب ارتفاع) نمایش داده می‌شود."}
                  </p>
                  {wxDisplay.peaksPage.provider === "mountain-forecast" && (
                    <p>کرول خودکار هر {toFa(wxDisplay.peaksPage.cacheHours)} ساعت.</p>
                  )}
                </>
              }
              onEdit={() => setEditing("peaksPage")}
            />

            {/* ۳ — باکس وضعیت آب و هوا */}
            <HeroRow
              icon={<Wind className="size-4.5" />}
              title="۳ — باکس وضعیت آب و هوا (صفحهٔ قله و برنامه)"
              lines={<p>ارائه‌دهنده: {providerLabel(wxDisplay.detail.provider)}</p>}
              onEdit={() => setEditing("detail")}
            />

            {/* ۴ — دسترسی تب هواشناسی دقیق (خواستهٔ کاربر) */}
            <HeroRow
              icon={<Users className="size-4.5" />}
              title="۴ — دسترسی تب «هواشناسی دقیق کوهستان»"
              lines={
                <>
                  <p>
                    {wxDisplay.precise.membersOnly ? "فقط اعضای سایت — میهمان بخش دقیق را نمی‌بیند (مخفی کامل)." : "عمومی — میهمان‌ها هم هواشناسی دقیق را می‌بینند."}
                  </p>
                  <p>نمای پیش‌فرض: {wxDisplay.precise.defaultView === "precise" ? "هواشناسی دقیق کوهستان" : "هواشناسی عمومی"}</p>
                </>
              }
              onEdit={() => setEditing("precise")}
            />

            {/* دکمهٔ پاک‌کردن کش کرولر (خواستهٔ کاربر) */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-line bg-card px-3.5 py-3">
              <div className="min-w-0">
                <p className="text-[12px] font-bold text-forest-ink">پاک‌کردن دستی کش کرولر mountain-forecast</p>
                <p className="mt-0.5 text-[11px] leading-5 text-smoke">
                  همهٔ کش‌های درون‌حافظه‌ای کرولر خالی می‌شوند؛ درخواست بعدی هر قله کرول تازه انجام می‌دهد. پشتیبان «صبحِ امروز» در دیتابیس محفوظ می‌ماند.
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
      <div className="rounded-2xl border border-line bg-sand/40">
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

      {/* ── دیالوگ ۱: پنجرهٔ صعود ── */}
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

      {/* ── دیالوگ ۲: صفحهٔ قله‌ها ── */}
      {editing === "peaksPage" && (
        <PeaksPageDialog
          cfg={wxDisplay.peaksPage}
          peakOptions={wxPeakOptions}
          onClose={() => setEditing(null)}
          onSave={(next) => {
            patchWxDisplay((c) => ({ ...c, peaksPage: next }));
            setEditing(null);
            toast.success("بخش صفحهٔ قله‌ها به‌روزرسانی شد.", { description: savedHint });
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

      {/* ── دیالوگ ۴: دسترسی تب دقیق ── */}
      {editing === "precise" && (
        <PreciseDialog
          cfg={wxDisplay.precise}
          onClose={() => setEditing(null)}
          onSave={(next) => {
            patchWxDisplay((c) => ({ ...c, precise: next }));
            setEditing(null);
            toast.success("دسترسی هواشناسی دقیق به‌روزرسانی شد.", { description: savedHint });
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

function HomeDialog({
  cfg,
  onClose,
  onSave,
}: {
  cfg: WeatherDisplayConfig["home"];
  onClose: () => void;
  onSave: (next: WeatherDisplayConfig["home"]) => void;
}) {
  const [provider, setProvider] = useState(cfg.provider);
  const [cacheHours, setCacheHours] = useState(cfg.cacheHours);
  return (
    <EditDialog title="ویرایش پنجرهٔ صعود (صفحهٔ اصلی)" icon={<CloudSun className="size-5 text-forest" />} onClose={onClose} onSave={() => onSave({ provider, cacheHours: clampWeatherDisplayCacheHours(cacheHours) })}>
      <p className="rounded-xl bg-sand/60 px-3.5 py-2.5 text-[11px] leading-5 text-smoke">
        قله‌های این بخش همان‌جا که بوده انتخاب می‌شوند: بخش‌های صفحهٔ اصلی ← ویرایش بخش «پنجرهٔ صعود». فقط ارائه‌دهنده و بازهٔ کش اینجا است.
      </p>
      <ProviderSelect value={provider} onChange={setProvider} />
      {provider === "mountain-forecast" && (
        <Field
          label="بازهٔ کش / کرول خودکار (ساعت)"
          hint="کرول خودکار بدون نیاز به ورود کاربر؛ کش کاملاً مشترک با بقیهٔ بخش‌هاست. پیش‌فرض ۴ ساعت؛ کرول خودکار بدون ترجمه انجام می‌شود."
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
      )}
    </EditDialog>
  );
}

function PeaksPageDialog({
  cfg,
  peakOptions,
  onClose,
  onSave,
}: {
  cfg: WeatherDisplayConfig["peaksPage"];
  peakOptions: { name: string; height: number; province: string }[];
  onClose: () => void;
  onSave: (next: WeatherDisplayConfig["peaksPage"]) => void;
}) {
  const [provider, setProvider] = useState(cfg.provider);
  const [cacheHours, setCacheHours] = useState(cfg.cacheHours);
  const [peaks, setPeaks] = useState<string[]>(cfg.peaks);
  return (
    <EditDialog
      title="ویرایش قله‌های نمایشی صفحهٔ قله‌ها"
      icon={<Gauge className="size-5 text-forest" />}
      onClose={onClose}
      onSave={() => onSave({ provider, cacheHours: clampWeatherDisplayCacheHours(cacheHours), peaks })}
    >
      <ProviderSelect value={provider} onChange={setProvider} />
      <Field
        label={`قله‌های نمایشی (تا ${toFa(WEATHER_DISPLAY_PEAKS_MAX)} قله)`}
        hint="خالی = اولین ۵ قلهٔ بانک قله‌ها (به ترتیب ارتفاع) نمایش داده می‌شود."
      >
        <div className="space-y-2">
          {peaks.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {peaks.map((name, idx) => (
                <span key={name} className="inline-flex items-center gap-1 rounded-full bg-lake-tint px-2.5 py-1 text-[11px] font-bold text-lake">
                  {toFa(idx + 1)}. {name}
                  <button
                    type="button"
                    aria-label={`حذف ${name}`}
                    onClick={() => setPeaks((p) => p.filter((x) => x !== name))}
                    className="text-lake/70 hover:text-bad"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
          <Select
            dir="rtl"
            value=""
            onValueChange={(name) =>
              setPeaks((p) => {
                if (!name || p.includes(name) || p.length >= WEATHER_DISPLAY_PEAKS_MAX) return p;
                return [...p, name];
              })
            }
          >
            <SelectTrigger className="h-10 bg-card">
              <SelectValue placeholder="افزودن قله…" />
            </SelectTrigger>
            <SelectContent>
              {peakOptions
                .filter((p) => !peaks.includes(p.name))
                .map((p) => (
                  <SelectItem key={p.name} value={p.name}>
                    {p.name} — {toFa(p.height)} م ({p.province})
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>
      </Field>
      {provider === "mountain-forecast" && (
        <Field label="بازهٔ کش / کرول خودکار (ساعت)" hint="همان مکانیسم پنجرهٔ صعود — کش مشترک.">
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
      )}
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
  const [provider, setProvider] = useState(cfg.provider);
  return (
    <EditDialog
      title="ویرایش باکس وضعیت آب و هوا"
      icon={<Wind className="size-5 text-forest" />}
      onClose={onClose}
      onSave={() => onSave({ provider })}
    >
      <p className="rounded-xl bg-sand/60 px-3.5 py-2.5 text-[11px] leading-5 text-smoke">
        این باکس در صفحهٔ برنامه‌ها و پروفایل قله‌ها نشسته و یکی است. در حالت mountain-forecast جای باکس Open-Meteo با دادهٔ جدول دقیق پر می‌شود؛ اگر قله لینک mountain-forecast نداشته باشد، باکس خودکار به Open-Meteo برمی‌گردد.
      </p>
      <ProviderSelect value={provider} onChange={setProvider} />
    </EditDialog>
  );
}

function PreciseDialog({
  cfg,
  onClose,
  onSave,
}: {
  cfg: WeatherDisplayConfig["precise"];
  onClose: () => void;
  onSave: (next: WeatherDisplayConfig["precise"]) => void;
}) {
  const [membersOnly, setMembersOnly] = useState(cfg.membersOnly);
  const [defaultView, setDefaultView] = useState(cfg.defaultView);
  return (
    <EditDialog
      title="دسترسی تب «هواشناسی دقیق کوهستان»"
      icon={<Users className="size-5 text-forest" />}
      onClose={onClose}
      onSave={() => onSave({ membersOnly, defaultView })}
    >
      <p className="rounded-xl bg-sand/60 px-3.5 py-2.5 text-[11px] leading-5 text-smoke">
        تب «هواشناسی دقیق کوهستان» در صفحهٔ قله‌ها و برنامه‌ها + کارت‌های جدولی پنجرهٔ صعود و صفحهٔ قله‌ها.
      </p>
      <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-card px-3.5 py-3">
        <div className="min-w-0">
          <p className="text-[12.5px] font-bold text-forest-ink">فقط برای اعضای سایت نمایش داده شود</p>
          <p className="mt-0.5 text-[11px] leading-5 text-smoke">
            پیش‌فرض روشن است؛ سوییچ تب‌ها همیشه نمایان است — در حالت روشن، محتوای تب دقیق برای میهمان قفل و نیازمند ورود است و باکس عمومی نشان داده می‌شود.
          </p>
        </div>
        <Switch checked={membersOnly} onCheckedChange={setMembersOnly} dir="ltr" />
      </div>
      <Field label="نمای پیش‌فرض (وقتی هر دو تب موجودند)" hint="پیش‌فرض: هواشناسی دقیق کوهستان. برای میهمانِ حالت «فقط اعضا» همیشه عمومی نشان داده می‌شود.">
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
      <p className="rounded-xl bg-card px-3.5 py-2.5 text-[11px] leading-5 text-smoke">
        <ListTree className="ml-1 inline size-3.5 align-[-2px]" />
        وقتی سوییچ «فقط اعضا» خاموش شود، میهمان‌ها هم جدول دقیق را می‌بینند و سهمیهٔ درخواست آن‌ها از IP محدود می‌شود.
      </p>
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
