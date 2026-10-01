"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  CalendarDays,
  Camera,
  ChevronLeft,
  ChevronRight,
  CloudUpload,
  Eye,
  FolderOpen,
  FolderTree,
  Images,
  Loader2,
  Pencil,
  Plus,
  RefreshCcw,
  Search,
  Tag,
  Trash2,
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
import { EmptyHint, Field, SelectField } from "@/components/admin/admin-ui";
import { adminApi } from "@/components/admin/api";
import { uploadMediaFiles } from "@/components/admin/media-picker";
import { toFa } from "@/lib/fa";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 24;
const CATEGORIES = ["سایر", "منظره", "صعود", "کمپ", "حیات‌وحش"] as const;
const DEFAULT_FOLDER = "عمومی";
const PEAKS_ROOT = "قله‌ها";

interface MediaItem {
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
  folders: string[];
}

interface FolderInfo {
  name: string;
  count: number;
}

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

function MediaPreviewDialog({
  item,
  onClose,
}: {
  item: MediaItem;
  onClose: () => void;
}) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl" dir="rtl">
        <DialogHeader className="text-right">
          <DialogTitle className="font-display text-xl text-forest-ink">
            {item.title || "بدون عنوان"}
          </DialogTitle>
          <DialogDescription>{item.caption || item.alt || "پیش‌نمایش تصویر کتابخانه رسانه"}</DialogDescription>
        </DialogHeader>
        <img
          src={item.url}
          alt={item.alt || item.title || "تصویر رسانه"}
          className="max-h-[55vh] w-full rounded-xl border border-line bg-sand object-contain"
        />
        {item.description ? (
          <p className="text-sm leading-7 text-smoke">{item.description}</p>
        ) : null}
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1 rounded-full bg-forest-tint px-2.5 py-1 font-bold text-forest-ink">
            <FolderOpen className="size-3.5" />
            {item.folder || "عمومی"}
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

/* ── Edit dialog ── */

interface EditForm {
  title: string;
  alt: string;
  caption: string;
  description: string;
  folder: string;
  tagsText: string;
  photographer: string;
  category: string;
  tall: boolean;
}

function MediaEditDialog({
  item,
  folders,
  onClose,
  onSaved,
}: {
  item: MediaItem;
  folders: string[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [f, setF] = useState<EditForm>({
    title: item.title,
    alt: item.alt,
    caption: item.caption,
    description: item.description,
    folder: item.folder || "عمومی",
    tagsText: (item.tags ?? []).join("، "),
    photographer: item.photographer,
    category: item.category,
    tall: item.tall,
  });
  const [busy, setBusy] = useState(false);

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
        folder: f.folder.trim() || "عمومی",
        photographer: f.photographer.trim(),
        category: f.category,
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
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto" dir="rtl">
        <DialogHeader className="text-right">
          <DialogTitle className="font-display text-xl text-forest-ink">ویرایش تصویر</DialogTitle>
          <DialogDescription>فرادادهٔ تصویر را کامل کنید تا در جستجو بهتر پیدا شود.</DialogDescription>
        </DialogHeader>

        <div className="flex items-start gap-3">
          <img
            src={item.url}
            alt={f.alt || f.title || "تصویر رسانه"}
            className="size-20 shrink-0 rounded-xl border border-line bg-sand object-cover"
          />
          <p dir="ltr" className="min-w-0 flex-1 truncate rounded-lg bg-sand px-2.5 py-2 text-left text-[11px] text-smoke">
            {item.url}
          </p>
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
              placeholder="توضیح کامل تصویر برای صفحهٔ گالری…"
              rows={3}
              className="resize-none"
            />
          </Field>
          <Field label="پوشه" hint="برای سازمان‌دهی کتابخانه — نام تازه یعنی پوشهٔ جدید">
            <Input
              value={f.folder}
              onChange={(e) => set("folder", e.target.value)}
              list="media-folder-options"
              placeholder="عمومی"
            />
            <datalist id="media-folder-options">
              {folders.map((fd) => (
                <option key={fd} value={fd} />
              ))}
            </datalist>
          </Field>
          <SelectField
            label="دسته‌بندی"
            value={f.category}
            onChange={(v) => set("category", v)}
            options={CATEGORIES}
          />
          <Field label="برچسب‌ها" hint="با ویرگول جدا کنید: دماوند، برف، صعود" className="sm:col-span-2">
            <Input value={f.tagsText} onChange={(e) => set("tagsText", e.target.value)} placeholder="دماوند، برف، صعود" />
          </Field>
          <Field label="عکاس">
            <Input value={f.photographer} onChange={(e) => set("photographer", e.target.value)} placeholder="نگار کریمی" />
          </Field>
          <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-sand px-3.5 py-2.5">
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

/* ── Folder manager (5-d) — ساخت / تغییر نام / حذف پوشه‌ها ── */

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

  const rename = async (from: string) => {
    const to = renameValue.trim();
    if (!to) {
      toast.error("نام تازهٔ پوشه را وارد کنید.");
      return;
    }
    setBusy(true);
    const res = await adminApi("/api/admin/media/folders", { method: "POST", body: { name: from, renameTo: to } });
    setBusy(false);
    if (!res) return;
    toast.success(`پوشهٔ «${from}» به «${to}» تغییر نام یافت.`);
    setRenaming(null);
    setRenameValue("");
    onChanged();
  };

  const remove = async (name: string) => {
    const res = await adminApi(`/api/admin/media/folders?name=${encodeURIComponent(name)}`, { method: "DELETE" });
    if (!res) return;
    toast.success(`پوشهٔ «${name}» حذف شد و تصاویر آن به «${DEFAULT_FOLDER}» منتقل شد.`);
    onChanged();
  };

  const startRename = (name: string) => {
    setRenaming(name);
    setRenameValue(name);
  };

  /* سلسله‌مراتب «قله‌ها» (6-b) — والد + زیرپوشه‌های هر قله از رشته‌های تخت با پیشوند «قله‌ها/» */
  const peaksRoot = folders.find((f) => f.name === PEAKS_ROOT) ?? null;
  const peaksChildren = folders.filter((f) => f.name.startsWith(`${PEAKS_ROOT}/`));
  const plainFolders = folders.filter((f) => f.name !== PEAKS_ROOT && !f.name.startsWith(`${PEAKS_ROOT}/`));
  const peaksTotal = (peaksRoot?.count ?? 0) + peaksChildren.reduce((s, c) => s + c.count, 0);

  const renderRow = (fd: FolderInfo, opts?: { child?: boolean; protectedLabel?: string }) => {
    const isProtected = fd.name === DEFAULT_FOLDER || !!opts?.protectedLabel;
    const isRenaming = renaming === fd.name;
    const displayName = opts?.child ? fd.name.slice(PEAKS_ROOT.length + 1) : fd.name;
    const Icon = fd.name === PEAKS_ROOT ? FolderTree : FolderOpen;
    return (
      <div
        key={fd.name}
        className={cn(
          "rounded-xl border border-line bg-card p-2.5 shadow-card",
          opts?.child && "bg-white/70"
        )}
      >
        <div className="flex items-center gap-2.5">
          <span
            className={cn(
              "flex shrink-0 items-center justify-center rounded-lg bg-forest-tint text-forest-ink",
              opts?.child ? "size-8" : "size-9"
            )}
          >
            <Icon className={opts?.child ? "size-3.5" : "size-4"} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-forest-ink" title={opts?.child ? fd.name : undefined}>
              {displayName}
            </p>
            <p className="text-[11px] text-smoke">
              {fd.count > 0 ? `${toFa(fd.count)} تصویر` : "خالی — هنوز تصویری ندارد"}
              {fd.name === DEFAULT_FOLDER
                ? " · پوشهٔ پیش‌فرض"
                : opts?.protectedLabel
                  ? ` · ${opts.protectedLabel}`
                  : ""}
            </p>
          </div>
          {isRenaming ? null : (
            <>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                title="تغییر نام پوشه"
                aria-label={`تغییر نام پوشه ${fd.name}`}
                disabled={busy || isProtected}
                onClick={() => startRename(fd.name)}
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
                    aria-label={`حذف پوشه ${fd.name}`}
                    disabled={busy || isProtected}
                    className="size-8 shrink-0 rounded-lg text-bad hover:bg-bad-tint hover:text-bad"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent dir="rtl">
                  <AlertDialogHeader>
                    <AlertDialogTitle className="text-forest-ink">پوشهٔ «{fd.name}» حذف شود؟</AlertDialogTitle>
                    <AlertDialogDescription>
                      خود پوشه حذف می‌شود و هر {fd.count > 0 ? `${toFa(fd.count)} تصویر داخل آن` : "تصویری که در آن باشد"} به پوشهٔ «{DEFAULT_FOLDER}» منتقل می‌شود. تصاویر حذف نمی‌شوند.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>انصراف</AlertDialogCancel>
                    <AlertDialogAction onClick={() => void remove(fd.name)} className="bg-bad text-white hover:bg-bad/90">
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
                  void rename(fd.name);
                }
              }}
            />
            <Button type="button" size="sm" className="shrink-0" onClick={() => void rename(fd.name)} disabled={busy}>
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
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto" dir="rtl">
        <DialogHeader className="text-right">
          <DialogTitle className="flex items-center gap-2 font-display text-xl text-forest-ink">
            <FolderOpen className="size-5 text-forest" />
            مدیریت پوشه‌ها
          </DialogTitle>
          <DialogDescription>
            پوشه‌ها (آلبوم‌ها) تصاویر کتابخانه را دسته‌بندی می‌کنند و در انتخابگر رسانه هم دیده می‌شوند.
          </DialogDescription>
        </DialogHeader>

        {/* ساخت پوشهٔ جدید */}
        <div className="flex gap-2 rounded-xl border border-dashed border-line bg-sand/50 p-2.5">
          <Input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="نام پوشهٔ جدید — مثال: آلبوم سبلان ۱۴۰۴"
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
        <p className="-mt-1 flex items-start gap-1.5 px-1 text-[11px] leading-5 text-smoke">
          <FolderTree className="mt-0.5 size-3.5 shrink-0 text-forest" />
          <span>{"برای پوشهٔ قله‌ها از الگوی «قله‌ها/<نام قله» استفاده کنید — مثلاً «قله‌ها/دماوند»؛ با ساخت زیرپوشه، والد «قله‌ها» خودکار ساخته می‌شود."}</span>
        </p>

        {/* فهرست پوشه‌ها — پوشه‌های معمولی + گروه سلسله‌مراتبی «قله‌ها» با زیرپوشه‌های تودرتو */}
        <div className="scrollbar-slim max-h-[46vh] space-y-2 overflow-y-auto pl-1">
          {folders.length === 0 ? (
            <p className="rounded-lg border border-dashed border-line px-3 py-6 text-center text-xs text-smoke">
              هنوز پوشه‌ای ثبت نشده است.
            </p>
          ) : (
            <>
              {plainFolders.map((fd) => renderRow(fd))}
              {(peaksRoot || peaksChildren.length > 0) && (
                <div className="space-y-2 rounded-2xl border border-forest/25 bg-forest-tint/40 p-2.5">
                  <p className="flex items-center gap-1.5 px-0.5 text-[11px] font-bold text-forest-ink">
                    <FolderTree className="size-3.5" />
                    گروه قله‌ها — تصاویر اختصاصی هر قله
                    <span className="font-medium text-smoke">({toFa(peaksTotal)} تصویر)</span>
                  </p>
                  {peaksRoot
                    ? renderRow({ name: PEAKS_ROOT, count: peaksTotal }, {
                        protectedLabel: "پوشهٔ والد — قابل حذف و تغییر نام نیست",
                      })
                    : null}
                  {peaksChildren.length > 0 ? (
                    <div className="space-y-2 border-s-2 border-forest/30 ps-2.5">
                      {peaksChildren.map((fd) => renderRow(fd, { child: true }))}
                    </div>
                  ) : (
                    <p className="rounded-lg border border-dashed border-line px-3 py-4 text-center text-[11px] text-smoke">
                      هنوز زیرپوشه‌ای ندارید — با الگوی «قله‌ها/نام قله» برای هر قله یک پوشه بسازید.
                    </p>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ── Main section ── */

export function MediaSection() {
  const [q, setQ] = useState("");
  const [dq, setDq] = useState("");
  const [folder, setFolder] = useState(""); // "" = همه پوشه‌ها
  const [page, setPage] = useState(1);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [preview, setPreview] = useState<MediaItem | null>(null);
  const [editItem, setEditItem] = useState<MediaItem | null>(null);
  const [folderMgr, setFolderMgr] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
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

  const query = useQuery<MediaListResp | null>({
    queryKey: ["admin-media", dq, folder, page],
    queryFn: () =>
      adminApi<MediaListResp>(
        `/api/admin/media?q=${encodeURIComponent(dq)}&folder=${encodeURIComponent(folder)}&page=${page}&pageSize=${PAGE_SIZE}`
      ),
  });
  const data = query.data ?? null;
  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const folders = data?.folders ?? [];
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  // فهرست پوشه‌ها (شامل پوشه‌های خالی ثبت‌شده) برای فیلتر، مدیریت و ادیت تصویر
  const foldersQuery = useQuery({
    queryKey: ["admin-media-folders"],
    queryFn: () => adminApi<{ folders: FolderInfo[] }>("/api/admin/media/folders"),
  });
  const folderInfos = foldersQuery.data?.folders ?? [];
  const allFolderNames = (() => {
    const set = new Set(folderInfos.map((f) => f.name));
    folders.forEach((fd) => set.add(fd));
    return [...set];
  })();

  const refreshFolders = () => {
    void foldersQuery.refetch();
    void query.refetch();
  };

  const onFiles = async (list: FileList | null) => {
    const files = Array.from(list ?? []);
    if (files.length === 0 || uploading) return;
    setUploading(true);
    setProgress(0);
    const res = await uploadMediaFiles(files, setProgress);
    setUploading(false);
    setProgress(0);
    if (fileRef.current) fileRef.current.value = "";
    if (!res.ok) {
      if (res.error) toast.error(res.error);
      return;
    }
    (res.items ?? []).forEach((it) => toast.success(`تصویر «${it.title}» آپلود شد.`));
    (res.errors ?? []).forEach((e) => toast.error(e));
    setPage(1);
    void query.refetch();
  };

  const remove = async (m: MediaItem) => {
    const res = await adminApi(`/api/admin/media?id=${encodeURIComponent(m.id)}`, {
      method: "DELETE",
    });
    if (!res) return;
    toast.success(`تصویر «${m.title || "بدون عنوان"}» از کتابخانه حذف شد.`);
    if (items.length === 1 && page > 1) setPage((p) => p - 1);
    else void query.refetch();
  };

  const filtersActive = dq !== "" || folder !== "";

  return (
    <div className="space-y-4">
      {/* Toolbar — search + folder + upload */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3.5 shadow-card">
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
        <Select
          value={folder || "all"}
          onValueChange={(v) => {
            setFolder(v === "all" ? "" : v);
            setPage(1);
          }}
          dir="rtl"
        >
          <SelectTrigger className="w-44" aria-label="فیلتر پوشه">
            <SelectValue placeholder="همه پوشه‌ها" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">همه پوشه‌ها</SelectItem>
            {allFolderNames.map((fd) => (
              <SelectItem key={fd} value={fd}>
                {fd}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button type="button" variant="outline" className="gap-1.5" onClick={() => setFolderMgr(true)}>
          <FolderOpen className="size-4" />
          پوشه‌ها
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
          {uploading ? "در حال آپلود…" : "آپلود تصویر"}
        </Button>
      </div>

      {uploading ? (
        <div className="space-y-1.5 rounded-2xl border border-line bg-card px-4 py-3 shadow-card">
          <Progress value={progress} aria-label="پیشرفت آپلود" />
          <p className="text-[11px] text-smoke">
            در حال آپلود… {toFa(progress)}٪
          </p>
        </div>
      ) : null}

      {/* Grid */}
      {query.isPending ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="overflow-hidden rounded-2xl border border-line bg-card shadow-card">
              <div className="skeleton-fa aspect-[4/3]" />
              <div className="space-y-2 p-3">
                <div className="skeleton-fa h-3 w-2/3 rounded-full" />
                <div className="skeleton-fa h-2.5 w-1/3 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      ) : data === null ? (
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
            title="تصویری یافت نشد."
            desc={
              filtersActive
                ? "عبارت جستجو یا فیلتر پوشه را تغییر دهید."
                : "با دکمهٔ «آپلود تصویر» اولین فایل را به کتابخانه بیفزایید."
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
              <div className="relative">
                <img
                  src={m.url}
                  alt={m.alt || m.title || "تصویر رسانه"}
                  className="aspect-[4/3] w-full object-cover"
                  loading="lazy"
                />
                <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-forest px-2 py-0.5 text-[10px] font-bold text-white">
                  <FolderOpen className="size-3" />
                  {m.folder || "عمومی"}
                </span>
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
      {!query.isPending && data !== null && items.length > 0 ? (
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
              <ChevronRight className="size-4" />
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
              <ChevronLeft className="size-4" />
            </Button>
          </div>
        </div>
      ) : null}

      {/* Overlays */}
      {preview ? <MediaPreviewDialog item={preview} onClose={() => setPreview(null)} /> : null}
      {editItem ? (
        <MediaEditDialog
          key={editItem.id}
          item={editItem}
          folders={allFolderNames}
          onClose={() => setEditItem(null)}
          onSaved={() => {
            setEditItem(null);
            refreshFolders();
          }}
        />
      ) : null}
      <FolderManagerDialog open={folderMgr} onOpenChange={setFolderMgr} folders={folderInfos} onChanged={refreshFolders} />
    </div>
  );
}
