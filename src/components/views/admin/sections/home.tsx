"use client";

import { Fragment, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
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
  UserRound,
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
  useExclusiveOpen,
} from "@/components/admin/admin-ui";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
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
  DEFAULT_NEWSLETTER_CONFIG,
  DEFAULT_STATS_ITEMS,
  DEFAULT_TEAM_TEXTS,
  DEFAULT_TESTIMONIALS_TEXTS,
  DEFAULT_WEATHER_CONFIG,
  MAX_HOME_PEAKS,
  MAX_HOME_TEAM,
  MAX_HOME_TESTIMONIALS,
  normalizeYearsInput,
  parseHeroTitle,
  sanitizeArticlesConfig,
  sanitizeHero,
  sanitizeNewsletterConfig,
  sanitizePeaksConfig,
  sanitizeProgramsConfig,
  sanitizeReportsConfig,
  sanitizeSections,
  sanitizeTeamConfig,
  sanitizeTestimonialsConfig,
  type ArticlesSort,
  type HomeGalleryCrop,
  type HomeGalleryLayout,
  type HomeGallerySlot,
  type HomeHeroConfig,
  type HomeSectionItem,
  type HomeStatsConfig,
  type ProgramsCategoryScope,
  type ProgramsSort,
  type TeamMemberConfig,
  type WeatherProvider,
  type WeatherSectionConfig,
} from "@/lib/home-config";
import { GalleryPageManager } from "@/components/views/admin/sections/gallery-page-manager";
import { sanitizeGalleryPageConfig, type GalleryPageConfig } from "@/lib/gallery-config";
import { PageHeroesEditor } from "@/components/views/admin/sections/page-heroes";
import { SiteMenuManager, loadStoredMenu } from "@/components/views/admin/sections/site-menu";
import { FooterManager } from "@/components/views/admin/sections/footer-manager";
import { StatsManager } from "@/components/views/admin/sections/home-stats";
import {
  parseCustomPages,
  parseFooterConfig,
  parseMenuSideButtons,
  parsePageHeroes,
  pageHeroDefs,
  SITE_SETTINGS_DEFAULTS,
  type CustomPage,
  type FooterConfig,
  type MenuSideButtons,
  type PageHeroItem,
  type SiteMenuItem,
  type SiteSettings,
} from "@/lib/site-settings";
import type { SiteStats } from "@/lib/types";
import { refreshSettings } from "@/lib/use-settings";
import { cn } from "@/lib/utils";
import { previewSrc, thumbSrc } from "@/lib/media-preview";
import { HeroFocusPicker } from "@/components/admin/hero-focus-picker";
import { HOME_HERO_FOCUS_DEFAULT, HOME_HERO_FRAME, sanitizeHeroFocus } from "@/lib/hero-crop";
import { HERO_IMG } from "@/lib/images";

/* ── Hero editor ── */

/** سمت پیش‌فرض هر اسلات تیم — با انتخاب کاربر می‌نشیند و قابل ویرایش است */
const TEAM_ROLE_DEFAULTS = ["سرپرست فنی", "مربی کوهنوردی", "سرپرست طبیعت‌گردی", "مسئول آموزش"];

/** مرجع پایدار برای «فهرست خالی» — از ساخت آرایهٔ تازه در هر رندر جلوگیری می‌کند
 *  (آرایهٔ تازه در هر رندر، بلوک پیش‌پرکردن را به حلقهٔ بی‌نهایت می‌برد) */
const EMPTY_PEAK_OPTIONS: { name: string; height: number; province: string }[] = [];

function HeroPreview({ hero }: { hero: HomeHeroConfig }) {
  const accent = hero.accentColor.trim();
  const parts = parseHeroTitle(hero.title);
  const hasAccent = parts.some((p) => p.accent);
  return (
    <div className="relative h-44 w-full overflow-hidden rounded-2xl border border-line shadow-card">
      {hero.image ? (
        <img
          src={previewSrc(hero.image)}
          alt={hero.imageAlt || "پیش‌نمایش هیرو"}
          className="absolute inset-0 h-full w-full object-cover"
          style={{ objectPosition: sanitizeHeroFocus(hero.imageFocus, HOME_HERO_FOCUS_DEFAULT) }}
        />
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
  const [open, setOpen] = useExclusiveOpen("site-customize");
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
                    <img src={thumbSrc(hero.image)} alt="تصویر فعلی هیرو" className="h-16 w-28 rounded-lg border border-line object-cover" />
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
                  /* تصویر پیش‌فرض گروه — همان چیزی که سایت الان نشان می‌دهد (خواستهٔ کاربر) */
                  <div className="relative">
                    <img src={thumbSrc(HERO_IMG)} alt="تصویر پیش‌فرض هیرو صفحه اصلی" className="h-16 w-28 rounded-lg border border-line object-cover" />
                    <span className="absolute bottom-1 right-1 rounded-full bg-ink/70 px-1.5 py-0.5 text-[9px] font-bold text-white backdrop-blur-sm">
                      پیش‌فرض گروه
                    </span>
                  </div>
                )}
                <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setPickerOpen(true)}>
                  <ImagePlus className="size-4" />
                  انتخاب تصویر
                </Button>
              </div>
            </Field>
            {/* کادر برداشت هم‌مقیاس هیروی صفحه اصلی — روی تصویر اثرگذار (انتخابی یا پیش‌فرض گروه) */}
            <div className="pt-1">
              <HeroFocusPicker
                image={hero.image || HERO_IMG}
                frameW={HOME_HERO_FRAME.w}
                frameH={HOME_HERO_FRAME.h}
                focus={hero.imageFocus}
                defaultFocus={HOME_HERO_FOCUS_DEFAULT}
                onChange={(v) => set("imageFocus", v)}
              />
            </div>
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
  const isTeam = initial.key === "team";
  const isTestimonials = initial.key === "testimonials";
  const isNewsletter = initial.key === "newsletter";
  const [enabled, setEnabled] = useState(initial.enabled);
  const weatherCfg = initial.config as WeatherSectionConfig | undefined;
  // ارائه‌دهنده از تنظیمات سایت (هواشناسی ← نمایش آب و هوا) انتخاب می‌شود —
  // این دیالوگ فقط قله‌ها را مدیریت می‌کند (خواستهٔ کاربر)؛ مقدار قبلی حفظ می‌شود
  const weatherProvider: WeatherProvider = weatherCfg?.provider ?? "open-meteo";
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
  /* ── «تیم حرفه‌ای ما»: دقیقاً ۴ عضو الزامی از فهرست کاربران + سمت دستی + متن آزاد نشان تجربه ── */
  const teamCfg = sanitizeTeamConfig(isTeam ? initial.config : undefined);
  // همیشه ۴ اسلات ثابت — انتخاب هر ۴ عضو برای ذخیره الزامی است
  const [teamMembers, setTeamMembers] = useState<TeamMemberConfig[]>(() =>
    Array.from({ length: MAX_HOME_TEAM }, (_, i) => teamCfg.members[i] ?? { userId: "", role: "", years: "" })
  );
  // هدر سه‌خطی بخش تیم — قابل ویرایش در دیالوگ
  const [teamKicker, setTeamKicker] = useState(teamCfg.kicker);
  const [teamTitle, setTeamTitle] = useState(teamCfg.title);
  const [teamSubtitle, setTeamSubtitle] = useState(teamCfg.subtitle);
  // «صدای همراهان ما» — سه خط عنوان + نظرات منتخب (به ترتیب انتخاب)
  const testimonialsCfg = sanitizeTestimonialsConfig(isTestimonials ? initial.config : undefined);
  const [testiKicker, setTestiKicker] = useState(testimonialsCfg.kicker);
  const [testiTitle, setTestiTitle] = useState(testimonialsCfg.title);
  const [testiSubtitle, setTestiSubtitle] = useState(testimonialsCfg.subtitle);
  const [testiIds, setTestiIds] = useState<string[]>(testimonialsCfg.ids);
  // «دعوت به عضویت» — سه خط متن + تصویر پس‌زمینه (لایهٔ کدرکننده در نمایش ثابت است)
  const newsletterCfg = sanitizeNewsletterConfig(isNewsletter ? initial.config : undefined);
  const [newsKicker, setNewsKicker] = useState(newsletterCfg.kicker);
  const [newsTitle, setNewsTitle] = useState(newsletterCfg.title);
  const [newsText, setNewsText] = useState(newsletterCfg.text);
  const [newsImage, setNewsImage] = useState(newsletterCfg.image);
  const [newsPickerOpen, setNewsPickerOpen] = useState(false);
  // اگر هنوز چیزی ذخیره نشده، همان ۴ قله‌ای که صفحه اصلی الان خودکار نشان می‌دهد
  // (۴ قلهٔ اول بانک، به ترتیب ارتفاع) از قبل انتخاب‌شده می‌آیند
  const [prefilled, setPrefilled] = useState(peaksCfg.peaks.length > 0);
  const [busy, setBusy] = useState(false);

  // فهرست کاربران برای انتخاب اعضای تیم (نام + عکس پروفایل) — همان منبع سرپرست و مسئولین برنامه‌ها
  const teamUsersQuery = useQuery({
    queryKey: ["admin-members", "home-team"],
    queryFn: () => adminApi<{ items: { id: string; fullName: string; avatar: string }[] }>("/api/admin/users"),
    enabled: isTeam,
    staleTime: 5 * 60 * 1000,
  });
  const teamOptions = (teamUsersQuery.data?.items ?? [])
    .filter((m) => m.fullName?.trim())
    .map((m) => ({ id: m.id, name: m.fullName, avatar: m.avatar ?? "" }));
  const teamById = new Map(teamOptions.map((m) => [m.id, m]));
  /** به‌روزرسانی عضو i از فهرست تیم (حذف عضو مستقیم روی setTeamMembers انجام می‌شود) */
  const setTeamSlot = (idx: number, patch: Partial<TeamMemberConfig>) => {
    setTeamMembers((prev) => {
      const next = [...prev];
      const base = next[idx] ?? { userId: "", role: "", years: "" };
      next[idx] = { ...base, ...patch };
      return next;
    });
  };

  // فهرست نظرات برای «نظرات منتخب» صدای همراهان ما (نام + متن + عکس پروفایل دستی)
  const testiOptionsQuery = useQuery({
    queryKey: ["admin-testimonials", "picker"],
    queryFn: () =>
      adminApi<{ items: { id: string; name: string; content: string; avatar: string }[] }>("/api/admin/testimonials"),
    enabled: isTestimonials,
    staleTime: 5 * 60 * 1000,
  });
  const testiOptions = testiOptionsQuery.data?.items ?? [];
  /** افزودن/حذف نظر منتخب — تا سقف MAX_HOME_TESTIMONIALS، به ترتیب کلیک */
  const toggleTesti = (id: string) => {
    setTestiIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= MAX_HOME_TESTIMONIALS) return prev;
      return [...prev, id];
    });
  };

  // فهرست قله‌ها برای انتخاب‌گرها (نام + ارتفاع + استان) — مشترک آب‌وهوا و قله‌ها
  const peakOptionsQuery = useQuery({
    queryKey: ["peaks", "picker"],
    queryFn: () =>
      fetch("/api/peaks?view=picker")
        .then((r) => r.json() as Promise<{ items: { name: string; height: number; province: string }[] }>)
        .then((d) => (d.items ?? []).filter((p) => p.name)),
    enabled: isWeather || isPeaks,
    staleTime: 5 * 60 * 1000,
  });
  const peakOptions = peakOptionsQuery.data ?? EMPTY_PEAK_OPTIONS;

  // پیش‌پر کردن با ۴ قلهٔ فعلی صفحه اصلی — فقط یک‌بار، وقتی تنظیم ذخیره‌شده‌ای نیست
  // (تنظیم state حین رندر با مقایسهٔ مقدار قبلی — الگوی رسمی React، بدون افکت)
  const [prefillOptions, setPrefillOptions] = useState(peakOptions);
  if (peakOptions !== prefillOptions) {
    setPrefillOptions(peakOptions);
    if (isPeaks && !prefilled) {
      const names = peakOptions.map((p) => p.name).filter(Boolean).slice(0, MAX_HOME_PEAKS);
      if (names.length > 0) {
        setPicked(names);
        setPrefilled(true);
      }
    }
  }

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
    if (isTeam) {
      const filledCount = teamMembers.filter((m) => m.userId).length;
      // هر ۴ عضو الزامی است — ذخیره بدون تکمیل همهٔ اسلات‌ها ممکن نیست
      if (filledCount < MAX_HOME_TEAM) {
        toast.error(`انتخاب هر ${toFa(MAX_HOME_TEAM)} عضو تیم الزامی است — فعلاً ${toFa(filledCount)} عضو انتخاب شده است.`);
        return;
      }
      onSave({
        ...initial,
        enabled,
        config: {
          kicker: teamKicker.trim(),
          title: teamTitle.trim(),
          subtitle: teamSubtitle.trim(),
          members: teamMembers.map((m, i) => ({
            userId: m.userId,
            role: (m.role.trim() || TEAM_ROLE_DEFAULTS[i]).slice(0, 60),
            years: normalizeYearsInput(m.years).trim(),
          })),
        },
      });
      onClose();
      return;
    }
    if (isTestimonials) {
      onSave({
        ...initial,
        enabled,
        config: {
          kicker: testiKicker.trim(),
          title: testiTitle.trim(),
          subtitle: testiSubtitle.trim(),
          ids: testiIds.slice(0, MAX_HOME_TESTIMONIALS),
        },
      });
      onClose();
      return;
    }
    if (isNewsletter) {
      onSave({
        ...initial,
        enabled,
        config: {
          kicker: newsKicker.trim(),
          title: newsTitle.trim(),
          text: newsText.trim(),
          image: newsImage.trim(),
        },
      });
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
    // ارائه‌دهنده از پنل تنظیمات (هواشناسی ← نمایش آب و هوا) مدیریت می‌شود؛
    // کلیدهای API قبلی (weatherOwmKey/weatherMsKey) از قبل ثبت‌شده باقی می‌مانند
    onSave({ ...initial, enabled, config: { provider: weatherProvider, peaks } });
    onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent
        className={
          isPeaks || isTeam || isTestimonials || isNewsletter
            ? "max-h-[90vh] max-w-[calc(100%-2rem)] sm:max-w-2xl overflow-x-hidden overflow-y-auto [&>*]:min-w-0"
            : "max-h-[85vh] max-w-[calc(100%-2rem)] sm:max-w-md overflow-x-hidden overflow-y-auto [&>*]:min-w-0"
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
              <p className="rounded-xl bg-sand/70 px-3.5 py-2.5 text-[11px] leading-5 text-smoke">
                ارائه‌دهندهٔ پیش‌بینی (Open-Meteo، OpenWeatherMap، MeteoSource یا
                mountain-forecast با کرول خودکار) از پنل تنظیمات سایت ← هواشناسی ←
                باکس «نمایش آب و هوا» انتخاب می‌شود — این‌جا فقط قله‌های نمایشی انتخاب می‌شوند.
              </p>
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
          ) : isTeam ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <TextField label="متن بالای عنوان" value={teamKicker} onChange={setTeamKicker} placeholder={DEFAULT_TEAM_TEXTS.kicker} />
                <TextField label="عنوان بخش" value={teamTitle} onChange={setTeamTitle} placeholder={DEFAULT_TEAM_TEXTS.title} />
              </div>
              <TextField label="جملهٔ زیر عنوان" value={teamSubtitle} onChange={setTeamSubtitle} placeholder={DEFAULT_TEAM_TEXTS.subtitle} hint="سه خط عنوان بخش تیم — هر سه در صفحهٔ اصلی نمایش داده می‌شوند." />
              <Field
                label={`اعضای تیم (${toFa(teamMembers.filter((m) => m.userId).length)} از ${toFa(MAX_HOME_TEAM)})`}
                hint="انتخاب هر ۴ عضو الزامی است — ذخیره بدون تکمیل همهٔ اسلات‌ها انجام نمی‌شود. از میان کاربران انتخاب کنید و سمت هر نفر را دستی وارد کنید؛ عکس پروفایلش در دایرهٔ صفحهٔ اصلی با «رنگ تاکیدی هیرو» قاب می‌شود. متن نشان تجربه هم آزاد است (مثل «۱۵ سال سابقهٔ صعود»)."
              >
              <div className="space-y-3">
                {teamMembers.map((m, idx) => {
                    const selId = m.userId;
                    const sel = selId ? teamById.get(selId) : undefined;
                    // هر کاربر فقط یک‌بار در تیم
                    const usedElsewhere = new Set(
                      teamMembers.filter((_, j) => j !== idx).map((x) => x.userId).filter(Boolean)
                    );
                    return (
                      <div
                        key={idx}
                        className={cn(
                          "rounded-xl border bg-card p-3 transition-colors",
                          selId ? "border-line" : "border-warn/60 bg-warn-tint/40"
                        )}
                      >
                        <div className="mb-2 flex items-center justify-between">
                          <p className="flex items-center gap-1.5 text-[11.5px] font-bold text-forest-ink">
                            <span className="grid size-5 place-items-center rounded-full bg-forest-tint text-[10px] font-extrabold text-forest-ink">
                              {toFa(idx + 1)}
                            </span>
                            عضو {toFa(idx + 1)}
                          </p>
                          {!selId && (
                            <span className="rounded-full bg-warn-tint px-2 py-0.5 text-[10px] font-bold text-warn">الزامی</span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          {sel ? (
                            sel.avatar ? (
                              <img src={thumbSrc(sel.avatar)} alt={sel.name} className="size-9 shrink-0 rounded-full border border-line object-cover" />
                            ) : (
                              /* عضو بدون عکس پروفایل — آیکون کاربر */
                              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-forest text-white">
                                <UserRound className="size-4.5" />
                              </span>
                            )
                          ) : (
                            <span className="grid size-9 shrink-0 place-items-center rounded-full border border-dashed border-line text-smoke">
                              <UserRound className="size-4" />
                            </span>
                          )}
                          <Select
                            dir="rtl"
                            value={selId || "__none__"}
                            onValueChange={(v) => {
                              const id = v === "__none__" ? "" : v;
                              setTeamSlot(idx, id ? { userId: id, role: m.role || TEAM_ROLE_DEFAULTS[idx] } : { userId: "" });
                            }}
                          >
                            <SelectTrigger className="h-10 flex-1 bg-card">
                              <SelectValue placeholder="از لیست کاربران…" />
                            </SelectTrigger>
                            <SelectContent className="max-h-64">
                              <SelectItem value="__none__">— بدون انتخاب —</SelectItem>
                              {teamOptions.map((u) => (
                                <SelectItem
                                  key={u.id}
                                  value={u.id}
                                  disabled={u.id !== selId && usedElsewhere.has(u.id)}
                                >
                                  {u.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <Input
                          value={m.role}
                          onChange={(e) => setTeamSlot(idx, { role: e.target.value })}
                          placeholder={TEAM_ROLE_DEFAULTS[idx]}
                          aria-label={`سمت عضو ${toFa(idx + 1)}`}
                          title="سمت — دستی وارد می‌شود"
                          disabled={!selId}
                          maxLength={60}
                          className="mt-2 h-9 text-xs"
                        />
                        <Input
                          value={m.years}
                          onChange={(e) => setTeamSlot(idx, { years: normalizeYearsInput(e.target.value) })}
                          placeholder="متن نشان تجربه — اختیاری (مثل: ۱۵ سال سابقهٔ صعود)"
                          aria-label={`متن نشان تجربهٔ عضو ${toFa(idx + 1)}`}
                          disabled={!selId}
                          maxLength={40}
                          className="mt-2 h-8 text-xs"
                        />
                      </div>
                    );
                  })}
              </div>
              </Field>
            </>
          ) : isTestimonials ? (
            <>
              <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                <TextField label="متن بالای عنوان" value={testiKicker} onChange={setTestiKicker} placeholder={DEFAULT_TESTIMONIALS_TEXTS.kicker} />
                <TextField label="عنوان بخش" value={testiTitle} onChange={setTestiTitle} placeholder={DEFAULT_TESTIMONIALS_TEXTS.title} />
              </div>
              <TextField label="جملهٔ زیر عنوان" value={testiSubtitle} onChange={setTestiSubtitle} placeholder={DEFAULT_TESTIMONIALS_TEXTS.subtitle} hint="عنوان سه‌خطی در صفحهٔ اصلی وسط‌چین نمایش داده می‌شود." />
              <Field
                label={`نظرات منتخب (${toFa(testiIds.length)} از ${toFa(MAX_HOME_TESTIMONIALS)})`}
                hint="نظرات انتخاب‌شده به همین ترتیب در صفحهٔ اصلی نمایش داده می‌شوند — خالی = همهٔ نظرات. عکس پروفایل هر نظر را از بخش «نظرسنجی‌ها» اضافه کنید."
              >
                <div className="scrollbar-slim max-h-64 space-y-1.5 overflow-x-hidden overflow-y-auto rounded-xl border border-line bg-sand/40 p-2">
                  {testiOptions.length === 0 ? (
                    <p className="px-2 py-3 text-[11.5px] leading-5 text-smoke">
                      هنوز نظری ثبت نشده — از بخش «نظرسنجی‌ها» نظر اضافه کنید.
                    </p>
                  ) : (
                    testiOptions.map((t) => {
                      const picked = testiIds.includes(t.id);
                      const full = !picked && testiIds.length >= MAX_HOME_TESTIMONIALS;
                      return (
                        <label
                          key={t.id}
                          className={cn(
                            "flex cursor-pointer items-center gap-2.5 rounded-lg border bg-card p-2 transition-colors",
                            picked ? "border-forest/50 bg-forest-tint/50" : "border-line hover:border-forest/30",
                            full && "cursor-not-allowed opacity-50"
                          )}
                        >
                          <Checkbox
                            checked={picked}
                            disabled={full}
                            onCheckedChange={() => toggleTesti(t.id)}
                            aria-label={`انتخاب نظر ${t.name}`}
                          />
                          {t.avatar ? (
                            <img src={thumbSrc(t.avatar)} alt="" className="size-8 shrink-0 rounded-full border border-line object-cover" />
                          ) : (
                            /* صاحب نظر بدون عکس — آیکون کاربر */
                            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-forest-tint text-forest-ink">
                              <UserRound className="size-4" />
                            </span>
                          )}
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[11.5px] font-bold text-forest-ink">{t.name}</span>
                            <span className="block truncate text-[10.5px] text-smoke">{t.content}</span>
                          </span>
                          {picked ? (
                            <span className="grid size-5 shrink-0 place-items-center rounded-full bg-forest text-[10px] font-extrabold text-white">
                              {toFa(testiIds.indexOf(t.id) + 1)}
                            </span>
                          ) : null}
                        </label>
                      );
                    })
                  )}
                </div>
              </Field>
            </>
          ) : isNewsletter ? (
            <>
              <TextField label="متن بالای عنوان" value={newsKicker} onChange={setNewsKicker} placeholder={DEFAULT_NEWSLETTER_CONFIG.kicker} />
              <TextField label="عنوان جعبه" value={newsTitle} onChange={setNewsTitle} placeholder={DEFAULT_NEWSLETTER_CONFIG.title} />
              <TextField label="متن جعبه" value={newsText} onChange={setNewsText} placeholder={DEFAULT_NEWSLETTER_CONFIG.text} hint="سه خط متن جعبهٔ دعوت به عضویت — هر سه در دیالوگ قابل ویرایش‌اند." />
              <Field label="تصویر پس‌زمینهٔ جعبه" hint="عکس پشت لایهٔ کدرکنندهٔ کم‌رنگ نمایش داده می‌شود (لایه حذف نمی‌شود) — پیش‌فرض: قلهٔ دماوند.">
                <div className="flex flex-wrap items-center gap-2">
                  {newsImage ? (
                    <div className="relative">
                      <img src={thumbSrc(newsImage)} alt="تصویر فعلی جعبه" className="h-16 w-28 rounded-lg border border-line object-cover" />
                      <button
                        type="button"
                        onClick={() => setNewsImage("")}
                        title="بازگشت به پیش‌فرض کوهستانی"
                        aria-label="حذف تصویر"
                        className="absolute -left-2 -top-2 grid size-6 place-items-center rounded-full bg-bad text-white shadow-card hover:bg-bad/90"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  ) : (
                    <span className="grid h-16 w-28 place-items-center rounded-lg border border-dashed border-line bg-sand text-[11px] text-smoke">
                      پیش‌فرض کوهستانی
                    </span>
                  )}
                  <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setNewsPickerOpen(true)}>
                    <ImagePlus className="size-4" />
                    انتخاب تصویر
                  </Button>
                </div>
              </Field>
              <MediaPicker
                open={newsPickerOpen}
                onOpenChange={setNewsPickerOpen}
                onPick={(url) => {
                  if (typeof url === "string") setNewsImage(url);
                }}
                title="تصویر پس‌زمینهٔ جعبهٔ دعوت به عضویت"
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
  const [open, setOpen] = useExclusiveOpen("site-customize");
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
  layout: HomeGalleryLayout;
  crop: HomeGalleryCrop;
  alt: string;
  caption: string;
  description: string;
  folder: string;
  tags: string[];
  /** false = آدرس دستی خارج از کتابخانه — ویرایش متادیتا ندارد */
  inLibrary: boolean;
}

const HOME_LAYOUT_LABELS: Record<HomeGalleryLayout, string> = {
  auto: "خودکار (از رسانه / پیش‌فرض)",
  normal: "عادی (۱×۱)",
  tall: "کشیده عمودی (۱×۲)",
  wide: "عریض افقی (۲×۱)",
  featured: "بزرگ شاخص (۲×۲)",
};

const HOME_CROP_LABELS: Record<HomeGalleryCrop, string> = {
  center: "برش: مرکز",
  top: "برش: بالا",
  bottom: "برش: پایین",
};

function resolvePreviewLayout(
  items: HomeGalleryAdminItem[],
  item: HomeGalleryAdminItem,
  idx: number
): "normal" | "tall" | "wide" | "featured" {
  const count = items.length;
  const hasExplicit = items.some((g) => (g.layout && g.layout !== "auto") || Boolean(g.tall));
  if (item.layout && item.layout !== "auto") return item.layout;
  if (item.tall) return "tall";
  if (hasExplicit) return "normal";
  if (count === 1) return "featured";
  if (count === 2) return "wide";
  if (count === 3) return idx === 0 ? "featured" : "wide";
  if (count === 4) return idx === 0 ? "featured" : idx === 1 ? "wide" : "normal";
  if (count === 5) return idx === 0 ? "featured" : "normal";
  return idx === 0 || idx === 3 ? "tall" : "normal";
}

function HomeGalleryManager() {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editItem, setEditItem] = useState<HomeGalleryAdminItem | null>(null);
  const [focusedUrl, setFocusedUrl] = useState<string | null>(null);
  const [open, setOpen] = useExclusiveOpen("site-customize");
  const qc = useQueryClient();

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

  const toSlots = (list: HomeGalleryAdminItem[]): HomeGallerySlot[] =>
    list.map((it) => ({
      url: it.url,
      layout: it.layout ?? "auto",
      crop: it.crop ?? "center",
    }));

  /** ذخیرهٔ فهرست کامل مرتب با حالت و کادر هر قاب — بروزرسانی فوری پیش‌نمایش و صفحه اصلی */
  const persistItems = async (nextItems: HomeGalleryAdminItem[], successMsg?: string) => {
    qc.setQueryData(["admin-home-gallery"], { ok: true, curated: true, items: nextItems });
    setSaving(true);
    const res = await adminApi<{ ok: boolean }>("/api/admin/home-gallery", {
      method: "PUT",
      body: { items: toSlots(nextItems) },
    });
    setSaving(false);
    if (!res) {
      void galleryQuery.refetch();
      return;
    }
    if (successMsg) toast.success(successMsg);
    void galleryQuery.refetch();
    void qc.invalidateQueries({ queryKey: ["home-config"] });
  };

  const addToGallery = (picked: string | string[]) => {
    const list = (Array.isArray(picked) ? picked : [picked]).map((u) => u.trim()).filter(Boolean);
    if (list.length === 0) return;
    const next = [...items];
    let added = 0;
    for (const url of list) {
      if (next.some((it) => it.url === url)) continue;
      next.push({
        id: url,
        url,
        title: "",
        dateLabel: "",
        location: "",
        peak: "",
        photographer: "",
        category: "",
        tall: false,
        layout: "auto",
        crop: "center",
        alt: "",
        caption: "",
        description: "",
        folder: "",
        tags: [],
        inLibrary: true,
      });
      added += 1;
    }
    if (added === 0) {
      toast.info("این تصویرها از قبل در گالری صفحه اصلی هستند.");
      return;
    }
    void persistItems(next, `${added.toLocaleString("fa-IR")} تصویر به گالری صفحه اصلی اضافه شد.`);
  };

  const removeFromGallery = (m: HomeGalleryAdminItem) => {
    const next = items.filter((it) => it.url !== m.url);
    void persistItems(
      next,
      `تصویر «${m.title || "بدون عنوان"}» از گالری صفحه اصلی حذف شد — در رسانه باقی ماند.`
    );
  };

  const move = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    [next[index], next[target]] = [next[target], next[index]];
    void persistItems(next);
  };

  const moveToSlot = (fromIndex: number, toIndex: number) => {
    if (toIndex === fromIndex || toIndex < 0 || toIndex >= items.length) return;
    const next = [...items];
    const [picked] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, picked);
    void persistItems(next, `جایگاه تصویر به شمارهٔ ${toFa(toIndex + 1)} منتقل شد.`);
  };

  const updateSlot = (
    url: string,
    patch: Partial<Pick<HomeGalleryAdminItem, "layout" | "crop">>
  ) => {
    const next = items.map((it) => (it.url === url ? { ...it, ...patch } : it));
    void persistItems(next, "چیدمان قاب ذخیره شد.");
  };

  const visiblePreview = items.slice(0, 6);
  const extraCount = Math.max(0, items.length - visiblePreview.length);

  return (
    <SectionCard
      title="گالری تصاویر صفحه اصلی"
      desc="انتخاب، ترتیب، جایگاه و ابعاد قاب‌های گالری صفحه اصلی (۶ تصویر نخست در شبکهٔ بنتو نمایش داده می‌شوند و بقیه داخل لایت‌باکس باز می‌شوند)"
      icon={Images}
      onHeaderToggle={() => setOpen((v) => !v)}
      headerExpanded={open}
    >
      <div
        className={cn(
          "grid transition-all duration-300",
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        )}
      >
        <div className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-smoke">
              {galleryQuery.isPending
                ? "در حال بارگذاری گالری…"
                : items.length > 0
                  ? `${items.length.toLocaleString("fa-IR")} تصویر انتخاب شده است (${toFa(Math.min(items.length, 6))} قاب در صفحه اصلی${extraCount > 0 ? ` + ${toFa(extraCount)} تصویر در لایت‌باکس` : ""}).`
                  : "هنوز تصویری انتخاب نشده است."}
            </p>
            <Button type="button" size="sm" className="gap-1.5" onClick={() => setPickerOpen(true)} disabled={saving}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
              انتخاب از رسانه
            </Button>
          </div>

          {!galleryQuery.isPending && !curated && items.length > 0 ? (
            <p className="mt-3 rounded-xl border border-dashed border-line bg-sand/60 px-3 py-2 text-[11px] leading-5 text-smoke">
              فعلاً ۶ تصویر تازهٔ پوشهٔ «گالری» نمایش داده می‌شود. با اولین تغییر (افزودن، جابجایی یا تنظیم اندازه) همین
              فهرست به‌عنوان انتخاب دستی شما ذخیره می‌شود.
            </p>
          ) : null}

          {/* ── پیش‌نمایش زندهٔ جایگاه و اندازه قاب‌ها در صفحه اصلی ── */}
          {!galleryQuery.isPending && visiblePreview.length > 0 ? (
            <div className="mt-4 rounded-xl border border-line bg-sand/50 p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11.5px] font-extrabold text-forest-ink">
                  پیش‌نمایش چیدمان زندهٔ صفحه اصلی (۶ جایگاه نخست)
                </p>
                <span className="text-[10.5px] text-smoke">
                  برای تغییر جایگاه یا کشیدگی هر قاب، از کارت‌های پایین استفاده کنید
                </span>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 auto-rows-[62px] sm:auto-rows-[74px] grid-flow-dense gap-2">
                {visiblePreview.map((m, idx) => {
                  const eff = resolvePreviewLayout(visiblePreview, m, idx);
                  const spanCls =
                    eff === "featured"
                      ? "col-span-2 row-span-2"
                      : eff === "wide"
                        ? "col-span-2 row-span-1"
                        : eff === "tall"
                          ? "col-span-1 row-span-2"
                          : "col-span-1 row-span-1";
                  const cropCls =
                    m.crop === "top" ? "object-top" : m.crop === "bottom" ? "object-bottom" : "object-center";
                  const effLabel =
                    eff === "featured" ? "شاخص ۲×۲" : eff === "wide" ? "عریض ۲×۱" : eff === "tall" ? "کشیده ۱×۲" : "عادی ۱×۱";
                  return (
                    <button
                      key={`prev-${m.url}`}
                      type="button"
                      onClick={() => setFocusedUrl(focusedUrl === m.url ? null : m.url)}
                      className={cn(
                        "group relative overflow-hidden rounded-lg border bg-card text-right transition-all",
                        spanCls,
                        focusedUrl === m.url ? "border-sun ring-2 ring-sun/50" : "border-line hover:border-forest/50"
                      )}
                    >
                      <img
                        src={thumbSrc(m.url)}
                        alt={m.title || `قاب ${toFa(idx + 1)}`}
                        className={cn("h-full w-full object-cover", cropCls)}
                      />
                      <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/25" />
                      <span className="absolute right-1.5 top-1.5 grid size-5 place-items-center rounded-full bg-forest text-[10px] font-extrabold text-white shadow">
                        {toFa(idx + 1)}
                      </span>
                      <span className="absolute left-1.5 bottom-1.5 rounded bg-black/55 px-1.5 py-0.5 text-[9.5px] font-bold text-white backdrop-blur-xs">
                        {effLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {galleryQuery.isPending ? (
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="skeleton-fa h-52 rounded-xl" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <EmptyHint
              icon={Images}
              title="گالری صفحه اصلی خالی است."
              desc="با دکمهٔ «انتخاب از رسانه» تصاویر را از کتابخانه رسانه برگزینید — آپلود مستقیم انجام نمی‌شود؛ می‌توانید از داخل همان پنجره هم تصویر تازه به رسانه بیفزایید."
            />
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((m, i) => {
                const inHomeGrid = i < 6;
                const effLayout = inHomeGrid ? resolvePreviewLayout(visiblePreview, m, i) : null;
                const cropCls =
                  m.crop === "top" ? "object-top" : m.crop === "bottom" ? "object-bottom" : "object-center";
                return (
                  <div
                    key={m.id}
                    className={cn(
                      "overflow-hidden rounded-xl border bg-card transition-all",
                      focusedUrl === m.url ? "border-sun ring-2 ring-sun/40" : "border-line"
                    )}
                  >
                    <div className="relative">
                      <img
                        src={thumbSrc(m.url)}
                        alt={m.alt || m.title || "تصویر گالری"}
                        className={cn("aspect-[4/3] w-full object-cover", cropCls)}
                        loading="lazy"
                      />
                      <span
                        className={cn(
                          "absolute right-2 top-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-extrabold text-white shadow",
                          inHomeGrid ? "bg-forest" : "bg-black/65"
                        )}
                      >
                        جایگاه {toFa(i + 1)}
                        {!inHomeGrid ? " (لایت‌باکس)" : ""}
                      </span>
                      {m.tall ? (
                        <span className="absolute left-2 top-2 rounded-full bg-sun px-2 py-0.5 text-[10px] font-extrabold text-ink-on-sun shadow">
                          کشیده (Tall)
                        </span>
                      ) : null}
                    </div>

                    <div className="space-y-2 p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="min-w-0 flex-1 truncate text-xs font-bold text-forest-ink" title={m.title}>
                          {m.title || "بدون عنوان"}
                        </p>
                        {effLayout && m.layout === "auto" ? (
                          <span className="shrink-0 text-[10px] font-semibold text-smoke">
                            خودکار: {effLayout === "tall" ? "کشیده" : effLayout === "wide" ? "عریض" : effLayout === "featured" ? "شاخص" : "عادی"}
                          </span>
                        ) : null}
                      </div>

                      {/* کنترل جایگاه + حالت قاب + برش */}
                      <div className="grid grid-cols-2 gap-1.5">
                        <Select
                          dir="rtl"
                          value={m.layout ?? "auto"}
                          disabled={saving}
                          onValueChange={(v) => updateSlot(m.url, { layout: v as HomeGalleryLayout })}
                        >
                          <SelectTrigger
                            aria-label={`اندازه قاب تصویر ${toFa(i + 1)}`}
                            className="h-8 bg-sand/50 text-[11px]"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {(Object.keys(HOME_LAYOUT_LABELS) as HomeGalleryLayout[]).map((k) => (
                              <SelectItem key={k} value={k}>
                                {HOME_LAYOUT_LABELS[k]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>

                        <Select
                          dir="rtl"
                          value={m.crop ?? "center"}
                          disabled={saving}
                          onValueChange={(v) => updateSlot(m.url, { crop: v as HomeGalleryCrop })}
                        >
                          <SelectTrigger
                            aria-label={`موقعیت برش تصویر ${toFa(i + 1)}`}
                            className="h-8 bg-sand/50 text-[11px]"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {(Object.keys(HOME_CROP_LABELS) as HomeGalleryCrop[]).map((k) => (
                              <SelectItem key={k} value={k}>
                                {HOME_CROP_LABELS[k]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="flex items-center justify-between gap-1 pt-0.5">
                        <div className="flex items-center gap-1">
                          <MiniIconBtn
                            icon={ChevronUp}
                            title="جابه‌جایی به جایگاه قبل"
                            disabled={saving || i === 0}
                            onClick={() => move(i, -1)}
                          />
                          <MiniIconBtn
                            icon={ChevronDown}
                            title="جابه‌جایی به جایگاه بعد"
                            disabled={saving || i === items.length - 1}
                            onClick={() => move(i, 1)}
                          />
                          <Select
                            dir="rtl"
                            value={String(i)}
                            disabled={saving || items.length <= 1}
                            onValueChange={(v) => moveToSlot(i, Number(v))}
                          >
                            <SelectTrigger
                              aria-label="انتقال مستقیم به جایگاه"
                              className="h-7 w-20 bg-sand/40 px-2 text-[10.5px]"
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {items.map((_, pos) => (
                                <SelectItem key={pos} value={String(pos)}>
                                  جایگاه {toFa(pos + 1)}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="flex items-center gap-0.5">
                          {m.inLibrary ? (
                            <MiniIconBtn
                              icon={Pencil}
                              title="ویرایش اطلاعات و گزینه کشیده (Tall) در رسانه"
                              onClick={() => setEditItem(m)}
                            />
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
                  </div>
                );
              })}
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
            void qc.invalidateQueries({ queryKey: ["home-config"] });
            void qc.invalidateQueries({ queryKey: ["gallery"] });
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
  initialSideButtons,
  initialStats,
  initialFooter,
  initialFooterDescription,
  initialCopyright,
  initialFooterTagline,
  initialFooterTaglineIcon,
  initialSettings,
  initialPageHeroes,
  initialCustomPages,
  initialGalleryPage,
}: {
  initialHero: HomeHeroConfig;
  initialSections: HomeSectionItem[];
  initialMenu: SiteMenuItem[];
  initialSideButtons: MenuSideButtons;
  initialStats: HomeStatsConfig;
  initialFooter: FooterConfig;
  initialFooterDescription: string;
  initialCopyright: string;
  initialFooterTagline: string;
  initialFooterTaglineIcon: string;
  initialSettings: SiteSettings;
  initialPageHeroes: Record<string, PageHeroItem>;
  initialCustomPages: CustomPage[];
  initialGalleryPage: GalleryPageConfig;
}) {
  const [hero, setHero] = useState<HomeHeroConfig>(initialHero);
  const [sections, setSections] = useState<HomeSectionItem[]>(initialSections);
  const queryClient = useQueryClient();
  const [menu, setMenu] = useState<SiteMenuItem[]>(initialMenu);
  const [sideButtons, setSideButtons] = useState<MenuSideButtons>(initialSideButtons);
  const [stats, setStats] = useState<HomeStatsConfig>(initialStats);
  const [footer, setFooter] = useState<FooterConfig>(initialFooter);
  const [footerDescription, setFooterDescription] = useState(initialFooterDescription);
  const [copyright, setCopyright] = useState(initialCopyright);
  const [footerTagline, setFooterTagline] = useState(initialFooterTagline);
  const [footerTaglineIcon, setFooterTaglineIcon] = useState(initialFooterTaglineIcon);
  const [pageHeroes, setPageHeroes] = useState<Record<string, PageHeroItem>>(initialPageHeroes);
  const [galleryPage, setGalleryPage] = useState<GalleryPageConfig>(initialGalleryPage);
  const [pageHeroesDirty, setPageHeroesDirty] = useState(false);
  const [galleryPageDirty, setGalleryPageDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [menuDirty, setMenuDirty] = useState(false);
  const [sideButtonsDirty, setSideButtonsDirty] = useState(false);
  const [statsDirty, setStatsDirty] = useState(false);
  const [footerDirty, setFooterDirty] = useState(false);
  // فهرست صفحات سایت برای «ویرایش هدر» — صفحات اصلی + صفحات دستی (خواستهٔ کاربر:
  // «در صورتی که صفحه‌ای در این قسمت اضافه شد، در قسمت ویرایش هدر دیده بشه»)
  const sitePages: { label: string; href: string }[] = [
    ...pageHeroDefs(initialSettings).map((d) => ({ label: d.label, href: d.href })),
    ...initialCustomPages.map((p) => ({ label: p.title, href: `/${p.slug}` })),
  ];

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
    // دکمه‌های کنار منو — همان مسیر تنظیمات؛ با همان «ذخیره تغییرات» پایین صفحه
    let sideOk = true;
    if (sideButtonsDirty) {
      const bres = await adminApi<{ ok: boolean }>("/api/admin/settings", {
        method: "PUT",
        body: { menuSideButtons: JSON.stringify(sideButtons) },
      });
      sideOk = !!bres;
      if (sideOk) {
        setSideButtonsDirty(false);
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
    let heroesOk = true;
    if (pageHeroesDirty) {
      const hres = await adminApi<{ ok: boolean; settings: SiteSettings }>("/api/admin/settings", {
        method: "PUT",
        body: {
          pageHeroes: JSON.stringify(
            Object.entries(pageHeroes).map(([page, item]) => ({ page, ...item }))
          ),
        },
      });
      heroesOk = !!hres;
      if (heroesOk) {
        setPageHeroesDirty(false);
        refreshSettings();
      }
    }
    let galleryPageOk = true;
    if (galleryPageDirty) {
      const gres = await adminApi<{ ok: boolean }>("/api/admin/settings", {
        method: "PUT",
        body: { galleryPageConfig: JSON.stringify(galleryPage) },
      });
      galleryPageOk = !!gres;
      if (galleryPageOk) {
        setGalleryPageDirty(false);
        refreshSettings();
        void queryClient.invalidateQueries({ queryKey: ["gallery"] });
        void queryClient.invalidateQueries({ queryKey: ["admin-site-menu"] });
      }
    }
    let footerOk = true;
    if (footerDirty) {
      const body: Record<string, string> = { footerConfig: JSON.stringify(footer) };
      if (footerDescription !== initialFooterDescription) body.footerDescription = footerDescription;
      if (copyright !== initialCopyright) body.copyright = copyright;
      if (footerTagline !== initialFooterTagline) body.footerTagline = footerTagline;
      if (footerTaglineIcon !== initialFooterTaglineIcon) body.footerTaglineIcon = footerTaglineIcon;
      const fres = await adminApi<{ ok: boolean }>("/api/admin/settings", { method: "PUT", body });
      footerOk = !!fres;
      if (footerOk) {
        setFooterDirty(false);
        refreshSettings();
      }
    }
    setBusy(false);
    if (!res || !menuOk || !sideOk || !statsOk || !heroesOk || !galleryPageOk || !footerOk) return;
    toast.success("تغییرات ذخیره شد.");
    setDirty(false);
    // کش «admin-home» را تازه کن — تا بازگشت از تب دیگر، state از دادهٔ ذخیره‌شده مقدار‌دهی شود
    // (وگرنه ذخیرهٔ بعدی، کانفیگ بخش‌های دیگر را به مقدار کشِ کهنه برمی‌گرداند)
    void queryClient.invalidateQueries({ queryKey: ["admin-home"] });
  };

  return (
    <div className="ap-customize space-y-4">
      <div className="rounded-2xl border border-line bg-card shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-5">
          <div>
            <p className="text-sm font-extrabold text-forest-ink">سفارشی‌سازی ظاهر و بخش‌های سایت</p>
            <p className="mt-0.5 text-[11px] text-smoke">
              بخش‌های صفحهٔ اصلی، هیرو صفحات، آمار، گالری، منو و فوتر سایت را از این بخش مدیریت کنید.
            </p>
          </div>
          {dirty && (
            <span className="rounded-full bg-sun-tint px-3 py-1 text-[11px] font-bold text-sun-deep">تغییرات ذخیره‌نشده</span>
          )}
        </div>
        <div className="space-y-3 p-4 sm:p-5">
      <HeroEditor
        hero={hero}
        onChange={(h) => {
          setHero(h);
          setDirty(true);
        }}
      />
      {/* بخش‌های صفحه اصلی — بالای باکس هیرو صفحات (خواستهٔ کاربر) */}
      <SectionsManager
        sections={sections}
        onChange={(s) => {
          setSections(s);
          setDirty(true);
        }}
      />
      <PageHeroesEditor
        defs={pageHeroDefs(initialSettings)}
        customPages={initialCustomPages}
        value={pageHeroes}
        onChange={(next) => {
          setPageHeroes(next);
          setPageHeroesDirty(true);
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
      <GalleryPageManager
        value={galleryPage}
        onChange={(next) => {
          setGalleryPage(next);
          setGalleryPageDirty(true);
          setDirty(true);
        }}
      />
      <SiteMenuManager
        items={menu}
        pages={sitePages}
        sideButtons={sideButtons}
        onSideButtonsChange={(v) => {
          setSideButtons(v);
          setSideButtonsDirty(true);
          setDirty(true);
        }}
        onChange={(m) => {
          setMenu(m);
          setMenuDirty(true);
          setDirty(true);
        }}
      />
      <FooterManager
        columns={footer.columns}
        settings={initialSettings}
        description={footerDescription}
        onDescriptionChange={(v) => {
          setFooterDescription(v);
          setFooterDirty(true);
          setDirty(true);
        }}
        copyright={copyright}
        onCopyrightChange={(v) => {
          setCopyright(v);
          setFooterDirty(true);
          setDirty(true);
        }}
        tagline={footerTagline}
        onTaglineChange={(v) => {
          setFooterTagline(v);
          setFooterDirty(true);
          setDirty(true);
        }}
        taglineIcon={footerTaglineIcon}
        onTaglineIconChange={(v) => {
          setFooterTaglineIcon(v);
          setFooterDirty(true);
          setDirty(true);
        }}
        onChange={(columns) => {
          setFooter({ ...footer, columns });
          setFooterDirty(true);
          setDirty(true);
        }}
      />
        </div>
      </div>

      {/* Sticky save bar */}
      <div className="sticky bottom-4 z-10 flex items-center justify-between gap-3 rounded-2xl border border-line bg-card/95 px-4 py-3 shadow-card backdrop-blur">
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
    queryFn: () =>
      adminApi<{ settings: { siteMenu?: string; menuSideButtons?: string; footerConfig?: string; footerDescription?: string; copyright?: string; footerTagline?: string; footerTaglineIcon?: string; pageHeroes?: string; customPages?: string; galleryPageConfig?: string } }>("/api/admin/settings").then(
        (d) => d?.settings ?? {}
      ),
  });
  const statsQuery = useQuery({
    queryKey: ["admin-home-stats"],
    queryFn: () => adminApi<{ stats: HomeStatsConfig | null }>("/api/admin/home-stats").then((d) => d?.stats ?? null),
  });
  const liveStatsQuery = useQuery({
    queryKey: ["stats"],
    queryFn: () => fetch("/api/stats").then((r) => r.json() as Promise<SiteStats>),
  });
  const galleryQuery = useQuery({
    queryKey: ["gallery"],
    queryFn: () => fetch("/api/gallery").then((r) => r.json() as Promise<{ items?: { url: string }[] }>),
  });

  if (isPending || menuQuery.isPending || statsQuery.isPending || liveStatsQuery.isPending || galleryQuery.isPending)
    return <AdminLoading />;

  if (!data) {
    // adminApi already toasted the failure — offer a retry.
    return (
      <div className="rounded-2xl border border-line bg-card shadow-card">
        <EmptyHint
          icon={Mountain}
          title="بارگذاری سفارشی‌سازی سایت ناموفق بود."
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

  const initialSettings: SiteSettings = { ...SITE_SETTINGS_DEFAULTS, ...(menuQuery.data ?? {}) };
  const rawGalleryCfg = sanitizeGalleryPageConfig(menuQuery.data?.galleryPageConfig);
  const liveGalleryUrls = (galleryQuery.data?.items ?? []).map((it) => it.url).filter(Boolean);
  const initialGalleryPage =
    !rawGalleryCfg.curatedSelection && rawGalleryCfg.selectedUrls.length === 0 && liveGalleryUrls.length > 0
      ? { ...rawGalleryCfg, selectedUrls: liveGalleryUrls, curatedSelection: false }
      : rawGalleryCfg;

  return (
    <HomeEditor
      initialHero={sanitizeHero(data.hero)}
      initialSections={sanitizeSections(data.sections)}
      initialMenu={loadStoredMenu(menuQuery.data?.siteMenu)}
      initialSideButtons={parseMenuSideButtons(menuQuery.data?.menuSideButtons)}
      initialStats={initialStats}
      initialFooter={parseFooterConfig(menuQuery.data?.footerConfig)}
      initialFooterDescription={menuQuery.data?.footerDescription ?? SITE_SETTINGS_DEFAULTS.footerDescription}
      initialCopyright={menuQuery.data?.copyright ?? SITE_SETTINGS_DEFAULTS.copyright}
      initialFooterTagline={menuQuery.data?.footerTagline ?? SITE_SETTINGS_DEFAULTS.footerTagline}
      initialFooterTaglineIcon={menuQuery.data?.footerTaglineIcon ?? SITE_SETTINGS_DEFAULTS.footerTaglineIcon}
      initialSettings={initialSettings}
      initialPageHeroes={parsePageHeroes(menuQuery.data?.pageHeroes)}
      initialCustomPages={parseCustomPages(menuQuery.data?.customPages)}
      initialGalleryPage={initialGalleryPage}
    />
  );
}
