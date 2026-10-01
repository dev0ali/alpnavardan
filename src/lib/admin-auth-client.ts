"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

/**
 * Admin CMS session — persisted as «hk-admin». Holds the shared secret token
 * that is echoed to every /api/admin request via the «x-admin-key» header.
 */
interface AdminAuthState {
  token: string | null;
  setToken: (token: string) => void;
  clear: () => void;
}

export const useAdminAuth = create<AdminAuthState>()(
  persist(
    (set) => ({
      token: null,
      setToken: (token) => set({ token }),
      clear: () => set({ token: null }),
    }),
    {
      name: "hk-admin",
      partialize: (s) => ({ token: s.token }) as unknown as AdminAuthState,
    }
  )
);
