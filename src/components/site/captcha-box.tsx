"use client";

import { useEffect, useState } from "react";
import { RefreshCcw, ShieldCheck } from "lucide-react";
import { Input } from "@/components/ui/input";
import { toFa } from "@/lib/fa";

export interface CaptchaValue {
  token: string;
  answer: string;
}

/**
 * جعبهٔ کپچای داخلی — چالش SVG + ورودی پاسخ.
 * توکن تک‌مصرف است: پس از هر ارسال ناموفقِ کپچا، والد باید resetKey را زیاد
 * کند تا چالش تازه گرفته شود. پاسخِ خالی = null (درخواست بدون کپچا می‌رود).
 */
export function CaptchaBox({
  onChange,
  resetKey = 0,
}: {
  onChange: (v: CaptchaValue | null) => void;
  resetKey?: number;
}) {
  const [svg, setSvg] = useState<string | null>(null);
  const [token, setToken] = useState("");
  const [answer, setAnswer] = useState("");
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);

  // ریست وضعیت با تغییر resetKey — تنظیم state حین رندر (الگوی رسمی React)
  const [lastReset, setLastReset] = useState(resetKey);
  if (lastReset !== resetKey) {
    setLastReset(resetKey);
    setLoading(true);
    setFailed(false);
  }

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch("/api/auth/captcha");
        const d = (await res.json().catch(() => null)) as { ok?: boolean; token?: string; svg?: string } | null;
        if (!alive) return;
        if (d?.ok && d.token && d.svg) {
          setToken(d.token);
          setSvg(d.svg);
          setAnswer("");
          setFailed(false);
          onChange(null);
        } else {
          setFailed(true);
        }
      } catch {
        if (alive) setFailed(true);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [resetKey]);

  const changeAnswer = (v: string) => {
    const clean = v.replace(/[^\d۰-۹]/g, "").slice(0, 3);
    setAnswer(clean);
    onChange(clean.trim() ? { token, answer: clean.trim() } : null);
  };

  return (
    <div className="rounded-xl border border-line bg-card p-3">
      <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-forest-ink">
        <ShieldCheck className="size-4 text-forest" />
        کد امنیتی تصویری
      </p>
      <div className="flex items-center gap-2.5">
        <div className="grid h-16 w-[170px] shrink-0 place-items-center overflow-hidden rounded-lg border border-line bg-[#f4efe4]">
          {svg && !loading ? (
            <span dangerouslySetInnerHTML={{ __html: svg }} className="block h-16 w-[170px]" aria-hidden="true" />
          ) : (
            <span className="text-[11px] text-smoke">{failed ? "خطا در بارگذاری" : "…"}</span>
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <Input
            dir="ltr"
            inputMode="numeric"
            className="h-11 text-center text-lg font-bold tabular-fa"
            placeholder="؟"
            aria-label="پاسخ کد امنیتی"
            value={toFa(answer)}
            onChange={(e) => changeAnswer(e.target.value.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))))}
          />
        </div>
        <button
          type="button"
          onClick={() => {
            setSvg(null);
            setToken("");
            setAnswer("");
            onChange(null);
            // چالش تازه: با تغییر resetKey داخلی؟ — والد کلید را می‌دهد؛ اینجا
            // با خالی‌کردن و فراخوانی مجدد ساده می‌گیریم
            (async () => {
              setLoading(true);
              try {
                const res = await fetch("/api/auth/captcha");
                const d = (await res.json().catch(() => null)) as { ok?: boolean; token?: string; svg?: string } | null;
                if (d?.ok && d.token && d.svg) {
                  setToken(d.token);
                  setSvg(d.svg);
                } else setFailed(true);
              } catch {
                setFailed(true);
              } finally {
                setLoading(false);
              }
            })();
          }}
          aria-label="تازه‌سازی کد امنیتی"
          title="کد جدید"
          className="grid size-9 shrink-0 place-items-center rounded-lg border border-line text-smoke transition-colors hover:border-forest/40 hover:text-forest-ink"
        >
          <RefreshCcw className="size-4" />
        </button>
      </div>
      <p className="mt-2 text-[11px] leading-5 text-smoke">حاصل عبارت تصویری را با عدد وارد کنید.</p>
    </div>
  );
}
