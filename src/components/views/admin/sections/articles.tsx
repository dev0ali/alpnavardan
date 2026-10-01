"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  CalendarDays,
  FileText,
  Image as ImageIcon,
  Info,
  Loader2,
  Newspaper,
  Pencil,
  Plus,
  Tags,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
  const [f, setF] = useState<ArticleForm>(form);
  const [busy, setBusy] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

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
      category: f.category,
      level: f.level,
      author: f.author,
      authorRole: f.authorRole,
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
              <TextField label="دسته‌بندی" value={f.category} onChange={(v) => set("category", v)} placeholder="تجهیزات" />
              <SelectField label="سطح" value={f.level} onChange={(v) => set("level", v)} options={LEVELS} />
              <TextField label="نویسنده" value={f.author} onChange={(v) => set("author", v)} placeholder="سارا احمدی" />
              <TextField label="نقش نویسنده" value={f.authorRole} onChange={(v) => set("authorRole", v)} placeholder="مربی کوهنوردی" />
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

  const { data: items, isPending, refetch } = useQuery({
    queryKey: ["admin-articles"],
    queryFn: () => adminApi<{ items: ArticleRow[] }>("/api/admin/articles").then((d) => d?.items ?? []),
  });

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
