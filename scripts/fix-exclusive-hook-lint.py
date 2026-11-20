#!/usr/bin/env python3
"""اصلاح lint هوک useExclusiveOpen — بدون دسترسی به ref حین رندر:
- شناسهٔ کشو: مقداردهی تنبل useState به‌جای نوشتن ref حین رندر
- openRef حذف می‌شود؛ setOpen با کلونجر تازهٔ هر رندر مقدار جاری open را می‌خواند
"""

def rd(p):
    return open(p, encoding="utf-8").read()

def wr_crlf(p, s):
    open(p, "w", encoding="utf-8", newline="\r\n").write(s)

P = "/home/z/my-project/src/components/admin/admin-ui.tsx"
src = rd(P)

old = '''/** وضعیت باز/بستهٔ کشو با هماهنگی گروهی — جایگزین useState برای آکاردئون‌ها. */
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
}'''

new = '''/** وضعیت باز/بستهٔ کشو با هماهنگی گروهی — جایگزین useState برای آکاردئون‌ها. */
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
}'''

assert src.count(old) == 1, "admin-ui: useExclusiveOpen body"
src = src.replace(old, new)

# useCallback دیگر استفاده نمی‌شود؟ بررسی بقیهٔ فایل
import re
rest = src.replace(new, "")
if "useCallback" not in rest:
    old_imp = 'import { type ComponentType, type ReactNode, useCallback, useEffect, useRef, useState } from "react";'
    new_imp = 'import { type ComponentType, type ReactNode, useEffect, useRef, useState } from "react";'
    assert src.count(old_imp) == 1, "admin-ui: react import"
    src = src.replace(old_imp, new_imp)
    print("useCallback removed from react import")

wr_crlf(P, src)
print("admin-ui.tsx OK — lint-safe hook")
