"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  FileText,
  Image as ImageIcon,
  Info,
  Loader2,
  Newspaper,
  Pencil,
  Plus,
  Tag,
  Tags,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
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
import { legacyToHtml } from "@/lib/legacy-content";

const KINDS = ["مقاله", "صفحه"] as const;
const LEVELS = ["مبتدی", "متوسط", "حرفه‌ای", "تجهیزات", "ایمنی", "تغذیه", "آب و هوا"] as const;

const DEFAULT_CATEGORY = "عمومی";

interface CategoryInfo {
  name: string;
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
}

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
    publishedISO: "",
    tags: "",
    kind,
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
  const [busy, setBusy] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const create = async () => {
    const name = newName.trim();
    if (!name) {
      toast.error("نام دسته را وارد کنید.");
      return;
    }
    setBusy(true);
    const res = await adminApi("/api/admin/articles/categories", { method: "POST", body: { name } });
    setBusy(false);
    if (!res) return;
    toast.success(`دستهٔ «${name}» ساخته شد.`);
    setNewName("");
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

        <div className="flex gap-2 rounded-xl border border-dashed border-line bg-sand/50 p-2.5">
          <Input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="نام دستهٔ جدید — مثال: تجهیزات"
            aria-label="نام دستهٔ جدید"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void create();
              }
            }}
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
  const [catMode, setCatMode] = useState<"pick" | "new">("pick");
  const authorLock = useAuthorFromSession();

  const set = <K extends keyof ArticleForm>(key: K, value: ArticleForm[K]) =>
    setF((prev) => ({ ...prev, [key]: value }));

  const tagList = f.tags.split(",").map((t) => t.trim()).filter(Boolean);

  const save = async () => {
    if (!f.title.trim() || !f.slug.trim()) {
      toast.error("عنوان و اسلاگ مقاله الزامی است.");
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
              <TextField label="اسلاگ (نشانی)" value={f.slug} onChange={(v) => set("slug", v)} placeholder="winter-gear-guide" hint={f.isNew ? "لاتین و بدون فاصله — یکتا" : "تغییر اسلاگ نشانی صفحه را عوض می‌کند."} />
              <SelectField label="نوع محتوا" value={f.kind} onChange={(v) => set("kind", v)} options={KINDS} />
              {/* دسته‌بندی — از لیست (قابل مدیریت) یا جدید */}
              <Field label="دسته‌بندی">
                {catMode === "pick" ? (
                  <div className="flex gap-2">
                    <Select value={f.category || undefined} onValueChange={(v) => set("category", v)} dir="rtl">
                      <SelectTrigger aria-label="دسته‌بندی محتوا" className="w-full">
                        <SelectValue placeholder="انتخاب دسته" />
                      </SelectTrigger>
                      <SelectContent>
                        {categories.map((c) => (
                          <SelectItem key={c.name} value={c.name}>
                            {c.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="shrink-0 gap-1.5"
                      onClick={() => {
                        setCatMode("new");
                        set("category", "");
                      }}
                    >
                      <Plus className="size-4" />
                      جدید
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      title="مدیریت دسته‌بندی‌ها"
                      aria-label="مدیریت دسته‌بندی‌ها"
                      className="shrink-0"
                      onClick={onManageCategories}
                    >
                      <Tags className="size-4" />
                    </Button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <Input
                      value={f.category}
                      onChange={(e) => set("category", e.target.value)}
                      placeholder="نام دستهٔ جدید"
                      autoFocus
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="shrink-0"
                      onClick={() => setCatMode("pick")}
                    >
                      لیست
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      title="مدیریت دسته‌بندی‌ها"
                      aria-label="مدیریت دسته‌بندی‌ها"
                      className="shrink-0"
                      onClick={onManageCategories}
                    >
                      <Tags className="size-4" />
                    </Button>
                  </div>
                )}
              </Field>
              <SelectField label="سطح" value={f.level} onChange={(v) => set("level", v)} options={LEVELS} />
              <LockedAuthorFields author={authorLock.name} authorRole={authorLock.role} />
              <NumField label="زمان مطالعه (دقیقه)" value={f.readTime} onChange={(v) => set("readTime", v)} />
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
    </>
  );
}

/* ── List section ── */

export function ArticlesSection() {
  const [editorOpen, setEditorOpen] = useState(false);
  const [form, setForm] = useState<ArticleForm>(() => emptyForm("مقاله"));
  const [catMgrOpen, setCatMgrOpen] = useState(false);
  const qc = useQueryClient();

  const { data: items, isPending, refetch } = useQuery({
    queryKey: ["admin-articles"],
    queryFn: () => adminApi<{ items: ArticleRow[] }>("/api/admin/articles").then((d) => d?.items ?? []),
  });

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

  const remove = async (a: ArticleRow) => {
    const res = await adminApi(`/api/admin/articles?id=${encodeURIComponent(a.slug)}`, { method: "DELETE" });
    if (!res) return;
    toast.success(`«${a.title}» حذف شد.`);
    void refetch();
  };

  if (isPending || !items) return <AdminLoading />;

  return (
    <div className="rounded-2xl border border-line bg-card shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5">
        <p className="text-sm font-extrabold text-forest-ink">{toFa(items.length)} محتوا ثبت شده</p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setCatMgrOpen(true)}>
            <Tags className="size-4" />
            دسته‌بندی‌ها
          </Button>
          <Button size="sm" className="gap-1.5" onClick={() => openNew("مقاله")}>
            <Plus className="size-4" />
            مقاله جدید
          </Button>
          <Button size="sm" variant="outline" className="gap-1.5" onClick={() => openNew("صفحه")}>
            <Plus className="size-4" />
            صفحه جدید
          </Button>
        </div>
      </div>

      {items.length === 0 ? (
        <EmptyHint icon={Newspaper} title="هنوز محتوایی منتشر نشده است." desc="اولین مقاله یا صفحه ایستا را بسازید." />
      ) : (
        <div className="scrollbar-slim overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="border-line bg-sand/50 hover:bg-transparent">
                <TableHead className="text-right">عنوان</TableHead>
                <TableHead className="text-right">نوع</TableHead>
                <TableHead className="text-right">دسته</TableHead>
                <TableHead className="text-right">بازدید</TableHead>
                <TableHead className="text-right">انتشار</TableHead>
                <TableHead className="text-right">عملیات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((a) => (
                <TableRow key={a.slug} className="border-line">
                  <TableCell>
                    <p className="font-bold text-forest-ink">{a.title}</p>
                    <p className="text-[11px] text-smoke">/{a.slug}</p>
                  </TableCell>
                  <TableCell>
                    <span
                      className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        a.kind === "صفحه" ? "bg-lake-tint text-lake" : "bg-forest-tint text-forest-ink"
                      }`}
                    >
                      {a.kind}
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs">
                    {a.category}
                    <span className="text-smoke"> — {a.level}</span>
                  </TableCell>
                  <TableCell className="tabular-fa">{toFa(a.views)}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-smoke">{a.publishedLabel || toFa(a.publishedISO)}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1">
                      <Button variant="outline" size="sm" className="gap-1.5" onClick={() => openEdit(a)}>
                        <Pencil className="size-3.5" />
                        ویرایش
                      </Button>
                      <DeleteButton onConfirm={() => void remove(a)} message={`«${a.title}» برای همیشه حذف می‌شود. مطمئنید؟`} />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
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
