"use client";

import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Copy,
  FileCode2,
  FileText,
  Image as ImageIcon,
  Info,
  Loader2,
  Lock,
  Newspaper,
  Pencil,
  Pin,
  PinOff,
  Plus,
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
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { InitialsAvatar } from "@/components/site/ui-bits";
import { useAuth } from "@/lib/admin-auth-client";
import { authorRoleFor } from "@/lib/roles";
import { TabbedEditorDialog, type EditorTabDef } from "@/components/admin/tabbed-editor";
import { SeoTab, useSeoRecord } from "@/components/admin/seo-tab";
import { EMPTY_SEO, type SeoData } from "@/lib/seo";
import { RichTextEditor } from "@/components/admin/rich-text-editor";
import { MediaPicker } from "@/components/admin/media-picker";
import { adminApi } from "@/components/admin/api";
import { faDateParts, toFa } from "@/lib/fa";
import { looksLikeHtml } from "@/lib/sanitize";
import { slugifyFa } from "@/lib/slug";
import { legacyToHtml } from "@/lib/legacy-content";
import { PAGE_SEEDS } from "@/lib/static-pages";
import {
  MAX_CUSTOM_PAGES,
  parseCustomPages,
  RESERVED_TOP_SLUGS,
  sanitizeSlug,
  staticPageSlug,
  type CustomPage,
  type SiteSettings,
} from "@/lib/site-settings";
import { refreshSettings } from "@/lib/use-settings";
import { previewSrc } from "@/lib/media-preview";

/** صفحات ایستای سایت — ویرایش محتوا و نشانی از تب «صفحات» (در Settings ذخیره می‌شود) */
const STATIC_PAGES: {
  key: "pageAbout" | "pageTerms" | "pagePrivacy";
  slugKey: "pageAboutSlug" | "pageTermsSlug" | "pagePrivacySlug";
  /** کلید چکیدهٔ صفحه در تنظیمات — fallback توضیحات متا */
  excerptKey: "pageAboutExcerpt" | "pageTermsExcerpt" | "pagePrivacyExcerpt";
  seed: "about" | "terms" | "privacy";
  title: string;
  desc: string;
}[] = [
  { key: "pageAbout", slugKey: "pageAboutSlug", excerptKey: "pageAboutExcerpt", seed: "about", title: "درباره ما", desc: "صفحهٔ دربارهٔ گروه — داستان، ارزش‌ها و معرفی" },
  { key: "pageTerms", slugKey: "pageTermsSlug", excerptKey: "pageTermsExcerpt", seed: "terms", title: "شرایط استفاده", desc: "مقررات عضویت، ثبت‌نام، پرداخت و ایمنی" },
  { key: "pagePrivacy", slugKey: "pagePrivacySlug", excerptKey: "pagePrivacyExcerpt", seed: "privacy", title: "حریم خصوصی", desc: "توضیح شفاف داده‌ها و حقوق کاربران" },
];

interface ArticleRow {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  cover: string;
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

/** نویسندهٔ قابل انتخاب — نام + نقش نمایشی (از لیبل کاربر) + عکس پروفایل */
interface AuthorOption {
  name: string;
  role: string;
  avatar: string;
}

/**
 * کمبوباکس جستجودار نویسنده — فقط برای مدیر:
 *  - جعبهٔ جستجوی کاربر بالای فهرست (جستجو روی نام و نقش)
 *  - چیدمان راست‌چین و فونت عادی (بدون بولد)
 */
function AuthorCombobox({
  value,
  options,
  onChange,
}: {
  value: string;
  options: AuthorOption[];
  onChange: (name: string, role: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const current = options.find((a) => a.name === value);
  return (
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-label="انتخاب نویسنده"
          className="h-10 w-full justify-between px-3 font-normal"
        >
          <span className="flex min-w-0 items-center gap-2">
            {current ? (
              <>
                <InitialsAvatar name={current.name} size={22} src={current.avatar || undefined} />
                <span className="truncate text-right font-normal">{current.name}</span>
              </>
            ) : (
              <span className="text-smoke">انتخاب نویسنده…</span>
            )}
          </span>
          <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-[var(--radix-popover-trigger-width)] min-w-[260px] p-0"
        align="start"
        dir="rtl"
      >
        <Command
          dir="rtl"
          /* تطبیق زیررشتهٔ دقیق (نه فازی) — جستجوی نام/نقش بدون نتیجهٔ اضافی */
          filter={(v, search) => {
            const norm = (s: string) => s.trim().toLowerCase();
            return norm(v).includes(norm(search)) ? 1 : 0;
          }}
        >
          <CommandInput placeholder="جستجوی کاربر…" />
          <CommandList className="max-h-64">
            <CommandEmpty>کاربری یافت نشد.</CommandEmpty>
            <CommandGroup>
              {options.map((a) => (
                <CommandItem
                  key={a.name}
                  value={`${a.name} ${a.role}`.trim()}
                  onSelect={() => {
                    onChange(a.name, a.role);
                    setOpen(false);
                  }}
                  className="font-normal"
                >
                  <Check
                    className={cn("size-4 shrink-0", value === a.name ? "opacity-100" : "opacity-0")}
                  />
                  <InitialsAvatar name={a.name} size={22} src={a.avatar || undefined} />
                  <span className="min-w-0 flex-1 truncate text-right font-normal">{a.name}</span>
                  {a.role ? <span className="shrink-0 text-[11px] text-smoke">— {a.role}</span> : null}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/**
 * انتخابگر نویسندهٔ محتوا:
 *  - مدیر: از لیست کاربران سایت انتخاب می‌کند؛ نقش نویسنده از «لیبل» کنار نام
 *    کاربر برداشته می‌شود و همان در سایت نمایش داده می‌شود.
 *  - ویرایشگر: روی حساب خودش قفل است و نمی‌تواند تغییرش دهد.
 */
function AuthorPicker({
  value,
  authors,
  lockedName,
  lockedRole,
  onChange,
}: {
  value: string;
  authors: AuthorOption[];
  /** نام قفل‌شده — فقط برای ویرایشگر پر می‌شود */
  lockedName?: string;
  lockedRole?: string;
  onChange: (name: string, role: string) => void;
}) {
  /* ویرایشگر → قفل روی حساب خودش */
  if (lockedName !== undefined) {
    return (
      <>
        <Field
          label="نویسنده"
          hint={
            <span className="inline-flex items-center gap-1">
              <Lock className="size-3" /> قفل — ویرایشگر فقط با حساب خودش محتوا منتشر می‌کند.
            </span>
          }
        >
          <Input value={lockedName} readOnly disabled aria-readonly="true" />
        </Field>
        <Field label="نقش نویسنده (خودکار از پروفایل)">
          <Input value={lockedRole ?? ""} readOnly disabled aria-readonly="true" />
        </Field>
      </>
    );
  }

  /* مدیر → انتخاب از لیست کاربران؛ نویسندهٔ فعلیِ غیرعضو هم به‌عنوان گزینه می‌ماند */
  const options = [...authors];
  if (value && !options.some((a) => a.name === value)) {
    options.unshift({ name: value, role: "", avatar: "" });
  }
  const current = options.find((a) => a.name === value);
  return (
    <>
      <Field
        label="نویسنده"
        hint="از لیست کاربران سایت انتخاب کنید — نقش نویسنده از لیبل کاربر برداشته می‌شود و در سایت نمایش داده می‌شود."
        className="sm:col-span-2"
      >
        <AuthorCombobox value={value} options={options} onChange={onChange} />
      </Field>
      <Field label="نقش نویسنده (خودکار از لیبل کاربر)" className="sm:col-span-2">
        <Input value={current?.role ?? ""} readOnly disabled aria-readonly="true" placeholder="با انتخاب نویسنده پر می‌شود" />
      </Field>
    </>
  );
}

function ArticleEditor({
  form,
  onClose,
  onSaved,
}: {
  form: ArticleForm;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [f, setF] = useState<ArticleForm>(form);
  const [busy, setBusy] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [confirmPublish, setConfirmPublish] = useState(false);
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
  const me = useAuth((s) => s.user);
  const isAdmin = me?.role === "admin";
  const myRole = me?.label?.trim() || authorRoleFor(me?.role, me?.teamRole);
  const { data: authorsData } = useQuery({
    queryKey: ["admin-article-authors"],
    queryFn: () =>
      adminApi<{ authors: AuthorOption[] }>("/api/admin/articles/authors").then((d) => d?.authors ?? []),
    enabled: isAdmin,
  });
  const authors = authorsData ?? [];

  const set = <K extends keyof ArticleForm>(key: K, value: ArticleForm[K]) =>
    setF((prev) => ({ ...prev, [key]: value }));

  const tagList = f.tags.split(",").map((t) => t.trim()).filter(Boolean);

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
    toast.success(f.isNew ? "محتوا با موفقیت ثبت شد." : "محتوا با موفقیت به‌روزرسانی شد.");
    onSaved();
  };

  const renderTab = (active: string) => {
    switch (active) {
      case "publish":
        return (
          <div className="space-y-4">
            <SectionCard title="کاور" desc="تصویر شاخص محتوا" icon={ImageIcon}>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <TextField label="آدرس کاور" value={f.cover} onChange={(v) => set("cover", v)} placeholder="https://…" className="flex-1" />
                <div className="flex items-end gap-2">
                  {f.cover ? (
                    <img src={previewSrc(f.cover)} alt="پیش‌نمایش کاور" className="size-14 rounded-xl border border-line object-cover" />
                  ) : null}
                  <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setPickerOpen(true)}>
                    <ImageIcon className="size-4" />
                    انتخاب کاور از رسانه‌ها
                  </Button>
                </div>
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
          <div className="space-y-4">
            {/* تنظیمات سئوی مشترک — همان کامپوننت و مدل گزارش‌های سفر و برنامه‌ها و صفحات */}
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
            {/* مدیریت برچسب‌های مقاله — از تب سابق «برچسب‌ها» به همین‌جا منتقل شد؛ همهٔ فیلدها و عملکرد قبلی حفظ شده است */}
            <SectionCard title="برچسب‌های مقاله" desc="برچسب‌ها جستجوی مقاله را آسان‌تر می‌کنند — با ویرگول جدا کنید" icon={Tags}>
            <div className="space-y-3">
              <Field label="برچسب‌ها" hint="با ویرگول جدا کنید — مثال: ایمنی, برف, صعود">
                <Input value={f.tags} onChange={(e) => set("tags", e.target.value)} placeholder="ایمنی, برف, صعود" />
              </Field>
              <div>
                <p className="mb-2 text-[11px] font-bold text-smoke">پیش‌نمایش برچسب‌ها</p>
                {tagList.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-line bg-sand/60 px-3 py-4 text-center text-xs text-smoke">
                    هنوز برچسبی ثبت نشده است.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {tagList.map((t) => (
                      <span key={t} className="inline-flex items-center gap-1.5 rounded-full bg-sun-tint px-3 py-1 text-xs font-bold text-sun-deep">
                        #{t}
                        <button
                          type="button"
                          aria-label={`حذف برچسب ${t}`}
                          onClick={() => set("tags", tagList.filter((x) => x !== t).join(", "))}
                          className="text-sun-deep/70 transition-colors hover:text-bad"
                        >
                          <X className="size-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
            </SectionCard>
          </div>
        );

      /* basic */
      default:
        return (
          <SectionCard title="اطلاعات محتوا" desc="عنوان و نشانی" icon={Newspaper}>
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
  onClose: () => void;
}) {
  const [f, setF] = useState({ html: initialHtml, excerpt: initialExcerpt, slug: initialSlug });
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
    // متن + چکیده + نشانی — همه در تنظیمات سایت (Setting) ذخیره می‌شوند
    const res = await adminApi("/api/admin/settings", {
      method: "PUT",
      body: { [page.key]: f.html, [page.slugKey]: cleanSlug, [page.excerptKey]: f.excerpt.trim() },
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
          <SectionCard title="اطلاعات صفحه" desc="عنوان، نشانی و وضعیت صفحه" icon={FileCode2}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="عنوان صفحه" hint="عنوان صفحات اصلی سایت ثابت است — عنوان هیرو از «سفارشی‌سازی سایت ← هیرو صفحات» قابل ویرایش است.">
                <Input value={page.title} readOnly disabled aria-label="عنوان صفحه (ثابت)" />
              </Field>
              <Field label="نشانی صفحه" hint="فارسی یا لاتین، عدد و خط تیره — لینک‌های هدر و فوتر خودکار به‌روز می‌شوند و نشانی قبلی به‌صورت ریدایرکت دائمی به نشانی جدید می‌رود.">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-bold text-smoke" dir="ltr">
                    /
                  </span>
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
          </SectionCard>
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
  onClose,
  onSave,
}: {
  /** null = افزودن صفحهٔ جدید */
  initial: CustomPage | null;
  /** نشانی‌های اشغال‌شده (صفحات ایستا + بقیهٔ صفحات دستی) */
  takenSlugs: string[];
  onClose: () => void;
  /** ذخیرهٔ صفحه + تنظیمات سئوی آن (بعد از ساخت id نهایی) */
  onSave: (page: CustomPage, seo: SeoData) => void;
}) {
  const [f, setF] = useState({
    title: initial?.title ?? "",
    slug: initial?.slug ?? "",
    excerpt: initial?.excerpt ?? "",
    html: initial?.html ?? "",
    published: initial?.published !== false,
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
      seo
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

  const { data: settingsData } = useQuery({
    queryKey: ["admin-settings"],
    queryFn: () =>
      adminApi<{ settings: SiteSettings; pageUpdatedAt?: Record<string, string | null> }>("/api/admin/settings"),
  });
  const settings = settingsData?.settings;
  // تاریخ آخرین ذخیرهٔ صفحات ایستا — از همان پاس تنظیمات
  const pageUpdatedAt = settingsData?.pageUpdatedAt ?? {};
  // صفحات دستی ذخیره‌شده — از تنظیمات سایت (JSON)
  const customs = parseCustomPages(settings?.customPages);
  const staticSlugs = STATIC_PAGES.map((x) => (settings ? staticPageSlug(settings, x.seed) : x.seed));
  const takenByCustoms = customs.map((c) => c.slug);

  /** ذخیرهٔ صفحهٔ دستی (افزودن یا ویرایش) — کل فهرست در تنظیمات + تنظیمات سئو (تب SEO) */
  const saveCustomPage = async (page: CustomPage, seo: SeoData) => {
    const exists = customs.some((c) => c.id === page.id);
    const next = exists
      ? customs.map((c) => (c.id === page.id ? page : c))
      : [...customs, page].slice(0, MAX_CUSTOM_PAGES);
    const res = await adminApi("/api/admin/settings", {
      method: "PUT",
      body: { customPages: JSON.stringify(next) },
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

  /** حذف صفحهٔ دستی — رکورد سئوی آن هم پاک می‌شود تا دادهٔ یتیم نماند */
  const removeCustomPage = async (page: CustomPage) => {
    const next = customs.filter((c) => c.id !== page.id);
    const res = await adminApi("/api/admin/settings", {
      method: "PUT",
      body: { customPages: JSON.stringify(next) },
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
        محتوای هر صفحه را با ویرایشگر کامل (تیتر، تصویر، جدول و…) بنویسید و ذخیره کنید؛ صفحهٔ عمومی همان محتوا را
        نشان می‌دهد. تا وقتی محتوایی ذخیره نشده، متن پیش‌فرض صفحه نمایش داده می‌شود.
      </p>
      {/* افزودن صفحهٔ دستی — نشانی دستی + محتوای کامل (خواستهٔ کاربر) */}
      <div className="flex justify-end">
        <Button size="sm" className="gap-1.5" onClick={() => setCustomEditing({ page: null })}>
          <Plus className="size-4" />
          افزودن صفحهٔ جدید
        </Button>
      </div>
      {customs.map((c) => (
        <div key={c.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-dashed border-forest/40 bg-card p-4 shadow-card">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-sun-tint text-sun-deep">
            <FileCode2 className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-bold text-forest-ink">
              {c.title}
              {c.published === false ? (
                <span className="mr-2 inline-flex items-center rounded-full bg-ink/8 px-2 py-0.5 text-[10px] font-bold text-smoke">
                  پیش‌نویس
                </span>
              ) : null}
            </p>
            <p className="text-xs text-smoke">صفحهٔ دستی — در «هیرو صفحات» و ویرایش هدر هم دیده می‌شود.</p>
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
      ))}
      {STATIC_PAGES.map((p) => {
        const slug = settings ? staticPageSlug(settings, p.seed) : p.seed;
        return (
          <div key={p.key} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-card p-4 shadow-card">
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
          takenSlugs={[...staticSlugs, ...takenByCustoms.filter((sl) => sl !== customEditing.page?.slug)]}
          onClose={() => setCustomEditing(null)}
          onSave={(page, seo) => void saveCustomPage(page, seo)}
        />
      ) : null}
      {editing ? (
        <StaticPageEditor
          key={editing.key}
          page={editing}
          initialHtml={(settings?.[editing.key] ?? "").trim() || PAGE_SEEDS[editing.seed]}
          initialExcerpt={settings?.[editing.excerptKey] ?? ""}
          initialSlug={settings ? staticPageSlug(settings, editing.seed) : editing.seed}
          lastUpdated={pageUpdatedAt[editing.key] ? new Date(pageUpdatedAt[editing.key] as string) : undefined}
          takenSlugs={STATIC_PAGES.filter((x) => x.key !== editing.key).map((x) =>
            settings ? staticPageSlug(settings, x.seed) : x.seed
          )}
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
  const [form, setForm] = useState<ArticleForm>(() => emptyForm("مقاله"));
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
          : [a.title, a.slug, a.author].some((v) => String(v).includes(needle))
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
              <Button size="sm" className="gap-1.5" onClick={() => openNew("مقاله")}>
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
                        <p className="text-[13px] leading-6 text-forest-ink">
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
                        <p className="text-[11px] text-smoke">/{a.slug}</p>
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
