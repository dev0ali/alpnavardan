"use client";

import { toast } from "sonner";
import { useAuth } from "@/lib/admin-auth-client";
import { useUi } from "@/lib/store";

interface ApiOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  /** true = بدون toast خطا (برای تلاش‌های تکراریِ خودکار — خطا فقط در تلاش نهایی اعلام می‌شود) */
  silent?: boolean;
}

/**
 * Admin fetch wrapper — احراز هویت با کوکی نشست (cg_session، httpOnly) که
 * fetch هم‌مبدأ خودکار می‌فرستد. خطای 401 نشست را پاک می‌کند تا گیت پنل
 * دوباره رندر شود. Returns null on any failure (callers short-circuit on null).
 */
export async function adminApi<T = Record<string, unknown>>(
  path: string,
  opts: ApiOptions = {}
): Promise<T | null> {
  try {
    const res = await fetch(path, {
      method: opts.method ?? "GET",
      headers: {
        "Content-Type": "application/json",
      },
      ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
    });

    if (res.status === 403) {
      if (!opts.silent) toast.error("این بخش فقط برای مدیر سایت است.");
      return null;
    }
    if (res.status === 401) {
      useAuth.getState().clear();
      useUi.getState().setUser(null);
      if (!opts.silent) toast.error("نشست شما منقضی شده است — دوباره وارد شوید.");
      return null;
    }

    const data = (await res.json().catch(() => null)) as
      | (T & { ok?: boolean; error?: string })
      | null;

    if (!res.ok || (data && data.ok === false)) {
      if (!opts.silent) toast.error(data?.error ?? "خطای نامشخص در ارتباط با سرور.");
      return null;
    }
    return data as T;
  } catch {
    if (!opts.silent) toast.error("ارتباط با سرور برقرار نشد.");
    return null;
  }
}
