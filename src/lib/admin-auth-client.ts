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
  /** نقش کاربر در گروه (مثل «سرپرست صعود») — نقش نویسندهٔ گزارش/مقاله */
  teamRole?: string;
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
  /** موبایل با کد پیامکی تأیید شده */
  phoneVerified: boolean;
  /** ایمیل با کد تأیید شده */
  emailVerified: boolean;
  /** اطلاع‌رسانی برنامه‌های جدید (پیش‌فرض غیرفعال) */
  notifyNewProgram: boolean;
  /** پیامک اطلاع‌رسانی برنامه‌های جدید (پیش‌فرض فعال) */
  notifyNewProgramSms: boolean;
  /** پیامک یادآوری ۸ ساعت پیش از برنامه (پیش‌فرض فعال) */
  notifyReminder: boolean;
  /** ارسال اعلان‌ها به ربات تلگرام — پیش‌فرض فعال (بعد از اتصال ربات) */
  notifyChannelTelegram: boolean;
  /** ارسال اعلان‌ها به ربات بله — پیش‌فرض فعال (بعد از اتصال ربات) */
  notifyChannelBale: boolean;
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
