"use client";

import { toast } from "sonner";
import { useAdminAuth } from "@/lib/admin-auth-client";

interface ApiOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
}

/**
 * Admin fetch wrapper — attaches the «x-admin-key» header, toasts Persian
 * errors, and on 401 clears the session so the login gate re-renders.
 * Returns null on any failure (callers short-circuit on null).
 */
export async function adminApi<T = Record<string, unknown>>(
  path: string,
  opts: ApiOptions = {}
): Promise<T | null> {
  const token = useAdminAuth.getState().token;
  try {
    const res = await fetch(path, {
      method: opts.method ?? "GET",
      headers: {
        "Content-Type": "application/json",
        "x-admin-key": token ?? "",
      },
      ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
    });

    if (res.status === 401) {
      useAdminAuth.getState().clear();
      toast.error("نشست مدیریت منقضی شده است — دوباره وارد شوید.");
      return null;
    }

    const data = (await res.json().catch(() => null)) as
      | (T & { ok?: boolean; error?: string })
      | null;

    if (!res.ok || (data && data.ok === false)) {
      toast.error(data?.error ?? "خطای نامشخص در ارتباط با سرور.");
      return null;
    }
    return data as T;
  } catch {
    toast.error("ارتباط با سرور برقرار نشد.");
    return null;
  }
}
