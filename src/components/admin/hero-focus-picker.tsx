"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Crop, RotateCcw } from "lucide-react";
import { previewSrc } from "@/lib/media-preview";
import { heroFocusParts } from "@/lib/hero-crop";
import { toFa } from "@/lib/fa";

/* ── انتخاب‌گر محدودهٔ نمایش هیرو (خواستهٔ صاحب سایت) ─────────────────────────
 * بعد از انتخاب تصویر هیرو، یک کادر مستطیلی «هم‌مقیاس با هیروی نمایشی» روی
 * تصویر می‌نشیند و مدیر تعیین می‌کند برداشت نمایش از کدام قسمت تصویر
 * انجام شود. خروجی «X% Y%» است (همان object-position استاندارد CSS)؛ به همین
 * دلیل با تغییر اندازهٔ هیرو در آینده هم همان درصدها نتیجهٔ درست می‌دهند.
 *
 * هندسهٔ کادر دقیقاً مثل object-cover است: کادر همیشه یک سمت تصویر را کامل
 * می‌پوشاند و فقط روی محور دیگر جابه‌جا می‌شود — همان بخشی که در نمایش
 * واقعی هیرو بریده می‌شود.
 */

/** سقف ارتفاع نمایش انتخاب‌گر — تصاویر عمودی هم در کادر جا شوند */
const MAX_STAGE_H = 380;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const pct = (v: number) => `${Math.round(v * 100) / 100}%`;

export function HeroFocusPicker({
  image,
  frameW,
  frameH,
  focus,
  defaultFocus,
  onChange,
}: {
  /** نشانی تصویر هیرو (اثرگذار: انتخابی یا پیش‌فرض صفحه) */
  image: string;
  /** اندازهٔ مرجع کادر هیرو — نسبت برداشت از همین ساخته می‌شود */
  frameW: number;
  frameH: number;
  /** مقدار ذخیره‌شدهٔ «X% Y%» — خالی = پیش‌فرض سایت */
  focus: string;
  /** مقدار پیش‌فرض سایت (نمایش اولیهٔ کادر وقتی چیزی ذخیره نشده) */
  defaultFocus: string;
  onChange: (v: string) => void;
}) {
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null);
  const [stageW, setStageW] = useState(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ axis: "x" | "y"; start: number; off: number } | null>(null);

  /* تغییر تصویر → اندازه‌گیری دوباره (الگوی رسمی React — ست کردن state حین رندر) */
  const [lastImage, setLastImage] = useState(image);
  if (lastImage !== image) {
    setLastImage(image);
    setNat(null);
  }

  /* عرض موجود برای نمایش تصویر — با تغییر اندازهٔ فرم هم به‌روز می‌شود */
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => setStageW(el.clientWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const frameAspect = frameW / frameH;
  const parts = heroFocusParts(focus) ?? heroFocusParts(defaultFocus) ?? { x: 50, y: 50 };

  /* هندسهٔ نمایش: اندازهٔ تصویر روی صفحه + اندازه/محدودهٔ کادر برداشت */
  const geom = useMemo(() => {
    if (!nat || stageW <= 0) return null;
    const imgAspect = nat.w / nat.h;
    let w = stageW;
    let h = stageW / imgAspect;
    if (h > MAX_STAGE_H) {
      h = MAX_STAGE_H;
      w = h * imgAspect;
    }
    if (imgAspect > frameAspect) {
      // تصویر پهن‌تر از کادر → بردهاشت افقی؛ کادر تمام‌ارتفاع
      const rectW = h * frameAspect;
      return { w, h, axis: "x" as const, rectW, rectH: h, maxX: Math.max(0, w - rectW) };
    }
    // تصویر بلندتر (یا هم‌نسبت) → برداشت عمودی؛ کادر تمام‌عرض
    const rectH = w / frameAspect;
    return { w, h, axis: "y" as const, rectW: w, rectH, maxX: 0, maxY: Math.max(0, h - rectH) };
  }, [nat, stageW, frameAspect]);

  const axis = geom?.axis ?? "x";
  const max = axis === "x" ? geom?.maxX ?? 0 : geom?.maxY ?? 0;
  const off = axis === "x" ? (parts.x / 100) * max : (parts.y / 100) * max;
  const exactFit = !!geom && max <= 0.5;

  const setOffset = (v: number) => {
    if (!geom || max <= 0) return;
    const c = clamp(v, 0, max);
    const p = (c / max) * 100;
    onChange(axis === "x" ? `${pct(p)} ${pct(parts.y)}` : `${pct(parts.x)} ${pct(p)}`);
  };

  /* جابه‌جایی کادر با درگ — مختصات فیزیکی (left/top) است و به RTL ربط ندارد */
  const onRectDown = (e: React.PointerEvent) => {
    if (!geom || max <= 0) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch (err) {
    }
    setDrag({ axis, start: axis === "x" ? e.clientX : e.clientY, off });
  };
  const onRectMove = (e: React.PointerEvent) => {
    if (!drag) return;
    const delta = drag.axis === "x" ? e.clientX - drag.start : e.clientY - drag.start;
    setOffset(drag.off + delta);
  };
  const endDrag = () => setDrag(null);

  /* کلیک روی تصویر → مرکز کادر همان‌جا بنشیند */
  const onStageDown = (e: React.PointerEvent) => {
    if (!geom || max <= 0) return;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    if (axis === "x") {
      setOffset(e.clientX - r.left - geom.rectW / 2);
    } else {
      setOffset(e.clientY - r.top - geom.rectH / 2);
    }
  };


  if (!image) return null;

  return (
    <div className="space-y-2" dir="ltr">
      <p className="flex items-center gap-1.5 text-[11.5px] font-bold leading-5 text-forest-ink">
        <Crop className="size-3.5 shrink-0 text-forest" aria-hidden="true" />
        انتخاب محدودهٔ نمایش هیرو
        <span className="font-normal text-smoke">— کادر، هم‌مقیاس هیروی نمایشی است؛ با کشیدن یا کلیک مشخص کنید نمایش سایت از کدام قسمت تصویر برداشت شود.</span>
      </p>

      <div
        ref={stageRef}
        className="relative w-full touch-none select-none overflow-hidden rounded-xl border border-line bg-sand/60"
        onPointerDown={onStageDown}
      >
        {geom ? (
          <div
            className="relative mx-auto"
            style={{ width: geom.w, height: geom.h, cursor: max > 0 ? (drag ? "grabbing" : "grab") : "default" }}
          >
            <img
              src={previewSrc(image)}
              alt="تصویر هیرو برای انتخاب محدوده"
              draggable={false}
              className="pointer-events-none absolute inset-0 h-full w-full object-fill"
            />
            {max > 0 ? (
              <div
                role="slider"
                tabIndex={0}
                aria-label={axis === "x" ? "موقعیت افقی برداشت هیرو" : "موقعیت عمودی برداشت هیرو"}
                aria-valuenow={Math.round(axis === "x" ? parts.x : parts.y)}
                aria-valuemin={0}
                aria-valuemax={100}
                onPointerDown={onRectDown}
                onPointerMove={onRectMove}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                onKeyDown={(e) => {
                  if (!geom) return;
                  const step = max / 20;
                  if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
                    e.preventDefault();
                    setOffset(off - step);
                  } else if (e.key === "ArrowRight" || e.key === "ArrowDown") {
                    e.preventDefault();
                    setOffset(off + step);
                  }
                }}
                className="absolute cursor-grab rounded-lg border-2 border-sun shadow-[0_0_0_9999px_rgba(15,36,25,0.55)] active:cursor-grabbing"
                style={
                  axis === "x"
                    ? { left: off, top: 0, width: geom.rectW, height: geom.rectH }
                    : { left: 0, top: off, width: geom.rectW, height: geom.rectH }
                }
              >
                <span className="absolute left-1/2 top-1.5 -translate-x-1/2 whitespace-nowrap rounded-full bg-sun px-2 py-0.5 text-[10px] font-extrabold text-ink-on-sun shadow-sm" dir="rtl">
                  نمایش هیرو
                </span>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="flex h-40 items-center justify-center text-[11px] text-smoke">در حال بارگذاری تصویر…</div>
        )}

        {/* اندازه‌گیری نامرئی تصویر — پیش از نمایش کادر */}
        <img
          src={previewSrc(image)}
          alt=""
          className="pointer-events-none absolute h-0 w-0 opacity-0"
          onLoad={(e) => setNat({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2" dir="rtl">
        <p className="text-[11px] leading-5 text-smoke">
          {exactFit
            ? "تصویر دقیقاً هم‌نسبت کادر هیرو است — تمام تصویر نمایش داده می‌شود."
            : axis === "x"
              ? `برداشت افقی: ${toFa(Math.round(parts.x))}٪ — با کشیدن کادر تنظیم کنید.`
              : `برداشت عمودی: ${toFa(Math.round(parts.y))}٪ — با کشیدن کادر تنظیم کنید.`}
        </p>
        {focus.trim() ? (
          <button
            type="button"
            onClick={() => onChange("")}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-smoke transition-colors hover:text-bad"
          >
            <RotateCcw className="size-3" aria-hidden="true" />
            بازنشانی به پیش‌فرض
          </button>
        ) : null}
      </div>
    </div>
  );
}
