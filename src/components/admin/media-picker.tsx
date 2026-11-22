"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Compressor from "compressorjs";
import { Check, CloudUpload, FolderOpen, FolderTree, Images, Link2, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/admin-auth-client";
import { useUi } from "@/lib/store";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { thumbSrc } from "@/lib/media-preview";

interface GalleryItem {
  id: string;
  url: string;
  title: string;
  peak?: string;
  location?: string;
  photographer?: string;
  category?: string;
  folder?: string;
}

export interface UploadedMedia {
  id: string;
  url: string;
  title: string;
  folder: string;
}

export interface UploadMediaResult {
  ok: boolean;
  items?: UploadedMedia[];
  /** Per-file Persian error lines for partially-successful batches. */
  errors?: string[];
  /** Whole-request Persian error (invalid type, size, auth…). */
  error?: string;
  /** همگام‌سازی خودکار کتابخانه با دیسک بعد از همین آپلود (فایل بی‌رکورد/رکورد بی‌فایل) */
  sync?: { added: number; removed: number };
}

/**
 * Native FormData upload to POST /api/admin/media — auth via the session cookie.
 * adminApi is JSON-only, so uploads go through XHR — which also gives us real
 * progress events. Resolves a parsed payload; never throws.
 */
/**
 * فشرده‌سازی سمت کاربر با CompressorJS — کیفیت ۰٫۸ و حداکثر ضلع ۲۵۶۰px.
 * - JPEG: بازانکودینگ با کیفیت ۰٫۸؛
 * - PNG بزرگ‌تر از ۳۰۰KB: به JPEG تبدیل می‌شود (پس‌زمینهٔ سفید جای شفافیت) و
 *   پسوند نام به jpg تغییر می‌کند؛ PNG کوچک دست‌نخورده می‌ماند؛
 * - SVG و GIF و فایل‌های زیر ۱۵۰ کیلوبایت اصلاً فشرده نمی‌شوند؛
 * - اگر فشرده‌سازی صرفه نداشت، فایل اصلی برگردانده می‌شود.
 */
async function compressImageFile(file: File): Promise<File> {
  const name = file.name.toLowerCase();
  if (!file.type.startsWith("image/") || file.type === "image/svg+xml" || file.type === "image/gif") return file;
  if (name.endsWith(".svg") || name.endsWith(".gif")) return file;
  if (file.size < 150 * 1024) return file;
  const isPng = file.type === "image/png";
  const convertPngToJpeg = isPng && file.size > 300 * 1024;
  try {
    const result = await new Promise<Blob>((resolve, reject) => {
      new Compressor(file, {
        quality: 0.8,
        maxWidth: 2560,
        maxHeight: 2560,
        convertSize: 300 * 1024,
        beforeDraw: (ctx) => {
          // PNG بزرگ هنگام تبدیل به JPEG شفافیت نمی‌تواند داشته باشد — پس‌زمینهٔ سفید
          if (convertPngToJpeg) {
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
          }
        },
        success: resolve,
        error: reject,
      });
    });
    if (result.size >= file.size) return file; // فشرده‌سازی صرفه نداشت
    const outName =
      result.type === "image/jpeg" && name.endsWith(".png") ? file.name.replace(/\.png$/i, ".jpg") : file.name;
    return new File([result], outName, { type: result.type || file.type });
  } catch {
    return file;
  }
}

export function uploadMediaFiles(
  files: File[],
  onProgress?: (pct: number) => void,
  folder?: string
): Promise<UploadMediaResult> {
  return new Promise((resolve) => {
    (async () => {
      // فشرده‌سازی همهٔ تصاویر پیش از ارسال
      const compressed: File[] = [];
      for (let i = 0; i < files.length; i++) {
        onProgress?.(Math.round((i / Math.max(files.length, 1)) * 20));
        compressed.push(await compressImageFile(files[i]));
      }
      const fd = new FormData();
      compressed.forEach((f) => fd.append("file", f));
      if (folder && folder.trim()) fd.append("folder", folder.trim());
      const xhr = new XMLHttpRequest();
      xhr.open("POST", "/api/admin/media");
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && onProgress) {
          onProgress(20 + Math.min(99, Math.round((e.loaded / e.total) * 80)));
        }
      };
      xhr.onload = () => {
        if (xhr.status === 401) {
          useAuth.getState().clear();
          useUi.getState().setUser(null);
          toast.error("نشست مدیریت منقضی شده است — دوباره وارد شوید.");
          resolve({ ok: false });
          return;
        }
        try {
          resolve(JSON.parse(xhr.responseText) as UploadMediaResult);
        } catch {
          resolve({ ok: false, error: "پاسخ سرور نامعتبر بود." });
        }
      };
      xhr.onerror = () => resolve({ ok: false, error: "ارتباط با سرور برقرار نشد." });
      xhr.send(fd);
    })();
  });
}

/**
 * Reusable media-library picker fed from the public /api/gallery endpoint.
 * Single mode: click a thumb → onPick(url). Multi mode: toggle thumbs, then
 * «افزودن» → onPick(urls). A manual URL row can inject temporary options, and
 * the upload row at the top pushes new files straight into the library.
 */
const DEFAULT_FOLDER = "عمومی";

/** فقط رشتهٔ معتبر — هر مقدار خراب (مثل «[object Object]») به پوشهٔ پیش‌فرض می‌رود */
const sanitizeFolder = (f: unknown): string =>
  typeof f === "string" && f.trim() ? f.trim() : DEFAULT_FOLDER;

/** والد مسیر «الف/ب/ج» → «الف/ب»؛ مسیر بدون «/» → null */
const parentOf = (f: string): string | null => {
  const i = f.lastIndexOf("/");
  return i > 0 ? f.slice(0, i) : null;
};

/** آخرین بخش مسیر — «قله‌ها/دماوند» → «دماوند» */
const leafOf = (f: string): string => {
  const i = f.lastIndexOf("/");
  return i >= 0 && i < f.length - 1 ? f.slice(i + 1) : f;
};

export function MediaPicker({
  open,
  onOpenChange,
  onPick,
  multi = false,
  title = "کتابخانه رسانه",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPick: (url: string | string[]) => void;
  multi?: boolean;
  title?: string;
}) {
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [extra, setExtra] = useState<GalleryItem[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [manualUrl, setManualUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [folders, setFolders] = useState<string[]>([]); // فهرست پوشه‌ها (شامل خالی‌ها)
  const [activeFolder, setActiveFolder] = useState(""); // "" = همه
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    let loaded: GalleryItem[] = [];
    try {
      const res = await fetch("/api/gallery?pageSize=200");
      const data = (await res.json()) as { items?: GalleryItem[] };
      loaded = Array.isArray(data.items) ? data.items : [];
      setItems(loaded);
    } catch {
      toast.error("بارگذاری کتابخانه رسانه ناموفق بود.");
    } finally {
      setLoading(false);
    }
    // پوشه‌ها/آلبوم‌ها — از API مدیریت پوشه‌ها؛ در نبودش از آیتم‌های بارگذاری‌شده
    try {
      const fres = await fetch("/api/admin/media/folders");
      if (fres.ok) {
        const fdata = (await fres.json()) as { folders?: { name: string }[] };
        const names = (fdata.folders ?? []).map((f) => f.name).filter(Boolean);
        if (names.length > 0) {
          setFolders((prev) => [...new Set([...names, ...prev])]);
          return;
        }
      }
    } catch {
      /* fallback to item-derived folders below */
    }
    setFolders((prev) => [
      ...new Set([...prev, ...loaded.map((it) => it.folder || DEFAULT_FOLDER)]),
    ]);
  }, []);

  useEffect(() => {
    if (!open) return;
    // Reset-on-open + initial load — همه در یک microtask تعویق می‌شود تا هیچ
    // setState همگام داخل بدنهٔ effect اجرا نشود (react-hooks/set-state-in-effect).
    queueMicrotask(() => {
      setExtra([]);
      setSelected([]);
      setQ("");
      setManualUrl("");
      setActiveFolder("");
      void load();
    });
  }, [open, load]);

  const all = [...items, ...extra];
  const folderChips = (() => {
    const set = new Set<string>();
    folders.forEach((f) => set.add(sanitizeFolder(f)));
    all.forEach((it) => set.add(sanitizeFolder(it.folder)));
    // والدِ هر زیرپوشه همیشه جزو چیپ‌ها هست تا سلسله‌مراتب کامل بماند
    [...set].forEach((f) => {
      for (let p = parentOf(f); p; p = parentOf(p)) set.add(p);
    });
    return [...set].sort((a, b) => a.localeCompare(b, "fa"));
  })();
  // سلسله‌مراتب عمومی پوشه‌ها — هر چیپ دارای «/» فرزندِ والدِ قبل از «/» است
  const childrenMap = (() => {
    const map = new Map<string, string[]>();
    folderChips.forEach((f) => {
      const p = parentOf(f);
      if (p) {
        if (!map.has(p)) map.set(p, []);
        map.get(p)!.push(f);
      }
    });
    return map;
  })();
  // ردیف اصلی — فقط پوشه‌های ریشه (زیرپوشه‌ها فقط با باز کردن والد دیده می‌شوند)
  const rootChips = folderChips.filter((f) => !parentOf(f));
  const needle = q.trim();
  const matchesFolder = (fd: string) => {
    if (!activeFolder) return true;
    // کلیک روی پوشهٔ والد، خودش + همهٔ زیرشاخه‌هایش را می‌گیرد
    if (childrenMap.has(activeFolder)) return fd === activeFolder || fd.startsWith(`${activeFolder}/`);
    return fd === activeFolder;
  };
  const filtered = all.filter((it) => {
    if (!matchesFolder(sanitizeFolder(it.folder))) return false;
    if (!needle) return true;
    return [it.title, it.peak, it.location, it.photographer, it.category, it.folder]
      .filter(Boolean)
      .some((v) => String(v).includes(needle));
  });

  const pickSingle = (url: string) => {
    onPick(url);
    onOpenChange(false);
  };

  const toggle = (url: string) => {
    setSelected((prev) => (prev.includes(url) ? prev.filter((u) => u !== url) : [...prev, url]));
  };

  const addManual = () => {
    const url = manualUrl.trim();
    if (!url) {
      toast.error("آدرس تصویر را وارد کنید.");
      return;
    }
    if (multi) {
      setExtra((prev) =>
        prev.some((it) => it.url === url) ? prev : [...prev, { id: `tmp-${Date.now()}`, url, title: "آدرس دستی" }]
      );
      setSelected((prev) => (prev.includes(url) ? prev : [...prev, url]));
    } else {
      pickSingle(url);
    }
    setManualUrl("");
  };

  const onUpload = async (list: FileList | null) => {
    const files = Array.from(list ?? []);
    if (files.length === 0 || uploading) return;
    setUploading(true);
    const res = await uploadMediaFiles(files);
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
    if (!res.ok) {
      if (res.error) toast.error(res.error);
      return;
    }
    const created: GalleryItem[] = (res.items ?? []).map((it) => ({
      id: it.id,
      url: it.url,
      title: it.title,
      folder: it.folder,
    }));
    created.forEach((it) => toast.success(`تصویر «${it.title}» آپلود شد.`));
    (res.errors ?? []).forEach((e) => toast.error(e));
    setItems((prev) => [...created, ...prev]);
    const first = created[0];
    if (first) {
      if (multi) {
        setSelected((prev) => (prev.includes(first.url) ? prev : [...prev, first.url]));
      } else {
        pickSingle(first.url);
      }
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[calc(100%-2rem)] min-[44rem]:max-w-4xl" dir="rtl">
        <DialogHeader className="text-right">
          <DialogTitle className="flex items-center gap-2 font-display text-xl text-forest-ink">
            <Images className="size-5 text-forest" />
            {title}
          </DialogTitle>
          <DialogDescription>
            {multi
              ? "تصویرهای دلخواه را انتخاب کنید و «افزودن» را بزنید."
              : "روی تصویر دلخواه بزنید تا انتخاب شود."}
          </DialogDescription>
        </DialogHeader>

        {/* Upload row — pushes a new file into the library and selects it */}
        <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-dashed border-line bg-sand/50 p-2.5">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => void onUpload(e.target.files)}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1.5 bg-card"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
          >
            {uploading ? <Loader2 className="size-4 animate-spin" /> : <CloudUpload className="size-4" />}
            {uploading ? "در حال آپلود…" : "آپلود تصویر جدید"}
          </Button>
          <p className="text-[11px] leading-5 text-smoke">
            JPG، PNG، WEBP، SVG یا GIF — حداکثر ۸ مگابایت
          </p>
        </div>

        <div className="relative">
          <Search className="absolute right-3 top-1/2 size-4 -translate-y-1/2 text-smoke" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="جستجو بر اساس عنوان، قله یا مکان…"
            className="pr-9"
          />
        </div>

        {/* چیپ‌های پوشه/آلبوم — فیلتر سریع انتخابگر؛ زیرپوشه‌ها فقط با باز کردن پوشهٔ والد */}
        {folderChips.length > 0 ? (
          <div className="space-y-1.5">
            <div
              role="tablist"
              aria-label="فیلتر پوشه‌ها"
              className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeFolder === ""}
                onClick={() => setActiveFolder("")}
                className={cn(
                  "shrink-0 rounded-full border px-3 py-1.5 text-xs font-bold transition-colors",
                  activeFolder === ""
                    ? "border-forest bg-forest text-white"
                    : "border-line bg-sand text-smoke hover:text-forest-ink"
                )}
              >
                همه
              </button>
              {rootChips.map((fd) => (
                <button
                  key={fd}
                  type="button"
                  role="tab"
                  aria-selected={activeFolder === fd}
                  onClick={() => setActiveFolder(activeFolder === fd ? "" : fd)}
                  className={cn(
                    "flex shrink-0 items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-bold transition-colors",
                    activeFolder === fd
                      ? "border-forest bg-forest text-white"
                      : "border-line bg-sand text-smoke hover:text-forest-ink"
                  )}
                >
                  {childrenMap.has(fd) ? <FolderTree className="size-3.5" /> : <FolderOpen className="size-3.5" />}
                  {fd}
                </button>
              ))}
            </div>
            {/* ردیف زیرپوشه‌ها — فقط وقتی پوشهٔ والد (یا یکی از زیرپوشه‌هایش) فعال باشد */}
            {activeFolder && (() => {
              const parent = childrenMap.has(activeFolder) ? activeFolder : parentOf(activeFolder);
              const kids = parent ? (childrenMap.get(parent) ?? []) : [];
              if (!parent || kids.length === 0) return null;
              return (
                <div
                  role="tablist"
                  aria-label={`زیرپوشه‌های ${parent}`}
                  className="flex items-center gap-1 overflow-x-auto no-scrollbar ps-4 pb-0.5"
                >
                  <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-bold text-smoke">
                    <FolderTree className="size-3" />
                    زیرپوشه‌های «{parent}»:
                  </span>
                  {kids.map((fd) => (
                    <button
                      key={fd}
                      type="button"
                      role="tab"
                      aria-selected={activeFolder === fd}
                      onClick={() => setActiveFolder(activeFolder === fd ? parent : fd)}
                      title={fd}
                      className={cn(
                        "flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors",
                        activeFolder === fd
                          ? "border-forest bg-forest text-white"
                          : "border-line bg-sand text-smoke hover:text-forest-ink"
                      )}
                    >
                      <FolderOpen className="size-3" />
                      {leafOf(fd)}
                    </button>
                  ))}
                </div>
              );
            })()}
          </div>
        ) : null}

        <div className="scrollbar-slim grid max-h-[50vh] grid-cols-2 gap-3 overflow-y-auto pl-1 sm:grid-cols-3 lg:grid-cols-4">
          {loading
            ? Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="skeleton-fa rounded-xl" style={{ height: 150 }} />
              ))
            : filtered.map((it) => {
                const isSel = selected.includes(it.url);
                return (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => (multi ? toggle(it.url) : pickSingle(it.url))}
                    className={`group relative rounded-xl border bg-sand text-right transition-all hover:shadow-card-hover ${
                      isSel ? "border-forest ring-2 ring-forest/40" : "border-line"
                    }`}
                    title={it.title}
                  >
                    {/* جعبهٔ تصویر با ارتفاع قطعی inline — برش گوشه‌ها اینجاست، نه روی خودِ آیتم گرید؛
                        overflow-hidden روی آیتم گرید min-height خودکار را صفر و ردیف‌ها را زیر max-h له می‌کند */}
                    <div className="relative w-full overflow-hidden rounded-t-xl" style={{ height: 150 }}>
                      <img
                        src={thumbSrc(it.url)}
                        alt={it.title || "تصویر گالری"}
                        className="transition-transform duration-300 group-hover:scale-105"
                        style={{
                          position: "absolute",
                          inset: 0,
                          display: "block",
                          width: "100%",
                          height: "100%",
                          objectFit: "cover",
                        }}
                        loading="lazy"
                      />
                    </div>
                    <span className="absolute right-1.5 top-1.5 inline-flex max-w-[calc(100%-12px)] items-center gap-1 rounded-full bg-ink/60 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-sm">
                      <FolderOpen className="size-3 shrink-0" />
                      <span className="truncate">{sanitizeFolder(it.folder)}</span>
                    </span>
                    <span className="block truncate px-2 py-1.5 text-[11px] font-bold text-forest-ink">
                      {it.title || "بدون عنوان"}
                    </span>
                    {isSel ? (
                      <span className="absolute left-1.5 top-1.5 flex size-5 items-center justify-center rounded-full bg-forest text-white">
                        <Check className="size-3" />
                      </span>
                    ) : null}
                  </button>
                );
              })}
          {!loading && filtered.length === 0 ? (
            <p className="col-span-full py-10 text-center text-sm text-smoke">
              تصویری یافت نشد — می‌توانید آپلود کنید یا با آدرس اضافه کنید.
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-2 border-t border-line pt-3 sm:flex-row">
          <div className="relative flex-1">
            <Link2 className="absolute right-3 top-1/2 size-4 -translate-y-1/2 text-smoke" />
            <Input
              dir="ltr"
              value={manualUrl}
              onChange={(e) => setManualUrl(e.target.value)}
              placeholder="https://…"
              className="pr-9 text-left"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addManual();
                }
              }}
            />
          </div>
          <Button type="button" variant="outline" onClick={addManual} className="shrink-0">
            افزودن با آدرس
          </Button>
        </div>

        {multi ? (
          <DialogFooter className="gap-2 sm:justify-start">
            <Button
              type="button"
              disabled={selected.length === 0}
              onClick={() => {
                onPick(selected);
                onOpenChange(false);
              }}
              className="min-w-32"
            >
              افزودن به گزارش ({selected.length.toLocaleString("fa-IR")})
            </Button>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              انصراف
            </Button>
          </DialogFooter>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
