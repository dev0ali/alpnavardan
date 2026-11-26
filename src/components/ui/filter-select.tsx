"use client";

import * as React from "react";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { CheckIcon, ChevronDownIcon } from "lucide-react";

import { cn } from "@/lib/utils";

export interface FilterSelectOption {
  value: string;
  label: string;
}

interface FilterSelectProps {
  value: string;
  onValueChange: (value: string) => void;
  options: readonly FilterSelectOption[];
  placeholder?: string;
  /** متن جایگزین روی دکمهٔ تریگر (مثلاً نمایش «درجه سختی» وقتی «همه سطوح» انتخاب شده) */
  displayLabel?: string;
  icon?: React.ReactNode;
  className?: string;
  contentClassName?: string;
  side?: "top" | "right" | "bottom" | "left";
  align?: "start" | "center" | "end";
  avoidCollisions?: boolean;
  dir?: "rtl" | "ltr";
  disabled?: boolean;
  "aria-label"?: string;
}

/**
 * دراپ‌داون غیرمودال برای فیلترها و فرم‌های عمومی.
 *
 * چرا از Popover (modal={false}) به‌جای Radix Select استفاده می‌کنیم؟
 * Radix Select به‌صورت پیش‌فرض و غیرقابل‌تغییر از RemoveScroll استفاده می‌کند
 * و هنگام باز شدن به <body> ویژگی data-scroll-locked="1" و overflow:hidden!
 * می‌دهد؛ این کار هم اسکرول صفحه را قفل می‌کند و هم هدر sticky سایت را در حالت
 * اسکرول‌شده از صفحه بیرون می‌اندازد. Popover غیرمودال بدون قفل اسکرول،
 * باز شدن رو‌به‌پایین و سازگاری کامل RTL/کیبورد را فراهم می‌کند.
 */
export function FilterSelect({
  value,
  onValueChange,
  options,
  placeholder,
  displayLabel,
  icon,
  className,
  contentClassName,
  side = "bottom",
  align = "start",
  avoidCollisions = false,
  dir = "rtl",
  disabled = false,
  "aria-label": ariaLabel,
}: FilterSelectProps) {
  const [open, setOpen] = React.useState(false);
  const listboxId = React.useId();
  const listRef = React.useRef<HTMLDivElement | null>(null);

  const selectedOption = options.find((o) => o.value === value);
  const shownText = displayLabel ?? selectedOption?.label ?? placeholder ?? "";
  const isPlaceholder = !displayLabel && !selectedOption && !!placeholder;

  // هنگام باز شدن لیست، گزینهٔ انتخاب‌شده داخل دید باشد
  React.useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(() => {
      const selectedEl = listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]');
      selectedEl?.scrollIntoView({ block: "nearest" });
    });
    return () => cancelAnimationFrame(raf);
  }, [open]);

  const handleListKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(
      listRef.current?.querySelectorAll<HTMLButtonElement>('[role="option"]') ?? []
    );
    if (items.length === 0) return;
    const idx = items.findIndex((el) => el === document.activeElement);

    if (e.key === "ArrowDown") {
      e.preventDefault();
      items[(idx + 1) % items.length]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      items[(idx - 1 + items.length) % items.length]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      items[items.length - 1]?.focus();
    }
  };

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={setOpen} modal={false}>
      <PopoverPrimitive.Trigger asChild>
        <button
          type="button"
          role="combobox"
          dir={dir}
          disabled={disabled}
          aria-expanded={open}
          aria-controls={listboxId}
          aria-haspopup="listbox"
          aria-label={ariaLabel}
          data-placeholder={isPlaceholder ? "" : undefined}
          className={cn(
            "border-input data-[placeholder]:text-muted-foreground [&_svg:not([class*='text-'])]:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 dark:bg-input/30 dark:hover:bg-input/50 flex h-9 w-fit cursor-pointer items-center justify-between gap-2 rounded-md border bg-transparent px-3 py-2 text-sm whitespace-nowrap shadow-xs transition-[color,box-shadow] outline-none focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
            className
          )}
        >
          <span className="flex min-w-0 items-center gap-2 truncate">
            {icon}
            <span className="truncate">{shownText}</span>
          </span>
          <ChevronDownIcon
            className={cn(
              "size-4 shrink-0 opacity-50 transition-transform duration-200",
              open && "rotate-180"
            )}
            aria-hidden="true"
          />
        </button>
      </PopoverPrimitive.Trigger>

      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          dir={dir}
          side={side}
          align={align}
          sideOffset={6}
          avoidCollisions={avoidCollisions}
          onOpenAutoFocus={(e) => e.preventDefault()}
          className={cn(
            "bg-popover text-popover-foreground data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=top]:slide-in-from-bottom-2 scrollbar-slim z-40 max-h-64 min-w-[max(8rem,var(--radix-popover-trigger-width))] origin-(--radix-popover-content-transform-origin) overflow-x-hidden overflow-y-auto rounded-xl border border-line p-1 shadow-md outline-hidden",
            contentClassName
          )}
        >
          <div
            id={listboxId}
            ref={listRef}
            role="listbox"
            aria-label={ariaLabel}
            onKeyDown={handleListKeyDown}
            className="flex flex-col gap-0.5"
          >
            {options.map((opt) => {
              const selected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    onValueChange(opt.value);
                    setOpen(false);
                  }}
                  className={cn(
                    "hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground relative flex w-full cursor-pointer items-center gap-2 rounded-lg py-1.5 pr-8 pl-2.5 text-right text-sm outline-hidden select-none transition-colors",
                    selected && "bg-accent/60 font-semibold text-accent-foreground"
                  )}
                >
                  <span className="absolute right-2 flex size-3.5 items-center justify-center">
                    {selected ? <CheckIcon className="size-4 text-forest" aria-hidden="true" /> : null}
                  </span>
                  <span className="truncate">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
