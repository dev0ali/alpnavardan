"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Crop } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const PREVIEW = 288; // کادر پیش‌نمایش (px) — قطر دایره
const OUTPUT = 512; // خروجی نهایی مربعی

/**
 * AvatarCropDialog — برش دایره‌ای عکس پروفایل قبل از ذخیره:
 * تصویر داخل یک دایره نشان داده می‌شود؛ با کشیدن جابه‌جا و با اسلایدر
 * بزرگ‌نمایی می‌شود. خروجی مربع ۵۱۲×۵۱۲ روی سرور فشرده می‌شود (مربع دقیق
 * ۳۲۰×۳۲۰، JPEG کیفیت ۷۰) و به‌صورت «فایل» در /uploads/avatars ذخیره
 * می‌شود — نمایش دایره‌ای فقط با CSS انجام می‌شود، نه در فایل.
 */
export function AvatarCropDialog({
  file,
  onClose,
  onCropped,
}: {
  file: File | null;
  onClose: () => void;
  onCropped: (dataUrl: string) => void;
}) {
  const open = Boolean(file);
  const [loadedImg, setLoadedImg] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [uploading, setUploading] = useState(false);
  const dragRef = useRef<{ px: number; py: number; ox: number; oy: number } | null>(null);

  // تصویرِ فعال فقط وقتی فایلی باز است دیده می‌شود — مشتق در رندر (نه setState در افکت)
  const img = file ? loadedImg : null;

  // بارگذاری تصویر انتخاب‌شده — با تغییر فایل، زوم و جابه‌جایی ریست می‌شود
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      setLoadedImg(image);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
    };
    image.onerror = () => toast.error("خواندن تصویر ممکن نشد.");
    image.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const baseScale = img ? Math.max(PREVIEW / img.width, PREVIEW / img.height) : 1;
  const scale = baseScale * zoom;

  // تصویر همیشه کل دایره را می‌پوشاند — جابه‌جایی بیرون از این محدوده مهار می‌شود
  const clamp = useCallback(
    (x: number, y: number, s: number) => {
      const maxX = img ? Math.max(0, (img.width * s - PREVIEW) / 2) : 0;
      const maxY = img ? Math.max(0, (img.height * s - PREVIEW) / 2) : 0;
      return {
        x: Math.min(maxX, Math.max(-maxX, x)),
        y: Math.min(maxY, Math.max(-maxY, y)),
      };
    },
    [img]
  );

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    dragRef.current = { px: e.clientX, py: e.clientY, ox: offset.x, oy: offset.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    setOffset(clamp(d.ox + (e.clientX - d.px), d.oy + (e.clientY - d.py), scale));
  };
  const onPointerUp = () => {
    dragRef.current = null;
  };

  // برش → آپلود به سرور → برگرداندن URL فایل. اگر آپلود شکست بخورد دیالوگ
  // باز می‌ماند و خطا اعلان می‌شود (هرگز به base64 برنمی‌گردیم — دیتابیس
  // نباید دوباره آواتار حجیم data-URL بخورد).
  const crop = async () => {
    if (!img || uploading) return;
    const canvas = document.createElement("canvas");
    canvas.width = OUTPUT;
    canvas.height = OUTPUT;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      toast.error("پردازش تصویر ممکن نشد.");
      return;
    }
    // ناحیهٔ دایره (کادر PREVIEW×PREVIEW) در فضای پیش‌نمایش → کل خروجی
    const sw = PREVIEW / scale;
    const sh = PREVIEW / scale;
    const sx = img.width / 2 - offset.x / scale - sw / 2;
    const sy = img.height / 2 - offset.y / scale - sh / 2;
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, OUTPUT, OUTPUT);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
    if (!blob) {
      toast.error("ساخت تصویر ممکن نشد.");
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", new File([blob], "avatar.jpg", { type: "image/jpeg" }));
      const res = await fetch("/api/avatar", { method: "POST", body: fd });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; url?: string; error?: string } | null;
      if (!res.ok || !data?.ok || !data.url) {
        toast.error(data?.error ?? "آپلود تصویر ناموفق بود.");
        return;
      }
      onCropped(data.url);
      onClose();
    } catch {
      toast.error("ارتباط با سرور برقرار نشد.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <DialogContent className="max-w-md" dir="rtl">
        <DialogHeader>
          <DialogTitle>تنظیم عکس پروفایل</DialogTitle>
          <DialogDescription>تصویر را داخل دایره بکشید و با اسلایدر بزرگ‌نمایی کنید.</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col items-center gap-4">
          <div
            className="relative size-72 shrink-0 cursor-grab touch-none select-none overflow-hidden rounded-xl bg-cream active:cursor-grabbing"
            style={{ touchAction: "none" }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            {img ? (
              <img
                src={img.src}
                alt=""
                draggable={false}
                className="absolute left-1/2 top-1/2 max-w-none"
                style={{
                  width: img.width * scale,
                  height: img.height * scale,
                  transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
                }}
              />
            ) : (
              <span className="absolute inset-0 grid place-items-center text-sm text-smoke">در حال بارگذاری…</span>
            )}
            {/* ماسک دایره‌ای — بیرون دایره تیره می‌شود */}
            <div
              className="pointer-events-none absolute inset-0 rounded-full"
              style={{ boxShadow: "0 0 0 9999px rgba(15, 20, 13, 0.55)" }}
            />
          </div>

          <div className="flex w-full items-center gap-3">
            <span className="whitespace-nowrap text-xs font-bold text-smoke">بزرگ‌نمایی</span>
            <Slider
              dir="ltr"
              min={1}
              max={4}
              step={0.01}
              value={[zoom]}
              onValueChange={(v) => {
                const z = v[0] ?? 1;
                setZoom(z);
                setOffset((o) => clamp(o.x, o.y, baseScale * z));
              }}
              className="flex-1"
              aria-label="بزرگ‌نمایی تصویر"
            />
          </div>
        </div>

        <DialogFooter>
          <Button type="button" onClick={() => void crop()} disabled={!img || uploading} className="gap-1.5">
            <Crop className="size-4" />
            {uploading ? "در حال ذخیره…" : "برش و ثبت"}
          </Button>
          <Button type="button" variant="ghost" onClick={onClose}>
            انصراف
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
