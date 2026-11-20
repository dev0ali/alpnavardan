"use client";

/**
 * انتخابگر نویسندهٔ محتوا — مشترک بین ادیتور مقالات و گزارش سفرهای پنل.
 *
 *  - مدیر: نویسنده را از لیست کاربران سایت انتخاب می‌کند (کمبوباکس جستجودار
 *    با عکس پروفایل)؛ نقش نویسنده از «لیبل کنار نام کاربر» برداشته می‌شود
 *    و همان در سایت نمایش داده می‌شود.
 *  - ویرایشگر: روی حساب خودش قفل است و نمی‌تواند تغییرش دهد.
 */

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronsUpDown, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Field } from "@/components/admin/admin-ui";
import { InitialsAvatar } from "@/components/site/ui-bits";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/admin-auth-client";
import { authorRoleFor } from "@/lib/roles";
import { adminApi } from "@/components/admin/api";

/** نویسندهٔ قابل انتخاب — نام + نقش نمایشی (از لیبل کاربر) + عکس پروفایل */
export interface AuthorOption {
  name: string;
  role: string;
  avatar: string;
}

/** نشست کاربر + فهرست نویسندگان — منطق مشترک ادیتور مقاله و گزارش سفر.
 *  فهرست فقط برای مدیر بارگذاری می‌شود؛ ویرایشگر نویسندهٔ محتوا روی حساب
 *  خودش قفل است و نیازی به این فهرست ندارد. */
export function useAuthorPicker(): {
  me: ReturnType<typeof useAuth.getState>["user"];
  isAdmin: boolean;
  myRole: string;
  authors: AuthorOption[];
} {
  const me = useAuth((s) => s.user);
  const isAdmin = me?.role === "admin";
  /** نقش نمایشیِ کاربرِ واردشده — اولویت با «لیبل کنار نام کاربر» */
  const myRole = me?.label?.trim() || authorRoleFor(me?.role, me?.teamRole);
  const { data: authorsData } = useQuery({
    queryKey: ["admin-article-authors"],
    queryFn: () =>
      adminApi<{ authors: AuthorOption[] }>("/api/admin/articles/authors").then((d) => d?.authors ?? []),
    enabled: isAdmin,
  });
  return { me, isAdmin, myRole, authors: authorsData ?? [] };
}

/**
 * کمبوباکس جستجودار نویسنده — فقط برای مدیر:
 *  - جعبهٔ جستجوی کاربر بالای فهرست (جستجو روی نام و نقش)
 *  - چیدمان راست‌چین و فونت عادی (بدون بولد)
 */
export function AuthorCombobox({
  value,
  options,
  onChange,
}: {
  value: string;
  options: AuthorOption[];
  onChange: (name: string, role: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const current = options.find((a) => a.name === value);
  return (
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-label="انتخاب نویسنده"
          className="h-10 w-full justify-between px-3 font-normal"
        >
          <span className="flex min-w-0 items-center gap-2">
            {current ? (
              <>
                <InitialsAvatar name={current.name} size={22} src={current.avatar || undefined} />
                <span className="truncate text-right font-normal">{current.name}</span>
              </>
            ) : (
              <span className="text-smoke">انتخاب نویسنده…</span>
            )}
          </span>
          <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-[var(--radix-popover-trigger-width)] min-w-[260px] p-0"
        align="start"
        dir="rtl"
      >
        <Command
          dir="rtl"
          /* تطبیق زیررشتهٔ دقیق (نه فازی) — جستجوی نام/نقش بدون نتیجهٔ اضافی */
          filter={(v, search) => {
            const norm = (s: string) => s.trim().toLowerCase();
            return norm(v).includes(norm(search)) ? 1 : 0;
          }}
        >
          <CommandInput placeholder="جستجوی کاربر…" />
          <CommandList className="max-h-64">
            <CommandEmpty>کاربری یافت نشد.</CommandEmpty>
            <CommandGroup>
              {options.map((a) => (
                <CommandItem
                  key={a.name}
                  value={`${a.name} ${a.role}`.trim()}
                  onSelect={() => {
                    onChange(a.name, a.role);
                    setOpen(false);
                  }}
                  className="font-normal"
                >
                  <Check
                    className={cn("size-4 shrink-0", value === a.name ? "opacity-100" : "opacity-0")}
                  />
                  <InitialsAvatar name={a.name} size={22} src={a.avatar || undefined} />
                  <span className="min-w-0 flex-1 truncate text-right font-normal">{a.name}</span>
                  {a.role ? <span className="shrink-0 text-[11px] text-smoke">— {a.role}</span> : null}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/**
 * انتخابگر نویسندهٔ محتوا:
 *  - مدیر: از لیست کاربران سایت انتخاب می‌کند؛ نقش نویسنده از «لیبل» کنار نام
 *    کاربر برداشته می‌شود و همان در سایت نمایش داده می‌شود.
 *  - ویرایشگر: روی حساب خودش قفل است و نمی‌تواند تغییرش دهد.
 */
export function AuthorPicker({
  value,
  authors,
  lockedName,
  lockedRole,
  onChange,
}: {
  value: string;
  authors: AuthorOption[];
  /** نام قفل‌شده — فقط برای ویرایشگر پر می‌شود */
  lockedName?: string;
  lockedRole?: string;
  onChange: (name: string, role: string) => void;
}) {
  /* ویرایشگر → قفل روی حساب خودش */
  if (lockedName !== undefined) {
    return (
      <>
        <Field
          label="نویسنده"
          hint={
            <span className="inline-flex items-center gap-1">
              <Lock className="size-3" /> قفل — ویرایشگر فقط با حساب خودش محتوا منتشر می‌کند.
            </span>
          }
        >
          <Input value={lockedName} readOnly disabled aria-readonly="true" />
        </Field>
        <Field label="نقش نویسنده (خودکار از پروفایل)">
          <Input value={lockedRole ?? ""} readOnly disabled aria-readonly="true" />
        </Field>
      </>
    );
  }

  /* مدیر → انتخاب از لیست کاربران؛ نویسندهٔ فعلیِ غیرعضو هم به‌عنوان گزینه می‌ماند */
  const options = [...authors];
  if (value && !options.some((a) => a.name === value)) {
    options.unshift({ name: value, role: "", avatar: "" });
  }
  const current = options.find((a) => a.name === value);
  return (
    <>
      <Field
        label="نویسنده"
        hint="از لیست کاربران سایت انتخاب کنید — نقش نویسنده از لیبل کاربر برداشته می‌شود و در سایت نمایش داده می‌شود."
        className="sm:col-span-2"
      >
        <AuthorCombobox value={value} options={options} onChange={onChange} />
      </Field>
      <Field label="نقش نویسنده (خودکار از لیبل کاربر)" className="sm:col-span-2">
        <Input value={current?.role ?? ""} readOnly disabled aria-readonly="true" placeholder="با انتخاب نویسنده پر می‌شود" />
      </Field>
    </>
  );
}
