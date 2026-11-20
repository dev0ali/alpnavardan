"use client";

import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Bot, Link2, Send } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * بخش «دسترسی به ربات تلگرام و بله» — تب تنظیمات پروفایل (خواستهٔ کاربر).
 * جای دکمه‌های اتصال ربات‌ها است؛ زیرساخت همین‌جاست و وقتی ربات‌ها متصل
 * شوند، برخی اعلان‌ها به تلگرام/بلهٔ کاربر ارسال می‌شود.
 *
 * وضعیت از /api/bots/status خوانده می‌شود (فعال‌بودن + ثبت‌شدن توکن توسط
 * مدیر — مقادیر غیرحساس). تا قبل از اتصال واقعی، دکمهٔ اتصال توضیحی صادقانه
 * نشان می‌دهد؛ روشن/خاموش‌کردن ارسال اعلان‌ها در تب «اعلانات» است.
 */

interface BotState {
  enabled: boolean;
  hasToken: boolean;
}

interface BotsStatus {
  telegram?: BotState;
  bale?: BotState;
}

function BotAccessCard({
  title,
  desc,
  bot,
  onConnect,
}: {
  title: string;
  desc: string;
  bot: BotState | undefined;
  onConnect: () => void;
}) {
  const ready = bot?.enabled && bot?.hasToken;
  return (
    <div className="rounded-2xl border border-line bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span
            className={cn(
              "grid size-10 place-items-center rounded-xl",
              ready ? "bg-forest-tint text-forest-ink" : "bg-sand text-smoke"
            )}
          >
            <Bot className="size-5" />
          </span>
          <div>
            <p className="text-[14px] font-extrabold text-forest-ink">{title}</p>
            <p className="mt-0.5 text-[11px] font-bold">
              {ready ? (
                <span className="text-ok">ربات سایت فعال است — آمادهٔ اتصال</span>
              ) : (
                <span className="text-smoke">در انتظار فعال‌سازی ربات توسط مدیر سایت</span>
              )}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onConnect}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-lg px-3.5 h-9 text-[12px] font-bold transition-colors",
            ready
              ? "bg-forest text-white hover:bg-forest-ink"
              : "border border-line text-smoke hover:border-forest/40 hover:text-forest-ink"
          )}
        >
          <Link2 className="size-4" />
          اتصال ربات
        </button>
      </div>
      <p className="mt-2.5 rounded-xl bg-sand/60 px-3 py-2 text-[11px] leading-5 text-smoke">{desc}</p>
    </div>
  );
}

export function MemberBotsAccess() {
  const { data } = useQuery({
    queryKey: ["bots-status"],
    queryFn: () =>
      fetch("/api/bots/status")
        .then((r) => r.json() as Promise<{ ok?: boolean; bots?: BotsStatus }>)
        .catch(() => ({ ok: false, bots: undefined })),
    staleTime: 60_000,
  });

  const bots = data?.bots;

  const connect = (name: string, ready: boolean | undefined) => {
    if (ready) {
      toast.info(`اتصال ${name} به‌زودی فعال می‌شود.`, {
        description: "ربات سایت شناسایی شد؛ با تکمیل اتصال، اعلان‌های شما به‌صورت خودکار به آن ارسال می‌شود. روشن/خاموش‌کردن ارسال از تب «اعلانات» است.",
      });
    } else {
      toast.info(`ربات ${name} هنوز توسط مدیر سایت فعال نشده است.`, {
        description: "به‌محض فعال‌سازی، دکمهٔ اتصال همین‌جا کار می‌کند و می‌توانید اعلان‌ها را در تلگرام/بله دریافت کنید.",
      });
    }
  };

  return (
    <section className="mt-6">
      <div className="flex items-center gap-2.5 mb-3">
        <span className="grid size-9 place-items-center rounded-xl bg-lake-tint text-lake">
          <Send className="size-4.5" />
        </span>
        <div>
          <h3 className="text-[15px] font-extrabold text-forest-ink">دسترسی به ربات تلگرام و بله</h3>
          <p className="text-[11.5px] text-smoke mt-0.5">اتصال حساب شما به ربات‌های پیام‌رسان سایت برای دریافت اعلان‌ها</p>
        </div>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <BotAccessCard
          title="ربات تلگرام"
          desc="با اتصال ربات تلگرام، اعلان‌های جدید (هشدارها، اطلاع‌رسانی برنامه‌ها و پیام مدیران) علاوه بر صندوق سایت، در تلگرام شما هم نمایش داده می‌شود. دکمهٔ اتصال پس از فعال‌سازی ربات توسط مدیر کار می‌کند."
          bot={bots?.telegram}
          onConnect={() => connect("تلگرام", bots?.telegram?.enabled && bots?.telegram?.hasToken)}
        />
        <BotAccessCard
          title="ربات بله"
          desc="همان تجربهٔ تلگرام در پیام‌رسان بله — اعلان‌های سایت به‌صورت خودکار به گفتگوی شما در بله ارسال می‌شود. دکمهٔ اتصال پس از فعال‌سازی ربات توسط مدیر کار می‌کند."
          bot={bots?.bale}
          onConnect={() => connect("بله", bots?.bale?.enabled && bots?.bale?.hasToken)}
        />
      </div>
    </section>
  );
}
