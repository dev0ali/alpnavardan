"use client";

import { useEffect } from "react";
import { LogIn, UserPlus, X } from "lucide-react";
import { useUi } from "@/lib/store";

/**
 * Floating auth menu (B5) — when a logged-out visitor tries a gated action
 * (like / comment / rate), a small anchored menu offers ورود and ثبت‌نام.
 */
export function AuthPromptMenu() {
  const authPrompt = useUi((s) => s.authPrompt);
  const close = useUi((s) => s.closeAuthPrompt);
  const openLogin = useUi((s) => s.openLogin);

  useEffect(() => {
    if (!authPrompt) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    const onClick = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null;
      if (t?.closest?.("[data-auth-prompt]")) return;
      close();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    window.addEventListener("scroll", close, { passive: true });
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
      window.removeEventListener("scroll", close);
    };
  }, [authPrompt, close]);

  if (!authPrompt) return null;

  // keep the card inside the viewport
  const x = Math.min(authPrompt.x, window.innerWidth - 260);
  const y = Math.min(authPrompt.y, window.innerHeight - 150);

  return (
    <div
      data-auth-prompt
      role="dialog"
      aria-label="ورود یا ثبت‌نام"
      className="fixed z-[90] w-[248px] rounded-2xl bg-card border border-line shadow-card-hover p-4 animate-in-fa"
      style={{ top: y + 10, left: x - 124 }}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-[13px] font-bold text-ink leading-6">
          برای <span className="text-forest-ink">{authPrompt.action}</span> ابتدا وارد حساب خود شوید.
        </p>
        <button
          onClick={close}
          aria-label="بستن"
          className="size-6 grid place-items-center rounded-full text-smoke hover:bg-sand hover:text-ink transition-colors shrink-0"
        >
          <X className="size-3.5" />
        </button>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          onClick={() => openLogin("login")}
          className="h-10 rounded-lg bg-forest hover:bg-forest-deep text-white text-[13px] font-bold flex items-center justify-center gap-1.5 transition-colors"
        >
          <LogIn className="size-4" />
          ورود
        </button>
        <button
          onClick={() => openLogin("register")}
          className="h-10 rounded-lg border border-forest/35 text-forest-ink hover:bg-forest-tint text-[13px] font-bold flex items-center justify-center gap-1.5 transition-colors"
        >
          <UserPlus className="size-4" />
          ثبت‌نام
        </button>
      </div>
      <p className="text-[10.5px] text-smoke mt-2.5 leading-5 text-center">ورود با شمارهٔ موبایل یا ایمیل</p>
    </div>
  );
}
