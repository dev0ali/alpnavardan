"use client";

/**
 * کادر بازخورد («آیا این … برای شما مفید بود؟») — مشترک بین صفحهٔ مقاله و
 * صفحهٔ گزارش سفر.
 *
 * چون هر دو صفحه از همین کامپوننت استفاده می‌کنند، ظاهر و رفتارشان دقیقاً
 * یکسان است. تنها تفاوت، نشانی API و عنوان/توضیح متن است.
 *
 * رأی کاربر (بدون نیاز به ورود به حساب) سمت سرور ثبت می‌شود و شمارش آن در
 * ستون «بازخورد» جدول مقالات/گزارش‌های پنل مدیریت دیده می‌شود. انتخاب کاربر
 * در sessionStorage و کوکی نگه‌داری می‌شود تا با رفرش صفحه پاک نشود.
 */

import { useEffect, useState, useSyncExternalStore } from "react";
import { MessageSquareHeart, ThumbsDown, ThumbsUp } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  FEEDBACK_PREFIX,
  readStoredFeedback,
  storeFeedback,
  type FeedbackValue,
} from "@/lib/article-feedback";

/**
 * اشتراک تغییرات ذخیره‌سازی مرورگر (تب‌های دیگر) — تا رأی ذخیره‌شده در
 * همان تب هم پس از نوشتن، از راه «voted» سریع دیده شود.
 */
function subscribeToStorage(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

/** مسیر API هر نوع محتوا — «articles» و «reports» (جمع) */
const API_SEGMENT = {
  article: "articles",
  report: "reports",
} as const;

export function FeedbackBox({
  kind,
  slug,
  title,
  description,
  positiveLabel = "بله",
  negativeLabel = "خیر",
}: {
  /** نوع محتوا — نشانی API و کلید ذخیره‌سازی را تعیین می‌کند */
  kind: "article" | "report";
  /** اسلاگ محتوا */
  slug: string;
  /** تیتر کادر */
  title: string;
  /** توضیح زیر تیتر (اختیاری — در نسخهٔ تازه حذف شده) */
  description?: string;
  positiveLabel?: string;
  negativeLabel?: string;
}) {
  const [voted, setVoted] = useState<FeedbackValue | null>(null);
  const [serverValue, setServerValue] = useState<FeedbackValue | null>(null);
  const [pending, setPending] = useState(false);
  const prefix = FEEDBACK_PREFIX[kind];
  const endpoint = `/api/${API_SEGMENT[kind]}/${encodeURIComponent(slug)}/feedback`;

  /* رأی ذخیره‌شده در مرورگر — خواندن مستقیمِ حافظهٔ مرورگر در رندر انجام
     نمی‌شود (ناسازگاری هیدریشن)؛ useSyncExternalStore نسخهٔ امنِ همین کار است. */
  const stored = useSyncExternalStore(
    subscribeToStorage,
    () => readStoredFeedback(slug, prefix),
    () => null
  );

  /* بازگرداندن رأی ثبت‌شده روی سرور (بازدیدکنندهٔ شناخته‌شده) */
  useEffect(() => {
    let alive = true;
    void fetch(endpoint)
      .then((r) => r.json())
      .then((d: { myValue?: number }) => {
        if (!alive || !d?.myValue) return;
        setServerValue(d.myValue > 0 ? 1 : -1);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [endpoint]);

  const value = voted ?? stored ?? serverValue;

  const vote = async (next: FeedbackValue) => {
    if (pending) return;
    setPending(true);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ value: next }),
      });
      const out = (await res.json()) as { ok?: boolean; error?: string };
      if (out?.ok) {
        setVoted(next);
        storeFeedback(slug, next, prefix);
        toast.success(
          next === 1
            ? "سپاس از بازخورد شما!"
            : "نظر شما ثبت شد؛ محتوای گزارش‌ها را بهبود می‌دهیم."
        );
      } else {
        toast.error(out?.error ?? "ثبت بازخورد انجام نشد.");
      }
    } catch {
      toast.error("ارتباط با سرور برقرار نشد.");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="rounded-3xl border border-line bg-card p-6 text-center shadow-card">
      <h3 className="flex items-center justify-center gap-2 font-extrabold text-forest-ink">
        <MessageSquareHeart className="size-5 shrink-0 text-sky-brand" aria-hidden="true" />
        {title}
      </h3>
      {description ? <p className="mt-1.5 text-xs text-smoke">{description}</p> : null}
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => void vote(1)}
          disabled={pending}
          aria-pressed={value === 1}
          className={cn(
            "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border bg-card px-3 text-xs font-medium shadow-sm transition-colors disabled:cursor-wait disabled:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest",
            value === 1
              ? "border-ok/45 bg-ok-tint text-ok"
              : "border-line text-ink/80 hover:border-ok/50 hover:text-ok"
          )}
        >
          <ThumbsUp className="size-4" aria-hidden="true" />
          {positiveLabel}
        </button>
        <button
          type="button"
          onClick={() => void vote(-1)}
          disabled={pending}
          aria-pressed={value === -1}
          className={cn(
            "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border bg-card px-3 text-xs font-medium shadow-sm transition-colors disabled:cursor-wait disabled:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest",
            value === -1
              ? "border-bad/45 bg-bad-tint text-bad"
              : "border-line text-ink/80 hover:border-bad/50 hover:text-bad"
          )}
        >
          <ThumbsDown className="size-4" aria-hidden="true" />
          {negativeLabel}
        </button>
      </div>
      {value !== null ? (
        <p className="mt-3 text-xs text-smoke">رأی شما ثبت شد.</p>
      ) : null}
    </div>
  );
}
