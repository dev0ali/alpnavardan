"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

/**
 * نشست کاربر سایت/پنل — نسخه نمایشی اطلاعات کاربر (خود کوکی httpOnly
 * «cg_session» توسط سرور ست می‌شود و در جاوااسکریپت قابل خواندن نیست).
 * این استور فقط برای رندر رابط است: دکمه پنل ادمین، نویسندهٔ قفل‌شده، پروفایل.
 */
export interface SessionUser {
  id: string;
  fullName: string;
  /** نام — جداگانه و الزامی (بخش «کاربران» پنل) */
  firstName: string;
  /** نام خانوادگی — جداگانه و الزامی */
  lastName: string;
  /** معرفی کوتاه — زیر عکس پروفایل */
  bio: string;
  /** حساب فعال است یا توسط مدیر غیرفعال شده */
  isActive: boolean;
  email: string;
  phone: string;
  role: string;
  avatar: string;
  hasPassword: boolean;
  /** برچسب دلخواه مدیر کنار نام کاربر (خالی = سطح خودکار) */
  label: string;
  /** رنگ پس‌زمینهٔ برچسب (hex؛ خالی = پیش‌فرض) */
  labelColor: string;
}

interface AuthState {
  user: SessionUser | null;
  setUser: (user: SessionUser | null) => void;
  clear: () => void;
}

export const useAuth = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      setUser: (user) => set({ user }),
      clear: () => set({ user: null }),
    }),
    {
      name: "cg-session",
      partialize: (s) => ({ user: s.user }) as unknown as AuthState,
    }
  )
);

/** خروج — پاک‌سازی کوکی سمت سرور + استور کلاینت. */
export async function logoutEverywhere(): Promise<void> {
  try {
    await fetch("/api/auth/me", { method: "DELETE" });
  } catch {
    /* شبکه — استور محلی به هر حال پاک می‌شود */
  }
  useAuth.getState().clear();
}
