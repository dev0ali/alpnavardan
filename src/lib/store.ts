"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

export interface CurrentUser {
  name: string;
  phone: string;
  email?: string;
}

/** Where the floating «ورود / ثبت‌نام» menu anchors (B5). */
export interface AuthPrompt {
  x: number;
  y: number;
  /** short Persian description of the gated action */
  action: string;
}

export type LoginMode = "login" | "register";

interface UiState {
  loginOpen: boolean;
  loginMode: LoginMode;
  /** Floating auth menu — opened when a logged-out visitor tries a gated action */
  authPrompt: AuthPrompt | null;
  /** Mock OTP session — now persisted so پروفایل survives reloads. */
  user: CurrentUser | null;
  /** False until localStorage rehydration finished (prevents layout flash). */
  authHydrated: boolean;
  openLogin: (mode?: LoginMode) => void;
  closeLogin: () => void;
  setLoginMode: (m: LoginMode) => void;
  /** Gated action guard — call with the click event + Persian action label. */
  requireAuth: (e: React.MouseEvent, action?: string) => boolean;
  closeAuthPrompt: () => void;
  setUser: (u: CurrentUser | null) => void;
}

/** Global UI store — login modal + floating auth menu + persisted mock session. */
export const useUi = create<UiState>()(
  persist(
    (set, get) => ({
      loginOpen: false,
      loginMode: "login",
      authPrompt: null,
      user: null,
      authHydrated: false,
      openLogin: (mode = "login") => set({ loginOpen: true, loginMode: mode, authPrompt: null }),
      closeLogin: () => set({ loginOpen: false }),
      setLoginMode: (loginMode) => set({ loginMode }),
      requireAuth: (e, action = "این کار") => {
        if (get().user) return true;
        e.preventDefault();
        e.stopPropagation();
        set({
          authPrompt: {
            x: e.clientX ?? 24,
            y: e.clientY ?? 24,
            action,
          },
        });
        return false;
      },
      closeAuthPrompt: () => set({ authPrompt: null }),
      setUser: (user) => set({ user, loginOpen: false, authPrompt: null }),
    }),
    {
      name: "hk-auth",
      storage: createJSONStorage(() => localStorage),
      // Rehydrate manually after mount (see SiteProviders) so the SSR markup
      // matches the first client render — no hydration mismatch.
      skipHydration: true,
      partialize: (s) => ({ user: s.user }) as unknown as UiState,
    }
  )
);
