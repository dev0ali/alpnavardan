#!/usr/bin/env python3
"""رفع خطای «بارگذاری تنظیمات ممکن نشد.» در باز شدن اول صفحهٔ تنظیمات:
- adminApi: گزینهٔ silent (بدون toast) برای تلاش‌های تکراری بی‌صدا
- settings.tsx: سه تلاش داخل queryFn (دو تلاش بی‌صدا + تلاش نهایی با پیام) —
  شکست گذرای درخواست اول (سرد بودن مسیر/اتصال) دیگر به کاربر نمی‌رسد.
"""

def rd(p):
    return open(p, encoding="utf-8").read()

def wr_crlf(p, s):
    open(p, "w", encoding="utf-8", newline="\r\n").write(s)

# ─── 1) api.ts — گزینهٔ silent ───
P = "/home/z/my-project/src/components/admin/api.ts"
src = rd(P)

old = '''interface ApiOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
}'''
new = '''interface ApiOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  /** true = بدون toast خطا (برای تلاش‌های تکراریِ خودکار — خطا فقط در تلاش نهایی اعلام می‌شود) */
  silent?: boolean;
}'''
assert src.count(old) == 1, "api.ts: ApiOptions"
src = src.replace(old, new)

old = '''    if (res.status === 403) {
      toast.error("این بخش فقط برای مدیر سایت است.");
      return null;
    }
    if (res.status === 401) {
      useAuth.getState().clear();
      toast.error("نشست شما منقضی شده است — دوباره وارد شوید.");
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
  }'''
new = '''    if (res.status === 403) {
      if (!opts.silent) toast.error("این بخش فقط برای مدیر سایت است.");
      return null;
    }
    if (res.status === 401) {
      useAuth.getState().clear();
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
  }'''
assert src.count(old) == 1, "api.ts: toasts"
src = src.replace(old, new)
wr_crlf(P, src)
print("api.ts OK")

# ─── 2) settings.tsx — تلاش خودکار قبل از نمایش خطا ───
P = "/home/z/my-project/src/components/views/admin/sections/settings.tsx"
src = rd(P)

old = '''  const { data, isPending, dataUpdatedAt, refetch } = useQuery({
    queryKey: ["admin-settings"],
    queryFn: () => adminApi<{ ok: boolean; settings: SiteSettings }>("/api/admin/settings"),
    retry: false,
  });'''
new = '''  const { data, isPending, dataUpdatedAt, refetch } = useQuery({
    queryKey: ["admin-settings"],
    // درخواست اول گاهی به‌دلیل سرد بودن مسیر/اتصال شکست می‌خورد (خطای «بارگذاری
    // تنظیمات ممکن نشد» فقط در باز شدن اول) — دو تلاش بی‌صدا و بعد تلاش نهایی
    // با اعلام خطا؛ نتیجه: باز شدن اول بدون خطا (خواستهٔ کاربر).
    queryFn: async () => {
      type Res = { ok: boolean; settings: SiteSettings } | null;
      let res: Res = await adminApi<NonNullable<Res>>("/api/admin/settings", { silent: true });
      if (!res?.settings) {
        await new Promise((r) => setTimeout(r, 900));
        res = await adminApi<NonNullable<Res>>("/api/admin/settings", { silent: true });
      }
      if (!res?.settings) {
        await new Promise((r) => setTimeout(r, 1500));
        res = await adminApi<NonNullable<Res>>("/api/admin/settings");
      }
      return res;
    },
    retry: false,
  });'''
assert src.count(old) == 1, "settings.tsx: query"
src = src.replace(old, new)
wr_crlf(P, src)
print("settings.tsx OK")
