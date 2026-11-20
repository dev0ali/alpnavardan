#!/usr/bin/env python3
"""۱) حذف آیکون چرخدندهٔ «تنظیمات سایت» از باکس عنوان بخش‌های پنل (خواستهٔ کاربر).
۲) زیرساخت آکاردئون انحصاری در admin-ui.tsx:
   - هوک useExclusiveOpen(group): در هر گروه فقط یک کشوی باز
   - پراپ exclusiveGroup روی SectionCard برای حالت خودکار (collapsible)
"""

def rd(p):
    return open(p, encoding="utf-8").read()

def wr_crlf(p, s):
    open(p, "w", encoding="utf-8", newline="\r\n").write(s)

# ─────────────────── 1) admin/index.tsx — حذف دکمهٔ چرخدنده ───────────────────
P = "/home/z/my-project/src/components/views/admin/index.tsx"
src = rd(P)

old = (
    '              <div className="flex shrink-0 items-center gap-2">\n'
    '                {user.role === "admin" ? (\n'
    '                  <button\n'
    '                    type="button"\n'
    '                    onClick={() => setSection("settings")}\n'
    '                    aria-label="تنظیمات سایت"\n'
    '                    title="تنظیمات سایت"\n'
    '                    className="grid size-9 place-items-center rounded-xl border border-line bg-card text-smoke transition-colors hover:bg-forest-tint hover:text-forest"\n'
    '                  >\n'
    '                    <SettingsIcon className="size-4" />\n'
    '                  </button>\n'
    '                ) : null}\n'
    '              </div>\n'
)
assert src.count(old) == 1, "index.tsx: gear button block not found"
src = src.replace(old, "")
wr_crlf(P, src)
print("admin/index.tsx OK — gear button removed")

# ─────────────────── 2) admin-ui.tsx — آکاردئون انحصاری ───────────────────
P = "/home/z/my-project/src/components/admin/admin-ui.tsx"
src = rd(P)

# 2a) react imports — افزودن useCallback/useEffect/useRef
old = 'import { type ComponentType, type ReactNode, useState } from "react";'
new = 'import { type ComponentType, type ReactNode, useCallback, useEffect, useRef, useState } from "react";'
assert src.count(old) == 1, "admin-ui: react import"
src = src.replace(old, new)

# 2b) هوک آکاردئون انحصاری — قبل از تعریف SectionCard
anchor = "/** Titled section card used inside the big editors."
hook = '''/* ── آکاردئون انحصاری — در هر گروه فقط یک کشو باز می‌ماند (خواستهٔ کاربر):
      باز کردن یک کشو، کشوهای بازِ قبلیِ همان گروه را خودکار می‌بندد
      (مثلاً «هیرو صفحه اصلی» و «هیرو صفحات» در سفارشی‌سازی سایت).
      گروه خالی = رفتار عادی useState (بدون هماهنگی). ── */
const exclusiveFolds = new Map<string, Map<number, (open: boolean) => void>>();
let exclusiveFoldSeq = 0;

/** وضعیت باز/بستهٔ کشو با هماهنگی گروهی — جایگزین useState برای آکاردئون‌ها. */
export function useExclusiveOpen(group: string, initial = false) {
  const [open, setOpenRaw] = useState(initial);
  const idRef = useRef(0);
  if (idRef.current === 0) idRef.current = ++exclusiveFoldSeq;
  const openRef = useRef(open);
  openRef.current = open;

  useEffect(() => {
    if (!group) return;
    let set = exclusiveFolds.get(group);
    if (!set) {
      set = new Map();
      exclusiveFolds.set(group, set);
    }
    const apply = (v: boolean) => setOpenRaw(v);
    set.set(idRef.current, apply);
    return () => {
      exclusiveFolds.get(group)?.delete(idRef.current);
    };
  }, [group]);

  const setOpen = useCallback(
    (v: boolean | ((prev: boolean) => boolean)) => {
      const next = typeof v === "function" ? (v as (p: boolean) => boolean)(openRef.current) : v;
      setOpenRaw(next);
      if (next && group) {
        const set = exclusiveFolds.get(group);
        if (set) {
          for (const [oid, apply] of set) {
            if (oid !== idRef.current) apply(false);
          }
        }
      }
    },
    [group],
  );

  return [open, setOpen] as const;
}

'''
assert src.count(anchor) == 1, "admin-ui: SectionCard doc anchor"
src = src.replace(anchor, hook + anchor)

# 2c) پراپ exclusiveGroup روی SectionCard
old = '''  collapsible = false,
  defaultOpen = false,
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
}) {
  const [innerOpen, setInnerOpen] = useState(defaultOpen);'''
new = '''  collapsible = false,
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
  const [innerOpen, setInnerOpen] = useExclusiveOpen(exclusiveGroup ?? "", defaultOpen);'''
assert src.count(old) == 1, "admin-ui: SectionCard props"
src = src.replace(old, new)

wr_crlf(P, src)
print("admin-ui.tsx OK — exclusive accordion infra")
