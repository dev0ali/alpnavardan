"use client";

import { useEffect } from "react";
import { create } from "zustand";
import { toast } from "sonner";
import { useUi } from "@/lib/store";

/**
 * نشان (بوکمارک) محتوا — مبتنی بر دیتابیس، مخصوص اعضای واردشده.
 *
 * جایگزین کامل علاقه‌مندی کوکی‌محور قدیمی (zustand persist «hk-wishlist») است:
 *  - منبع حقیقت سرور است (/api/bookmarks)؛ این استور فقط کش + آپدیت خوش‌بینانه است.
 *  - سه دستهٔ محتوا پشتیبانی می‌شود: برنامه‌ها (program)، گزارش سفرها (report)
 *    و مقالات (article) — هر کدام فهرست اسلاگ خودش را دارند و در صفحهٔ
 *    علاقه‌مندی‌ها زیر دستهٔ خودشان نمایش داده می‌شوند.
 *  - مهمان دکمهٔ نشان را روی کارت‌ها می‌بیند اما کلیکش به /favorites می‌رود؛
 *    فهرست نشان‌های او خالی است و چیزی در دیتابیس ذخیره نمی‌شود.
 *  - با ورود/خروج/تعویض حساب، فهرست از نو بارگذاری می‌شود.
 */

export const BOOKMARK_KINDS = ["program", "report", "article"] as const;
export type BookmarkKind = (typeof BOOKMARK_KINDS)[number];

/** کلید یکتای در حال ثبت — kind:slug تا دو دسته هم‌زمان بدون تداخل باشند */
const keyOf = (kind: BookmarkKind, slug: string) => `${kind}:${slug}`;

interface BookmarksState {
  /** اسلاگ برنامه‌های نشان‌شدهٔ کاربر جاری (منبع: دیتابیس) */
  slugs: string[];
  /** اسلاگ گزارش سفرهای نشان‌شده */
  reportSlugs: string[];
  /** اسلاگ مقالات نشان‌شده */
  articleSlugs: string[];
  /** شناسه (موبایل) حسابی که فهرست برایش بارگذاری شده — null = مهمان/خالی */
  loadedFor: string | null;
  /** کلیدهای (kind:slug) در حال ثبت — برای غیرفعال‌نمودن دکمه در پرواز */
  pending: string[];
  /** بارگذاری از سرور — با تغییر حساب دوباره صدا زده می‌شود (idempotent) */
  load: (force?: boolean) => Promise<void>;
  /** افزودن/حذف نشان با آپدیت خوش‌بینانه + بازگشت در خطا */
  toggle: (kind: BookmarkKind, slug: string) => Promise<void>;
  /** پاک‌کردن همهٔ نشان‌ها (دکمهٔ صفحهٔ علاقه‌مندی‌ها) */
  clearAll: () => Promise<void>;
  /** آیا محتوا نشان شده؟ (مهمان همیشه false) */
  has: (kind: BookmarkKind, slug: string) => boolean;
}

/** فهرست اسلاگِ هر دسته از state — برای toggleهای خوش‌بینانه */
const listFor = (s: BookmarksState, kind: BookmarkKind): string[] =>
  kind === "program" ? s.slugs : kind === "report" ? s.reportSlugs : s.articleSlugs;

export const useBookmarks = create<BookmarksState>()((set, get) => ({
  slugs: [],
  reportSlugs: [],
  articleSlugs: [],
  loadedFor: null,
  pending: [],

  load: async (force = false) => {
    const user = useUi.getState().user;
    if (!user) {
      // مهمان — فهرست خالی و بدون درخواست شبکه
      if (get().loadedFor !== null || get().slugs.length > 0 || get().reportSlugs.length > 0 || get().articleSlugs.length > 0) {
        set({ slugs: [], reportSlugs: [], articleSlugs: [], loadedFor: null });
      }
      return;
    }
    if (!force && get().loadedFor === user.phone) return;
    try {
      const r = await fetch("/api/bookmarks");
      if (r.status === 401) {
        // نشست منقضی شده — مثل مهمان رفتار کن
        set({ slugs: [], reportSlugs: [], articleSlugs: [], loadedFor: null });
        return;
      }
      const d = (await r.json()) as {
        ok?: boolean;
        slugs?: string[];
        reportSlugs?: string[];
        articleSlugs?: string[];
      };
      if (d.ok) {
        set({
          slugs: Array.isArray(d.slugs) ? d.slugs : [],
          reportSlugs: Array.isArray(d.reportSlugs) ? d.reportSlugs : [],
          articleSlugs: Array.isArray(d.articleSlugs) ? d.articleSlugs : [],
          loadedFor: user.phone,
        });
      }
    } catch {
      /* آفلاین — وضعیت فعلی نگه داشته می‌شود */
    }
  },

  toggle: async (kind, slug) => {
    const state = get();
    if (!useUi.getState().user) {
      // کلیک مهمان پیش از این نقطه به /favorites هدایت می‌شود؛ این محافظ دفاعی است
      toast.error("برای نشان‌کردن، وارد حساب خود شوید.");
      return;
    }
    const key = keyOf(kind, slug);
    if (state.pending.includes(key)) return;
    const wasActive = listFor(state, kind).includes(slug);
    const prevAll = { slugs: state.slugs, reportSlugs: state.reportSlugs, articleSlugs: state.articleSlugs };
    const list = listFor(state, kind);
    const nextList = wasActive ? list.filter((s) => s !== slug) : [slug, ...list];
    // آپدیت خوش‌بینانه — دکمه همان لحظه رنگ عوض می‌کند
    set({
      ...(kind === "program" ? { slugs: nextList } : kind === "report" ? { reportSlugs: nextList } : { articleSlugs: nextList }),
      pending: [...state.pending, key],
    });
    try {
      const r = await fetch("/api/bookmarks", {
        method: wasActive ? "DELETE" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, programSlug: slug }),
      });
      if (!r.ok) throw new Error(String(r.status));
    } catch {
      // بازگشت به وضعیت قبل + پیام
      set(prevAll);
      toast.error("ذخیرهٔ نشان انجام نشد؛ دوباره تلاش کنید.");
    } finally {
      set({ pending: get().pending.filter((k) => k !== key) });
    }
  },

  clearAll: async () => {
    const prev = { slugs: get().slugs, reportSlugs: get().reportSlugs, articleSlugs: get().articleSlugs };
    set({ slugs: [], reportSlugs: [], articleSlugs: [] });
    try {
      const r = await fetch("/api/bookmarks", { method: "DELETE" });
      if (!r.ok) throw new Error(String(r.status));
    } catch {
      set(prev);
      toast.error("پاک‌کردن نشان‌ها انجام نشد؛ دوباره تلاش کنید.");
    }
  },

  has: (kind, slug) => listFor(get(), kind).includes(slug),
}));

/**
 * همگام‌ساز نشان‌ها — یک‌بار در SiteProviders مانت می‌شود؛ با هر تغییر حساب
 * (ورود/خروج/تعویض) فهرست نشان‌ها از سرور بارگذاری یا خالی می‌شود.
 */
export function useBookmarksSync() {
  const user = useUi((s) => s.user);
  const load = useBookmarks((s) => s.load);
  // user?.phone — شناسهٔ پایدار حساب در useUi (همان کلید کش رزروها)
  useEffect(() => {
    void load();
  }, [user?.phone, load]);
}
