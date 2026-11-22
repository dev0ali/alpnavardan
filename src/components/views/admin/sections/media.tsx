"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  FileArchive,
  CalendarDays,
  Camera,
  ChevronLeft,
  CloudUpload,
  Eraser,
  Eye,
  FilePenLine,
  FolderOpen,
  FolderPlus,
  FolderTree,
  Images,
  Loader2,
  Pencil,
  Plus,
  RefreshCcw,
  Search,
  Tag,
  Tags,
  Trash2,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { EmptyHint, Field } from "@/components/admin/admin-ui";
import { adminApi } from "@/components/admin/api";
import { uploadMediaFiles } from "@/components/admin/media-picker";
import { toFa } from "@/lib/fa";
import { cn } from "@/lib/utils";
import { previewSrc, thumbSrc } from "@/lib/media-preview";

const PAGE_SIZE = 24;
const DEFAULT_FOLDER = "عمومی";
const DEFAULT_CATEGORY = "سایر";

export interface MediaItem {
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
}

interface MediaListResp {
  items: MediaItem[];
  total: number;
  page: number;
  pageSize: number;
}

export interface FolderInfo {
  name: string;
  count: number;
  thumbs: string[];
}

export interface CategoryInfo {
  name: string;
  count: number;
}

/* ── Path helpers — folders are «/»-separated paths ── */

const lastSegment = (path: string) => path.split("/").pop() ?? path;
const parentOf = (path: string) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "");
const isDescendant = (path: string, root: string) => path.startsWith(`${root}/`);

/* ── Delete confirm — «این تصویر حذف شود؟» with the disk warning ── */

function MediaDeleteButton({ onConfirm }: { onConfirm: () => void }) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          size="icon"
          title="حذف"
          aria-label="حذف تصویر"
          className="size-9 rounded-full bg-white/95 text-bad shadow-card hover:bg-white hover:text-bad"
        >
          <Trash2 className="size-4" />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent dir="rtl">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-forest-ink">این تصویر حذف شود؟</AlertDialogTitle>
          <AlertDialogDescription>
            تصویر از کتابخانه و دیسک حذف می‌شود. این عمل بازگشت‌پذیر نیست.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>انصراف</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm} className="bg-bad text-white hover:bg-bad/90">
            بله، حذف کن
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/* ── Preview lightbox ── */

function MediaPreviewDialog({ item, onClose }: { item: MediaItem; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-[calc(100%-2rem)] min-[44rem]:max-w-2xl" dir="rtl">
        <DialogHeader className="text-right">
          <DialogTitle className="font-display text-xl text-forest-ink">
            {item.title || "بدون عنوان"}
          </DialogTitle>
          <DialogDescription>{item.caption || item.alt || "پیش‌نمایش تصویر کتابخانه رسانه"}</DialogDescription>
        </DialogHeader>
        <img
          src={previewSrc(item.url)}
          alt={item.alt || item.title || "تصویر رسانه"}
          className="max-h-[55vh] w-full rounded-xl border border-line bg-sand object-contain"
        />
        {item.description ? <p className="text-sm leading-7 text-smoke">{item.description}</p> : null}
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1 rounded-full bg-forest-tint px-2.5 py-1 font-bold text-forest-ink">
            <FolderOpen className="size-3.5" />
            {item.folder || DEFAULT_FOLDER}
          </span>
          {item.category ? (
            <span className="rounded-full bg-sand px-2.5 py-1 font-bold text-forest-ink">{item.category}</span>
          ) : null}
          {item.dateLabel ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-sand px-2.5 py-1 text-smoke">
              <CalendarDays className="size-3.5" />
              {item.dateLabel}
            </span>
          ) : null}
          {item.photographer ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-sand px-2.5 py-1 text-smoke">
              <Camera className="size-3.5" />
              {item.photographer}
            </span>
          ) : null}
          {item.tags.map((t) => (
            <span key={t} className="rounded-full bg-sun-tint px-2.5 py-1 font-bold text-sun-deep">
              {t}
            </span>
          ))}
        </div>
        {item.alt ? (
          <p className="rounded-lg bg-sand px-3 py-2 text-[11px] leading-5 text-smoke">
            متن جایگزین (Alt): {item.alt}
          </p>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

/* ── Edit dialog — پوشه و دسته از لیست انتخاب می‌شوند (یا جدید ساخته می‌شود) ── */

interface EditForm {
  title: string;
  alt: string;
  caption: string;
  description: string;
  folder: string;
  tagsText: string;
  photographer: string;
  category: string;
  peak: string;
  location: string;
  dateLabel: string;
  tall: boolean;
}

export function MediaEditDialog({
  item,
  folders,
  categories,
  onClose,
  onSaved,
}: {
  item: MediaItem;
  folders: FolderInfo[];
  categories: CategoryInfo[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [f, setF] = useState<EditForm>({
    title: item.title,
    alt: item.alt,
    caption: item.caption,
    description: item.description,
    folder: item.folder || DEFAULT_FOLDER,
    tagsText: (item.tags ?? []).join("، "),
    photographer: item.photographer,
    category: item.category || DEFAULT_CATEGORY,
    peak: item.peak ?? "",
    location: item.location ?? "",
    dateLabel: item.dateLabel ?? "",
    tall: item.tall,
  });
  const [folderMode, setFolderMode] = useState<"pick" | "new">("pick");
  const [catMode, setCatMode] = useState<"pick" | "new">("pick");
  const [busy, setBusy] = useState(false);

  /* تغییر نام واقعی فایل (URL + فایل روی دیسک + ارجاع‌های دیتابیس) */
  const currentFile = item.url.split("/").pop() ?? "";
  const [fileName, setFileName] = useState(currentFile.replace(/\.[^.]+$/, ""));
  const [renaming, setRenaming] = useState(false);

  const renameFile = async () => {
    const name = fileName.trim();
    if (!name) {
      toast.error("نام جدید فایل را وارد کنید.");
      return;
    }
    setRenaming(true);
    const res = await adminApi<{ ok: boolean; url?: string; updatedRefs?: number }>("/api/admin/media/rename", {
      method: "POST",
      body: { id: item.id, name },
    });
    setRenaming(false);
    if (!res) return;
    toast.success("نام فایل تغییر کرد.", {
      description:
        `نشانی جدید: ${res.url ?? ""} — نشانی قبلی دیگر کار نمی‌کند؛ صفحه‌های باز را تازه‌سازی کنید.` +
        (res.updatedRefs && res.updatedRefs > 0
          ? ` (${toFa(res.updatedRefs)} ارجاع محتوا خودکار به‌روز شد.)`
          : ""),
    });
    onSaved();
    onClose();
  };

  const set = <K extends keyof EditForm>(key: K, value: EditForm[K]) =>
    setF((prev) => ({ ...prev, [key]: value }));

  const save = async () => {
    if (!f.title.trim()) {
      toast.error("عنوان تصویر الزامی است.");
      return;
    }
    setBusy(true);
    const res = await adminApi(`/api/admin/media?id=${encodeURIComponent(item.id)}`, {
      method: "PUT",
      body: {
        title: f.title.trim(),
        alt: f.alt.trim(),
        caption: f.caption.trim(),
        description: f.description.trim(),
        folder: f.folder.trim() || DEFAULT_FOLDER,
        photographer: f.photographer.trim(),
        category: f.category.trim() || DEFAULT_CATEGORY,
        peak: f.peak.trim(),
        location: f.location.trim(),
        dateLabel: f.dateLabel.trim(),
        tall: f.tall,
        tags: f.tagsText
          .split(/[,،]/)
          .map((t) => t.trim())
          .filter(Boolean),
      },
    });
    setBusy(false);
    if (!res) return;
    toast.success("تغییرات تصویر ذخیره شد.");
    onSaved();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-[calc(100%-2rem)] min-[44rem]:max-w-2xl overflow-y-auto" dir="rtl">
        <DialogHeader className="text-right">
          <DialogTitle className="font-display text-xl text-forest-ink">ویرایش تصویر</DialogTitle>
          <DialogDescription>فرادادهٔ تصویر را کامل کنید تا در جستجو بهتر پیدا شود.</DialogDescription>
        </DialogHeader>

        <div className="flex items-start gap-3">
          <img
            src={thumbSrc(item.url)}
            alt={f.alt || f.title || "تصویر رسانه"}
            className="size-20 shrink-0 rounded-xl border border-line bg-sand object-cover"
          />
          <p dir="ltr" className="min-w-0 flex-1 truncate rounded-lg bg-sand px-2.5 py-2 text-left text-[11px] text-smoke">
            {item.url}
          </p>
        </div>

        {/* تغییر نام واقعی فایل — روی دیسک + URL + همهٔ ارجاع‌ها (خواستهٔ صاحب سایت) */}
        <div className="rounded-xl border border-dashed border-line bg-sand/40 p-3">
          <p className="flex items-center gap-1.5 text-xs font-bold text-forest-ink">
            <FilePenLine className="size-4" />
            نام فایل (آدرس تصویر)
          </p>
          <p className="mt-0.5 text-[10.5px] leading-5 text-smoke">
            نام فایل روی سرور و آدرس (URL) واقعاً عوض می‌شود و ارجاع‌های قبلی در محتواها هم خودکار به‌روز می‌شوند. پسوند فعلی فایل حفظ می‌شود.
          </p>
          <div className="mt-2 flex gap-2">
            <Input
              dir="ltr"
              className="text-left"
              value={fileName}
              maxLength={80}
              aria-label="نام جدید فایل"
              placeholder="مثلاً damavand-sunrise"
              onChange={(e) => setFileName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void renameFile();
                }
              }}
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="shrink-0 gap-1.5"
              disabled={renaming || busy || !fileName.trim()}
              onClick={() => void renameFile()}
            >
              {renaming ? <Loader2 className="size-4 animate-spin" /> : <FilePenLine className="size-4" />}
              تغییر نام فایل
            </Button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="عنوان" className="sm:col-span-2">
            <Input value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="طلوع از کمپ بارگاه سوم" />
          </Field>
          <Field label="متن جایگزین (Alt)" hint="برای دسترس‌پذیری و موتورهای جستجو" className="sm:col-span-2">
            <Input value={f.alt} onChange={(e) => set("alt", e.target.value)} placeholder="چادرهای کمپ زیر آسمان پرستاره" />
          </Field>
          <Field label="زیرنویس" className="sm:col-span-2">
            <Input value={f.caption} onChange={(e) => set("caption", e.target.value)} placeholder="زیرنویس کوتاه زیر تصویر" />
          </Field>
          <Field label="توضیح" className="sm:col-span-2">
            <Textarea
              value={f.description}
              onChange={(e) => set("description", e.target.value)}
              placeholder="توضیح کامل تصویر…"
              rows={3}
              className="resize-none"
            />
          </Field>

          {/* پوشه — انتخاب از لیست یا ساخت مسیر جدید */}
          <Field label="پوشه" hint={folderMode === "new" ? "مسیر با «/» یعنی زیرپوشه — مثل «قله‌ها/دماوند»" : undefined}>
            {folderMode === "pick" ? (
              <div className="flex gap-2">
                <Select
                  value={folders.some((fd) => fd.name === f.folder) ? f.folder : undefined}
                  onValueChange={(v) => set("folder", v)}
                  dir="rtl"
                >
                  <SelectTrigger aria-label="پوشهٔ تصویر">
                    <SelectValue placeholder="انتخاب پوشه" />
                  </SelectTrigger>
                  <SelectContent>
                    {folders.map((fd) => (
                      <SelectItem key={fd.name} value={fd.name}>
                        {fd.name}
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
                    setFolderMode("new");
                    set("folder", "");
                  }}
                >
                  <FolderPlus className="size-4" />
                  جدید
                </Button>
              </div>
            ) : (
              <div className="flex gap-2">
                <Input
                  value={f.folder}
                  onChange={(e) => set("folder", e.target.value)}
                  placeholder="قله‌ها/دماوند"
                  autoFocus
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="shrink-0"
                  onClick={() => {
                    setFolderMode("pick");
                    set("folder", item.folder || DEFAULT_FOLDER);
                  }}
                >
                  لیست
                </Button>
              </div>
            )}
          </Field>

          {/* دسته‌بندی — از لیست (قابل مدیریت) یا جدید */}
          <Field label="دسته‌بندی">
            {catMode === "pick" ? (
              <div className="flex gap-2">
                <Select value={f.category} onValueChange={(v) => set("category", v)} dir="rtl">
                  <SelectTrigger aria-label="دسته‌بندی تصویر">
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
                  onClick={() => {
                    setCatMode("pick");
                    set("category", item.category || DEFAULT_CATEGORY);
                  }}
                >
                  لیست
                </Button>
              </div>
            )}
          </Field>

          <Field label="قله">
            <Input value={f.peak} onChange={(e) => set("peak", e.target.value)} placeholder="دماوند" />
          </Field>
          <Field label="مکان">
            <Input value={f.location} onChange={(e) => set("location", e.target.value)} placeholder="آلوارس، اردبیل" />
          </Field>
          <Field label="تاریخ">
            <Input value={f.dateLabel} onChange={(e) => set("dateLabel", e.target.value)} placeholder="مهر ۱۴۰۵" />
          </Field>
          <Field label="عکاس">
            <Input value={f.photographer} onChange={(e) => set("photographer", e.target.value)} placeholder="نگار کریمی" />
          </Field>
          <Field label="برچسب‌ها" hint="با ویرگول جدا کنید: دماوند، برف، صعود" className="sm:col-span-2">
            <Input value={f.tagsText} onChange={(e) => set("tagsText", e.target.value)} placeholder="دماوند، برف، صعود" />
          </Field>
          <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-sand px-3.5 py-2.5 sm:col-span-2">
            <div>
              <p className="text-xs font-bold text-forest-ink">تصویر کشیده (Tall)</p>
              <p className="text-[11px] leading-4 text-smoke">در چیدمان کاشی‌وار بلندتر دیده می‌شود.</p>
            </div>
            <Switch checked={f.tall} onCheckedChange={(v) => set("tall", v)} aria-label="تصویر کشیده" />
          </div>
        </div>

        <DialogFooter className="gap-2 sm:justify-start">
          <Button type="button" onClick={save} disabled={busy} className="min-w-32 gap-2">
            {busy ? <Loader2 className="size-4 animate-spin" /> : null}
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

/* ── Folder manager — درخت عمومی: ساخت زیرپوشه، تغییر نام، حذف ── */

interface FolderNode {
  name: string;
  count: number;
  children: FolderNode[];
}

function buildTree(folders: FolderInfo[]): FolderNode[] {
  const nodes = new Map<string, FolderNode>();
  const ensure = (name: string): FolderNode => {
    if (!nodes.has(name)) nodes.set(name, { name, count: 0, children: [] });
    return nodes.get(name)!;
  };
  folders.forEach((fd) => {
    ensure(fd.name).count = fd.count;
    ancestorsOfLocal(fd.name).forEach((a) => ensure(a));
  });
  const roots: FolderNode[] = [];
  nodes.forEach((node) => {
    const parent = parentOf(node.name);
    if (parent && nodes.has(parent)) nodes.get(parent)!.children.push(node);
    else roots.push(node);
  });
  const sortRec = (n: FolderNode) => {
    n.children.sort((a, b) => lastSegment(a.name).localeCompare(lastSegment(b.name), "fa"));
    n.children.forEach(sortRec);
  };
  roots.sort((a, b) => lastSegment(a.name).localeCompare(lastSegment(b.name), "fa"));
  roots.forEach(sortRec);
  return roots;
}

function ancestorsOfLocal(path: string): string[] {
  const parts = path.split("/");
  return parts.slice(0, -1).map((_, i) => parts.slice(0, i + 1).join("/"));
}

function FolderManagerDialog({
  open,
  onOpenChange,
  folders,
  onChanged,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  folders: FolderInfo[];
  onChanged: () => void;
}) {
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const createRef = useRef<HTMLInputElement | null>(null);

  const tree = buildTree(folders);
  const subtreeTotal = (path: string) =>
    folders.filter((fd) => fd.name === path || isDescendant(fd.name, path)).reduce((s, fd) => s + fd.count, 0);
  const subtreeNames = (path: string) => folders.filter((fd) => isDescendant(fd.name, path)).map((fd) => fd.name);

  const create = async () => {
    const name = newName.trim();
    if (!name) {
      toast.error("نام پوشه را وارد کنید.");
      return;
    }
    setBusy(true);
    const res = await adminApi("/api/admin/media/folders", { method: "POST", body: { name } });
    setBusy(false);
    if (!res) return;
    toast.success(`پوشهٔ «${name}» ساخته شد.`);
    setNewName("");
    onChanged();
  };

  /** تغییر نام — فقط نام همین سطح ویرایش می‌شود؛ پیشوند والد حفظ می‌شود. */
  const rename = async (node: FolderNode) => {
    const segment = renameValue.trim();
    if (!segment) {
      toast.error("نام تازهٔ پوشه را وارد کنید.");
      return;
    }
    const parent = parentOf(node.name);
    const to = parent ? `${parent}/${segment}` : segment;
    if (to === node.name) {
      setRenaming(null);
      return;
    }
    setBusy(true);
    const res = await adminApi("/api/admin/media/folders", {
      method: "POST",
      body: { name: node.name, renameTo: to },
    });
    setBusy(false);
    if (!res) return;
    toast.success(`پوشهٔ «${lastSegment(node.name)}» به «${segment}» تغییر نام یافت.`);
    setRenaming(null);
    setRenameValue("");
    onChanged();
  };

  const remove = async (node: FolderNode) => {
    const res = await adminApi(`/api/admin/media/folders?name=${encodeURIComponent(node.name)}`, {
      method: "DELETE",
    });
    if (!res) return;
    const kids = subtreeNames(node.name).length;
    toast.success(`پوشهٔ «${node.name}» حذف شد${kids > 0 ? ` (${toFa(kids)} زیرپوشه)` : ""} — تصاویر به «${DEFAULT_FOLDER}» منتقل شد.`);
    onChanged();
  };

  const renderRow = (node: FolderNode, depth: number): React.ReactElement => {
    const isProtected = node.name === DEFAULT_FOLDER;
    const isRenaming = renaming === node.name;
    const kids = subtreeNames(node.name).length;
    const total = subtreeTotal(node.name);
    return (
      <div key={node.name}>
        <div
          className={cn(
            "rounded-xl border border-line bg-card p-2.5 shadow-card",
            depth > 0 && "bg-white/70 dark:bg-white/5"
          )}
          style={depth > 0 ? { marginInlineStart: `${depth * 1.25}rem` } : undefined}
        >
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-forest-tint text-forest-ink">
              {node.children.length > 0 ? <FolderTree className="size-4" /> : <FolderOpen className="size-4" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-forest-ink" title={node.name}>
                {lastSegment(node.name)}
              </p>
              <p className="text-[11px] text-smoke">
                {total > 0 ? `${toFa(total)} تصویر` : "خالی — هنوز تصویری ندارد"}
                {kids > 0 ? ` · ${toFa(kids)} زیرپوشه` : ""}
                {isProtected ? " · پوشهٔ پیش‌فرض" : ""}
              </p>
            </div>
            {isRenaming ? null : (
              <>
                {!isProtected && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    title={`ساخت زیرپوشه در «${lastSegment(node.name)}»`}
                    aria-label={`ساخت زیرپوشه در ${node.name}`}
                    disabled={busy}
                    onClick={() => {
                      setNewName(`${node.name}/`);
                      createRef.current?.focus();
                    }}
                    className="size-8 shrink-0 rounded-lg text-forest hover:bg-forest-tint"
                  >
                    <FolderPlus className="size-4" />
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  title="تغییر نام پوشه"
                  aria-label={`تغییر نام پوشه ${node.name}`}
                  disabled={busy || isProtected}
                  onClick={() => {
                    setRenaming(node.name);
                    setRenameValue(lastSegment(node.name));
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
                      title="حذف پوشه"
                      aria-label={`حذف پوشه ${node.name}`}
                      disabled={busy || isProtected}
                      className="size-8 shrink-0 rounded-lg text-bad hover:bg-bad-tint hover:text-bad"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent dir="rtl">
                    <AlertDialogHeader>
                      <AlertDialogTitle className="text-forest-ink">
                        پوشهٔ «{node.name}» حذف شود؟
                      </AlertDialogTitle>
                      <AlertDialogDescription>
                        {kids > 0
                          ? `این پوشه ${toFa(kids)} زیرپوشه دارد؛ همهٔ آن‌ها هم حذف می‌شوند و `
                          : ""}
                        هر {total > 0 ? `${toFa(total)} تصویر داخل` : "تصویری که در"} این پوشه‌ها باشد به «{DEFAULT_FOLDER}»
                        منتقل می‌شود — تصاویر حذف نمی‌شوند.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>انصراف</AlertDialogCancel>
                      <AlertDialogAction onClick={() => void remove(node)} className="bg-bad text-white hover:bg-bad/90">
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
                aria-label="نام تازهٔ پوشه"
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void rename(node);
                  }
                }}
              />
              <Button type="button" size="sm" className="shrink-0" onClick={() => void rename(node)} disabled={busy}>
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
                disabled={busy}
              >
                انصراف
              </Button>
            </div>
          ) : null}
        </div>
        {node.children.map((child) => renderRow(child, depth + 1))}
      </div>
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] sm:max-w-lg overflow-y-auto" dir="rtl">
        <DialogHeader className="text-right">
          <DialogTitle className="flex items-center gap-2 font-display text-xl text-forest-ink">
            <FolderOpen className="size-5 text-forest" />
            مدیریت پوشه‌ها
          </DialogTitle>
          <DialogDescription>
            پوشه‌ها تصاویر کتابخانه را دسته‌بندی می‌کنند. با «/» زیرپوشه بسازید و با دکمهٔ
            <FolderPlus className="mx-1 inline size-3.5" />
            داخل هر پوشه، زیرپوشهٔ جدید بیفزایید.
          </DialogDescription>
        </DialogHeader>

        {/* ساخت پوشهٔ جدید */}
        <div className="flex gap-2 rounded-xl border border-dashed border-line bg-sand/50 p-2.5">
          <Input
            ref={createRef}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="نام پوشه — مثل «قله‌ها» یا «قله‌ها/دماوند»"
            aria-label="نام پوشهٔ جدید"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void create();
              }
            }}
          />
          <Button type="button" size="sm" className="shrink-0 gap-1.5" onClick={create} disabled={busy}>
            <Plus className="size-4" />
            ایجاد پوشه
          </Button>
        </div>

        {/* درخت پوشه‌ها */}
        <div className="scrollbar-slim max-h-[46vh] space-y-2 overflow-y-auto pl-1">
          {folders.length === 0 ? (
            <p className="rounded-lg border border-dashed border-line px-3 py-6 text-center text-xs text-smoke">
              هنوز پوشه‌ای ثبت نشده است.
            </p>
          ) : (
            tree.map((node) => renderRow(node, 0))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ── Category manager — ساخت / تغییر نام / حذف دسته‌ها ── */

function CategoryManagerDialog({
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
    const res = await adminApi("/api/admin/media/categories", { method: "POST", body: { name } });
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
    const res = await adminApi("/api/admin/media/categories", { method: "POST", body: { name: from, renameTo: to } });
    setBusy(false);
    if (!res) return;
    toast.success(`دستهٔ «${from}» به «${to}» تغییر نام یافت.`);
    setRenaming(null);
    setRenameValue("");
    onChanged();
  };

  const remove = async (name: string) => {
    const res = await adminApi(`/api/admin/media/categories?name=${encodeURIComponent(name)}`, { method: "DELETE" });
    if (!res) return;
    toast.success(`دستهٔ «${name}» حذف شد و تصاویر آن به «${DEFAULT_CATEGORY}» منتقل شد.`);
    onChanged();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] sm:max-w-md overflow-y-auto" dir="rtl">
        <DialogHeader className="text-right">
          <DialogTitle className="flex items-center gap-2 font-display text-xl text-forest-ink">
            <Tags className="size-5 text-forest" />
            مدیریت دسته‌بندی‌ها
          </DialogTitle>
          <DialogDescription>
            دسته‌ها در ویرایش تصویر و تب‌های گالری عمومی سایت استفاده می‌شوند.
          </DialogDescription>
        </DialogHeader>

        <div className="flex gap-2 rounded-xl border border-dashed border-line bg-sand/50 p-2.5">
          <Input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="نام دستهٔ جدید — مثال: اردوهای آموزشی"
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
                        {c.count > 0 ? `${toFa(c.count)} تصویر` : "بدون تصویر"}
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
                                دسته حذف می‌شود و {c.count > 0 ? `${toFa(c.count)} تصویر آن` : "هر تصویری که در آن باشد"} به
                                «{DEFAULT_CATEGORY}» منتقل می‌شود. تصاویر حذف نمی‌شوند.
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
                        disabled={busy}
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

/* ── Folder tile — کاشی مربع با کلاژ بندانگشتی ── */

function FolderTile({ info, total, onOpen }: { info: FolderInfo; total: number; onOpen: () => void }) {
  const thumbs = info.thumbs.slice(0, 4);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group overflow-hidden rounded-2xl border border-line bg-card text-right shadow-card transition-shadow hover:shadow-card-hover"
      title={info.name}
    >
      <div
        className="relative aspect-square w-full bg-forest-tint/40 p-1.5"
        style={{ aspectRatio: "1 / 1", minHeight: 140 }}
      >
        {thumbs.length === 0 ? (
          <div className="grid size-full place-items-center rounded-xl bg-sand">
            <FolderOpen className="size-9 text-smoke/50" aria-hidden />
          </div>
        ) : thumbs.length === 1 ? (
          <img src={thumbSrc(thumbs[0])} alt="" className="size-full rounded-xl object-cover" loading="lazy" />
        ) : thumbs.length === 2 ? (
          <div className="grid size-full grid-cols-2 gap-1.5">
            {thumbs.map((u) => (
              <img key={u} src={thumbSrc(u)} alt="" className="size-full rounded-lg object-cover" loading="lazy" />
            ))}
          </div>
        ) : (
          <div className="grid size-full grid-cols-2 grid-rows-2 gap-1.5">
            {thumbs.map((u) => (
              <img key={u} src={thumbSrc(u)} alt="" className="size-full rounded-lg object-cover" loading="lazy" />
            ))}
          </div>
        )}
        {total > 0 ? (
          <span className="absolute bottom-3 right-3 rounded-full bg-ink/60 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-sm">
            {toFa(total)} تصویر
          </span>
        ) : null}
      </div>
      <div className="flex items-center gap-2 p-3">
        <FolderOpen className="size-4 shrink-0 text-forest" aria-hidden />
        <p className="min-w-0 flex-1 truncate text-sm font-bold text-forest-ink">{lastSegment(info.name)}</p>
      </div>
    </button>
  );
}

/* ── Breadcrumb ── */

function Breadcrumb({ path, onNavigate }: { path: string; onNavigate: (p: string) => void }) {
  const parts = path.split("/");
  return (
    <nav aria-label="مسیر پوشه" className="flex flex-wrap items-center gap-1 text-sm">
      <button
        type="button"
        onClick={() => onNavigate("")}
        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-bold text-forest-ink hover:bg-forest-tint"
      >
        <Images className="size-4 text-forest" aria-hidden />
        رسانه‌ها
      </button>
      {parts.map((seg, i) => {
        const p = parts.slice(0, i + 1).join("/");
        const last = i === parts.length - 1;
        return (
          <Fragment key={p}>
            <ChevronLeft className="size-3.5 text-smoke" aria-hidden />
            <button
              type="button"
              onClick={() => onNavigate(p)}
              className={cn(
                "rounded-lg px-2 py-1 transition-colors",
                last ? "font-bold text-forest-ink" : "text-smoke hover:bg-forest-tint hover:text-forest-ink"
              )}
            >
              {seg}
            </button>
          </Fragment>
        );
      })}
    </nav>
  );
}

/* ── Main section — نمای پوشه‌ها ↔ محتوای پوشه ── */

export function MediaSection() {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [dq, setDq] = useState("");
  const [folder, setFolder] = useState(""); // "" = ریشه (نمای پوشه‌ها)
  const [page, setPage] = useState(1);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [preview, setPreview] = useState<MediaItem | null>(null);
  const [editItem, setEditItem] = useState<MediaItem | null>(null);
  const [folderMgr, setFolderMgr] = useState(false);
  const [catMgr, setCatMgr] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [clearingThumbs, setClearingThumbs] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const lastDqRef = useRef("");

  // Debounced search (۴۰۰ms) — resets to the first page when the query actually changes
  useEffect(() => {
    const t = setTimeout(() => {
      const next = q.trim();
      if (next !== lastDqRef.current) {
        lastDqRef.current = next;
        setDq(next);
        setPage(1);
      }
    }, 400);
    return () => clearTimeout(t);
  }, [q]);

  const foldersQuery = useQuery({
    queryKey: ["admin-media-folders"],
    queryFn: () => adminApi<{ folders: FolderInfo[] }>("/api/admin/media/folders"),
  });
  const folderInfos = foldersQuery.data?.folders ?? [];
  const categoriesQuery = useQuery({
    queryKey: ["admin-media-categories"],
    queryFn: () => adminApi<{ categories: CategoryInfo[] }>("/api/admin/media/categories"),
  });
  const categories = categoriesQuery.data?.categories ?? [];

  // زیرپوشه‌های مستقیم مسیر فعلی + مجموع تصاویر هر کاشی (خودش + زیرشاخه‌ها)
  const childFolders = folderInfos
    .filter((fd) => parentOf(fd.name) === folder)
    .sort((a, b) => lastSegment(a.name).localeCompare(lastSegment(b.name), "fa"));
  const subtreeTotal = (path: string) =>
    folderInfos.filter((fd) => fd.name === path || isDescendant(fd.name, path)).reduce((s, fd) => s + fd.count, 0);

  // در ریشه فقط پوشه‌ها دیده می‌شوند؛ داخل پوشه (یا هنگام جستجو) تصاویر هم رندر می‌شوند
  const showImages = folder !== "" || dq !== "";
  const query = useQuery<MediaListResp | null>({
    queryKey: ["admin-media", dq, folder, page],
    queryFn: () =>
      adminApi<MediaListResp>(
        `/api/admin/media?q=${encodeURIComponent(dq)}&folder=${encodeURIComponent(folder)}&page=${page}&pageSize=${PAGE_SIZE}`
      ),
    enabled: showImages,
  });
  const data = query.data ?? null;
  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const refreshAll = () => {
    void foldersQuery.refetch();
    void query.refetch();
  };

  const onFiles = async (list: FileList | null) => {
    const files = Array.from(list ?? []);
    if (files.length === 0 || uploading) return;
    setUploading(true);
    setProgress(0);
    const target = folder || DEFAULT_FOLDER;
    const res = await uploadMediaFiles(files, setProgress, target);
    setUploading(false);
    setProgress(0);
    if (fileRef.current) fileRef.current.value = "";
    if (!res.ok) {
      if (res.error) toast.error(res.error);
      return;
    }
    (res.items ?? []).forEach((it) => toast.success(`تصویر «${it.title}» در «${target}» آپلود شد.`));
    (res.errors ?? []).forEach((e) => toast.error(e));
    if (res.sync && (res.sync.added > 0 || res.sync.removed > 0)) {
      toast.info("کتابخانه رسانه با فایل‌های دیسک همگام شد", {
        description: `${toFa(res.sync.added)} تصویر بی‌رکورد ثبت و ${toFa(res.sync.removed)} رکورد بدون فایل حذف شد.`,
      });
    }
    setPage(1);
    refreshAll();
  };

  const remove = async (m: MediaItem) => {
    const res = await adminApi<{ ok: boolean; fileRemoved?: boolean }>(
      `/api/admin/media?id=${encodeURIComponent(m.id)}`,
      { method: "DELETE" }
    );
    if (!res) return;
    if (res.fileRemoved === false) {
      // رکورد حذف شد ولی فایل روی دیسک پاک نشد — نباید بی‌صدا رد شود
      toast.warning(`تصویر «${m.title || "بدون عنوان"}» از کتابخانه حذف شد؛ اما فایل آن روی دیسک پاک نشد.`);
    } else {
      toast.success(`تصویر «${m.title || "بدون عنوان"}» از کتابخانه و دیسک حذف شد.`, {
        description: "اگر تصویر هنوز در صفحات سایت دیده می‌شود، کش مرورگر است — با Ctrl+F5 تازه‌سازی کنید.",
      });
    }
    if (items.length === 1 && page > 1) setPage((p) => p - 1);
    else {
      void query.refetch();
      void foldersQuery.refetch();
    }
  };

  const navigate = (p: string) => {
    setFolder(p);
    setPage(1);
  };

  /** فشرده‌سازی گروهی عکس‌های موجود — sharp سمت سرور، فقط فایل‌های کوچک‌شده بازنویسی می‌شوند */
  const compressAll = async () => {
    setCompressing(true);
    const res = await adminApi<{ ok: boolean; compressed?: number; thumbsCached?: number; checked?: number; skipped?: number; savedBytes?: number }>(
      "/api/admin/media/compress",
      { method: "POST" }
    );
    setCompressing(false);
    if (!res) return;
    const savedKB = Math.round((res.savedBytes ?? 0) / 1024);
    toast.success(
      `فشرده‌سازی انجام شد — ${toFa(res.compressed ?? 0)} تصویر اصلی فشرده و ${toFa(res.thumbsCached ?? 0)} بندانگشتی کش شد (${toFa(savedKB)} کیلوبایت صرفه‌جویی).`
    );
    void query.refetch();
  };

  /** حذف کامل کش تصاویر بندانگشتی سایت (پنل + کارت‌های عمومی) */
  const clearThumbCache = async () => {
    setClearingThumbs(true);
    const res = await adminApi<{ ok: boolean; cleared?: number }>("/api/admin/media/thumbs", { method: "POST" });
    setClearingThumbs(false);
    if (!res) return;
    toast.success(
      res.cleared && res.cleared > 0
        ? `کش بندانگشتی پاک شد (${toFa(res.cleared)} فایل حذف گردید) — با بارگذاری بعدی نسخهٔ تازه ساخته می‌شود.`
        : "کش بندانگشتی از قبل خالی است."
    );
    void foldersQuery.refetch();
    void query.refetch();
  };

  /** بروزرسانی تصاویر — تطبیق کامل کتابخانه با فایل‌های پوشهٔ uploads/media:
   *  فایل بدون رکورد ثبت می‌شود، رکورد بدون فایل حذف می‌شود */
  const syncImages = async () => {
    setSyncing(true);
    const res = await adminApi<{
      ok: boolean;
      diskCount?: number;
      dbCount?: number;
      added?: { url: string; title: string }[];
      removed?: { url: string; title: string }[];
    }>("/api/admin/media/sync", { method: "POST" });
    setSyncing(false);
    if (!res) return;
    const added = res.added?.length ?? 0;
    const removed = res.removed?.length ?? 0;
    if (added === 0 && removed === 0) {
      toast.success("کتابخانه رسانه با فایل‌های دیسک همگام است.", {
        description: `${toFa(res.diskCount ?? 0)} فایل روی دیسک — بدون ناهمخوانی.`,
      });
    } else {
      toast.success("بروزرسانی تصاویر انجام شد.", {
        description: `${toFa(added)} فایل بی‌رکورد ثبت و ${toFa(removed)} رکورد بدون فایل حذف شد.`,
      });
    }
    refreshAll();
  };

  return (
    <div className="space-y-4">
      {/* Toolbar — مسیر + جستجو + مدیریت + آپلود */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3.5 shadow-card">
        {folder ? <Breadcrumb path={folder} onNavigate={navigate} /> : (
          <span className="inline-flex items-center gap-1.5 text-sm font-bold text-forest-ink">
            <Images className="size-4 text-forest" aria-hidden />
            پوشه‌ها
          </span>
        )}
        <div className="relative min-w-52 flex-1">
          <Search className="absolute right-3 top-1/2 size-4 -translate-y-1/2 text-smoke" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="جستجو در عنوان، برچسب‌ها، قله یا مکان…"
            className="pr-9"
            aria-label="جستجوی تصاویر"
          />
        </div>
        <Button type="button" variant="outline" className="gap-1.5" onClick={() => setFolderMgr(true)}>
          <FolderOpen className="size-4" />
          پوشه‌ها
        </Button>
        <Button type="button" variant="outline" className="gap-1.5" onClick={() => setCatMgr(true)}>
          <Tags className="size-4" />
          دسته‌ها
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => void onFiles(e.target.files)}
          aria-hidden
        />
        <Button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
          className="gap-1.5"
        >
          {uploading ? <Loader2 className="size-4 animate-spin" /> : <CloudUpload className="size-4" />}
          {uploading ? "در حال آپلود…" : folder ? `آپلود در «${lastSegment(folder)}»` : "آپلود تصویر"}
        </Button>
      </div>

      {/* ردیف عملیات — بروزرسانی/فشرده‌سازی/کش (جدا از نوار بالا) */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-card px-4 py-2.5 shadow-card">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-smoke">
          <Wrench className="size-3.5" />
          عملیات:
        </span>
        {/* بروزرسانی تصاویر — تطبیق کتابخانه با فایل‌های پوشهٔ uploads/media */}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-1.5"
          disabled={syncing || compressing || clearingThumbs}
          onClick={() => void syncImages()}
          title="تطبیق کامل کتابخانه با فایل‌های پوشهٔ uploads/media — فایل‌های بدون رکورد ثبت و رکوردهای بدون فایل حذف می‌شوند"
        >
          {syncing ? <Loader2 className="size-4 animate-spin" /> : <RefreshCcw className="size-4" />}
          {syncing ? "در حال بروزرسانی…" : "بروزرسانی تصاویر"}
        </Button>
        {/* فشرده‌سازی گروهی عکس‌های موجود */}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-1.5"
          disabled={compressing || clearingThumbs || syncing}
          onClick={() => void compressAll()}
        >
          {compressing ? <Loader2 className="size-4 animate-spin" /> : <FileArchive className="size-4" />}
          {compressing ? "در حال فشرده‌سازی…" : "فشرده‌سازی عکس‌ها"}
        </Button>
        {/* پاک‌سازی کش تصاویر بندانگشتی سایت */}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-1.5"
          disabled={clearingThumbs || compressing || syncing}
          onClick={() => void clearThumbCache()}
          title="اگر تصویری با نام مشابه جایگزین شده، با پاک کردن کش نسخهٔ تازه نمایش داده می‌شود"
        >
          {clearingThumbs ? <Loader2 className="size-4 animate-spin" /> : <Eraser className="size-4" />}
          {clearingThumbs ? "در حال پاک‌سازی…" : "حذف کش بندانگشتی"}
        </Button>
      </div>

      {uploading ? (
        <div className="space-y-1.5 rounded-2xl border border-line bg-card px-4 py-3 shadow-card">
          <Progress value={progress} aria-label="پیشرفت آپلود" />
          <p className="text-[11px] text-smoke">در حال آپلود… {toFa(progress)}٪</p>
        </div>
      ) : null}

      {/* کاشی پوشه‌ها — در ریشه و داخل هر پوشه (زیرمجموعه‌ها) */}
      {dq === "" && childFolders.length > 0 ? (
        foldersQuery.isPending ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="overflow-hidden rounded-2xl border border-line bg-card shadow-card">
                <div className="skeleton-fa aspect-square" />
                <div className="space-y-2 p-3">
                  <div className="skeleton-fa h-3 w-2/3 rounded-full" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
            {childFolders.map((fd) => (
              <FolderTile key={fd.name} info={fd} total={subtreeTotal(fd.name)} onOpen={() => navigate(fd.name)} />
            ))}
          </div>
        )
      ) : null}

      {/* محتوای پوشه — تصاویر */}
      {showImages ? (
        <>
          {query.isPending ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="overflow-hidden rounded-2xl border border-line bg-card shadow-card">
                  <div className="skeleton-fa" style={{ height: 190 }} />
                  <div className="space-y-2 p-3">
                    <div className="skeleton-fa h-3 w-2/3 rounded-full" />
                    <div className="skeleton-fa h-2.5 w-1/3 rounded-full" />
                  </div>
                </div>
              ))}
            </div>
          ) : data === null && !query.isPending ? (
            <div className="rounded-2xl border border-line bg-card shadow-card">
              <EmptyHint icon={Images} title="بارگذاری کتابخانه رسانه ناموفق بود." desc="اتصال خود را بررسی کنید و دوباره تلاش کنید." />
              <div className="flex justify-center pb-8">
                <Button variant="outline" size="sm" className="gap-1.5" onClick={() => void query.refetch()}>
                  <RefreshCcw className="size-4" />
                  تلاش دوباره
                </Button>
              </div>
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-2xl border border-line bg-card shadow-card">
              <EmptyHint
                icon={Images}
                title={dq !== "" ? "تصویری یافت نشد." : "این پوشه خالی است."}
                desc={
                  dq !== ""
                    ? "عبارت جستجو را تغییر دهید."
                    : "با دکمهٔ «آپلود» تصویر به همین پوشه بیفزایید."
                }
              />
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
              {items.map((m) => (
                <div
                  key={m.id}
                  className="group overflow-hidden rounded-2xl border border-line bg-card shadow-card transition-shadow hover:shadow-card-hover"
                >
                  {/* جعبهٔ تصویر با ارتفاع قطعی inline — فرونریختن بندانگشتی غیرممکن می‌شود */}
                  <div className="relative w-full overflow-hidden" style={{ height: 190 }}>
                    <img
                      src={thumbSrc(m.url)}
                      alt={m.alt || m.title || "تصویر رسانه"}
                      className="block"
                      style={{
                        position: "absolute",
                        inset: 0,
                        width: "100%",
                        height: "100%",
                        objectFit: "cover",
                      }}
                      loading="lazy"
                    />
                    {dq !== "" ? (
                      <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-forest px-2 py-0.5 text-[10px] font-bold text-white">
                        <FolderOpen className="size-3" />
                        {m.folder || DEFAULT_FOLDER}
                      </span>
                    ) : null}
                    {m.category ? (
                      <span
                        className={cn(
                          "absolute left-2 top-2 rounded-full bg-sun-tint px-2 py-0.5 text-[10px] font-bold text-sun-deep",
                          dq !== "" && "hidden"
                        )}
                      >
                        {m.category}
                      </span>
                    ) : null}
                    {/* Hover actions — preview / edit / delete */}
                    <div className="absolute inset-0 flex items-center justify-center gap-2 bg-ink/55 opacity-0 transition-opacity duration-200 group-focus-within:opacity-100 group-hover:opacity-100">
                      <Button
                        type="button"
                        size="icon"
                        title="پیش‌نمایش"
                        aria-label={`پیش‌نمایش ${m.title || "تصویر"}`}
                        onClick={() => setPreview(m)}
                        className="size-9 rounded-full bg-white/95 text-forest-ink shadow-card hover:bg-white"
                      >
                        <Eye className="size-4" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        title="ویرایش"
                        aria-label={`ویرایش ${m.title || "تصویر"}`}
                        onClick={() => setEditItem(m)}
                        className="size-9 rounded-full bg-white/95 text-forest-ink shadow-card hover:bg-white"
                      >
                        <Pencil className="size-4" />
                      </Button>
                      <MediaDeleteButton onConfirm={() => void remove(m)} />
                    </div>
                  </div>
                  <div className="space-y-1 p-3">
                    <p className="truncate text-xs font-bold text-forest-ink" title={m.title}>
                      {m.title || "بدون عنوان"}
                    </p>
                    <p className="truncate text-[11px] text-smoke">
                      {[m.dateLabel, m.category].filter(Boolean).join(" · ") || "—"}
                    </p>
                    {m.tags.length > 0 ? (
                      <p className="flex items-center gap-1 truncate text-[11px] text-sun-deep" title={m.tags.join("، ")}>
                        <Tag className="size-3 shrink-0" />
                        {m.tags.slice(0, 3).join("، ")}
                        {m.tags.length > 3 ? ` +${toFa(m.tags.length - 3)}` : ""}
                      </p>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Pagination footer */}
          {!query.isPending && items.length > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-card px-4 py-3 shadow-card">
              <p className="text-xs text-smoke">
                {toFa(total)} تصویر — صفحه {toFa(page)} از {toFa(pages)}
              </p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  aria-label="صفحهٔ قبلی"
                >
                  <ChevronLeft className="size-4 rotate-180" aria-hidden />
                  قبلی
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1"
                  disabled={page >= pages}
                  onClick={() => setPage((p) => Math.min(pages, p + 1))}
                  aria-label="صفحهٔ بعدی"
                >
                  بعدی
                  <ChevronLeft className="size-4" aria-hidden />
                </Button>
              </div>
            </div>
          ) : null}
        </>
      ) : null}

      {/* Overlays */}
      {preview ? <MediaPreviewDialog item={preview} onClose={() => setPreview(null)} /> : null}
      {editItem ? (
        <MediaEditDialog
          key={editItem.id}
          item={editItem}
          folders={folderInfos}
          categories={categories}
          onClose={() => setEditItem(null)}
          onSaved={() => {
            setEditItem(null);
            refreshAll();
          }}
        />
      ) : null}
      <FolderManagerDialog
        open={folderMgr}
        onOpenChange={setFolderMgr}
        folders={folderInfos}
        onChanged={() => {
          void foldersQuery.refetch();
          void qc.invalidateQueries({ queryKey: ["admin-media"] });
        }}
      />
      <CategoryManagerDialog
        open={catMgr}
        onOpenChange={setCatMgr}
        categories={categories}
        onChanged={() => {
          void categoriesQuery.refetch();
          void qc.invalidateQueries({ queryKey: ["admin-media"] });
          void qc.invalidateQueries({ queryKey: ["gallery"] });
        }}
      />
    </div>
  );
}
