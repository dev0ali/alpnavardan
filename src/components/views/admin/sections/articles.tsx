"use client";

import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileCode2,
  FileText,
  Image as ImageIcon,
  Info,
  Loader2,
  Newspaper,
  Pencil,
  Pin,
  PinOff,
  Plus,
  RotateCcw,
  Search,
  SearchCheck,
  Tag,
  Tags,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AdminLoading,
  DeleteButton,
  EmptyHint,
  Field,
  MiniIconBtn,
  NumField,
  SelectField,
  SectionCard,
  TextField,
} from "@/components/admin/admin-ui";
import { CategoryManagerButton, type ManagedCategoryRow } from "@/components/admin/categories-admin";
import { ARTICLE_CATEGORY_DEFAULTS } from "@/lib/category-registry";
import { AuthorPicker, useAuthorPicker } from "@/components/admin/author-picker";
import { useAuth } from "@/lib/admin-auth-client";
import { authorRoleFor } from "@/lib/roles";
import { TabbedEditorDialog, type EditorTabDef } from "@/components/admin/tabbed-editor";
import { SeoTab, useSeoRecord } from "@/components/admin/seo-tab";
import { EMPTY_SEO, type SeoData } from "@/lib/seo";
import { RichTextEditor } from "@/components/admin/rich-text-editor";
import { JalaliDateField } from "@/components/admin/jalali-date-field";
import { MediaPicker } from "@/components/admin/media-picker";
import { HeroFocusPicker } from "@/components/admin/hero-focus-picker";
import { PAGE_HERO_FOCUS_DEFAULT, PAGE_HERO_FRAME } from "@/lib/hero-crop";
import { adminApi } from "@/components/admin/api";
import { faDateParts, toFa } from "@/lib/fa";
import { looksLikeHtml } from "@/lib/sanitize";
import { slugifyFa } from "@/lib/slug";
import { legacyToHtml } from "@/lib/legacy-content";
import { PAGE_SEEDS } from "@/lib/static-pages";
import {
  MAX_CUSTOM_PAGES,
  pageHeroDefs,
  parseCustomPages,
  parsePageHeroes,
  RESERVED_TOP_SLUGS,
  sanitizeSlug,
  SITE_SETTINGS_DEFAULTS,
  staticPageSlug,
  type CustomPage,
  type PageHeroItem,
  type SiteSettings,
} from "@/lib/site-settings";
import { IMAGES } from "@/lib/images";
import { refreshSettings } from "@/lib/use-settings";
import { thumbSrc } from "@/lib/media-preview";

/** صفحات ایستای سایت — ویرایش محتوا و نشانی از تب «صفحات» (در Settings ذخیره می‌شود)
 * «تماس با ما» هم از همین‌جا ویرایش می‌شود: محتوایش بخش «پرسش‌های پرتکرار»
 * صفحهٔ تماس است و نشانی‌اش ثابت است (/contact از روتینگ اصلی سایت می‌آید). */
const STATIC_PAGES: {
  key: "pageAbout" | "pageTerms" | "pagePrivacy" | "pageContact";
  /** کلید اسلاگ در تنظیمات — null یعنی نشانی صفحه ثابت است و تغییر نمی‌کند */
  slugKey: "pageAboutSlug" | "pageTermsSlug" | "pagePrivacySlug" | null;
  /** کلید چکیدهٔ صفحه در تنظیمات — fallback توضیحات متا */
  excerptKey: "pageAboutExcerpt" | "pageTermsExcerpt" | "pagePrivacyExcerpt" | "pageContactExcerpt";
  seed: "about" | "terms" | "privacy" | "contact";
  title: string;
  desc: string;
  /** نشانی ثابت (فقط صفحهٔ تماس) */
  fixedSlug?: string;
}[] = [
  { key: "pageAbout", slugKey: "pageAboutSlug", excerptKey: "pageAboutExcerpt", seed: "about", title: "درباره ما", desc: "صفحهٔ دربارهٔ گروه — داستان، ارزش‌ها و معرفی" },
  { key: "pageContact", slugKey: null, excerptKey: "pageContactExcerpt", seed: "contact", title: "تماس با ما", desc: "متن پرسش‌های پرتکرار و محتوای اطلاع‌رسانی صفحهٔ تماس", fixedSlug: "contact" },
  { key: "pageTerms", slugKey: "pageTermsSlug", excerptKey: "pageTermsExcerpt", seed: "terms", title: "شرایط استفاده", desc: "مقررات عضویت، ثبت‌نام، پرداخت و ایمنی" },
  { key: "pagePrivacy", slugKey: "pagePrivacySlug", excerptKey: "pagePrivacyExcerpt", seed: "privacy", title: "حریم خصوصی", desc: "توضیح شفاف داده‌ها و حقوق کاربران" },
];

/** جزء تصویرِ پیکربندی هیرو — فقط بخش تصویر (کادربندی/آلت) از فرم صفحات ویرایش می‌شود؛
 * بقیهٔ فیلدها (متن بالای عنوان، عنوان و…) در «سفارشی‌سازی سایت ← هیرو صفحات» می‌مانند */
interface HeroImageValue {
  image: string;
  imageAlt: string;
  imageFocus: string;
}

const EMPTY_HERO_IMAGE: HeroImageValue = { image: "", imageAlt: "", imageFocus: "" };

/* ── فیلد تصویر هدر (هیرو) صفحه — خواستهٔ کاربر: در فرم ایجاد/ویرایش هر صفحه،
 * انتخاب تصویر هدر + کادربندی (انتخاب محدودهٔ نمایش). پیش‌فرض = تصویر فعلی همان صفحه. ── */
function PageHeroField({
  value,
  defaultImage,
  onChange,
}: {
  value: HeroImageValue;
  /** تصویر پیش‌فرض همین صفحه — تا وقتی چیزی انتخاب نشده همین نمایش داده می‌شود */
  defaultImage: string;
  onChange: (v: HeroImageValue) => void;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const image = value.image.trim();
  /* تصویر اثرگذار هیرو — انتخاب مدیر یا پیش‌فرض همین صفحه */
  const effectiveImage = image || defaultImage;

  return (
    <SectionCard title="تصویر هدر (هیرو) صفحه" desc="تصویر بزرگ بالای صفحه — انتخاب از رسانه‌ها یا آپلود، با کادربندی دلخواه" icon={ImageIcon}>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {image ? (
            <div className="relative">
              <img src={thumbSrc(image)} alt="تصویر هدر صفحه" className="h-16 w-28 rounded-lg border border-line object-cover" />
              <button
                type="button"
                onClick={() => onChange({ ...value, image: "", imageFocus: "" })}
                title="حذف تصویر (بازگشت به پیش‌فرض صفحه)"
                aria-label="حذف تصویر هدر"
                className="absolute -left-2 -top-2 grid size-6 place-items-center rounded-full bg-bad text-white shadow-card hover:bg-bad/90"
              >
                <X className="size-3.5" />
              </button>
            </div>
          ) : defaultImage ? (
            <div className="relative">
              <img src={thumbSrc(defaultImage)} alt="تصویر پیش‌فرض این صفحه" className="h-16 w-28 rounded-lg border border-line object-cover" />
              <span className="absolute bottom-1 right-1 rounded-full bg-ink/70 px-1.5 py-0.5 text-[9px] font-bold text-white backdrop-blur-sm">
                پیش‌فرض
              </span>
            </div>
          ) : (
            <span className="grid h-16 w-28 place-items-center rounded-lg border border-dashed border-line bg-sand text-[11px] text-smoke">
              <ImageIcon className="size-4 text-smoke/70" />
            </span>
          )}
          <div className="flex flex-col gap-1.5">
            <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setPickerOpen(true)}>
              <ImageIcon className="size-4" />
              {image ? "تغییر تصویر" : "انتخاب تصویر"}
            </Button>
            <p className="text-[10.5px] leading-4 text-smoke">
              {image ? "تصویر اختصاصی این صفحه" : "خالی = تصویر پیش‌فرض همین صفحه نمایش داده می‌شود"}
            </p>
          </div>
        </div>

        {/* کادربرداشت هم‌مقیاس هیرو — روی تصویر اثرگذار (انتخابی یا پیش‌فرض) */}
        {effectiveImage ? (
          <HeroFocusPicker
            image={effectiveImage}
            frameW={PAGE_HERO_FRAME.w}
            frameH={PAGE_HERO_FRAME.h}
            focus={value.imageFocus}
            defaultFocus={PAGE_HERO_FOCUS_DEFAULT}
            onChange={(v) => onChange({ ...value, imageFocus: v })}
          />
        ) : null}

        <TextField
          label="متن جایگزین تصویر (Alt)"
          value={value.imageAlt}
          onChange={(v) => onChange({ ...value, imageAlt: v })}
          placeholder="توضیح کوتاه تصویر برای موتورهای جست‌وجو"
          hint="خالی = عنوان صفحه به‌عنوان متن جایگزین استفاده می‌شود."
        />
      </div>

      <MediaPicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        onPick={(url) => {
          if (typeof url === "string") onChange({ ...value, image: url, imageFocus: "" });
        }}
        title="تصویر هدر صفحه"
      />
    </SectionCard>
  );
}

interface ArticleRow {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  cover: string;
  imageFocus?: string;
  author: string;
  authorRole: string;
  readTime: number;
  publishedLabel: string;
  publishedISO: string;
  views: number;
  tags: string[];
  kind: string;
  /** وضعیت انتشار — خاموش = پیش‌نویس */
  published: boolean;
  /** شمارش رأی مثبت بازخورد («آیا این مقاله برای شما مفید بود؟») */
  feedbackUp: number;
  /** شمارش رأی منفی بازخورد */
  feedbackDown: number;
}

interface ArticleForm {
  slug: string; // primary key — null id means "create new"
  /** اسلاگ اصلی رکورد هنگام بارگذاری — PUT با این شناسه خطاب می‌شود تا
      تغییر اسلاگ در همان فرم، رکورد را «یافت‌نشد» نکند */
  origSlug: string;
  isNew: boolean;
  title: string;
  excerpt: string;
  content: string;
  cover: string;
  imageFocus: string;
  author: string;
  authorRole: string;
  readTime: number;
  publishedISO: string;
  tags: string; // comma separated in the input
  kind: string;
  /** وضعیت انتشار — پیش‌فرض روشن (منتشرشده) */
  published: boolean;
}

/** تاریخ امروز به صورت ISO (پیش‌فرض زمان انتشار مقالهٔ جدید) */
function todayISO(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/*
 * اسلاگ همهٔ محتواها — فارسی/لاتین بدون تبدیل فینگلیش (slugifyFa و
 * sanitizeSlugUniversal از @/lib/slug). هیچ آوانگاری اجباری به لاتین انجام
 * نمی‌شود؛ نیم‌فاصله/فاصله → خط تیره و نویسه‌های نامعتبر حذف می‌شوند.
 */

function emptyForm(kind: string): ArticleForm {
  return {
    slug: "",
    origSlug: "",
    isNew: true,
    title: "",
    excerpt: "",
    content: "",
    cover: "",
    imageFocus: "",
    author: "",
    authorRole: "",
    readTime: 6,
    publishedISO: todayISO(),
    tags: "",
    kind,
    published: true,
  };
}

/**
 * متن قدیمی (نشانه‌های ##، >، [TIP]/[WARN]/[CHECK]…) را قبل از ورود به ادیتور
 * به HTML نمایشی تبدیل می‌کند تا WYSIWYG دقیقاً همان چیزی را نشان دهد که در
 * صفحهٔ عمومی رندر می‌شود. محتوای HTML از قبل دست‌نخورده برمی‌گردد.
 */
function toEditorContent(raw: string): string {
  if (!raw || looksLikeHtml(raw)) return raw;
  try {
    return legacyToHtml(raw);
  } catch {
    return raw; // محافظت در برابر خطای غیرمنتظره — هرگز ادیتور را نمی‌شکند
  }
}

function toForm(a: ArticleRow): ArticleForm {
  return {
    slug: a.slug,
    origSlug: a.slug,
    isNew: false,
    title: a.title,
    excerpt: a.excerpt,
    content: toEditorContent(a.content),
    cover: a.cover,
    imageFocus: a.imageFocus ?? "",
    author: a.author,
    authorRole: a.authorRole,
    readTime: a.readTime,
    publishedISO: a.publishedISO,
    tags: Array.isArray(a.tags) ? a.tags.join(", ") : "",
    kind: a.kind,
    published: a.published ?? true,
  };
}

/* ── Wide tabbed editor (5-d) — اطلاعات پایه / انتشار و کاور / متن / برچسب‌ها ── */

const EDITOR_TABS: EditorTabDef[] = [
  { key: "basic", label: "اطلاعات پایه", icon: Info },
  { key: "publish", label: "انتشار و کاور", icon: CalendarDays },
  { key: "content", label: "متن مقاله", icon: FileText },
  /* تب «برچسب‌ها» سابق — اکنون تب SEO: تنظیمات سئو + پیش‌نمایش گوگل + تحلیل + مدیریت برچسب‌ها */
  { key: "seo", label: "SEO", icon: SearchCheck },
];

/* ── Editor dialog ── */

function ArticleEditor({
  form,
  onClose,
  onSaved,
}: {
  form: ArticleForm;
  onClose: () => void;
  onSaved: () => void;
}) {
  const qc = useQueryClient();
  const [f, setF] = useState<ArticleForm>(form);
  const [busy, setBusy] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [newTagInput, setNewTagInput] = useState("");
  const [creatingTag, setCreatingTag] = useState(false);
  /* تنظیمات سئو (تب SEO) — مدل مشترک همهٔ محتواها؛ برای مقاله contentId = slug */
  const [seo, setSeo] = useState<SeoData>(EMPTY_SEO);
  // رکورد سئو تا پیش از ذخیره زیر اسلاگ «اصلی» زندگی می‌کند — جابه‌جایی به
  // اسلاگ جدید در پس‌پردازش سرور (afterUpdate) انجام می‌شود
  const seoRecord = useSeoRecord("article", form.isNew ? null : (form.origSlug || form.slug));
  // الگوی رسمی React «تنظیم state هنگام رسیدن دادهٔ جدید» — بدون افکت
  const [lastSeo, setLastSeo] = useState<SeoData | null>(null);
  if (seoRecord.seo && seoRecord.seo !== lastSeo) {
    setLastSeo(seoRecord.seo);
    setSeo(seoRecord.seo);
  }
  /** تأییدیهٔ انتشار یک‌بار صادر شده — جلوگیری از حلقهٔ بازشدن مجدد دیالوگ */
  const publishArmed = useRef(false);
  /* نویسنده — مدیر از لیست کاربران انتخاب می‌کند؛ ویرایشگر روی خودش قفل است */
  const { me, isAdmin, myRole, authors } = useAuthorPicker();

  /* دسته‌بندی‌های مدیریت‌شدهٔ مقالات — هماهنگ با فرم گزارش سفر */
  const { data: catData } = useQuery({
    queryKey: ["admin-categories", "articles"],
    queryFn: () => adminApi<{ categories: ManagedCategoryRow[] }>("/api/admin/categories/articles"),
  });
  const categoryOptions: string[] = (() => {
    const names = (catData?.categories ?? []).map((c) => c.name).filter(Boolean);
    const base = [...new Set([...names, ...ARTICLE_CATEGORY_DEFAULTS.map((c) => c.name)])];
    const cur = f.kind?.trim();
    if (cur && !base.includes(cur)) return [...base, cur];
    return base;
  })();

  /* برچسب‌های موجود مقالات برای انتخاب سریع + ساخت برچسب تازه */
  const { data: tagPoolData, refetch: refetchTagPool } = useQuery({
    queryKey: ["admin-article-tags"],
    queryFn: () => adminApi<{ tags: { name: string; count: number }[] }>("/api/admin/article-tags"),
  });

  const set = <K extends keyof ArticleForm>(key: K, value: ArticleForm[K]) =>
    setF((prev) => ({ ...prev, [key]: value }));

  const tagList = [...new Set(f.tags.split(",").map((t) => t.trim()).filter(Boolean))];

  const availableTags = useMemo(() => {
    const setNames = new Set<string>(tagList);
    for (const row of tagPoolData?.tags ?? []) {
      if (row.name?.trim()) setNames.add(row.name.trim());
    }
    return [...setNames].sort((a, b) => a.localeCompare(b, "fa"));
  }, [tagPoolData?.tags, tagList]);

  const toggleTag = (tag: string) => {
    const clean = tag.trim();
    if (!clean) return;
    if (tagList.includes(clean)) {
      set("tags", tagList.filter((x) => x !== clean).join(", "));
    } else {
      set("tags", [...tagList, clean].join(", "));
    }
  };

  const createAndSelectTag = async () => {
    const clean = newTagInput.trim().replace(/,/g, "").slice(0, 40);
    if (!clean) {
      toast.error("نام برچسب را وارد کنید.");
      return;
    }
    if (!tagList.includes(clean)) {
      set("tags", [...tagList, clean].join(", "));
    }
    setNewTagInput("");
    setCreatingTag(true);
    const res = await adminApi("/api/admin/article-tags", {
      method: "POST",
      body: { name: clean },
    });
    setCreatingTag(false);
    if (res) {
      void refetchTagPool();
      toast.success(`برچسب «${clean}» اضافه شد.`);
    }
  };

  const save = async () => {
    if (!f.title.trim() || !f.slug.trim()) {
      toast.error("عنوان و اسلاگ مقاله الزامی است.");
      return;
    }
    // انتشار در اولین ایجاد — تأییدیهٔ نهایی پس از اعتبارسنجی، پیش از ذخیره
    if (f.isNew && f.published && !publishArmed.current) {
      setConfirmPublish(true);
      return;
    }
    setBusy(true);
    const payload = {
      // هنگام ویرایش، رکورد با اسلاگ «اصلی» (زمان باز شدن فرم) خطاب می‌شود —
      // اسلاگ جدید در فیلد slug می‌رود و سرور رکورد را تغییر‌نام می‌دهد
      id: f.isNew ? f.slug : (f.origSlug || f.slug),
      slug: f.slug,
      title: f.title,
      excerpt: f.excerpt,
      content: f.content,
      cover: f.cover,
      imageFocus: f.imageFocus,
      // نویسنده — مدیر: انتخابی؛ ویرایشگر: همیشه حساب خودش (قفل)
      author: isAdmin ? f.author : (me?.fullName ?? f.author),
      authorRole: isAdmin ? f.authorRole : myRole,
      readTime: f.readTime,
      publishedISO: f.publishedISO,
      publishedLabel: faDateParts(f.publishedISO)?.yearLabel ?? "",
      tags: tagList,
      kind: f.kind,
      published: f.published,
    };
    const res = await adminApi("/api/admin/articles", { method: f.isNew ? "POST" : "PUT", body: payload });
    if (!res) {
      setBusy(false);
      return;
    }
    // تنظیمات سئو (تب SEO) — بعد از ذخیرهٔ موفق محتوا، با همان slug ذخیره می‌شود
    const seoRes = await adminApi("/api/admin/seo", {
      method: "PUT",
      body: { contentType: "article", contentId: f.slug.trim(), ...seo },
    });
    setBusy(false);
    if (!seoRes) return;
    void qc.invalidateQueries({ queryKey: ["admin-categories", "articles"] });
    void qc.invalidateQueries({ queryKey: ["admin-article-tags"] });
    void qc.invalidateQueries({ queryKey: ["categories", "articles"] });
    toast.success(f.isNew ? "محتوا با موفقیت ثبت شد." : "محتوا با موفقیت به‌روزرسانی شد.");
    onSaved();
  };

  const renderTab = (active: string) => {
    switch (active) {
      case "publish":
        return (
          <div className="space-y-4">
            <SectionCard title="زمان انتشار" desc="تاریخ انتشار مقاله (شمسی) — ترتیب نمایش و نقشهٔ سایت بر اساس همین تاریخ است" icon={CalendarDays}>
              <JalaliDateField
                label="تاریخ انتشار"
                value={f.publishedISO}
                onChange={(v) => set("publishedISO", v)}
                hint="تغییر این تاریخ فقط ترتیب و فرادادهٔ انتشار را مشخص می‌کند."
              />
            </SectionCard>

            <SectionCard title="کاور" desc="تصویر شاخص محتوا" icon={ImageIcon}>
              <div className="space-y-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <TextField label="آدرس کاور" value={f.cover} onChange={(v) => set("cover", v)} placeholder="https://…" className="flex-1" />
                  <div className="flex items-end gap-2">
                    {f.cover ? (
                      <img src={thumbSrc(f.cover)} alt="پیش‌نمایش کاور" className="size-14 rounded-xl border border-line object-cover" />
                    ) : null}
                    <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setPickerOpen(true)}>
                      <ImageIcon className="size-4" />
                      انتخاب کاور از رسانه‌ها
                    </Button>
                  </div>
                </div>
                {f.cover ? (
                  <HeroFocusPicker
                    image={f.cover}
                    frameW={PAGE_HERO_FRAME.w}
                    frameH={PAGE_HERO_FRAME.h}
                    focus={f.imageFocus}
                    defaultFocus={PAGE_HERO_FOCUS_DEFAULT}
                    onChange={(v) => set("imageFocus", v)}
                  />
                ) : null}
              </div>
            </SectionCard>
          </div>
        );

      case "content":
        return (
          <SectionCard title="چکیده و متن محتوا" desc="ادیتور کامل با قالب‌بندی، تصویر و جدول" icon={FileText}>
            <div className="space-y-3">
              <Field label="چکیده" hint="متن کوتاه معرفی در فهرست مقالات">
                <Textarea rows={2} value={f.excerpt} onChange={(e) => set("excerpt", e.target.value)} placeholder="چکیده‌ای دو سه جمله‌ای از محتوا…" />
              </Field>
              <Field label="متن کامل" hint="تیتر، بولد، لیست، جدول و تصویر را از نوار ابزار بالای ویرایشگر اضافه کنید.">
                <RichTextEditor
                  key={f.slug || "new"}
                  value={f.content}
                  onChange={(html) => set("content", html)}
                  minHeight={340}
                  placeholder="متن مقاله یا صفحه…"
                />
              </Field>
            </div>
          </SectionCard>
        );

      case "seo":
        return (
          <SeoTab
            contentType="article"
            contentId={form.isNew ? null : (form.origSlug || form.slug)}
            value={seo}
            onChange={setSeo}
            fallbackTitle={f.title}
            fallbackDesc={f.excerpt}
            fallbackImage={f.cover}
            slug={f.slug}
            contentHtml={f.content}
            published={f.published}
            pathPrefix="/articles"
          />
        );

      /* basic */
      default:
        return (
          <div className="space-y-4">
            <SectionCard title="اطلاعات محتوا" desc="عنوان، نشانی، دسته‌بندی و مشخصات پایه" icon={Newspaper}>
              <div className="grid gap-3 sm:grid-cols-2">
                <TextField label="عنوان" value={f.title} onChange={(v) => set("title", v)} placeholder="تجهیزات ضروری برای صعود زمستانی" className="sm:col-span-2" />
                <Field label="اسلاگ (نشانی)" hint={f.isNew ? "فارسی یا لاتین، بدون فاصله — با دکمهٔ کنارش از عنوان تولید می‌شود" : "تغییر اسلاگ نشانی صفحه را عوض می‌کند."}>
                  <div className="flex gap-2">
                    <Input
                      value={f.slug}
                      onChange={(e) => set("slug", e.target.value)}
                      placeholder="راهنمای-کفش-کوهنوردی"
                      dir="auto"
                      className="flex-1"
                      aria-label="اسلاگ (نشانی)"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      title="تولید خودکار اسلاگ از عنوان، چکیده یا متن"
                      aria-label="تولید خودکار اسلاگ"
                      className="size-9 shrink-0"
                      onClick={() => {
                        const source =
                          f.title.trim() ||
                          f.excerpt.trim() ||
                          f.content.replace(/<[^>]*>/g, " ").trim();
                        const slug = slugifyFa(source);
                        if (!slug) {
                          toast.error("برای تولید اسلاگ، ابتدا عنوان یا چکیده را پر کنید.");
                          return;
                        }
                        set("slug", slug);
                        toast.success(`اسلاگ تولید شد: ${slug}`);
                      }}
                    >
                      <Wand2 className="size-4" />
                    </Button>
                  </div>
                </Field>
                <div className="flex items-start gap-2">
                  <SelectField
                    label="دسته‌بندی"
                    value={f.kind || "عمومی"}
                    onChange={(v) => set("kind", v)}
                    options={categoryOptions}
                    className="flex-1"
                  />
                  <div className="pt-[26px]">
                    <CategoryManagerButton kind="articles" label="دسته‌بندی" />
                  </div>
                </div>
                {/* نویسنده — مدیر انتخاب می‌کند، ویرایشگر قفل روی خودش */}
                <AuthorPicker
                  value={f.author}
                  authors={authors}
                  lockedName={isAdmin ? undefined : (me?.fullName ?? "")}
                  lockedRole={isAdmin ? undefined : myRole}
                  onChange={(name, role) => {
                    set("author", name);
                    set("authorRole", role);
                  }}
                />
                <NumField label="زمان مطالعه (دقیقه)" value={f.readTime} onChange={(v) => set("readTime", v)} />
                <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-card px-3.5 py-2.5 sm:col-span-2">
                  <div>
                    <p className="text-xs font-bold text-forest-ink">وضعیت انتشار</p>
                    <p className="text-[11px] leading-4 text-smoke">خاموش = پیش‌نویس؛ در سایت عمومی نمایش داده نمی‌شود و امکان پین‌شدن ندارد.</p>
                  </div>
                  <Switch checked={f.published} onCheckedChange={(v) => set("published", v)} aria-label="وضعیت انتشار" />
                </div>
              </div>
            </SectionCard>

            {/* بخش برچسب‌ها — انتخاب از برچسب‌های موجود + ایجاد برچسب تازه در همان تب اطلاعات پایه */}
            <SectionCard title="برچسب‌های مقاله" desc="برچسب‌های این مقاله را از فهرست موجود انتخاب کنید یا برچسب تازه بسازید" icon={Tags}>
              <div className="space-y-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                  <Field label="ایجاد و افزودن برچسب جدید" className="flex-1">
                    <Input
                      value={newTagInput}
                      onChange={(e) => setNewTagInput(e.target.value)}
                      placeholder="نام برچسب — مثال: هم‌هوایی"
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void createAndSelectTag();
                        }
                      }}
                    />
                  </Field>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={creatingTag}
                    onClick={() => void createAndSelectTag()}
                    className="h-9 shrink-0 gap-1.5"
                  >
                    {creatingTag ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
                    ایجاد برچسب
                  </Button>
                </div>

                <div>
                  <p className="mb-2 text-[11px] font-bold text-smoke">برچسب‌های انتخاب‌شده ({toFa(tagList.length)})</p>
                  {tagList.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-line bg-sand/60 px-3 py-3 text-center text-xs text-smoke">
                      هنوز برچسبی برای این مقاله انتخاب نشده است.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {tagList.map((t) => (
                        <span key={t} className="inline-flex items-center gap-1.5 rounded-full bg-sun-tint px-3 py-1 text-xs font-bold text-sun-deep">
                          #{t}
                          <button
                            type="button"
                            aria-label={`حذف برچسب ${t}`}
                            onClick={() => toggleTag(t)}
                            className="text-sun-deep/70 transition-colors hover:text-bad"
                          >
                            <X className="size-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <p className="mb-2 text-[11px] font-bold text-smoke">انتخاب از برچسب‌های موجود</p>
                  {availableTags.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-line bg-sand/50 px-3 py-3 text-center text-xs text-smoke">
                      برچسب ذخیره‌شده‌ای موجود نیست — از کادر بالا برچسب تازه بسازید.
                    </p>
                  ) : (
                    <div className="flex max-h-44 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-line bg-sand/40 p-3">
                      {availableTags.map((t) => {
                        const selected = tagList.includes(t);
                        return (
                          <button
                            key={t}
                            type="button"
                            onClick={() => toggleTag(t)}
                            aria-pressed={selected}
                            className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors ${
                              selected
                                ? "border-forest bg-forest text-white shadow-xs"
                                : "border-line bg-card text-forest-ink hover:border-forest/40 hover:bg-forest-tint"
                            }`}
                          >
                            {selected ? <Check className="size-3 shrink-0" aria-hidden="true" /> : <Tag className="size-3 shrink-0 text-smoke" aria-hidden="true" />}
                            {t}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </SectionCard>
          </div>
        );
    }
  };

  return (
    <>
      <TabbedEditorDialog
        open
        onOpenChange={(o) => {
          if (!o) onClose();
        }}
        title={f.isNew ? (f.kind === "صفحه" ? "صفحه جدید" : "مقاله جدید") : `ویرایش: ${f.title || f.slug}`}
        description="محتوا را در تب‌ها کامل کنید — تغییرها با «ذخیره محتوا» ثبت می‌شود."
        tabs={EDITOR_TABS}
        footer={
          <>
            <Button type="button" onClick={save} disabled={busy} className="min-w-36 gap-2">
              {busy ? <Loader2 className="size-4 animate-spin" /> : null}
              ذخیره محتوا
            </Button>
            <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
              انصراف
            </Button>
          </>
        }
      >
        {renderTab}
      </TabbedEditorDialog>

      <MediaPicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        onPick={(url) => {
          if (typeof url === "string") set("cover", url);
        }}
        title="انتخاب کاور محتوا"
      />

      <AlertDialog open={confirmPublish} onOpenChange={setConfirmPublish}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-forest-ink">انتشار محتوا؟</AlertDialogTitle>
            <AlertDialogDescription>آیا از انتشار این محتوا اطمینان دارید؟</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>انصراف</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                publishArmed.current = true;
                setConfirmPublish(false);
                void save();
              }}
            >
              بله، منتشر کن
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/* ── Pages section — فرم بازطراحی‌شدهٔ صفحات (اطلاعات پایه / متن صفحه / SEO) ──
 * ساختار عین فرم مقالات با تب‌های بالای فرم؛ چکیده بالای متن کامل صفحه قرار
 * می‌گیرد و تب SEO همان کامپوننت مشترک همهٔ محتواهاست. */

/** تب‌های فرم صفحه — مشابه فرم مقالات */
const PAGE_EDITOR_TABS: EditorTabDef[] = [
  { key: "basic", label: "اطلاعات پایه", icon: Info },
  { key: "content", label: "متن صفحه", icon: FileText },
  { key: "seo", label: "SEO", icon: SearchCheck },
];

/** تاریخ شمسی خوانا برای «آخرین بروزرسانی» */
function faUpdatedLabel(iso: string | Date | undefined): string {
  if (!iso) return "هنوز ذخیره نشده";
  const d = typeof iso === "string" ? new Date(iso) : iso;
  if (!Number.isFinite(d.getTime())) return "هنوز ذخیره نشده";
  return faDateParts(d.toISOString())?.yearLabel ?? d.toISOString().slice(0, 10);
}

function StaticPageEditor({
  page,
  initialHtml,
  initialExcerpt,
  initialSlug,
  lastUpdated,
  takenSlugs,
  heroes,
  heroDefaultImage,
  onClose,
}: {
  page: (typeof STATIC_PAGES)[number];
  /** متن فعلی صفحه (یا پیش‌فرض seed) */
  initialHtml: string;
  /** چکیدهٔ فعلی صفحه */
  initialExcerpt: string;
  /** نشانی فعال صفحه هنگام باز شدن دیالوگ */
  initialSlug: string;
  /** تاریخ آخرین ذخیرهٔ واقعی (Setting.updatedAt) */
  lastUpdated?: Date;
  /** نشانی فعال دو صفحهٔ دیگر — برای جلوگیری از تداخل */
  takenSlugs: string[];
  /** پیکربندی هیروی ذخیره‌شدهٔ همهٔ صفحات — برای ادغام امن تغییرات تصویر هیرو */
  heroes: Record<string, PageHeroItem>;
  /** تصویر پیش‌فرض هیروی همین صفحه */
  heroDefaultImage: string;
  onClose: () => void;
}) {
  const [f, setF] = useState({ html: initialHtml, excerpt: initialExcerpt, slug: initialSlug });
  /* تصویر هدر صفحه — از پیکربندی فعلی همان صفحه شروع می‌شود (خواستهٔ کاربر:
   * صفحات موجود، همان عکسی که الان دارند به‌عنوان پیش‌فرض) */
  const [hero, setHero] = useState<HeroImageValue>(() => {
    const item = heroes[page.seed];
    return item ? { image: item.image, imageAlt: item.imageAlt, imageFocus: item.imageFocus } : { ...EMPTY_HERO_IMAGE };
  });
  const [busy, setBusy] = useState(false);
  /* تنظیمات سئو (تب SEO) — contentType=page؛ contentId = کلید about/terms/privacy */
  const [seo, setSeo] = useState<SeoData>(EMPTY_SEO);
  const seoRecord = useSeoRecord("page", page.seed);
  // الگوی رسمی React «تنظیم state هنگام رسیدن دادهٔ جدید» — بدون افکت
  const [lastSeo, setLastSeo] = useState<SeoData | null>(null);
  if (seoRecord.seo && seoRecord.seo !== lastSeo) {
    setLastSeo(seoRecord.seo);
    setSeo(seoRecord.seo);
  }

  const save = async () => {
    const isFixed = Boolean(page.fixedSlug);
    const cleanSlug = isFixed ? (page.fixedSlug as string) : sanitizeSlug(f.slug);
    if (!isFixed && !cleanSlug) {
      toast.error("نشانی صفحه الزامی است — فقط حروف لاتین، عدد و خط تیره.");
      return;
    }
    if (!isFixed && (RESERVED_TOP_SLUGS as readonly string[]).includes(cleanSlug)) {
      toast.error(`نشانی «${cleanSlug}» برای بخش‌های اصلی سایت رزرو شده است؛ عبارت دیگری انتخاب کنید.`);
      return;
    }
    if (!isFixed && takenSlugs.includes(cleanSlug)) {
      toast.error(`نشانی «${cleanSlug}» برای صفحهٔ دیگری ثبت شده است.`);
      return;
    }
    setBusy(true);
    /* تصویر هیرو فقط برای همین صفحه به‌صورت وصله ارسال می‌شود و سرور با
     * مقدار ذخیره‌شده ادغام می‌کند — هیروی صفحات دیگر و فیلدهای متنی
     * (از «سفارشی‌سازی سایت ← هیرو صفحات») هرگز پاک نمی‌شوند (رفع باگ
     * پاک‌شدن pageHeroes با state کهنهٔ کلاینت). */
    const res = await adminApi("/api/admin/settings", {
      method: "PUT",
      body: {
        [page.key]: f.html,
        [page.excerptKey]: f.excerpt.trim(),
        ...(page.slugKey ? { [page.slugKey]: cleanSlug } : {}),
        pageHeroPatch: JSON.stringify({
          page: page.seed,
          image: hero.image.trim(),
          imageAlt: hero.imageAlt.trim(),
          imageFocus: hero.imageFocus.trim(),
        }),
      },
    });
    if (!res) {
      setBusy(false);
      return;
    }
    // تنظیمات سئو — مدل مشترک با همان کلید صفحه
    const seoRes = await adminApi("/api/admin/seo", {
      method: "PUT",
      body: { contentType: "page", contentId: page.seed, ...seo },
    });
    setBusy(false);
    if (!seoRes) return;
    refreshSettings(); // لینک‌ها و روتینگ سایت عمومی بدون ریلود به‌روز شوند
    toast.success(
      cleanSlug === initialSlug
        ? `صفحهٔ «${page.title}» ذخیره شد.`
        : `صفحهٔ «${page.title}» ذخیره شد — نشانی جدید: /${cleanSlug}`
    );
    onClose();
  };

  const renderTab = (active: string) => {
    switch (active) {
      case "content":
        return (
          <SectionCard title="چکیده و متن صفحه" desc="چکیده برای نمایش خلاصه و توضیح پیش‌فرض موتورهای جست‌وجو؛ متن کامل پایین آن" icon={FileText}>
            <div className="space-y-3">
              <Field label="چکیده" hint="خلاصهٔ کوتاه صفحه — خالی = خودکار از ابتدای متن کامل ساخته می‌شود.">
                <Textarea
                  rows={3}
                  value={f.excerpt}
                  onChange={(e) => setF((p) => ({ ...p, excerpt: e.target.value }))}
                  placeholder={`چکیده‌ای دو سه جمله‌ای از «${page.title}»…`}
                  maxLength={400}
                />
              </Field>
              <Field label="متن کامل صفحه" hint="ویرایشگر کامل با قالب‌بندی، تصویر و جدول.">
                <RichTextEditor
                  key={page.key}
                  value={f.html}
                  onChange={(html) => setF((p) => ({ ...p, html }))}
                  minHeight={340}
                  placeholder={`متن صفحهٔ ${page.title}…`}
                />
              </Field>
            </div>
          </SectionCard>
        );

      case "seo":
        return (
          <SeoTab
            contentType="page"
            contentId={page.seed}
            value={seo}
            onChange={setSeo}
            fallbackTitle={page.title}
            fallbackDesc={f.excerpt}
            slug={f.slug}
            contentHtml={f.html}
            published
            pathPrefix=""
          />
        );

      /* basic */
      default:
        return (
          <div className="space-y-4">
            <SectionCard title="اطلاعات صفحه" desc="عنوان، نشانی و وضعیت صفحه" icon={FileCode2}>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="عنوان صفحه" hint="عنوان صفحات اصلی سایت ثابت است — عنوان هیرو از «سفارشی‌سازی سایت ← هیرو صفحات» قابل ویرایش است.">
                  <Input value={page.title} readOnly disabled aria-label="عنوان صفحه (ثابت)" />
                </Field>
                {page.fixedSlug ? (
                  /* نشانی ثابت — صفحهٔ تماس از روتینگ اصلی سایت می‌آید و تغییرنشانی ندارد */
                  <Field label="نشانی صفحه" hint="نشانی صفحهٔ تماس ثابت است و از بخش اصلی سایت می‌آید؛ از منو و فوتر به آن لینک می‌شود.">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-bold text-smoke" dir="ltr">/</span>
                      <Input value={page.fixedSlug} readOnly disabled dir="ltr" className="flex-1 text-left" aria-label="نشانی صفحه (ثابت)" />
                    </div>
                  </Field>
                ) : (
                  <Field label="نشانی صفحه" hint="فارسی یا لاتین، عدد و خط تیره — لینک‌های هدر و فوتر خودکار به‌روز می‌شوند و نشانی قبلی به‌صورت ریدایرکت دائمی به نشانی جدید می‌رود.">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-bold text-smoke" dir="ltr">/</span>
                      <Input
                        value={f.slug}
                        onChange={(e) => setF((p) => ({ ...p, slug: e.target.value }))}
                        placeholder={page.seed}
                        dir="ltr"
                        className="flex-1 text-left"
                        aria-label="نشانی صفحه"
                      />
                    </div>
                  </Field>
                )}
                {/* صفحات ایستا همیشه فعال‌اند — از منو و فوتر سایت به آن‌ها لینک می‌شود */}
                <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-card px-3.5 py-2.5 sm:col-span-2">
                  <div>
                    <p className="text-xs font-bold text-forest-ink">وضعیت انتشار</p>
                    <p className="text-[11px] leading-4 text-smoke">صفحات اصلی سایت همیشه منتشر هستند و غیرفعال‌شدن ندارند.</p>
                  </div>
                  <Switch checked disabled aria-label="وضعیت انتشار (همیشه فعال)" />
                </div>
                <div className="rounded-xl border border-line bg-sand/50 px-3.5 py-2.5 sm:col-span-2">
                  <p className="text-xs font-bold text-forest-ink">آخرین بروزرسانی</p>
                  <p className="mt-0.5 text-[11px] leading-5 text-smoke">
                    {faUpdatedLabel(lastUpdated)} — این تاریخ با هر ذخیرهٔ تغییرات مهم، خودکار به‌روز می‌شود.
                  </p>
                </div>
              </div>
              {page.seed === "contact" ? (
                <p className="mt-3 rounded-xl border border-dashed border-line bg-sand/50 px-3.5 py-2.5 text-[11px] leading-5 text-smoke">
                  متن این صفحه در بخش «پرسش‌های پرتکرار» صفحهٔ تماس نمایش داده می‌شود؛ فرم ارسال پیام و راه‌های ارتباطی بالای همان صفحه ثابت‌اند و از «تنظیمات سایت» تغذیه می‌شوند.
                </p>
              ) : null}
            </SectionCard>

            {/* تصویر هدر (هیرو) صفحه — خواستهٔ کاربر: در اطلاعات پایهٔ همهٔ فرم‌های صفحه */}
            <PageHeroField value={hero} defaultImage={heroDefaultImage} onChange={setHero} />
          </div>
        );
    }
  };

  return (
    <TabbedEditorDialog
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={`ویرایش صفحهٔ «${page.title}»`}
      description="صفحه را در تب‌ها کامل کنید — تغییرها با «ذخیره صفحه» ثبت می‌شود."
      tabs={PAGE_EDITOR_TABS}
      footer={
        <>
          <Button type="button" onClick={() => void save()} disabled={busy} className="min-w-36 gap-2">
            {busy ? <Loader2 className="size-4 animate-spin" /> : null}
            ذخیره صفحه
          </Button>
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
            انصراف
          </Button>
        </>
      }
    >
      {renderTab}
    </TabbedEditorDialog>
  );
}

/** شناسهٔ تازه برای صفحات دستی */
const newCustomId = (): string =>
  typeof globalThis.crypto?.randomUUID === "function"
    ? globalThis.crypto.randomUUID()
    : `cp-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/* ── دیالوگ افزودن/ویرایش صفحهٔ دستی — تب‌دار: اطلاعات پایه / متن صفحه / SEO ── */

function CustomPageEditor({
  initial,
  takenSlugs,
  heroes,
  heroDefaultImage,
  onClose,
  onSave,
}: {
  /** null = افزودن صفحهٔ جدید */
  initial: CustomPage | null;
  /** نشانی‌های اشغال‌شده (صفحات ایستا + بقیهٔ صفحات دستی) */
  takenSlugs: string[];
  /** پیکربندی هیروی ذخیره‌شدهٔ همهٔ صفحات — برای پیش‌فرض تصویر هدر همین صفحه */
  heroes: Record<string, PageHeroItem>;
  /** تصویر پیش‌فرض هیروی صفحات دستی */
  heroDefaultImage: string;
  onClose: () => void;
  /** ذخیرهٔ صفحه + تنظیمات سئو + تصویر هیرو (بعد از ساخت id نهایی) */
  onSave: (page: CustomPage, seo: SeoData, hero: HeroImageValue) => void;
}) {
  const [f, setF] = useState({
    title: initial?.title ?? "",
    slug: initial?.slug ?? "",
    excerpt: initial?.excerpt ?? "",
    html: initial?.html ?? "",
    published: initial?.published !== false,
  });
  /* تصویر هدر صفحهٔ دستی — از پیکربندی فعلی همان صفحه (custom:{id}) شروع می‌شود */
  const [hero, setHero] = useState<HeroImageValue>(() => {
    const item = initial ? heroes[`custom:${initial.id}`] : undefined;
    return item ? { image: item.image, imageAlt: item.imageAlt, imageFocus: item.imageFocus } : { ...EMPTY_HERO_IMAGE };
  });
  const [busy, setBusy] = useState(false);
  /* تنظیمات سئو (تب SEO) — contentType=page؛ contentId = شناسهٔ صفحهٔ دستی */
  const [seo, setSeo] = useState<SeoData>(EMPTY_SEO);
  const seoRecord = useSeoRecord("page", initial?.id ?? null);
  // الگوی رسمی React «تنظیم state هنگام رسیدن دادهٔ جدید» — بدون افکت
  const [lastSeo, setLastSeo] = useState<SeoData | null>(null);
  if (seoRecord.seo && seoRecord.seo !== lastSeo) {
    setLastSeo(seoRecord.seo);
    setSeo(seoRecord.seo);
  }

  const save = () => {
    const cleanTitle = f.title.trim();
    if (!cleanTitle) {
      toast.error("عنوان صفحه الزامی است.");
      return;
    }
    const cleanSlug = sanitizeSlug(f.slug);
    if (!cleanSlug) {
      toast.error("نشانی صفحه الزامی است — فقط حروف لاتین، عدد و خط تیره.");
      return;
    }
    if ((RESERVED_TOP_SLUGS as readonly string[]).includes(cleanSlug)) {
      toast.error(`نشانی «${cleanSlug}» برای بخش‌های اصلی سایت رزرو شده است؛ عبارت دیگری انتخاب کنید.`);
      return;
    }
    if (takenSlugs.includes(cleanSlug)) {
      toast.error(`نشانی «${cleanSlug}» برای صفحهٔ دیگری ثبت شده است.`);
      return;
    }
    setBusy(true);
    onSave(
      {
        id: initial?.id || newCustomId(),
        title: cleanTitle.slice(0, 120),
        slug: cleanSlug,
        html: f.html,
        excerpt: f.excerpt.trim(),
        published: f.published,
        // تاریخ بروزرسانی خودکار هنگام ذخیرهٔ تغییرات مهم صفحه
        updatedAt: new Date().toISOString(),
      },
      seo,
      { image: hero.image.trim(), imageAlt: hero.imageAlt.trim(), imageFocus: hero.imageFocus.trim() }
    );
  };

  const renderTab = (active: string) => {
    switch (active) {
      case "content":
        return (
          <SectionCard title="چکیده و متن صفحه" desc="چکیده برای نمایش خلاصه و توضیح پیش‌فرض موتورهای جست‌وجو؛ متن کامل پایین آن" icon={FileText}>
            <div className="space-y-3">
              <Field label="چکیده" hint="خلاصهٔ کوتاه صفحه — خالی = خودکار از ابتدای متن کامل ساخته می‌شود.">
                <Textarea
                  rows={3}
                  value={f.excerpt}
                  onChange={(e) => setF((p) => ({ ...p, excerpt: e.target.value }))}
                  placeholder="چکیده‌ای دو سه جمله‌ای از صفحه…"
                  maxLength={400}
                />
              </Field>
              <Field label="متن کامل صفحه" hint="ویرایشگر کامل با قالب‌بندی، تصویر و جدول.">
                <RichTextEditor
                  key={initial?.id ?? "new"}
                  value={f.html}
                  onChange={(html) => setF((p) => ({ ...p, html }))}
                  minHeight={340}
                  placeholder="متن صفحه را با ویرایشگر کامل (تیتر، تصویر، جدول و…) بنویسید…"
                />
              </Field>
            </div>
          </SectionCard>
        );

      case "seo":
        return (
          <SeoTab
            contentType="page"
            contentId={initial?.id ?? null}
            value={seo}
            onChange={setSeo}
            fallbackTitle={f.title}
            fallbackDesc={f.excerpt}
            slug={f.slug}
            contentHtml={f.html}
            published={f.published}
            pathPrefix=""
          />
        );

      /* basic */
      default:
        return (
          <div className="space-y-4">
            <SectionCard title="اطلاعات صفحه" desc="عنوان، نشانی و وضعیت صفحه" icon={FileCode2}>
              <div className="grid gap-3 sm:grid-cols-2">
                <TextField label="عنوان صفحه" value={f.title} onChange={(v) => setF((p) => ({ ...p, title: v }))} placeholder="مثلاً تجهیزات لازم برای صعود" className="sm:col-span-2" />
                <Field label="نشانی صفحه" hint="فارسی یا لاتین، عدد و خط تیره — دستی وارد می‌شود؛ با تغییر آن، نشانی قبلی ریدایرکت دائمی می‌شود.">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-bold text-smoke" dir="ltr">/</span>
                    <Input
                      value={f.slug}
                      onChange={(e) => setF((p) => ({ ...p, slug: e.target.value }))}
                      placeholder="my-page یا صفحهٔ-من"
                      dir="ltr"
                      className="flex-1 text-left"
                      aria-label="نشانی صفحه"
                    />
                  </div>
                </Field>
                <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-card px-3.5 py-2.5">
                  <div>
                    <p className="text-xs font-bold text-forest-ink">وضعیت انتشار</p>
                    <p className="text-[11px] leading-4 text-smoke">خاموش = پیش‌نویس؛ در سایت عمومی و نقشهٔ سایت نمایش داده نمی‌شود.</p>
                  </div>
                  <Switch checked={f.published} onCheckedChange={(v) => setF((p) => ({ ...p, published: v }))} aria-label="وضعیت انتشار" />
                </div>
                <div className="rounded-xl border border-line bg-sand/50 px-3.5 py-2.5 sm:col-span-2">
                  <p className="text-xs font-bold text-forest-ink">آخرین بروزرسانی</p>
                  <p className="mt-0.5 text-[11px] leading-5 text-smoke">
                    {initial?.updatedAt ? faUpdatedLabel(initial.updatedAt) : "صفحهٔ جدید — با اولین ذخیره ثبت می‌شود"} — این تاریخ با هر ذخیرهٔ تغییرات مهم، خودکار به‌روز می‌شود.
                  </p>
                </div>
              </div>
            </SectionCard>

            {/* تصویر هدر (هیرو) صفحه — در اطلاعات پایهٔ فرم ایجاد/ویرایش هر صفحه */}
            <PageHeroField value={hero} defaultImage={heroDefaultImage} onChange={setHero} />
          </div>
        );
    }
  };

  return (
    <TabbedEditorDialog
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={initial ? `ویرایش صفحهٔ «${initial.title}»` : "افزودن صفحهٔ جدید"}
      description="صفحه در سایت با نشانی واردشده باز می‌شود، در «هیرو صفحات» (سفارشی‌سازی سایت) ظاهر می‌شود و در ویرایش هدر هم قابل انتخاب است."
      tabs={PAGE_EDITOR_TABS}
      footer={
        <>
          <Button type="button" onClick={save} disabled={busy} className="min-w-36 gap-2">
            {busy ? <Loader2 className="size-4 animate-spin" /> : null}
            ذخیره صفحه
          </Button>
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
            انصراف
          </Button>
        </>
      }
    >
      {renderTab}
    </TabbedEditorDialog>
  );
}

function PagesSection() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<(typeof STATIC_PAGES)[number] | null>(null);
  // صفحات دستی — null = بسته؛ { page: null } = افزودن جدید
  const [customEditing, setCustomEditing] = useState<{ page: CustomPage | null } | null>(null);

  const { data: settingsData, isPending: settingsPending, error: settingsError, refetch: refetchSettings } = useQuery({
    queryKey: ["admin-settings"],
    queryFn: () =>
      adminApi<{ settings: SiteSettings; pageUpdatedAt?: Record<string, string | null> }>("/api/admin/settings"),
  });
  const settings = settingsData?.settings;
  // تاریخ آخرین ذخیرهٔ صفحات ایستا — از همان پاس تنظیمات
  const pageUpdatedAt = settingsData?.pageUpdatedAt ?? {};
  // صفحات دستی ذخیره‌شده — از تنظیمات سایت (JSON)
  const customs = parseCustomPages(settings?.customPages);
  // پیکربندی هیروی صفحات — تصویر هدر هر صفحه از همین‌جا و از فرم همین تب ویرایش می‌شود
  const heroes = parsePageHeroes(settings?.pageHeroes);
  /* تعریف هیرو حتی پیش از بارگذاری تنظیمات با پیش‌فرض‌های سایت ساخته می‌شود
   * تا فرم ویرایش صفحه همیشه تصویر پیش‌فرض را نشان دهد (رفع باگ «عکس پیش‌فرض
   * نبود» وقتی تنظیمات هنوز نرسیده بود). */
  const heroDefs = pageHeroDefs(settings ?? SITE_SETTINGS_DEFAULTS);
  /** تصویر پیش‌فرض هیروی هر صفحهٔ ایستا — همان عکسی که الان در سایت دارد (خواستهٔ کاربر) */
  const heroImageOf = (seed: string) => heroDefs.find((d) => d.key === seed)?.image ?? "";
  const customHeroDefault = IMAGES.reports.damavandGroup;
  /** اسلاگ فعال هر صفحهٔ ایستا — تماس نشانی ثابت دارد */
  const slugOf = (p: (typeof STATIC_PAGES)[number]) =>
    p.fixedSlug ?? (settings ? staticPageSlug(settings, p.seed as "about" | "terms" | "privacy") : p.seed);
  const staticSlugs = STATIC_PAGES.map((x) => slugOf(x));
  const takenByCustoms = customs.map((c) => c.slug);

  /** ذخیرهٔ صفحهٔ دستی (افزودن یا ویرایش) — کل فهرست + وصلهٔ هیرو در تنظیمات + سئو */
  const saveCustomPage = async (page: CustomPage, seo: SeoData, hero: HeroImageValue) => {
    const exists = customs.some((c) => c.id === page.id);
    const next = exists
      ? customs.map((c) => (c.id === page.id ? page : c))
      : [...customs, page].slice(0, MAX_CUSTOM_PAGES);
    /* وصلهٔ امن هیرو — فقط فیلدهای تصویر همین صفحه؛ سرور با مقدار ذخیره‌شده
     * ادغام می‌کند تا فیلدهای متنی و هیروی صفحات دیگر حفظ شوند. */
    const res = await adminApi("/api/admin/settings", {
      method: "PUT",
      body: {
        customPages: JSON.stringify(next),
        pageHeroPatch: JSON.stringify({
          page: `custom:${page.id}`,
          image: hero.image.trim(),
          imageAlt: hero.imageAlt.trim(),
          imageFocus: hero.imageFocus.trim(),
        }),
      },
    });
    if (!res) return;
    // تنظیمات سئو — مدل مشترک همهٔ محتواها (contentType=page)
    const seoRes = await adminApi("/api/admin/seo", {
      method: "PUT",
      body: { contentType: "page", contentId: page.id, ...seo },
    });
    if (!seoRes) return;
    refreshSettings(); // روتینگ سایت عمومی بدون ریلود به‌روز شود
    void qc.invalidateQueries({ queryKey: ["admin-settings"] });
    toast.success(exists ? `صفحهٔ «${page.title}» ذخیره شد.` : `صفحهٔ «${page.title}» ساخته شد — نشانی: /${page.slug}`);
    setCustomEditing(null);
  };

  /** حذف صفحهٔ دستی — رکورد سئو و هیروی آن هم پاک می‌شود تا دادهٔ یتیم نماند */
  const removeCustomPage = async (page: CustomPage) => {
    const next = customs.filter((c) => c.id !== page.id);
    const res = await adminApi("/api/admin/settings", {
      method: "PUT",
      body: {
        customPages: JSON.stringify(next),
        pageHeroPatch: JSON.stringify({ page: `custom:${page.id}`, image: "", imageAlt: "", imageFocus: "", remove: true }),
      },
    });
    if (!res) return;
    void adminApi(`/api/admin/seo?contentType=page&contentId=${encodeURIComponent(page.id)}`, { method: "DELETE" });
    refreshSettings();
    void qc.invalidateQueries({ queryKey: ["admin-settings"] });
    toast.success(`صفحهٔ «${page.title}» حذف شد.`);
  };

  return (
    <div className="space-y-3">
      <p className="rounded-xl border border-dashed border-line bg-sand/50 px-4 py-3 text-xs leading-6 text-smoke">
        محتوای هر صفحه را با ویرایشگر کامل (تیتر، تصویر، جدول و…) بنویسید و ذخیره کنید؛ ادیتور دقیقاً همان متنی را
        نشان می‌دهد که در صفحهٔ عمومی دیده می‌شود و تصویر هدر (هیرو) هر صفحه هم از تب «اطلاعات پایهٔ» همان
        صفحه قابل تعویض و کادربندی است — صفحاتی که عکس دارند، همان عکس فعلی‌شان پیش‌فرض است.
      </p>
      {/* وضعیت بارگذاری تنظیمات — صفحات دستی و تاریخ‌ها از تنظیمات می‌آیند؛
          خطای موقت (مثلاً هنگام کامپایل سرور dev) نباید بی‌صدا «فقط صفحات ثابت»
          نشان دهد؛ نوار راهنما با دکمهٔ تلاش مجدد (رفع باگ گزارش‌شده). */}
      {settingsError && !settings ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-bad/40 bg-bad/5 px-4 py-3 text-xs leading-6 text-smoke">
          <span>بارگذاری تنظیمات سایت ناموفق بود — صفحات دستی و تاریخ آخرین ذخیره دیده نمی‌شوند.</span>
          <Button size="sm" variant="outline" className="gap-1.5" onClick={() => void refetchSettings()}>
            <RotateCcw className="size-3.5" />
            تلاش مجدد
          </Button>
        </div>
      ) : settingsPending && !settings ? (
        <div className="flex items-center gap-2 rounded-xl border border-dashed border-line bg-sand/50 px-4 py-3 text-xs text-smoke">
          <Loader2 className="size-4 animate-spin text-forest" />
          در حال بارگذاری صفحات دستی و تنظیمات…
        </div>
      ) : null}
      {/* افزودن صفحهٔ دستی — نشانی دستی + محتوای کامل (خواستهٔ کاربر) */}
      <div className="flex justify-end">
        <Button size="sm" className="gap-1.5" onClick={() => setCustomEditing({ page: null })}>
          <Plus className="size-4" />
          افزودن صفحهٔ جدید
        </Button>
      </div>
      {customs.map((c) => {
        const heroImg = heroes[`custom:${c.id}`]?.image || "";
        return (
        <div key={c.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-dashed border-forest/40 bg-card p-4 shadow-card">
          {heroImg ? (
            <img src={thumbSrc(heroImg)} alt="" className="size-11 shrink-0 rounded-xl border border-line object-cover" loading="lazy" />
          ) : (
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-sun-tint text-sun-deep">
              <FileCode2 className="size-5" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="font-bold text-forest-ink">
              {c.title}
              {c.published === false ? (
                <span className="mr-2 inline-flex items-center rounded-full bg-ink/8 px-2 py-0.5 text-[10px] font-bold text-smoke">
                  پیش‌نویس
                </span>
              ) : null}
            </p>
            <p className="text-xs text-smoke">صفحهٔ دستی — تصویر هدر و متن آن از همین‌جا ویرایش می‌شود.</p>
            <p className="mt-0.5 text-[11px] font-bold text-smoke" dir="ltr">/{c.slug}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setCustomEditing({ page: { ...c } })}>
              <Pencil className="size-3.5" />
              ویرایش صفحه
            </Button>
            <DeleteButton
              title="حذف صفحه"
              message={`صفحهٔ «${c.title}» برای همیشه حذف می‌شود. مطمئنید؟`}
              onConfirm={() => void removeCustomPage(c)}
            />
          </div>
        </div>
        );
      })}
      {STATIC_PAGES.map((p) => {
        const slug = slugOf(p);
        return (
          <div key={p.key} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-card p-4 shadow-card">
            {/* صفحات ایستا همیشه آیکون آبی دارند — تصویر بندانگشتی جای آیکون نمی‌گیرد (خواستهٔ کاربر) */}
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-forest-tint text-forest-ink">
              <FileCode2 className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-bold text-forest-ink">{p.title}</p>
              <p className="text-xs text-smoke">{p.desc}</p>
              <p className="mt-0.5 text-[11px] font-bold text-smoke" dir="ltr">
                /{slug}
              </p>
            </div>
            <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setEditing(p)}>
              <Pencil className="size-3.5" />
              ویرایش صفحه
            </Button>
          </div>
        );
      })}

      {customEditing ? (
        <CustomPageEditor
          key={customEditing.page?.id ?? "new"}
          initial={customEditing.page}
          heroes={heroes}
          heroDefaultImage={customHeroDefault}
          takenSlugs={[...staticSlugs, ...takenByCustoms.filter((sl) => sl !== customEditing.page?.slug)]}
          onClose={() => setCustomEditing(null)}
          onSave={(page, seo, hero) => void saveCustomPage(page, seo, hero)}
        />
      ) : null}
      {editing ? (
        <StaticPageEditor
          key={editing.key}
          page={editing}
          heroes={heroes}
          heroDefaultImage={heroImageOf(editing.seed)}
          initialHtml={(settings?.[editing.key] ?? "").trim() || PAGE_SEEDS[editing.seed]}
          initialExcerpt={settings?.[editing.excerptKey] ?? ""}
          initialSlug={slugOf(editing)}
          lastUpdated={pageUpdatedAt[editing.key] ? new Date(pageUpdatedAt[editing.key] as string) : undefined}
          takenSlugs={STATIC_PAGES.filter((x) => x.key !== editing.key).map((x) => slugOf(x))}
          onClose={() => {
            setEditing(null);
            void qc.invalidateQueries({ queryKey: ["admin-settings"] });
          }}
        />
      ) : null}
    </div>
  );
}

/* ── List section ── */

const PAGE_SIZE = 15;

export function ArticlesSection() {
  const [section, setSection] = useState<"articles" | "pages">("articles");
  const [editorOpen, setEditorOpen] = useState(false);
  const [form, setForm] = useState<ArticleForm>(() => emptyForm("عمومی"));
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const qc = useQueryClient();
  const me = useAuth((s) => s.user);

  const { data: items, isPending, refetch } = useQuery({
    queryKey: ["admin-articles"],
    queryFn: () => adminApi<{ items: ArticleRow[] }>("/api/admin/articles").then((d) => d?.items ?? []),
  });

  const { data: settingsData } = useQuery({
    queryKey: ["admin-settings"],
    queryFn: () => adminApi<{ settings: SiteSettings }>("/api/admin/settings"),
  });
  const headerSlug = settingsData?.settings?.articleHeader ?? "";

  const openNew = (kind: string) => {
    const f = emptyForm(kind);
    // نویسندهٔ پیش‌فرض محتوای جدید — کاربر واردشده (ادمین بعداً می‌تواند تغییرش دهد)
    f.author = me?.fullName ?? "";
    f.authorRole = me?.label?.trim() || authorRoleFor(me?.role, me?.teamRole);
    setForm(f);
    setEditorOpen(true);
  };
  const openEdit = (a: ArticleRow) => {
    setForm(toForm(a));
    setEditorOpen(true);
  };

  /** کلون — رونوشت با عنوان «(کپی)»، بدون انتشار و بدون اسلاگ (پس از باز کردن و ذخیره ساخته می‌شود) */
  const openClone = (a: ArticleRow) => {
    const base = toForm(a);
    setForm({
      ...base,
      slug: "",
      origSlug: "",
      isNew: true,
      title: `${a.title} (کپی)`,
      published: false,
    });
    setEditorOpen(true);
  };

  const remove = async (a: ArticleRow) => {
    const res = await adminApi(`/api/admin/articles?id=${encodeURIComponent(a.slug)}`, { method: "DELETE" });
    if (!res) return;
    // رکورد سئوی مقاله هم پاک شود تا دادهٔ یتیم نماند (مدل مشترک SeoMeta)
    void adminApi(`/api/admin/seo?contentType=article&contentId=${encodeURIComponent(a.slug)}`, { method: "DELETE" });
    toast.success(`«${a.title}» حذف شد.`);
    void refetch();
  };

  /** مقالهٔ پین‌شده — فقط یک مقاله می‌تواند پین باشد؛ انتخاب در Settings ذخیره می‌شود */
  const setHeader = async (a: ArticleRow) => {
    // مقالهٔ منتشرنشده امکان پین‌شدن ندارد
    if (a.published === false) {
      toast.error("مقالهٔ منتشرنشده را نمی‌توان پین کرد — ابتدا آن را منتشر کنید.");
      return;
    }
    const res = await adminApi("/api/admin/settings", { method: "PUT", body: { articleHeader: a.slug } });
    if (!res) return;
    toast.success("وضعیت پین مقاله به‌روزرسانی شد.");
    void qc.invalidateQueries({ queryKey: ["admin-settings"] });
  };

  /** برداشتن پین مقاله */
  const clearHeader = async () => {
    const res = await adminApi("/api/admin/settings", { method: "PUT", body: { articleHeader: "" } });
    if (!res) return;
    toast.success("پین مقاله برداشته شد.");
    void qc.invalidateQueries({ queryKey: ["admin-settings"] });
  };

  /* جستجو + صفحه‌بندی سمت کلاینت */
  const needle = query.trim();
  const filtered = useMemo(
    () =>
      (items ?? []).filter((a) =>
        !needle
          ? true
          : [a.title, a.slug, a.author, a.kind].some((v) => String(v ?? "").includes(needle))
      ),
    [items, needle]
  );
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageRows = filtered.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  if (isPending || !items) return <AdminLoading />;

  return (
    <div className="rounded-2xl border border-line bg-card shadow-card">
      {/* زیرتب مقالات / صفحات */}
      <div className="flex gap-1 border-b border-line px-4 pt-3">
        {(
          [
            { key: "articles", label: "مقالات", icon: Newspaper },
            { key: "pages", label: "صفحات", icon: FileCode2 },
          ] as const
        ).map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setSection(key)}
            aria-selected={section === key}
            role="tab"
            className={`flex items-center gap-1.5 rounded-t-lg border border-b-0 px-4 py-2 text-xs font-bold transition-colors ${
              section === key
                ? "border-line bg-sand text-forest-ink"
                : "border-transparent text-smoke hover:text-forest-ink"
            }`}
          >
            <Icon className="size-4" />
            {label}
          </button>
        ))}
      </div>

      {section === "pages" ? (
        <div className="p-4">
          <PagesSection />
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5">
            <p className="text-sm font-extrabold text-forest-ink">
              {toFa(filtered.length)} مقاله ثبت شده
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {/* جستجو */}
              <div className="relative">
                <Search className="absolute right-3 top-1/2 size-4 -translate-y-1/2 text-smoke" />
                <Input
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(0);
                  }}
                  placeholder="جستجوی عنوان، نشانی یا نویسنده…"
                  aria-label="جستجوی مقالات"
                  className="h-9 w-52 pr-9 text-xs"
                />
              </div>
              <Button size="sm" className="gap-1.5" onClick={() => openNew("عمومی")}>
                <Plus className="size-4" />
                مقاله جدید
              </Button>
            </div>
          </div>

          {filtered.length === 0 ? (
            <EmptyHint
              icon={Newspaper}
              title={needle ? "مقاله‌ای با این جستجو یافت نشد." : "هنوز مقاله‌ای منتشر نشده است."}
              desc={needle ? "عبارت دیگری را امتحان کنید." : "اولین مقاله را بسازید."}
            />
          ) : (
            <div className="scrollbar-slim overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-line bg-sand/50 hover:bg-transparent">
                    <TableHead className="w-10 px-2 text-center" title="پین کردن">
                      <Pin className="mx-auto size-4 text-smoke" aria-label="پین کردن" />
                    </TableHead>
                    <TableHead className="text-right">عنوان</TableHead>
                    <TableHead className="text-right">نویسنده</TableHead>
                    <TableHead className="text-center">بازخورد</TableHead>
                    <TableHead className="text-center">عملیات</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pageRows.map((a) => (
                    <TableRow key={a.slug} className="border-line">
                      <TableCell className="px-2 text-center">
                        <input
                          type="radio"
                          name="article-header"
                          checked={headerSlug === a.slug}
                          disabled={a.published === false}
                          onChange={() => void setHeader(a)}
                          title={a.published === false ? "مقالهٔ منتشرنشده امکان پین‌شدن ندارد" : "پین کردن این مقاله"}
                          aria-label={`پین کردن «${a.title}»`}
                          className="size-4 cursor-pointer accent-forest disabled:cursor-not-allowed disabled:opacity-40"
                        />
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2.5">
                          {a.cover ? (
                            <img
                              src={thumbSrc(a.cover)}
                              alt=""
                              loading="lazy"
                              className="size-10 shrink-0 rounded-lg border border-line object-cover"
                            />
                          ) : (
                            <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-line bg-forest-tint text-forest">
                              <Newspaper className="size-4" />
                            </span>
                          )}
                          <div className="min-w-0">
                            <p className="text-[13px] font-semibold leading-6 text-forest-ink">
                              {a.title}
                              {headerSlug === a.slug ? (
                                <span className="mr-2 inline-flex items-center gap-1 rounded-full bg-sun-tint px-2 py-0.5 text-[10px] font-bold text-sun-deep">
                                  <Pin className="size-3" />
                                  پین شده
                                </span>
                              ) : null}
                              {a.published === false ? (
                                <span className="mr-2 inline-flex items-center rounded-full bg-ink/8 px-2 py-0.5 text-[10px] font-bold text-smoke">
                                  پیش‌نویس
                                </span>
                              ) : null}
                            </p>
                            <p className="text-[11px] text-smoke">
                              /{a.slug}
                              {a.kind ? ` · ${a.kind}` : ""}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-smoke">{a.author || "—"}</TableCell>
                      <TableCell>
                        <div
                          className="flex items-center justify-center gap-2 text-xs"
                          title={`بازخورد: ${toFa(a.feedbackUp ?? 0)} رأی مثبت و ${toFa(a.feedbackDown ?? 0)} رأی منفی`}
                        >
                          <span className="inline-flex items-center gap-1 rounded-full bg-ok-tint px-2 py-0.5 font-bold text-ok">
                            <ThumbsUp className="size-3.5" aria-hidden="true" />
                            {toFa(a.feedbackUp ?? 0)}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-bad-tint px-2 py-0.5 font-bold text-bad">
                            <ThumbsDown className="size-3.5" aria-hidden="true" />
                            {toFa(a.feedbackDown ?? 0)}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-center gap-0.5">
                          <MiniIconBtn icon={Pencil} title="ویرایش" onClick={() => openEdit(a)} />
                          <MiniIconBtn icon={Copy} title="کلون (کپی) محتوا" onClick={() => openClone(a)} />
                          {headerSlug === a.slug ? (
                            <MiniIconBtn icon={PinOff} tone="danger" title="حذف پین" onClick={() => void clearHeader()} />
                          ) : null}
                          <DeleteButton onConfirm={() => void remove(a)} message={`«${a.title}» برای همیشه حذف می‌شود. مطمئنید؟`} />
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          {/* صفحه‌بندی */}
          {filtered.length > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3">
              <p className="text-[11px] text-smoke">
                صفحهٔ {toFa(safePage + 1)} از {toFa(pageCount)} — {toFa(filtered.length)} مقاله
              </p>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={safePage === 0}
                  onClick={() => setPage(safePage - 1)}
                  className="gap-1"
                >
                  <ChevronRight className="size-4" />
                  قبلی
                </Button>
                {Array.from({ length: pageCount }).map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setPage(i)}
                    aria-label={`صفحهٔ ${toFa(i + 1)}`}
                    className={`grid size-8 place-items-center rounded-md text-xs font-bold transition-colors ${
                      i === safePage ? "bg-forest text-white" : "text-smoke hover:bg-forest-tint hover:text-forest-ink"
                    }`}
                  >
                    {toFa(i + 1)}
                  </button>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={safePage >= pageCount - 1}
                  onClick={() => setPage(safePage + 1)}
                  className="gap-1"
                >
                  بعدی
                  <ChevronLeft className="size-4" />
                </Button>
              </div>
            </div>
          ) : null}
        </>
      )}

      {editorOpen ? (
        <ArticleEditor
          key={form.origSlug || form.slug || "new"}
          form={form}
          onClose={() => setEditorOpen(false)}
          onSaved={() => {
            setEditorOpen(false);
            void refetch();
          }}
        />
      ) : null}

    </div>
  );
}
