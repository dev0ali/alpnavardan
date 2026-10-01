"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

export type AchievementTier = "bronze" | "silver" | "gold";

export interface Achievement {
  id: string;
  title: string;
  description: string;
  tier: AchievementTier;
  /** progress goal — unlocked when value >= goal */
  goal: number;
}

/**
 * دستاوردها — club badges derived from real user actions across the site
 * (wishlist hearts, compare picks, gear checklists, bookings, membership).
 */
export const ACHIEVEMENTS: Achievement[] = [
  { id: "member", title: "عضو گروه", description: "به خانوادهٔ آلپ نوردان تهران بپیوندید", tier: "bronze", goal: 1 },
  { id: "wishlist-1", title: "کاشف رؤیاها", description: "اولین برنامه را به علاقه‌مندی‌ها بیفزایید", tier: "bronze", goal: 1 },
  { id: "wishlist-3", title: "عاشق قله‌ها", description: "سه برنامه را نشان ستاره‌دار کنید", tier: "silver", goal: 3 },
  { id: "compare-2", title: "تحلیل‌گر مسیر", description: "دو برنامه را کنار هم بسنجید", tier: "silver", goal: 2 },
  { id: "articles-3", title: "کتاب‌خوان قله‌ها", description: "سه مقالهٔ آموزشی را مطالعه کنید", tier: "bronze", goal: 3 },
  { id: "reports-2", title: "راوی ارتفاعات", description: "دو گزارش سفر کوهنوردان را بخوانید", tier: "silver", goal: 2 },
  { id: "gear-full", title: "چمدان‌بند ماهر", description: "چک‌لیست تجهیزات یک برنامه را کامل علامت بزنید", tier: "gold", goal: 1 },
  { id: "booking-1", title: "اولین صعود", description: "نخستین ثبت‌نام خود را انجام دهید", tier: "gold", goal: 1 },
  { id: "booking-3", title: "قله‌پیما", description: "سه صعود ثبت‌شده در کارنامه داشته باشید", tier: "gold", goal: 3 },
];

interface UnlockedState {
  /** achievement ids already celebrated (persisted so toasts fire once) */
  unlocked: string[];
  unlock: (id: string) => void;
}

/** Persisted record of celebrated achievements — one toast per lifetime. */
export const useUnlocked = create<UnlockedState>()(
  persist(
    (set) => ({
      unlocked: [],
      unlock: (id) => set((s) => (s.unlocked.includes(id) ? s : { unlocked: [...s.unlocked, id] })),
    }),
    {
      name: "hk-achievements",
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      partialize: (s) => ({ unlocked: s.unlocked }) as unknown as UnlockedState,
    }
  )
);

/** Gear checklist counts as packed when a program reaches this many items. */
export const GEAR_FULL_ITEMS = 10;

export interface AchievementSources {
  userSignedIn: boolean;
  wishlistCount: number;
  compareCount: number;
  gearFull: boolean;
  bookingsCount: number;
  reportsRead: number;
  articlesRead: number;
}

export interface AchievementProgress extends Achievement {
  value: number;
  done: boolean;
  celebrated: boolean;
}

/** Pure snapshot of progress for every achievement (no side effects). */
export function achievementProgress(src: AchievementSources, celebrated: string[]): AchievementProgress[] {
  const values: Record<string, number> = {
    member: src.userSignedIn ? 1 : 0,
    "wishlist-1": src.wishlistCount,
    "wishlist-3": src.wishlistCount,
    "compare-2": src.compareCount,
    "articles-3": src.articlesRead,
    "reports-2": src.reportsRead,
    "gear-full": src.gearFull ? 1 : 0,
    "booking-1": src.bookingsCount,
    "booking-3": src.bookingsCount,
  };

  return ACHIEVEMENTS.map((a) => {
    const value = Math.min(values[a.id] ?? 0, a.goal);
    const done = value >= a.goal;
    return { ...a, value, done, celebrated: celebrated.includes(a.id) };
  });
}

export const achievementCount = (list: AchievementProgress[]) => list.filter((a) => a.done).length;
