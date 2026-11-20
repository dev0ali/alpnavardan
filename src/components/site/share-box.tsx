"use client";

/**
 * باکس اشتراک‌گذاری — مشترک بین صفحهٔ برنامه و صفحهٔ مقاله.
 *
 * هر دکمه مقصد واقعی خودش را باز می‌کند: تلگرام، واتساپ، Web Share مرورگر
 * (وگرنه کپی پیوند) و کپی مستقیم پیوند.
 */

import { useState } from "react";
import { CircleCheck, Link2, MessageCircle, Send, Share2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export function ShareBox({
  title,
  text,
  url,
  label = "اشتراک‌گذاری",
  className,
}: {
  /** عنوان صفحه — در متن اشتراک و Web Share استفاده می‌شود */
  title: string;
  /** متن همراه پیوند (پیش‌فرض: همان عنوان) */
  text?: string;
  /** نشانی صفحه — پیش‌فرض: نشانی همین صفحه در مرورگر */
  url?: string;
  /** عنوان باکس */
  label?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  const pageUrl = url ?? (typeof window !== "undefined" ? window.location.href : "");
  const shareText = text ?? title;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(pageUrl);
      setCopied(true);
      toast.success("لینک کپی شد.");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("کپی لینک ممکن نشد.");
    }
  };

  /** Web Share sheet — اگر مرورگر پشتیبانی نکند، لینک کپی می‌شود. */
  const nativeShare = async () => {
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title, text: shareText, url: pageUrl });
        return;
      } catch {
        return; // کاربر پنجرهٔ اشتراک‌گذاری را بست
      }
    }
    await copyLink();
  };

  const openShare = (target: string) => {
    window.open(target, "_blank", "noopener,noreferrer");
  };

  const actions = [
    {
      key: "telegram",
      Icon: Send,
      label: "تلگرام",
      cls: "hover:bg-lake-tint hover:text-lake",
      go: () =>
        openShare(
          `https://t.me/share/url?url=${encodeURIComponent(pageUrl)}&text=${encodeURIComponent(shareText)}`
        ),
    },
    {
      key: "whatsapp",
      Icon: MessageCircle,
      label: "واتساپ",
      cls: "hover:bg-ok-tint hover:text-ok",
      go: () => openShare(`https://wa.me/?text=${encodeURIComponent(`${shareText}\n${pageUrl}`)}`),
    },
    {
      key: "native",
      Icon: Share2,
      label: "اشتراک‌گذاری",
      cls: "hover:bg-sun-tint hover:text-sun-deep",
      go: () => void nativeShare(),
    },
    {
      key: "copy",
      Icon: Link2,
      label: "کپی لینک",
      cls: "hover:bg-forest-tint hover:text-forest-ink",
      go: () => void copyLink(),
    },
  ];

  return (
    <div className={cn("rounded-3xl border border-line bg-card p-5 shadow-card sm:p-6", className)}>
      <h3 className="mb-4 flex items-center gap-2 text-base font-extrabold text-forest-ink">
        <Share2 className="size-4 text-sky-brand" aria-hidden="true" />
        {label}
      </h3>
      <div className="grid grid-cols-4 gap-2">
        {actions.map(({ key, Icon, label: actionLabel, go }) => (
          <button
            key={key}
            type="button"
            onClick={go}
            aria-label={actionLabel}
            title={actionLabel}
            className={cn(
              "grid h-12 cursor-pointer place-items-center rounded-xl border border-line text-smoke transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest",
              "hover:border-sky-brand/50 hover:text-sky-brand"
            )}
          >
            <Icon className="size-4" />
          </button>
        ))}
      </div>
      {copied ? (
        <p className="mt-2.5 flex items-center gap-1 text-xs text-ok">
          <CircleCheck className="size-3.5" /> لینک کپی شد
        </p>
      ) : null}
    </div>
  );
}
