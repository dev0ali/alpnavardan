"use client";

import { useEffect, useRef } from "react";

/**
 * ثبت بازدید صفحات سایت — هر ناوبری/بارگذاری صفحه یک درخواست کوتاه به
 * /api/track-visit می‌زند؛ سرور خودش کاربرِ واردشده، شناسهٔ بازدیدکننده
 * (کوکی alenord_vid)، نشست (alenord_sid) و تحلیل دستگاه/مرورگر را انجام
 * می‌دهد. کلاینت فقط «مسیر» و «نام میزبان referrer» را می‌فرستد:
 *  - مسیر URL کامل ارسال نمی‌شود؛ فقط pathname نرمال‌شده.
 *  - از referrer فقط hostname باقی می‌ماند — مسیر و کوئری‌استرینگ (دادهٔ
 *    حساس بالقوه) هرگز روی سیم نمی‌روند.
 * برای یک مسیر پشت‌سرهم درخواست تکراری نمی‌زند و هرگز UI را بلاتک نمی‌کند.
 */
export function VisitTracker() {
  const lastRef = useRef<string>("__init__");

  useEffect(() => {
    const track = () => {
      const p = window.location.pathname.replace(/^\/+|\/+$/g, "");
      if (p === lastRef.current) return;
      // پنل مدیریت جزء آمار بازدید حساب نمی‌شود (خواستهٔ کاربر)
      if (p === "cgpanel" || p.startsWith("cgpanel/") || p === "admin" || p.startsWith("admin/")) return;
      lastRef.current = p;

      // فقط نام میزبان ارجاع‌دهنده — بدون مسیر/کوئری (حریم خصوصی)
      let ref = "";
      try {
        ref = document.referrer ? new URL(document.referrer).hostname : "";
      } catch {
        ref = "";
      }

      try {
        void fetch("/api/track-visit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ path: p, ref }),
          keepalive: true, // ناوبری‌های سریع هم کامل برسند
        }).catch(() => {
          /* آمار بازدید — شکست مهم نیست */
        });
      } catch {
        /* بی‌اهمیت */
      }
    };
    track();
    const onChange = () => track();
    window.addEventListener("popstate", onChange);
    window.addEventListener("app:navigate", onChange);
    window.addEventListener("hashchange", onChange);
    return () => {
      window.removeEventListener("popstate", onChange);
      window.removeEventListener("app:navigate", onChange);
      window.removeEventListener("hashchange", onChange);
    };
  }, []);

  return null;
}
