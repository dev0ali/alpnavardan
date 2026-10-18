"use client";

import { Fragment, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ChevronDown,
  ChevronUp,
  Eye,
  ImagePlus,
  Images,
  LayoutList,
  Loader2,
  Mountain,
  Pencil,
  Save,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  AdminLoading,
  EmptyHint,
  Field,
  MiniIconBtn,
  SectionCard,
  SelectField,
  TextField,
} from "@/components/admin/admin-ui";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { adminApi } from "@/components/admin/api";
import { toFa } from "@/lib/fa";
import { MediaPicker } from "@/components/admin/media-picker";
import { ColorField } from "@/components/admin/color-field";
import {
  MediaEditDialog,
  type CategoryInfo,
  type FolderInfo,
} from "@/components/views/admin/sections/media";
import {
  DEFAULT_STATS_ITEMS,
  DEFAULT_WEATHER_CONFIG,
  MAX_HOME_PEAKS,
  WEATHER_PROVIDERS,
  parseHeroTitle,
  sanitizeArticlesConfig,
  sanitizeHero,
  sanitizePeaksConfig,
  sanitizeProgramsConfig,
  sanitizeReportsConfig,
  sanitizeSections,
  type ArticlesSort,
  type HomeHeroConfig,
  type HomeSectionItem,
  type HomeStatsConfig,
  type ProgramsCategoryScope,
  type ProgramsSort,
  type WeatherProvider,
  type WeatherSectionConfig,
} from "@/lib/home-config";
import { SiteMenuManager, loadStoredMenu } from "@/components/views/admin/sections/site-menu";
import { StatsManager } from "@/components/views/admin/sections/home-stats";
import type { SiteMenuItem } from "@/lib/site-settings";
import type { SiteStats } from "@/lib/types";
import { refreshSettings } from "@/lib/use-settings";
import { cn } from "@/lib/utils";

/* ── Hero editor ── */

function HeroPreview({ hero }: { hero: HomeHeroConfig }) {
  const accent = hero.accentColor.trim();
  const parts = parseHeroTitle(hero.title);
  const hasAccent = parts.some((p) => p.accent);
  return (
    <div className="relative h-44 w-full overflow-hidden rounded-2xl border border-line shadow-card">
      {hero.image ? (
        <img src={hero.image} alt={hero.imageAlt || "پیش‌نمایش هیرو"} className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <div className="absolute inset-0 bg-forest-tint" />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/40 to-transparent" />
      <div className="relative flex h-full flex-col justify-end p-4">
        {hero.description ? (
          <span className="w-fit rounded-full border border-white/25 bg-white/12 px-2.5 py-0.5 text-[10px] text-white backdrop-blur">
            {hero.description}
          </span>
        ) : null}
        <p className="mt-1.5 font-display text-lg leading-7 text-white">
          {hero.title ? (
            hasAccent ? (
              parts.map((p, i) =>
                p.accent ? (
                  <span key={i} style={{ color: accent || "#e8a838" }}>
                    {p.text}
                  </span>
                ) : (
                  <Fragment key={i}>{p.text}</Fragment>
                )
              )
            ) : (
              hero.title
            )
          ) : (
            "عنوان هیرو"
          )}
        </p>
        {hero.subtitle ? <p className="text-[11px] leading-5 text-white/85">{hero.subtitle}</p> : null}
        <div className="mt-2 flex flex-wrap gap-1.5">
          {hero.primaryLabel ? (
            <span
              className="rounded-lg bg-sun px-3 py-1 text-[11px] font-bold text-ink-on-sun"
              style={accent ? { background: accent } : undefined}
            >
              {hero.primaryLabel}
            </span>
          ) : null}
          {hero.secondaryLabel ? (
            <span className="rounded-lg border border-white/60 px-3 py-1 text-[11px] font-bold text-white">{hero.secondaryLabel}</span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function HeroEditor({
  hero,
  onChange,
}: {
  hero: HomeHeroConfig;
  onChange: (h: HomeHeroConfig) => void;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [open, setOpen] = useState(false);
  const set = <K extends keyof HomeHeroConfig>(key: K, value: string) =>
    onChange({ ...hero, [key]: value });
  const facts = [hero.facts[0] ?? "", hero.facts[1] ?? "", hero.facts[2] ?? ""];
  const setFact = (i: number, value: string) => {
    const next = [...facts];
    next[i] = value;
    onChange({ ...hero, facts: next });
  };

  return (
    <SectionCard
      title="هیرو صفحه اصلی"
      desc="بخش بالای صفحه اصلی — تصویر، متن‌ها و دکمه‌ها"
      icon={Mountain}
      onHeaderToggle={() => setOpen((v) => !v)}
      headerExpanded={open}
    >
      <div className={cn("grid transition-all duration-300", open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")}>
        <div className="overflow-hidden">
      <div className="grid gap-3 lg:grid-cols-[1fr_320px]">
        <div className="space-y-3">
          <TextField
            label="عنوان اصلی"
            value={hero.title}
            onChange={(v) => set("title", v)}
            placeholder="به بلندای آرزوها $صعود کن$"
            hint="برای رنگی‌کردن واژه‌ها، آن‌ها را بین دو علامت $ بگذارید؛ مثلاً: به بلندای آرزوها $صعود کن$"
          />
          <TextField label="زیرعنوان" value={hero.subtitle} onChange={(v) => set("subtitle", v)} placeholder="جملهٔ کوتاه زیر عنوان" />
          <TextField
            label="متن نشان بالای عنوان"
            value={hero.description}
            onChange={(v) => set("description", v)}
            placeholder="گروه کوهنوردی و طبیعت‌گردی، از ۱۳۸۸"
            hint="برای مخفی‌کردن نشان، خالی بگذارید."
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField label="متن دکمهٔ اصلی" value={hero.primaryLabel} onChange={(v) => set("primaryLabel", v)} placeholder="مشاهده برنامه‌ها" />
            <TextField
              label="پیوند دکمهٔ اصلی"
              value={hero.primaryHref}
              onChange={(v) => set("primaryHref", v)}
              placeholder="/programs"
              hint="مسیر داخلی مثل /programs یا /peaks"
            />
            <TextField label="متن دکمهٔ دوم" value={hero.secondaryLabel} onChange={(v) => set("secondaryLabel", v)} placeholder="گزارش‌های صعود" />
            <TextField
              label="پیوند دکمهٔ دوم"
              value={hero.secondaryHref}
              onChange={(v) => set("secondaryHref", v)}
              placeholder="/reports"
              hint="مسیر داخلی مثل /reports"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <TextField label="متن دلیل اول" value={facts[0]} onChange={(v) => setFact(0, v)} placeholder="اعلام برگزاری برنامه هفتگی" />
            <TextField label="متن دلیل دوم" value={facts[1]} onChange={(v) => setFact(1, v)} placeholder="صعود به قلل مرتفع ایران" />
            <TextField label="متن دلیل سوم" value={facts[2]} onChange={(v) => setFact(2, v)} placeholder="ترک‌های معتبر GPS" />
          </div>
          <ColorField
            label="رنگ تاکیدی هیرو"
            value={hero.accentColor}
            onChange={(v) => set("accentColor", v)}
            fallback="#e8a838"
            hint="رنگ دکمهٔ اصلی، آیکون‌ها و واژه‌های $...$ — خالی = طلایی پیش‌فرض."
          />
          <div className="space-y-1.5">
            <Field label="تصویر پس‌زمینه" hint="از کتابخانه رسانه انتخاب کنید یا با آدرس اضافه کنید.">
              <div className="flex flex-wrap items-center gap-2">
                {hero.image ? (
                  <div className="relative">
                    <img src={hero.image} alt="تصویر فعلی هیرو" className="h-16 w-28 rounded-lg border border-line object-cover" />
                    <button
                      type="button"
                      onClick={() => set("image", "")}
                      title="حذف تصویر"
                      aria-label="حذف تصویر"
                      className="absolute -left-2 -top-2 grid size-6 place-items-center rounded-full bg-bad text-white shadow-card hover:bg-bad/90"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                ) : (
                  <span className="grid h-16 w-28 place-items-center rounded-lg border border-dashed border-line bg-sand text-[11px] text-smoke">
                    پیش‌فرض گروه
                  </span>
                )}
                <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setPickerOpen(true)}>
                  <ImagePlus className="size-4" />
                  انتخاب تصویر
                </Button>
              </div>
            </Field>
            <TextField label="متن جایگزین تصویر (Alt)" value={hero.imageAlt} onChange={(v) => set("imageAlt", v)} placeholder="توضیح کوتاه تصویر برای موتورهای جستجو" />
          </div>
        </div>

        {/* Live mini-preview */}
        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-xs font-bold text-forest-ink">
            <Eye className="size-4 text-forest" />
            پیش‌نمایش زنده
          </p>
          <HeroPreview hero={hero} />
        </div>
      </div>

      <MediaPicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        onPick={(url) => {
          if (typeof url === "string") set("image", url);
        }}
        title="تصویر هیرو صفحه اصلی"
      />
        </div>
      </div>
    </SectionCard>
  );
}

/* ── انتخاب‌گر قله — مشترک بین «پنجرهٔ صعود» و «قله‌های قابل صعود»:
      دکمه + پنل درون‌جریان (لیبل‌های شماره‌دار با ضربدر حذف بالای فهرست، جستجو، فهرست اسکرولی). ── */

function PeakPicker({
  label,
  hint,
  picked,
  max,
  min = 0,
  items,
  pending,
  onChange,
  emptyText,
}: {
  label: string;
  hint?: string;
  picked: string[];
  max: number;
  min?: number;
  items: { name: string; height: number; province: string }[];
  pending: boolean;
  onChange: (next: string[]) => void;
  emptyText: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const toggle = (name: string) => {
    if (picked.includes(name)) {
      if (picked.length <= min) {
        toast.error(`حداقل ${toFa(min)} قله انتخاب کنید.`);
        return;
      }
      onChange(picked.filter((p) => p !== name));
      return;
    }
    if (picked.length >= max) {
      toast.error(`حداکثر ${toFa(max)} قله می‌توانید انتخاب کنید.`);
      return;
    }
    onChange([...picked, name]);
  };

  const q = query.trim();
  const list = items.filter((p) => !q || p.name.includes(q) || (p.province ?? "").includes(q));

  return (
    <Field label={label} hint={hint}>
      <Button
        type="button"
        variant="outline"
        className="w-full justify-between"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span className="min-w-0 flex-1 truncate text-right">
          {picked.length === 0 ? "انتخاب قله‌ها…" : `${picked.join("، ")}`}
        </span>
        <ChevronDown className={cn("size-4 shrink-0 transition-transform", open && "rotate-180")} />
      </Button>
      {open && (
        <div className="overflow-hidden rounded-xl border border-line bg-card shadow-card">
          {picked.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 border-b border-line bg-sand/60 p-2.5">
              {picked.map((n, i) => (
                <span
                  key={n}
                  className="inline-flex items-center gap-1.5 rounded-full border border-forest bg-card py-1 pl-2 pr-3 text-[12px] font-bold text-forest-ink"
                >
                  <span className="grid size-5 place-items-center rounded-full bg-forest text-[10px] font-extrabold text-white">
                    {toFa(i + 1)}
                  </span>
                  {n}
                  <button
                    type="button"
                    onClick={() => toggle(n)}
                    aria-label={`حذف ${n}`}
                    className="grid size-5 place-items-center rounded-full hover:bg-forest hover:text-white transition-colors"
                  >
                    <X className="size-3" />
                  </button>
                </span>
              ))}
            </div>
          ) : (
            <p className="border-b border-line bg-sand/60 px-3 py-2.5 text-[11px] leading-5 text-smoke">
              {emptyText}
            </p>
          )}
          <div className="border-b border-line p-2">
            <div className="relative">
              <Search className="absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-smoke" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="جستجوی قله…"
                aria-label="جستجوی قله"
                className="pr-9 text-right"
              />
            </div>
          </div>
          <div className="max-h-80 overflow-y-auto p-1.5">
            {pending ? (
              <p className="px-3 py-4 text-center text-xs text-smoke">در حال بارگذاری قله‌ها…</p>
            ) : list.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-smoke">قله‌ای یافت نشد.</p>
            ) : (
              list.map((p) => {
                const on = picked.includes(p.name);
                return (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() => toggle(p.name)}
                    aria-pressed={on}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-right transition-colors",
                      on ? "bg-forest-tint/60" : "hover:bg-sand"
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className={cn("block truncate text-[13px] font-bold", on ? "text-forest-ink" : "text-ink")}>
                        {p.name}
                      </span>
                      <span className="block truncate text-[11px] text-smoke">
                        {toFa(p.height)} متر · استان {p.province}
                      </span>
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </Field>
  );
}

/* ── دیالوگ ویرایش بخش — سوییچ نمایش داخل باکس + تنظیمات اختصاصی هر بخش.
      آب‌وهوا (ارائه‌دهنده + قله‌ها)، برنامه‌ها (دسته‌بندی + ترتیب + حذف پایان‌یافته/لغوشده)،
      گزارش‌ها (دسته‌بندی + ترتیب)، مقالات (ترتیب) و قله‌ها (انتخاب ۴ قله) تنظیمات دارند؛ بقیه فقط سوییچ. ── */

function SectionEditDialog({
  initial,
  onSave,
  onClose,
}: {
  initial: HomeSectionItem;
  onSave: (s: HomeSectionItem) => void;
  onClose: () => void;
}) {
  const isWeather = initial.key === "weather";
  const isPrograms = initial.key === "programs";
  const isReports = initial.key === "reports";
  const isArticles = initial.key === "articles";
  const isPeaks = initial.key === "peaks";
  const [enabled, setEnabled] = useState(initial.enabled);
  const weatherCfg = initial.config as WeatherSectionConfig | undefined;
  const [provider, setProvider] = useState<WeatherProvider>(weatherCfg?.provider ?? "open-meteo");
  const [peaks, setPeaks] = useState<string[]>(weatherCfg?.peaks ?? [...DEFAULT_WEATHER_CONFIG.peaks]);
  const programsCfg = sanitizeProgramsConfig(isPrograms ? initial.config : undefined);
  const reportsCfg = sanitizeReportsConfig(isReports ? initial.config : undefined);
  const [scope, setScope] = useState<ProgramsCategoryScope>(
    isReports ? reportsCfg.categoryScope : programsCfg.categoryScope
  );
  const [sort, setSort] = useState<ProgramsSort>(isReports ? reportsCfg.sort : programsCfg.sort);
  const articlesCfg = sanitizeArticlesConfig(isArticles ? initial.config : undefined);
  const [articleSort, setArticleSort] = useState<ArticlesSort>(articlesCfg.sort);
  const [hideEnded, setHideEnded] = useState(programsCfg.hideEndedCancelled);
  const peaksCfg = sanitizePeaksConfig(isPeaks ? initial.config : undefined);
  const [picked, setPicked] = useState<string[]>(peaksCfg.peaks);
  // اگر هنوز چیزی ذخیره نشده، همان ۴ قله‌ای که صفحه اصلی الان خودکار نشان می‌دهد
  // (۴ قلهٔ اول بانک، به ترتیب ارتفاع) از قبل انتخاب‌شده می‌آیند
  const [prefilled, setPrefilled] = useState(peaksCfg.peaks.length > 0);
  const [owmKey, setOwmKey] = useState("");
  const [msKey, setMsKey] = useState("");
  const [busy, setBusy] = useState(false);

  // فهرست قله‌ها برای انتخاب‌گرها (نام + ارتفاع + استان) — مشترک آب‌وهوا و قله‌ها
  const peakOptionsQuery = useQuery({
    queryKey: ["peaks", "picker"],
    queryFn: () =>
      fetch("/api/peaks")
        .then((r) => r.json() as Promise<{ items: { name: string; height: number; province: string }[] }>)
        .then((d) => (d.items ?? []).filter((p) => p.name)),
    enabled: isWeather || isPeaks,
    staleTime: 5 * 60 * 1000,
  });
  const peakOptions = peakOptionsQuery.data ?? [];

  // پیش‌پر کردن با ۴ قلهٔ فعلی صفحه اصلی — فقط یک‌بار، وقتی تنظیم ذخیره‌شده‌ای نیست
  useEffect(() => {
    if (!isPeaks || prefilled) return;
    const names = peakOptions.map((p) => p.name).filter(Boolean).slice(0, MAX_HOME_PEAKS);
    if (names.length === 0) return;
    setPicked(names);
    setPrefilled(true);
  }, [isPeaks, prefilled, peakOptions]);
  const keysQuery = useQuery({
    queryKey: ["admin-weather-keys"],
    queryFn: () =>
      adminApi<{
        keys: {
          weatherOwmKey: { set: boolean; hint: string };
          weatherMsKey: { set: boolean; hint: string };
        };
      }>("/api/admin/weather-keys").then((d) => d?.keys),
    enabled: isWeather,
  });
  const stored = keysQuery.data;

  const save = async () => {
    if (isPeaks) {
      if (picked.length < MAX_HOME_PEAKS) {
        toast.error(`هر ${toFa(MAX_HOME_PEAKS)} قله را انتخاب کنید (فعلاً ${toFa(picked.length)} انتخاب شده).`);
        return;
      }
      onSave({ ...initial, enabled, config: { peaks: picked } });
      onClose();
      return;
    }
    if (isPrograms) {
      onSave({ ...initial, enabled, config: { categoryScope: scope, sort, hideEndedCancelled: hideEnded } });
      onClose();
      return;
    }
    if (isReports) {
      onSave({ ...initial, enabled, config: { categoryScope: scope, sort } });
      onClose();
      return;
    }
    if (isArticles) {
      onSave({ ...initial, enabled, config: { sort: articleSort } });
      onClose();
      return;
    }
    if (!isWeather) {
      onSave({ ...initial, enabled });
      onClose();
      return;
    }
    if (peaks.length === 0) {
      toast.error("حداقل یک قله انتخاب کنید.");
      return;
    }
    if (provider === "openweathermap" && !owmKey.trim() && !stored?.weatherOwmKey.set) {
      toast.error("برای OpenWeatherMap کلید API الزامی است.");
      return;
    }
    if (provider === "meteosource" && !msKey.trim() && !stored?.weatherMsKey.set) {
      toast.error("برای MeteoSource کلید API الزامی است.");
      return;
    }
    setBusy(true);
    const body: Record<string, string> = {};
    if (owmKey.trim()) body.weatherOwmKey = owmKey.trim();
    if (msKey.trim()) body.weatherMsKey = msKey.trim();
    if (Object.keys(body).length > 0) {
      const kres = await adminApi<{ ok: boolean }>("/api/admin/weather-keys", { method: "PUT", body });
      if (!kres) {
        setBusy(false);
        return;
      }
    }
    setBusy(false);
    onSave({ ...initial, enabled, config: { provider, peaks } });
    onClose();
  };

  const providerEntry = WEATHER_PROVIDERS.find((p) => p.value === provider) ?? WEATHER_PROVIDERS[0];

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent
        className={
          isPeaks
            ? "max-h-[90vh] max-w-[calc(100%-2rem)] min-[32rem]:max-w-2xl overflow-y-auto"
            : "max-h-[85vh] max-w-[calc(100%-2rem)] min-[32rem]:max-w-md overflow-y-auto"
        }
        dir="rtl"
      >
        <DialogHeader className="text-right">
          <DialogTitle className="font-display text-xl text-forest-ink">
            ویرایش بخش: {initial.label}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-card px-3.5 py-2.5">
            <div>
              <p className="text-xs font-bold text-forest-ink">نمایش در صفحه اصلی</p>
              <p className="text-[11px] leading-4 text-smoke">خاموش = این بخش نمایش داده نمی‌شود.</p>
            </div>
            <Switch checked={enabled} onCheckedChange={setEnabled} aria-label="نمایش در صفحه اصلی" />
          </div>
          {isPeaks ? (
            <>
              <PeakPicker
                label={`قله‌های نمایشی (${toFa(picked.length)} از ${toFa(MAX_HOME_PEAKS)})`}
                hint="۴ قلهٔ نمایشی صفحه اصلی — ترتیب انتخاب همان ترتیب نمایش است. اگر خالی بماند، ۴ قلهٔ اول خودکار نمایش داده می‌شوند."
                picked={picked}
                max={MAX_HOME_PEAKS}
                items={peakOptions}
                pending={peakOptionsQuery.isPending}
                onChange={setPicked}
                emptyText={`هنوز قله‌ای انتخاب نشده — از فهرست زیر تا ${toFa(MAX_HOME_PEAKS)} قله برگزینید.`}
              />
            </>
          ) : isArticles ? (
            <>
              <Field label="ترتیب نمایش" hint="ترتیب سه کارت مقاله صفحه اصلی">
                <RadioGroup value={articleSort} onValueChange={(v) => setArticleSort(v as ArticlesSort)} className="gap-2">
                  <label
                    className={cn(
                      "flex cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-[13px] font-bold transition-colors",
                      articleSort === "newest" ? "border-forest bg-forest-tint/50 text-forest-ink" : "border-line bg-card text-smoke"
                    )}
                  >
                    <span className="flex-1 text-right">نمایش به ترتیب جدیدترین مقالات</span>
                    <RadioGroupItem value="newest" />
                  </label>
                  <label
                    className={cn(
                      "flex cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-[13px] font-bold transition-colors",
                      articleSort === "popular" ? "border-forest bg-forest-tint/50 text-forest-ink" : "border-line bg-card text-smoke"
                    )}
                  >
                    <span className="flex-1 text-right">نمایش به ترتیب پربازدیدترین مقالات</span>
                    <RadioGroupItem value="popular" />
                  </label>
                </RadioGroup>
              </Field>
            </>
          ) : isPrograms || isReports ? (
            <>
              <Field
                label={isReports ? "دسته‌بندی گزارش‌ها" : "دسته‌بندی برنامه‌ها"}
                hint={isReports ? "کدام گزارش‌ها در کارت‌های صفحه اصلی نمایش داده شوند؟" : "کدام برنامه‌ها در سه کارت اول صفحه اصلی نمایش داده شوند؟"}
              >
                <RadioGroup value={scope} onValueChange={(v) => setScope(v as ProgramsCategoryScope)} className="gap-2">
                  <label
                    className={cn(
                      "flex cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-[13px] font-bold transition-colors",
                      scope === "all" ? "border-forest bg-forest-tint/50 text-forest-ink" : "border-line bg-card text-smoke"
                    )}
                  >
                    <span className="flex-1 text-right">نمایش همه دسته‌بندی‌ها</span>
                    <RadioGroupItem value="all" />
                  </label>
                  <label
                    className={cn(
                      "flex cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-[13px] font-bold transition-colors",
                      scope === "mountaineering" ? "border-forest bg-forest-tint/50 text-forest-ink" : "border-line bg-card text-smoke"
                    )}
                  >
                    <span className="flex-1 text-right">فقط برنامه‌های دسته‌بندی کوهنوردی</span>
                    <RadioGroupItem value="mountaineering" />
                  </label>
                </RadioGroup>
              </Field>
              <Field label="ترتیب نمایش" hint={isReports ? "ترتیب کارت‌های گزارش صفحه اصلی" : "ترتیب سه کارت اول صفحه اصلی"}>
                <RadioGroup value={sort} onValueChange={(v) => setSort(v as ProgramsSort)} className="gap-2">
                  <label
                    className={cn(
                      "flex cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-[13px] font-bold transition-colors",
                      sort === "date" ? "border-forest bg-forest-tint/50 text-forest-ink" : "border-line bg-card text-smoke"
                    )}
                  >
                    <span className="flex-1 text-right">{isReports ? "نمایش به ترتیب تاریخ گزارش" : "نمایش به ترتیب تاریخ سفر"}</span>
                    <RadioGroupItem value="date" />
                  </label>
                  <label
                    className={cn(
                      "flex cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-[13px] font-bold transition-colors",
                      sort === "altitude" ? "border-forest bg-forest-tint/50 text-forest-ink" : "border-line bg-card text-smoke"
                    )}
                  >
                    <span className="flex-1 text-right">نمایش به ترتیب ارتفاع</span>
                    <RadioGroupItem value="altitude" />
                  </label>
                </RadioGroup>
              </Field>
              {isPrograms && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-card px-3.5 py-2.5">
                <div>
                  <p className="text-xs font-bold text-forest-ink">عدم نمایش برنامه‌های پایان‌یافته و لغوشده</p>
                  <p className="text-[11px] leading-4 text-smoke">روشن = این برنامه‌ها در صفحه اصلی نمایش داده نمی‌شوند.</p>
                </div>
                <Switch checked={hideEnded} onCheckedChange={setHideEnded} aria-label="عدم نمایش برنامه‌های پایان‌یافته و لغوشده" />
              </div>
              )}
            </>
          ) : isWeather ? (
            <>
              <SelectField
                label="ارائه‌دهندهٔ پیش‌بینی"
                value={providerEntry.label}
                onChange={(v) => {
                  const found = WEATHER_PROVIDERS.find((p) => p.label === v);
                  if (found) setProvider(found.value);
                }}
                options={WEATHER_PROVIDERS.map((p) => p.label)}
                hint={providerEntry.hint}
              />
              {provider === "openweathermap" && (
                <TextField
                  label="کلید API اوپن‌ودرمپ"
                  value={owmKey}
                  onChange={setOwmKey}
                  placeholder="••••••••"
                  dir="ltr"
                  hint={stored?.weatherOwmKey.set ? `کلید ثبت شده (${stored.weatherOwmKey.hint}) — برای تغییر، کلید تازه را وارد کنید.` : "از داشبورد openweathermap.org یک کلید رایگان بسازید."}
                />
              )}
              {provider === "meteosource" && (
                <TextField
                  label="کلید API متیوسورس"
                  value={msKey}
                  onChange={setMsKey}
                  placeholder="••••••••"
                  dir="ltr"
                  hint={stored?.weatherMsKey.set ? `کلید ثبت شده (${stored.weatherMsKey.hint}) — برای تغییر، کلید تازه را وارد کنید.` : "کلید رایگان/پرداختی از meteosource.com"}
                />
              )}
              <PeakPicker
                label={`قله‌های نمایشی (${toFa(peaks.length)})`}
                hint="قله‌های نوار پیش‌بینی هوای صفحه اصلی"
                picked={peaks}
                max={6}
                min={1}
                items={peakOptions}
                pending={peakOptionsQuery.isPending}
                onChange={setPeaks}
                emptyText="هنوز قله‌ای انتخاب نشده — از فهرست زیر قله برگزینید."
              />
            </>
          ) : (
            <p className="rounded-xl border border-dashed border-line bg-sand/60 px-3 py-2.5 text-[11px] leading-5 text-smoke">
              تنظیمات اختصاصی این بخش به‌زودی اضافه می‌شود.
            </p>
          )}
        </div>
        <DialogFooter className="gap-2">
          <Button type="button" onClick={() => void save()} disabled={busy} className="min-w-28">
            ذخیره
          </Button>
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
            انصراف
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ── Sections manager ── */

function SectionsManager({
  sections,
  onChange,
}: {
  sections: HomeSectionItem[];
  onChange: (s: HomeSectionItem[]) => void;
}) {
  const move = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= sections.length) return;
    const next = [...sections];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<HomeSectionItem | null>(null);

  return (
    <>
    <SectionCard
      title="بخش‌های صفحه اصلی"
      desc="نمایش/پنهان‌سازی و ترتیب بخش‌ها — ترتیب این فهرست همان ترتیب نمایش در صفحه اصلی است"
      icon={LayoutList}
      onHeaderToggle={() => setOpen((v) => !v)}
      headerExpanded={open}
    >
      <div className={cn("grid transition-all duration-300", open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")}>
        <div className="overflow-hidden">
      <div className="space-y-2">
        {sections.map((s, i) => (
          <div
            key={s.key}
            className={cn(
              "flex items-center gap-2 rounded-xl border bg-card p-2.5 ps-3 transition-opacity",
              s.enabled ? "border-line" : "border-dashed border-line opacity-60"
            )}
          >
            <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-forest-tint text-[11px] font-extrabold text-forest-ink">
              {i + 1}
            </span>
            <p className={cn("flex-1 text-sm font-bold", s.enabled ? "text-forest-ink" : "text-smoke line-through")}>
              {s.label}
            </p>
            <div className="flex shrink-0 items-center gap-0.5">
              <MiniIconBtn icon={Pencil} title="ویرایش بخش" onClick={() => setEditing({ ...s })} />
              <MiniIconBtn
                icon={ChevronUp}
                title="انتقال به بالا"
                disabled={i === 0}
                onClick={() => move(i, -1)}
              />
              <MiniIconBtn
                icon={ChevronDown}
                title="انتقال به پایین"
                disabled={i === sections.length - 1}
                onClick={() => move(i, 1)}
              />
            </div>
          </div>
        ))}
      </div>
      <p className="mt-3 text-[11px] leading-5 text-smoke">
        با فلش‌ها ترتیب را جابه‌جا کنید؛ نمایش و تنظیمات هر بخش از دکمهٔ ویرایش؛ تغییرها پس از «ذخیره تغییرات» اعمال می‌شوند.
      </p>
        </div>
      </div>
    </SectionCard>
    {editing && (
      <SectionEditDialog
        initial={editing}
        onClose={() => setEditing(null)}
        onSave={(s) => {
          onChange(sections.map((x) => (x.key === s.key ? s : x)));
          setEditing(null);
        }}
      />
    )}
    </>
  );
}

/* ── Home gallery manager — انتخاب تصاویر «گالری تصاویر» صفحه اصلی از کتابخانه رسانه.
      حذف فقط یعنی خروج از انتخابِ گالری صفحه اصلی؛ تصویر در رسانه دست‌نخورده می‌ماند. ── */

interface HomeGalleryAdminItem {
  id: string;
  url: string;
  title: string;
  dateLabel: string;
  location: string;
  peak: string;
  photographer: string;
  category: string;
  tall: boolean;
  alt: string;
  caption: string;
  description: string;
  folder: string;
  tags: string[];
  /** false = آدرس دستی خارج از کتابخانه — ویرایش متادیتا ندارد */
  inLibrary: boolean;
}

function HomeGalleryManager() {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editItem, setEditItem] = useState<HomeGalleryAdminItem | null>(null);
  const [open, setOpen] = useState(false);

  const galleryQuery = useQuery({
    queryKey: ["admin-home-gallery"],
    queryFn: () =>
      adminApi<{ curated: boolean; items: HomeGalleryAdminItem[] }>("/api/admin/home-gallery"),
  });
  const items = galleryQuery.data?.items ?? [];
  const curated = galleryQuery.data?.curated ?? true;

  const foldersQuery = useQuery({
    queryKey: ["admin-media-folders"],
    queryFn: () => adminApi<{ folders: FolderInfo[] }>("/api/admin/media/folders"),
  });
  const categoriesQuery = useQuery({
    queryKey: ["admin-media-categories"],
    queryFn: () => adminApi<{ categories: CategoryInfo[] }>("/api/admin/media/categories"),
  });

  /** ذخیرهٔ فهرست کامل مرتب — هر عملیات (افزودن/حذف/جابجایی) همین را صدا می‌زند. */
  const persist = async (urls: string[], successMsg?: string) => {
    setSaving(true);
    const res = await adminApi<{ ok: boolean }>("/api/admin/home-gallery", {
      method: "PUT",
      body: { urls },
    });
    setSaving(false);
    if (!res) return;
    if (successMsg) toast.success(successMsg);
    void galleryQuery.refetch();
  };

  const addToGallery = (picked: string | string[]) => {
    const list = (Array.isArray(picked) ? picked : [picked]).map((u) => u.trim()).filter(Boolean);
    if (list.length === 0) return;
    const next = items.map((m) => m.url);
    let added = 0;
    for (const url of list) {
      if (next.includes(url)) continue;
      next.push(url);
      added += 1;
    }
    if (added === 0) {
      toast.info("این تصویرها از قبل در گالری صفحه اصلی هستند.");
      return;
    }
    void persist(next, `${added.toLocaleString("fa-IR")} تصویر به گالری صفحه اصلی اضافه شد.`);
  };

  const removeFromGallery = (m: HomeGalleryAdminItem) => {
    const next = items.filter((it) => it.url !== m.url).map((it) => it.url);
    void persist(
      next,
      `تصویر «${m.title || "بدون عنوان"}» از گالری صفحه اصلی حذف شد — در رسانه باقی ماند.`
    );
  };

  const move = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    [next[index], next[target]] = [next[target], next[index]];
    void persist(next.map((it) => it.url));
  };

  return (
    <SectionCard
      title="گالری تصاویر صفحه اصلی"
      desc="انتخاب تصاویر بخش «گالری تصاویر» از کتابخانه رسانه — ترتیب این فهرست همان ترتیب نمایش در صفحه اصلی است. حذف فقط تصویر را از گالری صفحه اصلی خارج می‌کند و از رسانه پاک نمی‌شود."
      icon={Images}
      onHeaderToggle={() => setOpen((v) => !v)}
      headerExpanded={open}
    >
      <div className={cn("grid transition-all duration-300", open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")}>
        <div className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-smoke">
          {galleryQuery.isPending
            ? "در حال بارگذاری گالری…"
            : items.length > 0
              ? `${items.length.toLocaleString("fa-IR")} تصویر در گالری صفحه اصلی انتخاب شده است.`
              : "هنوز تصویری انتخاب نشده است."}
        </p>
        <Button type="button" size="sm" className="gap-1.5" onClick={() => setPickerOpen(true)} disabled={saving}>
          {saving ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
          انتخاب از رسانه
        </Button>
      </div>

      {/* حالت سازگاری — پیش از اولین ذخیرهٔ انتخاب دستی، رفتار قدیمی (پوشهٔ «گالری») */}
      {!galleryQuery.isPending && !curated && items.length > 0 ? (
        <p className="rounded-xl border border-dashed border-line bg-sand/60 px-3 py-2 text-[11px] leading-5 text-smoke">
          فعلاً ۶ تصویر تازهٔ پوشهٔ «گالری» نمایش داده می‌شود. با اولین تغییر (افزودن، حذف یا جابه‌جایی) همین
          فهرست به‌عنوان انتخاب دستی شما ذخیره می‌شود.
        </p>
      ) : null}

      {galleryQuery.isPending ? (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="skeleton-fa aspect-[4/3] rounded-xl" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyHint
          icon={Images}
          title="گالری صفحه اصلی خالی است."
          desc="با دکمهٔ «انتخاب از رسانه» تصاویر را از کتابخانه رسانه برگزینید — آپلود مستقیم انجام نمی‌شود؛ می‌توانید از داخل همان پنجره هم تصویر تازه به رسانه بیفزایید."
        />
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {items.map((m, i) => (
            <div key={m.id} className="overflow-hidden rounded-xl border border-line bg-card">
              <div className="relative">
                <img
                  src={m.url}
                  alt={m.alt || m.title || "تصویر گالری"}
                  className="aspect-[4/3] w-full object-cover"
                  loading="lazy"
                />
                {curated ? (
                  <span className="absolute right-2 top-2 grid size-6 place-items-center rounded-full bg-forest text-[11px] font-extrabold text-white">
                    {(i + 1).toLocaleString("fa-IR")}
                  </span>
                ) : i < 6 ? (
                  <span className="absolute right-2 top-2 rounded-full bg-forest px-2 py-0.5 text-[10px] font-bold text-white">
                    در صفحه اصلی
                  </span>
                ) : null}
              </div>
              <div className="space-y-1.5 p-2">
                <p className="truncate text-[11.5px] font-bold text-forest-ink" title={m.title}>
                  {m.title || "بدون عنوان"}
                </p>
                <div className="flex items-center gap-1">
                  <MiniIconBtn
                    icon={ChevronUp}
                    title="جابه‌جایی به بالا"
                    disabled={saving || i === 0}
                    onClick={() => move(i, -1)}
                  />
                  <MiniIconBtn
                    icon={ChevronDown}
                    title="جابه‌جایی به پایین"
                    disabled={saving || i === items.length - 1}
                    onClick={() => move(i, 1)}
                  />
                  {m.inLibrary ? (
                    <MiniIconBtn icon={Pencil} title="ویرایش اطلاعات تصویر در رسانه" onClick={() => setEditItem(m)} />
                  ) : null}
                  <MiniIconBtn
                    icon={Trash2}
                    title="حذف از گالری صفحه اصلی (تصویر از رسانه حذف نمی‌شود)"
                    tone="danger"
                    disabled={saving}
                    onClick={() => void removeFromGallery(m)}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
        </div>
      </div>

      <MediaPicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        multi
        title="انتخاب تصاویر گالری صفحه اصلی"
        onPick={(urls) => addToGallery(urls)}
      />
      {editItem ? (
        <MediaEditDialog
          key={editItem.id}
          item={editItem}
          folders={foldersQuery.data?.folders ?? []}
          categories={categoriesQuery.data?.categories ?? []}
          onClose={() => setEditItem(null)}
          onSaved={() => {
            setEditItem(null);
            void galleryQuery.refetch();
          }}
        />
      ) : null}
    </SectionCard>
  );
}

/* ── Editor shell — mounts only after the config is loaded, so local state
    initializes straight from the server (no setState-in-effect adoption). ── */

function HomeEditor({
  initialHero,
  initialSections,
  initialMenu,
  initialStats,
}: {
  initialHero: HomeHeroConfig;
  initialSections: HomeSectionItem[];
  initialMenu: SiteMenuItem[];
  initialStats: HomeStatsConfig;
}) {
  const [hero, setHero] = useState<HomeHeroConfig>(initialHero);
  const [sections, setSections] = useState<HomeSectionItem[]>(initialSections);
  const [menu, setMenu] = useState<SiteMenuItem[]>(initialMenu);
  const [stats, setStats] = useState<HomeStatsConfig>(initialStats);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [menuDirty, setMenuDirty] = useState(false);
  const [statsDirty, setStatsDirty] = useState(false);

  const save = async () => {
    if (!hero.title.trim()) {
      toast.error("عنوان هیرو الزامی است.");
      return;
    }
    setBusy(true);
    const res = await adminApi<{ ok: boolean }>("/api/admin/home", {
      method: "PUT",
      body: { hero, sections },
    });
    let menuOk = true;
    if (menuDirty) {
      const mres = await adminApi<{ ok: boolean }>("/api/admin/settings", {
        method: "PUT",
        body: { siteMenu: JSON.stringify(menu) },
      });
      menuOk = !!mres;
      if (menuOk) {
        setMenuDirty(false);
        refreshSettings();
      }
    }
    let statsOk = true;
    if (statsDirty) {
      const sres = await adminApi<{ ok: boolean }>("/api/admin/home-stats", {
        method: "PUT",
        body: stats,
      });
      statsOk = !!sres;
      if (statsOk) setStatsDirty(false);
    }
    setBusy(false);
    if (!res || !menuOk || !statsOk) return;
    toast.success("تغییرات ذخیره شد.");
    setDirty(false);
  };

  return (
    <div className="space-y-4">
      <HeroEditor
        hero={hero}
        onChange={(h) => {
          setHero(h);
          setDirty(true);
        }}
      />
      <StatsManager
        value={stats}
        onChange={(s) => {
          setStats(s);
          setStatsDirty(true);
          setDirty(true);
        }}
      />
      <HomeGalleryManager />
      <SectionsManager
        sections={sections}
        onChange={(s) => {
          setSections(s);
          setDirty(true);
        }}
      />
      <SiteMenuManager
        items={menu}
        onChange={(m) => {
          setMenu(m);
          setMenuDirty(true);
          setDirty(true);
        }}
      />

      {/* Sticky save bar */}
      <div className="sticky bottom-4 z-10 flex items-center justify-between gap-3 rounded-2xl border border-line bg-card px-4 py-3 shadow-card-hover">
        <p className="text-xs text-smoke">
          {dirty ? "تغییرهای ذخیره‌نشده دارید." : "همهٔ تغییرها ذخیره شده‌اند."}
        </p>
        <Button onClick={() => void save()} disabled={busy} className="min-w-36 gap-2">
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
          ذخیره تغییرات
        </Button>
      </div>
    </div>
  );
}

/* ── Section ── */

export function HomeSection() {
  const { data, isPending, refetch } = useQuery({
    queryKey: ["admin-home"],
    queryFn: () => adminApi<{ hero: HomeHeroConfig; sections: HomeSectionItem[] }>("/api/admin/home"),
  });
  const menuQuery = useQuery({
    queryKey: ["admin-site-menu"],
    queryFn: () => adminApi<{ settings: { siteMenu?: string } }>("/api/admin/settings").then((d) => d?.settings ?? {}),
  });
  const statsQuery = useQuery({
    queryKey: ["admin-home-stats"],
    queryFn: () => adminApi<{ stats: HomeStatsConfig | null }>("/api/admin/home-stats").then((d) => d?.stats ?? null),
  });
  const liveStatsQuery = useQuery({
    queryKey: ["stats"],
    queryFn: () => fetch("/api/stats").then((r) => r.json() as Promise<SiteStats>),
  });

  if (isPending || menuQuery.isPending || statsQuery.isPending || liveStatsQuery.isPending) return <AdminLoading />;

  if (!data) {
    // adminApi already toasted the failure — offer a retry.
    return (
      <div className="rounded-2xl border border-line bg-card shadow-card">
        <EmptyHint
          icon={Mountain}
          title="بارگذاری تنظیمات صفحه اصلی ناموفق بود."
          desc="اتصال را بررسی کنید و دوباره تلاش کنید."
        />
        <div className="flex justify-center pb-8">
          <Button variant="outline" size="sm" onClick={() => void refetch()} className="gap-1.5">
            <Loader2 className="size-4" />
            تلاش دوباره
          </Button>
        </div>
      </div>
    );
  }

  // نوار شمارنده — ذخیره‌شده، وگرنه پیش‌فرض با شماره‌های زنده
  const live = liveStatsQuery.data;
  const liveValues = live
    ? [live.successfulClimbs, live.peaksClimbed, live.activeMembers, live.yearsExperience]
    : [0, 0, 0, 0];
  const initialStats: HomeStatsConfig = statsQuery.data ?? {
    items: DEFAULT_STATS_ITEMS.map((d, i) => ({ value: liveValues[i] ?? 0, label: d.label, icon: d.icon })),
    textColor: "",
    background: "",
  };

  return (
    <HomeEditor
      initialHero={sanitizeHero(data.hero)}
      initialSections={sanitizeSections(data.sections)}
      initialMenu={loadStoredMenu(menuQuery.data?.siteMenu)}
      initialStats={initialStats}
    />
  );
}
