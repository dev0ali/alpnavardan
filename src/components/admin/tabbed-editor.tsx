"use client";

import { type ComponentType, type ReactNode, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/**
 * TabbedEditorDialog — قاب بزرگ و تب‌بندی‌شدهٔ ادیتورهای محتوا (B9).
 * روی دسکتاپ عریض (حدود ۱۱۰۰px) و بلند باز می‌شود؛ فیلدها به‌جای پشته‌شدن
 * در تب‌های بالای فرم دسته‌بندی می‌شوند و نوار تب‌ها هنگام اسکرول می‌چسبد.
 */

export interface EditorTabDef {
  key: string;
  label: string;
  icon?: ComponentType<{ className?: string }>;
}

export function TabbedEditorDialog({
  open,
  onOpenChange,
  title,
  description,
  tabs,
  footer,
  children,
  initialTab,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  description?: string;
  tabs: EditorTabDef[];
  footer?: ReactNode;
  children: (activeKey: string) => ReactNode;
  /** تب آغازین — پیش‌فرض تب نخست؛ مثلاً «مدارک» هنگام باز شدن از بخش مدارک ارسالی */
  initialTab?: string;
}) {
  const [internal, setInternal] = useState(initialTab ?? tabs[0]?.key ?? "");
  const active = tabs.some((t) => t.key === internal) ? internal : (tabs[0]?.key ?? "");
  // باز شدن هر بار ادیتور روی تب آغازین — تنظیم state حین رندر (الگوی رسمی React
  // برای «تنظیم state هنگام تغییر prop») به‌جای setState داخل افکت
  const [lastOpen, setLastOpen] = useState(open);
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) setInternal(initialTab ?? tabs[0]?.key ?? "");
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        dir="rtl"
        className="grid h-[88vh] w-[96vw] sm:!max-w-[1100px] !max-w-[96vw] grid-rows-[auto_auto_1fr_auto] !gap-0 !overflow-hidden !bg-cream !p-0 sm:!rounded-2xl"
        // بسته‌شدن فقط با دکمهٔ ضربدر/انصراف — کلیک بیرون، کلیک‌درون-بیرون و Escape
        // ناگهانی فرم را نبندد (درخواست کاربر: «فقط با دکمهٔ ضربدر بسته شود»).
        onInteractOutside={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        <DialogHeader className="border-b border-line bg-card px-5 py-3.5 text-right">
          <DialogTitle className="text-lg text-forest-ink">{title}</DialogTitle>
          {description ? <DialogDescription className="text-[12.5px] leading-6">{description}</DialogDescription> : null}
        </DialogHeader>

        {/* نوار تب‌ها — sticky بالای بدنه */}
        <div role="tablist" aria-label="بخش‌های فرم" className="border-b border-line bg-card/95 px-3 pt-1.5">
          <div className="flex gap-1 overflow-x-auto no-scrollbar pb-0">
            {tabs.map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                role="tab"
                type="button"
                aria-selected={active === key}
                onClick={() => setInternal(key)}
                className={cn(
                  "relative flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-t-lg px-3.5 py-2.5 text-[13px] font-bold transition-colors",
                  active === key
                    ? "bg-forest-tint text-forest-ink"
                    : "text-smoke hover:bg-sand hover:text-forest-ink"
                )}
              >
                {Icon ? <Icon className="size-4" /> : null}
                {label}
                {active === key ? (
                  <span className="absolute inset-x-2 bottom-0 h-[2.5px] rounded-full bg-forest" aria-hidden="true" />
                ) : null}
              </button>
            ))}
          </div>
        </div>

        {/* بدنهٔ اسکرول‌شو */}
        <div className="min-h-0 overflow-y-auto px-5 py-4 scrollbar-slim" role="tabpanel">
          {children(active)}
        </div>

        {footer ? (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-card px-5 py-3">
            {footer}
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
