"use client";

import { useState } from "react";
import { Pipette, X } from "lucide-react";
import { toast } from "sonner";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CUSTOM_COLORS_KEY, PaletteBody } from "@/components/admin/rich-text-editor";
import { cn } from "@/lib/utils";

/** رنگ‌های ذخیره‌شدهٔ مشترک با ویرایشگر متن (همان کلید localStorage). */
function loadCustomColors(): string[] {
  try {
    const raw = localStorage.getItem(CUSTOM_COLORS_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

/**
 * فیلد انتخاب رنگ — همان باکس رنگ ویرایشگر متن (پالت ۴۰ رنگ + رنگ‌های
 * ذخیره‌شدهٔ مشترک + HEX/انتخاب گرافیکی) که مثل ادیتور به‌صورت شناور باز می‌شود.
 * خالی = پیش‌فرض.
 */
export function ColorField({
  label,
  value,
  onChange,
  hint,
  fallback,
}: {
  label: string;
  /** کد رنگ HEX؛ رشتهٔ خالی یعنی پیش‌فرض */
  value: string;
  onChange: (hex: string) => void;
  hint?: string;
  /** رنگ نمایشی نمونه وقتی value خالی است */
  fallback?: string;
}) {
  const [open, setOpen] = useState(false);
  const [customColors, setCustomColors] = useState<string[]>(loadCustomColors);

  const saveCustomColor = (hex: string) => {
    const c = hex.toUpperCase();
    setCustomColors((prev) => {
      if (prev.includes(c)) return prev;
      const next = [...prev, c].slice(-14);
      try {
        localStorage.setItem(CUSTOM_COLORS_KEY, JSON.stringify(next));
      } catch {
        /* حافظه در دسترس نیست — بی‌خیال */
      }
      return next;
    });
    toast.success(`رنگ ${c} در پالت ذخیره شد.`);
  };

  const clearCustomColors = () => {
    setCustomColors([]);
    try {
      localStorage.removeItem(CUSTOM_COLORS_KEY);
    } catch {
      /* بی‌خیال */
    }
  };

  return (
    <div className="flex items-center gap-2 rounded-xl border border-line bg-card px-3 py-2" title={hint}>
      <span className="min-w-0 flex-1 truncate text-right text-xs font-bold text-forest-ink">{label}</span>
      <span className="shrink-0 font-mono text-xs text-smoke" dir="ltr">
        {value || fallback || ""}
      </span>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={label}
            className={cn(
              "grid size-8 shrink-0 place-items-center rounded-lg border transition-colors",
              value ? "border-line" : "border-dashed border-line hover:border-forest/40"
            )}
            style={{ background: value || fallback || "transparent" }}
          >
            {!value && !fallback ? <Pipette className="size-3.5 text-smoke" /> : null}
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-3" align="start" side="bottom">
          <PaletteBody
            title="انتخاب رنگ"
            currentHex={value || "#ffffff"}
            customColors={customColors}
            onApply={(hex) => onChange(hex)}
            onSaveCustom={saveCustomColor}
            onClearCustom={clearCustomColors}
          />
        </PopoverContent>
      </Popover>
      {value ? (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="بازگشت به پیش‌فرض"
          title="بازگشت به پیش‌فرض"
          className="grid size-7 shrink-0 place-items-center rounded-lg text-smoke transition-colors hover:bg-bad-tint hover:text-bad"
        >
          <X className="size-3.5" />
        </button>
      ) : null}
    </div>
  );
}
