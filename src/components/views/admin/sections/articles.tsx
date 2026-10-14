"use client";

import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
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
  Search,
  Tag,
  Tags,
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
  LockedAuthorFields,
  useAuthorFromSession,
} from "@/components/admin/admin-ui";
import { TabbedEditorDialog, type EditorTabDef } from "@/components/admin/tabbed-editor";
import { RichTextEditor } from "@/components/admin/rich-text-editor";
import { JalaliDateField } from "@/components/admin/jalali-date-field";
import { MediaPicker } from "@/components/admin/media-picker";
import { adminApi } from "@/components/admin/api";
import { faDateParts, toFa } from "@/lib/fa";
import { looksLikeHtml } from "@/lib/sanitize";
import { slugifyFa } from "@/lib/slug";
import { legacyToHtml } from "@/lib/legacy-content";
import { PAGE_SEEDS } from "@/lib/static-pages";
import { RESERVED_TOP_SLUGS, staticPageSlug, type SiteSettings } from "@/lib/site-settings";
import { refreshSettings } from "@/lib/use-settings";

const DEFAULT_CATEGORY = "عمومی";

/** صفحات ایستای سایت — ویرایش محتوا و نشانی از تب «صفحات» (در Settings ذخیره می‌شود) */
const STATIC_PAGES: {
  key: "pageAbout" | "pageTerms" | "pagePrivacy";
  slugKey: "pageAboutSlug" | "pageTermsSlug" | "pagePrivacySlug";
  seed: "about" | "terms" | "privacy";
  title: string;
  desc: string;
}[] = [
  { key: "pageAbout", slugKey: "pageAboutSlug", seed: "about", title: "درباره ما", desc: "صفحهٔ دربارهٔ گروه — داستان، ارزش‌ها و معرفی" },
  { key: "pageTerms", slugKey: "pageTermsSlug", seed: "terms", title: "شرایط استفاده", desc: "مقررات عضویت، ثبت‌نام، پرداخت و ایمنی" },
  { key: "pagePrivacy", slugKey: "pagePrivacySlug", seed: "privacy", title: "حریم خصوصی", desc: "توضیح شفاف داده‌ها و حقوق کاربران" },
];

interface CategoryInfo {
  name: string;
  icon: string;
  count: number;
}

interface ArticleRow {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  cover: string;
  category: string;
  level: string;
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
}

interface ArticleForm {
  slug: string; // primary key — null id means "create new"
  isNew: boolean;
  title: string;
  excerpt: string;
  content: string;
  cover: string;
  category: string;
  level: string;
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

/** آوانگاری فارسی → لاتین برای تولید اسلاگ از عنوان فارسی */
const FA_TO_LATIN: Record<string, string> = {
  آ: "a", ا: "a", ب: "b", پ: "p", ت: "t", ث: "s", ج: "j", چ: "ch", ح: "h", خ: "kh",
  د: "d", ذ: "z", ر: "r", ز: "z", ژ: "zh", س: "s", ش: "sh", ص: "s", ض: "z", ط: "t",
  ظ: "z", ع: "a", غ: "gh", ف: "f", ق: "gh", ک: "k", ك: "k", گ: "g", ل: "l", م: "m",
  ن: "n", و: "v", ه: "h", ی: "i", ي: "i", ئ: "i", ؤ: "o", ة: "h", ء: "",
};

/** متن → اسلاگ لاتین تمیز (فارسی آوانگاری می‌شود، نیم‌فاصله/فاصله = خط تیره) */
function slugifyText(text: string): string {
  const src = text.replace(/<[^>]*>/g, " ").replace(/\u200c/g, "-").trim();
  if (!src) return "";
  let out = "";
  for (const ch of src) {
    if (FA_TO_LATIN[ch] !== undefined) out += FA_TO_LATIN[ch];
    else if (/[a-zA-Z0-9]/.test(ch)) out += ch.toLowerCase();
    else if (/[\s_\-.:؛،!؟?()«»"'/,]/.test(ch)) out += "-";
    // بقیهٔ نویسه‌ها حذف می‌شوند
  }
  return out
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
}

/**
 * اسلاگ مقاله — فارسی/لاتین بدون تبدیل فینگلیش (slugifyFa از @/lib/slug).
 * تبدیل لاتین (slugifyText بالا) فقط ویژهٔ نشانی صفحات ایستا می‌ماند.
 */

function emptyForm(kind: string): ArticleForm {
  return {
    slug: "",
    isNew: true,
    title: "",
    excerpt: "",
    content: "",
    cover: "",
    category: "",
    level: "مبتدی",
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
    isNew: false,
    title: a.title,
    excerpt: a.excerpt,
    content: toEditorContent(a.content),
    cover: a.cover,
    category: a.category,
    level: a.level,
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
  { key: "tags", label: "برچسب‌ها", icon: Tags },
];

/* ── Category manager — ساخت / تغییر نام / حذف دسته‌های محتوا ── */

function ArticleCategoryManagerDialog({
  open,
  onOpenChange,
  categories,
  onChanged,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  categories: CategoryInfo[];
  onChanged: () => void;
}) {
  const [newName, setNewName] = useState("");
  const [newIcon, setNewIcon] = useState("");
  const [busy, setBusy] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [iconEditing, setIconEditing] = useState<string | null>(null);
  const [iconValue, setIconValue] = useState("");

  const create = async () => {
    const name = newName.trim();
    if (!name) {
      toast.error("نام دسته را وارد کنید.");
      return;
    }
    setBusy(true);
    const res = await adminApi("/api/admin/articles/categories", {
      method: "POST",
      body: { name, icon: newIcon.trim() },
    });
    setBusy(false);
    if (!res) return;
    toast.success(`دستهٔ «${name}» ساخته شد.`);
    setNewName("");
    setNewIcon("");
    onChanged();
  };

  const saveIcon = async (name: string) => {
    setBusy(true);
    const res = await adminApi("/api/admin/articles/categories", {
      method: "PUT",
      body: { name, icon: iconValue.trim() },
    });
    setBusy(false);
    if (!res) return;
    toast.success(`آیکون «${name}» ذخیره شد.`);
    setIconEditing(null);
    setIconValue("");
    onChanged();
  };

  const rename = async (from: string) => {
    const to = renameValue.trim();
    if (!to) {
      toast.error("نام تازهٔ دسته را وارد کنید.");
      return;
    }
    setBusy(true);
    const res = await adminApi("/api/admin/articles/categories", { method: "POST", body: { name: from, renameTo: to } });
    setBusy(false);
    if (!res) return;
    toast.success(`دستهٔ «${from}» به «${to}» تغییر نام یافت.`);
    setRenaming(null);
    setRenameValue("");
    onChanged();
  };

  const remove = async (name: string) => {
    const res = await adminApi(`/api/admin/articles/categories?name=${encodeURIComponent(name)}`, { method: "DELETE" });
    if (!res) return;
    toast.success(`دستهٔ «${name}» حذف شد و محتواهای آن به «${DEFAULT_CATEGORY}» منتقل شد.`);
    onChanged();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-[calc(100%-2rem)] min-[32rem]:max-w-md overflow-y-auto" dir="rtl">
        <DialogHeader className="text-right">
          <DialogTitle className="flex items-center gap-2 font-display text-xl text-forest-ink">
            <Tags className="size-5 text-forest" />
            مدیریت دسته‌بندی‌های محتوا
          </DialogTitle>
          <DialogDescription>
            دسته‌ها در ویرایش مقاله و صفحه و فیلترهای محتوا استفاده می‌شوند.
          </DialogDescription>
        </DialogHeader>

        {/* ساخت دستهٔ جدید — نام + آیکون اختیاری */}
        <div className="flex gap-2 rounded-xl border border-dashed border-line bg-sand/50 p-2.5">
          <Input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="نام دستهٔ جدید — مثال: تجهیزات"
            aria-label="نام دستهٔ جدید"
            className="flex-1"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void create();
              }
            }}
          />
          <Input
            value={newIcon}
            onChange={(e) => setNewIcon(e.target.value)}
            placeholder="آیکون (اختیاری) — مثل Mountain"
            aria-label="آیکون دستهٔ جدید"
            dir="ltr"
            className="w-40 shrink-0 sm:w-52"
          />
          <Button type="button" size="sm" className="shrink-0 gap-1.5" onClick={create} disabled={busy}>
            <Plus className="size-4" />
            ایجاد
          </Button>
        </div>

        <div className="scrollbar-slim max-h-[46vh] space-y-2 overflow-y-auto pl-1">
          {categories.length === 0 ? (
            <p className="rounded-lg border border-dashed border-line px-3 py-6 text-center text-xs text-smoke">
              هنوز دسته‌ای ثبت نشده است.
            </p>
          ) : (
            categories.map((c) => {
              const isProtected = c.name === DEFAULT_CATEGORY;
              const isRenaming = renaming === c.name;
              const isIconEditing = iconEditing === c.name;
              return (
                <div key={c.name} className="rounded-xl border border-line bg-card p-2.5 shadow-card">
                  <div className="flex items-center gap-2.5">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-sun-tint text-sun-deep">
                      <Tag className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-forest-ink">{c.name}</p>
                      <p className="text-[11px] text-smoke">
                        {c.count > 0 ? `${toFa(c.count)} محتوا` : "بدون محتوا"}
                        {isProtected ? " · دستهٔ پیش‌فرض" : ""}
                      </p>
                    </div>
                    {isRenaming ? null : (
                      <>
                        {/* آیکون */}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          title="ویرایش آیکون"
                          aria-label={`ویرایش آیکون ${c.name}`}
                          disabled={busy}
                          onClick={() => {
                            setIconEditing(c.name);
                            setIconValue(c.icon);
                          }}
                          className="size-8 shrink-0 rounded-lg text-smoke hover:bg-forest-tint hover:text-forest-ink"
                        >
                          <ImageIcon className="size-4" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          title="تغییر نام دسته"
                          aria-label={`تغییر نام دسته ${c.name}`}
                          disabled={busy || isProtected}
                          onClick={() => {
                            setRenaming(c.name);
                            setRenameValue(c.name);
                          }}
                          className="size-8 shrink-0 rounded-lg text-smoke hover:bg-forest-tint hover:text-forest-ink"
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              title="حذف دسته"
                              aria-label={`حذف دسته ${c.name}`}
                              disabled={busy || isProtected}
                              className="size-8 shrink-0 rounded-lg text-bad hover:bg-bad-tint hover:text-bad"
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent dir="rtl">
                            <AlertDialogHeader>
                              <AlertDialogTitle className="text-forest-ink">دستهٔ «{c.name}» حذف شود؟</AlertDialogTitle>
                              <AlertDialogDescription>
                                دسته حذف می‌شود و {c.count > 0 ? `${toFa(c.count)} محتوای آن` : "هر محتوایی که در آن باشد"} به
                                «{DEFAULT_CATEGORY}» منتقل می‌شود. محتواها حذف نمی‌شوند.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>انصراف</AlertDialogCancel>
                              <AlertDialogAction onClick={() => void remove(c.name)} className="bg-bad text-white hover:bg-bad/90">
                                بله، حذف کن
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </>
                    )}
                  </div>
                  {/* ردیف ویرایش آیکون */}
                  {isIconEditing ? (
                    <div className="mt-2 flex gap-2 border-t border-line pt-2.5">
                      <Input
                        value={iconValue}
                        onChange={(e) => setIconValue(e.target.value)}
                        placeholder="نام آیکون lucide — مثل Mountain"
                        dir="ltr"
                        aria-label={`آیکون دستهٔ ${c.name}`}
                        className="flex-1"
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void saveIcon(c.name);
                          }
                        }}
                      />
                      <Button type="button" size="sm" className="shrink-0" onClick={() => void saveIcon(c.name)} disabled={busy}>
                        ذخیره
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="shrink-0"
                        onClick={() => {
                          setIconEditing(null);
                          setIconValue("");
                        }}
                      >
                        انصراف
                      </Button>
                    </div>
                  ) : null}
                  {isRenaming ? (
                    <div className="mt-2 flex gap-2 border-t border-line pt-2.5">
                      <Input
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        aria-label="نام تازهٔ دسته"
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void rename(c.name);
                          }
                        }}
                      />
                      <Button type="button" size="sm" className="shrink-0" onClick={() => void rename(c.name)} disabled={busy}>
                        تایید
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="shrink-0"
                        onClick={() => {
                          setRenaming(null);
                          setRenameValue("");
                        }}
                      >
                        انصراف
                      </Button>
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ── Editor dialog ── */

function ArticleEditor({
  form,
  categories,
  onManageCategories,
  onClose,
  onSaved,
}: {
  form: ArticleForm;
  categories: CategoryInfo[];
  onManageCategories: () => void;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [f, setF] = useState<ArticleForm>(form);
  const [busy, setBusy] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [confirmPublish, setConfirmPublish] = useState(false);
  /** تأییدیهٔ انتشار یک‌بار صادر شده — جلوگیری از حلقهٔ بازشدن مجدد دیالوگ */
  const publishArmed = useRef(false);
  const authorLock = useAuthorFromSession();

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
      id: f.slug, // Article PK = slug
      slug: f.slug,
      title: f.title,
      excerpt: f.excerpt,
      content: f.content,
      cover: f.cover,
      category: f.category.trim() || DEFAULT_CATEGORY,
      level: f.level,
      author: authorLock.name,
      authorRole: authorLock.role,
      readTime: f.readTime,
      publishedISO: f.publishedISO,
      publishedLabel: faDateParts(f.publishedISO)?.yearLabel ?? "",
      tags: tagList,
      kind: f.kind,
      published: f.published,
    };
    const res = await adminApi("/api/admin/articles", { method: f.isNew ? "POST" : "PUT", body: payload });
    setBusy(false);
    if (!res) return;
    toast.success(f.isNew ? "محتوا با موفقیت ثبت شد." : "محتوا با موفقیت به‌روزرسانی شد.");
    onSaved();
  };

  const renderTab = (active: string) => {
    switch (active) {
      case "publish":
        return (
          <div className="space-y-4">
            <SectionCard title="زمان انتشار" desc="تاریخ شمسی انتشار — برچسب نمایشی خودکار ساخته می‌شود" icon={CalendarDays}>
              <JalaliDateField
                label="تاریخ انتشار"
                value={f.publishedISO}
                onChange={(iso) => set("publishedISO", iso)}
                hint="تاریخ شمسی را انتخاب کنید؛ در فهرست مقالات همان تاریخ نمایش داده می‌شود."
              />
            </SectionCard>

            <SectionCard title="کاور" desc="تصویر شاخص محتوا" icon={ImageIcon}>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <TextField label="آدرس کاور" value={f.cover} onChange={(v) => set("cover", v)} placeholder="https://…" className="flex-1" />
                <div className="flex items-end gap-2">
                  {f.cover ? (
                    <img src={f.cover} alt="پیش‌نمایش کاور" className="size-14 rounded-xl border border-line object-cover" />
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

      case "tags":
        return (
          <SectionCard title="برچسب‌ها" desc="برچسب‌ها جستجوی مقاله را آسان‌تر می‌کنند" icon={Tags}>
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
        );

      /* basic */
      default:
        return (
          <SectionCard title="اطلاعات محتوا" desc="عنوان، نشانی و دسته‌بندی" icon={Newspaper}>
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
              {/* دسته‌بندی — فقط از لیست مدیریت‌شده (عین گزارش سفر و برنامه‌ها) */}
              <div className="flex items-start gap-2">
                <SelectField
                  label="دسته‌بندی"
                  value={f.category}
                  onChange={(v) => set("category", v)}
                  options={categories.map((c) => c.name)}
                  className="flex-1"
                />
                <div className="pt-[26px]">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="shrink-0 gap-1.5"
                    title="مدیریت دسته‌بندی‌ها"
                    aria-label="مدیریت دسته‌بندی‌ها"
                    onClick={onManageCategories}
                  >
                    <Tags className="size-4" />
                    دسته‌بندی
                  </Button>
                </div>
              </div>
              <LockedAuthorFields author={authorLock.name} authorRole={authorLock.role} />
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

/* ── Pages section — ویرایش صفحات ایستا (درباره ما / شرایط / حریم خصوصی) ── */

function StaticPageEditor({
  page,
  initial,
  initialSlug,
  takenSlugs,
  onClose,
}: {
  page: (typeof STATIC_PAGES)[number];
  initial: string;
  /** نشانی فعال صفحه هنگام باز شدن دیالوگ */
  initialSlug: string;
  /** نشانی فعال دو صفحهٔ دیگر — برای جلوگیری از تداخل */
  takenSlugs: string[];
  onClose: () => void;
}) {
  const [html, setHtml] = useState(initial);
  const [slug, setSlug] = useState(initialSlug);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const cleanSlug = slugifyText(slug);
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
    const res = await adminApi("/api/admin/settings", {
      method: "PUT",
      body: { [page.key]: html, [page.slugKey]: cleanSlug },
    });
    setBusy(false);
    if (!res) return;
    refreshSettings(); // لینک‌ها و روتینگ سایت عمومی بدون ریلود به‌روز شوند
    toast.success(
      cleanSlug === initialSlug
        ? `صفحهٔ «${page.title}» ذخیره شد.`
        : `صفحهٔ «${page.title}» ذخیره شد — نشانی جدید: /${cleanSlug}`
    );
    onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-[calc(100%-2rem)] min-[72rem]:max-w-4xl overflow-y-auto" dir="rtl">
        <DialogHeader className="text-right">
          <DialogTitle className="flex items-center gap-2 font-display text-xl text-forest-ink">
            <FileCode2 className="size-5 text-forest" />
            ویرایش صفحهٔ «{page.title}»
          </DialogTitle>
          <DialogDescription>
            محتوای این صفحه در سایت نمایش داده می‌شود؛ نشانی صفحه را نیز می‌توانید تغییر دهید.
          </DialogDescription>
        </DialogHeader>
        <Field label="نشانی صفحه" hint="فقط حروف لاتین، عدد و خط تیره — لینک‌های هدر و فوتر خودکار به‌روز می‌شوند و نشانی قبلی هم کار می‌کند.">
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-bold text-smoke" dir="ltr">
              /
            </span>
            <Input
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder={page.seed}
              dir="ltr"
              className="flex-1 text-left"
              aria-label="نشانی صفحه"
            />
          </div>
        </Field>
        <RichTextEditor
          key={page.key}
          value={html}
          onChange={setHtml}
          minHeight={380}
          placeholder={`متن صفحهٔ ${page.title}…`}
        />
        <div className="flex gap-2">
          <Button type="button" onClick={save} disabled={busy} className="min-w-36 gap-2">
            {busy ? <Loader2 className="size-4 animate-spin" /> : null}
            ذخیره صفحه
          </Button>
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
            انصراف
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PagesSection() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<(typeof STATIC_PAGES)[number] | null>(null);

  const { data: settingsData } = useQuery({
    queryKey: ["admin-settings"],
    queryFn: () => adminApi<{ settings: SiteSettings }>("/api/admin/settings"),
  });
  const settings = settingsData?.settings;

  return (
    <div className="space-y-3">
      <p className="rounded-xl border border-dashed border-line bg-sand/50 px-4 py-3 text-xs leading-6 text-smoke">
        محتوای هر صفحه را با ویرایشگر کامل (تیتر، تصویر، جدول و…) بنویسید و ذخیره کنید؛ صفحهٔ عمومی همان محتوا را
        نشان می‌دهد. تا وقتی محتوایی ذخیره نشده، متن پیش‌فرض صفحه نمایش داده می‌شود.
      </p>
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

      {editing ? (
        <StaticPageEditor
          key={editing.key}
          page={editing}
          initial={(settings?.[editing.key] ?? "").trim() || PAGE_SEEDS[editing.seed]}
          initialSlug={settings ? staticPageSlug(settings, editing.seed) : editing.seed}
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
  const [catMgrOpen, setCatMgrOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const qc = useQueryClient();

  const { data: items, isPending, refetch } = useQuery({
    queryKey: ["admin-articles"],
    queryFn: () => adminApi<{ items: ArticleRow[] }>("/api/admin/articles").then((d) => d?.items ?? []),
  });

  const { data: settingsData } = useQuery({
    queryKey: ["admin-settings"],
    queryFn: () => adminApi<{ settings: SiteSettings }>("/api/admin/settings"),
  });
  const headerSlug = settingsData?.settings?.articleHeader ?? "";

  const { data: catData } = useQuery({
    queryKey: ["admin-article-categories"],
    queryFn: () => adminApi<{ categories: CategoryInfo[] }>("/api/admin/articles/categories"),
  });
  const categories = catData?.categories ?? [];

  const openNew = (kind: string) => {
    setForm(emptyForm(kind));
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
      isNew: true,
      title: `${a.title} (کپی)`,
      published: false,
    });
    setEditorOpen(true);
  };

  const remove = async (a: ArticleRow) => {
    const res = await adminApi(`/api/admin/articles?id=${encodeURIComponent(a.slug)}`, { method: "DELETE" });
    if (!res) return;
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
          : [a.title, a.slug, a.category, a.publishedLabel].some((v) => String(v).includes(needle))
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
                  placeholder="جستجوی عنوان، نشانی یا دسته…"
                  aria-label="جستجوی مقالات"
                  className="h-9 w-52 pr-9 text-xs"
                />
              </div>
              <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setCatMgrOpen(true)}>
                <Tags className="size-4" />
                دسته‌بندی‌ها
              </Button>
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
                    <TableHead className="text-right">دسته</TableHead>
                    <TableHead className="text-right">بازدید</TableHead>
                    <TableHead className="text-right">انتشار</TableHead>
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
                        <p className="text-[13px] font-bold leading-6 text-forest-ink">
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
                      <TableCell className="whitespace-nowrap text-xs">{a.category}</TableCell>
                      <TableCell className="tabular-fa text-[11px] text-smoke">{toFa(a.views)}</TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-smoke">{a.publishedLabel || toFa(a.publishedISO)}</TableCell>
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
          key={form.slug || "new"}
          form={form}
          categories={categories}
          onManageCategories={() => setCatMgrOpen(true)}
          onClose={() => setEditorOpen(false)}
          onSaved={() => {
            setEditorOpen(false);
            void refetch();
          }}
        />
      ) : null}

      <ArticleCategoryManagerDialog
        open={catMgrOpen}
        onOpenChange={setCatMgrOpen}
        categories={categories}
        onChanged={() => {
          void qc.invalidateQueries({ queryKey: ["admin-article-categories"] });
          void qc.invalidateQueries({ queryKey: ["admin-articles"] });
        }}
      />
    </div>
  );
}
