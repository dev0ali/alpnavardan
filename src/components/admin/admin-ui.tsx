"use client";

import { type ComponentType, type ReactNode, useEffect, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Loader2, Lock, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/admin-auth-client";
import { authorRoleFor } from "@/lib/roles";
import { toFa } from "@/lib/fa";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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

/* ── Shared admin form widgets — one visual language for every editor ── */

/**
 * نویسندهٔ قفل‌شده — نام و نقش نویسنده از حساب کاربر لوگین‌شده برداشته می‌شود
 * و این دو باکس در «اطلاعات پایه» قابل ویرایش نیستند (درخواست کاربر).
 * نقش از «نقش کاربر در گروه» پروفایل می‌آید (نه سطح دسترسی پنل).
 */
export function useAuthorFromSession(): { name: string; role: string } {
  const user = useAuth((s) => s.user);
  return { name: user?.fullName ?? "", role: authorRoleFor(user?.role, user?.teamRole) };
}

export function LockedAuthorFields({
  author,
  authorRole,
  nameLabel = "نویسنده (از حساب کاربری شما)",
  roleLabel = "نقش نویسنده (خودکار)",
  showRole = true,
}: {
  author: string;
  authorRole: string;
  nameLabel?: string;
  roleLabel?: string;
  /** فیلد «نقش نویسنده» برای بخش‌هایی که نقش از پروفایل خودِ نویسنده خوانده می‌شود */
  showRole?: boolean;
}) {
  return (
    <>
      <Field label={nameLabel} hint={<span className="inline-flex items-center gap-1"><Lock className="size-3" /> قفل — از حساب کاربر واردشده پر می‌شود.</span>}>
        <Input value={author} readOnly disabled aria-readonly="true" />
      </Field>
      {showRole && (
        <Field label={roleLabel}>
          <Input value={authorRole} readOnly disabled aria-readonly="true" />
        </Field>
      )}
    </>
  );
}

/** Labeled field wrapper (vertical). */
export function Field({
  label,
  hint,
  children,
  className = "",
}: {
  label: ReactNode;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`space-y-1.5 ${className}`}>
      <Label className="text-xs font-bold text-forest-ink">{label}</Label>
      {children}
      {hint ? <p className="text-[11px] leading-5 text-smoke">{hint}</p> : null}
    </div>
  );
}

/** Labeled text input. */
export function TextField({
  label,
  value,
  onChange,
  placeholder,
  hint,
  className,
  type = "text",
  dir,
  autoComplete,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  hint?: string;
  className?: string;
  type?: string;
  /** جهت ورودی — برای دادهٔ لاتین (ایمیل/موبایل/رمز/اسلاگ) حتماً "ltr" تا کرسر قفل نشود */
  dir?: "ltr" | "rtl" | "auto";
  /** خاموش‌کردن autocomplete مرورگر — برای فیلدهای رمز "new-password" تا رمز ذخیره‌شدهٔ مرورگر بی‌اجازه پر نشود */
  autoComplete?: string;
}) {
  return (
    <Field label={label} hint={hint} className={className}>
      <Input
        type={type}
        dir={dir}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
      />
    </Field>
  );
}

/** Labeled number input (LTR digits inside, RTL label outside). */
export function NumField({
  label,
  value,
  onChange,
  hint,
  className,
  placeholder,
  disabled = false,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  hint?: string;
  className?: string;
  placeholder?: string;
  /** قفل فیلد — مثل قیمت وقتی برنامه «رایگان» است */
  disabled?: boolean;
}) {
  return (
    <Field label={label} hint={hint} className={className}>
      <Input
        type="number"
        dir="ltr"
        className="text-left"
        value={Number.isFinite(value) ? value : 0}
        placeholder={placeholder}
        disabled={disabled}
        aria-disabled={disabled}
        onChange={(e) => {
          const n = Number(e.target.value);
          onChange(Number.isFinite(n) ? n : 0);
        }}
      />
    </Field>
  );
}

/** Labeled Select dropdown (Persian option values). */
export function SelectField({
  label,
  value,
  onChange,
  options,
  placeholder = "انتخاب کنید",
  className,
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: readonly string[];
  placeholder?: string;
  className?: string;
  hint?: string;
}) {
  return (
    <Field label={label} hint={hint} className={className}>
      <Select value={value || undefined} onValueChange={onChange} dir="rtl">
        <SelectTrigger className="w-full">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o} value={o}>
              {o}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

/* ── آکاردئون انحصاری — در هر گروه فقط یک کشو باز می‌ماند (خواستهٔ کاربر):
      باز کردن یک کشو، کشوهای بازِ قبلیِ همان گروه را خودکار می‌بندد
      (مثلاً «هیرو صفحه اصلی» و «هیرو صفحات» در سفارشی‌سازی سایت).
      گروه خالی = رفتار عادی useState (بدون هماهنگی). ── */
const exclusiveFolds = new Map<string, Map<number, (open: boolean) => void>>();
let exclusiveFoldSeq = 0;

/** وضعیت باز/بستهٔ کشو با هماهنگی گروهی — جایگزین useState برای آکاردئون‌ها. */
export function useExclusiveOpen(group: string, initial = false) {
  const [open, setOpenRaw] = useState(initial);
  /** شناسهٔ یکتای کشو در گروه — یک‌بار با مقداردهی تنبل ساخته می‌شود */
  const [id] = useState(() => ++exclusiveFoldSeq);

  useEffect(() => {
    if (!group) return;
    let set = exclusiveFolds.get(group);
    if (!set) {
      set = new Map();
      exclusiveFolds.set(group, set);
    }
    const apply = (v: boolean) => setOpenRaw(v);
    set.set(id, apply);
    return () => {
      exclusiveFolds.get(group)?.delete(id);
    };
  }, [group, id]);

  /** کلونجرِ تازهٔ هر رندر — مقدار جاری open بدون ref خوانده می‌شود */
  const setOpen = (v: boolean | ((prev: boolean) => boolean)) => {
    const next = typeof v === "function" ? (v as (p: boolean) => boolean)(open) : v;
    setOpenRaw(next);
    if (next && group) {
      const set = exclusiveFolds.get(group);
      if (set) {
        for (const [oid, apply] of set) {
          if (oid !== id) apply(false);
        }
      }
    }
  };

  return [open, setOpen] as const;
}

/** Titled section card used inside the big editors.
 *
 * سه حالت دارد:
 *  ۱) ساده (پیش‌فرض) — محتوا همیشه باز و مستقیم رندر می‌شود (ادیتورهای بزرگ)
 *  ۲) کنترل‌شده — onHeaderToggle + headerExpanded از فراخواننده می‌آید (الگوی قدیمی)؛
 *     محتوا مستقیم رندر می‌شود و فراخواننده خودش جمع/باز می‌کند
 *  ۳) خودکار — فقط collapsible بدهید؛ وضعیت باز/بسته داخلی مدیریت می‌شود و
 *     محتوا با انیمیشن grid-rows باز/بسته می‌شود. پیش‌فرض «بسته» است
 *     (defaultOpen=false) — خواستهٔ کاربر برای باکس‌های SEO و اعلان‌ها.
 */
export function SectionCard({
  title,
  desc,
  icon: Icon,
  action,
  children,
  className = "",
  onHeaderToggle,
  headerExpanded,
  collapsible = false,
  defaultOpen = false,
  exclusiveGroup,
}: {
  title: string;
  desc?: string;
  icon?: ComponentType<{ className?: string }>;
  /** دکمه/اکشن کنار تیتر (مثل «الگوهای آماده») — در انتهای هدر می‌نشیند */
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  /** وقتی ست شود، کل هدر باکس کلیک‌خور می‌شود (باز/بسته آکاردئونی) */
  onHeaderToggle?: () => void;
  headerExpanded?: boolean;
  /** حالت آکاردئونی خودکار — وضعیت داخلی؛ محتوا هنگام بسته‌شدن جمع می‌شود */
  collapsible?: boolean;
  /** شروع وضعیت حالت خودکار — پیش‌فرض بسته */
  defaultOpen?: boolean;
  /** گروه آکاردئون انحصاری — با باز شدن این باکس، بقیهٔ باکس‌های هم‌گروه بسته می‌شوند */
  exclusiveGroup?: string;
}) {
  const [innerOpen, setInnerOpen] = useExclusiveOpen(exclusiveGroup ?? "", defaultOpen);
  const isCollapsible = collapsible || !!onHeaderToggle;
  const expanded = onHeaderToggle ? (headerExpanded ?? false) : innerOpen;
  const toggle = onHeaderToggle ?? (() => setInnerOpen((v) => !v));
  return (
    <div
      data-ap-card=""
      data-ap-fold={isCollapsible ? "" : undefined}
      className={cn(
        "rounded-2xl border border-line p-4",
        isCollapsible ? "bg-card/40" : "bg-card",
        className
      )}
    >
      <div
        data-ap-card-head=""
        className={cn(
          "flex items-center gap-2.5",
          isCollapsible &&
            "-mx-2 cursor-pointer select-none rounded-xl px-2 py-1.5 focus-visible:outline-none",
          !collapsible && "mb-3"
        )}
        {...(isCollapsible
          ? {
              role: "button",
              tabIndex: 0,
              "aria-expanded": expanded,
              onClick: toggle,
              onKeyDown: (e: React.KeyboardEvent) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  toggle();
                }
              },
            }
          : {})}
      >
        {Icon ? (
          <span
            data-ap-card-icon=""
            className="flex size-8 items-center justify-center rounded-lg bg-forest-tint text-forest-ink"
          >
            <Icon className="size-4" />
          </span>
        ) : null}
        <div className="min-w-0 flex-1">
          <h4 className="text-sm font-bold text-forest-ink">{title}</h4>
          {desc ? <p className="text-[11px] leading-4 text-smoke">{desc}</p> : null}
        </div>
        {isCollapsible ? (
          <span
            aria-hidden="true"
            className={cn(
              "grid size-6 shrink-0 place-items-center rounded-full border border-line bg-card text-smoke transition-transform duration-200",
              expanded && "rotate-180"
            )}
          >
            <ChevronDown className="size-3.5" />
          </span>
        ) : null}
        {action ? (
          <div
            className="ms-auto shrink-0"
            onClick={isCollapsible ? (e) => e.stopPropagation() : undefined}
            onKeyDown={isCollapsible ? (e) => e.stopPropagation() : undefined}
          >
            {action}
          </div>
        ) : null}
      </div>
      {/* محتوا — سه حالت:
          ۱) کارت ساده (نه collapsible و نه کنترل‌شده) → محتوا همیشه مستقیم و باز رندر می‌شود
          ۲) کنترل‌شده (onHeaderToggle) → مستقیم؛ فراخواننده خودش جمع/باز می‌کند (الگوی قدیمی)
          ۳) آکاردئونی خودکار (collapsible) → با grid-rows انیمیت باز/بسته می‌شود (پیش‌فرض بسته) */}
      {isCollapsible && !onHeaderToggle ? (
        <div
          aria-hidden={!expanded}
          className={cn(
            "grid transition-all duration-300 ease-in-out",
            expanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
          )}
        >
          <div className="overflow-hidden">
            <div className={expanded ? "pt-3" : ""}>{children}</div>
          </div>
        </div>
      ) : (
        children
      )}
    </div>
  );
}

/** Bordered row shell for dynamic list editors. */
export function RowShell({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-xl border border-line bg-card p-3 shadow-card ${className}`}>
      {children}
    </div>
  );
}

/** Small square icon button (reorder / add / remove in dynamic rows). */
export function MiniIconBtn({
  icon: Icon,
  title,
  onClick,
  disabled,
  tone = "neutral",
}: {
  icon: ComponentType<{ className?: string }>;
  title: string;
  onClick: () => void;
  disabled?: boolean;
  tone?: "neutral" | "danger" | "accent";
}) {
  const tones = {
    neutral: "text-smoke hover:bg-forest-tint hover:text-forest-ink",
    danger: "text-bad hover:bg-bad-tint hover:text-bad",
    accent: "text-forest-ink hover:bg-forest-tint",
  } as const;
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      title={title}
      aria-label={title}
      disabled={disabled}
      onClick={onClick}
      className={`size-8 shrink-0 rounded-lg ${tones[tone]}`}
    >
      <Icon className="size-4" />
    </Button>
  );
}

/** Trash button with an RTL confirm dialog. */
export function DeleteButton({
  onConfirm,
  message = "این رکورد برای همیشه حذف می‌شود. مطمئنید؟",
  title = "حذف",
}: {
  onConfirm: () => void;
  message?: string;
  title?: string;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          title={title}
          aria-label={title}
          className="size-8 shrink-0 rounded-lg text-bad hover:bg-bad-tint hover:text-bad"
        >
          <Trash2 className="size-4" />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="text-forest-ink">تایید حذف</AlertDialogTitle>
          <AlertDialogDescription>{message}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>انصراف</AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            className="bg-bad text-white hover:bg-bad/90"
          >
            بله، حذف کن
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Centered spinner while a section loads its data. */
export function AdminLoading({ label = "در حال بارگذاری…" }: { label?: string }) {  return (
    <div className="flex items-center justify-center gap-2 py-16 text-smoke" role="status">
      <Loader2 className="size-5 animate-spin text-forest" />
      <span className="text-sm">{label}</span>
    </div>
  );
}

/** Empty-state hint for lists without rows. */
export function EmptyHint({
  icon: Icon,
  title,
  desc,
}: {
  icon?: ComponentType<{ className?: string }>;
  title: string;
  desc?: string;
}) {
  return (
    <div className="flex flex-col items-center gap-2 py-14 text-center">
      {Icon ? <Icon className="size-10 text-smoke/60" /> : null}
      <p className="text-sm font-bold text-forest-ink">{title}</p>
      {desc ? <p className="max-w-sm text-xs leading-6 text-smoke">{desc}</p> : null}
    </div>
  );
}

/**
 * Client-side pager footer — same look in every admin list (قبلی/شماره‌ها/بعدی).
 * `page` is 0-based and must already be clamped to [0, pageCount-1].
 */
export function AdminPager({
  page,
  pageCount,
  total,
  unit,
  onPage,
}: {
  page: number;
  pageCount: number;
  total: number;
  unit: string;
  onPage: (p: number) => void;
}) {
  if (total === 0) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3">
      <p className="text-[11px] text-smoke">
        صفحهٔ {toFa(page + 1)} از {toFa(pageCount)} — {toFa(total)} {unit}
      </p>
      <div className="flex items-center gap-1">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={page === 0}
          onClick={() => onPage(page - 1)}
          className="gap-1"
        >
          <ChevronRight className="size-4" />
          قبلی
        </Button>
        {Array.from({ length: pageCount }).map((_, i) => (
          <button
            key={i}
            type="button"
            onClick={() => onPage(i)}
            aria-label={`صفحهٔ ${toFa(i + 1)}`}
            className={`grid size-8 place-items-center rounded-lg text-xs font-bold transition-colors ${
              i === page ? "bg-forest text-white shadow-sm" : "text-smoke hover:bg-forest-tint hover:text-forest-ink"
            }`}
          >
            {toFa(i + 1)}
          </button>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={page >= pageCount - 1}
          onClick={() => onPage(page + 1)}
          className="gap-1"
        >
          بعدی
          <ChevronLeft className="size-4" />
        </Button>
      </div>
    </div>
  );
}

/* Intro text now lives directly in the AdminView top bar. */
