"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Bot } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Field, SectionCard } from "@/components/admin/admin-ui";
import { adminApi } from "@/components/admin/api";

/**
 * تب «ربات‌ها» در تنظیمات سایت — از بخش «اعلان‌ها» به اینجا منتقل شد (خواستهٔ کاربر).
 *
 * زیرساخت اتصال سایت به ربات تلگرام و بله: توکن + فعال/غیرفعال. خودکفا است
 * (API و دکمهٔ ذخیرهٔ خودش را دارد) و مانند تب پشتیبانی، نوار ذخیرهٔ بیرونی
 * تنظیمات برایش نمایش داده نمی‌شود.
 */

interface BotMasked {
  enabled: boolean;
  hasToken: boolean;
}

type BotKindKey = "telegram" | "bale";

/** کارت تنظیمات یک ربات — سطح ماژول (نه داخل رندر) تا هویت کامپوننت پایدار بماند. */
function BotCard({
  kind,
  title,
  desc,
  bot,
  token,
  ready,
  onTokenChange,
  onSave,
}: {
  kind: BotKindKey;
  title: string;
  desc: string;
  bot: BotMasked | undefined;
  token: string;
  ready: boolean;
  onTokenChange: (v: string) => void;
  onSave: (kind: BotKindKey, enabled: boolean) => void;
}) {
  return (
    <div className="rounded-2xl border border-line bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-xl bg-forest-tint text-forest-ink">
            <Bot className="size-4.5" />
          </span>
          <div>
            <p className="text-sm font-extrabold text-forest-ink">{title}</p>
            <p className="text-[10.5px] text-smoke">{bot?.enabled ? "فعال" : "غیرفعال"}</p>
          </div>
        </div>
        <Switch
          checked={bot?.enabled ?? false}
          onCheckedChange={(v) => onSave(kind, v)}
          dir="ltr"
          disabled={!ready}
        />
      </div>
      <p className="mt-2.5 rounded-xl bg-sand/60 px-3 py-2 text-[11px] leading-5 text-smoke">{desc}</p>
      <Field label="توکن ربات (Bot Token)" hint={bot?.hasToken ? "توکن ثبت شده — خالی بگذارید تا همین بماند." : "از BotFather تلگرام / BotFather بله بگیرید."}>
        <Input
          dir="ltr"
          className="text-left"
          type="password"
          autoComplete="off"
          value={token}
          onChange={(e) => onTokenChange(e.target.value)}
          placeholder={bot?.hasToken ? "•••••••• (ثبت شده)" : "123456:ABC-…"}
        />
      </Field>
      <div className="mt-2.5 flex justify-end">
        <Button size="sm" variant="outline" className="gap-1.5" disabled={!token.trim()} onClick={() => onSave(kind, bot?.enabled ?? false)}>
          ذخیرهٔ توکن
        </Button>
      </div>
    </div>
  );
}

export function BotsSettingsTab() {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["admin-bots"],
    queryFn: () => adminApi<{ ok: boolean; bots: Record<BotKindKey, BotMasked> }>("/api/admin/bots"),
  });
  const bots = data?.bots;

  const [tokens, setTokens] = useState<Record<BotKindKey, string>>({ telegram: "", bale: "" });

  const saveBot = async (kind: BotKindKey, enabled: boolean) => {
    const res = await adminApi<{ ok: boolean; bots: Record<BotKindKey, BotMasked> }>("/api/admin/bots", {
      method: "PUT",
      body: { kind, enabled, token: tokens[kind] || undefined },
    });
    if (res?.ok) {
      toast.success(kind === "telegram" ? "تنظیمات ربات تلگرام ذخیره شد." : "تنظیمات ربات بله ذخیره شد.");
      setTokens((t) => ({ ...t, [kind]: "" }));
      void qc.invalidateQueries({ queryKey: ["admin-bots"] });
    }
  };

  return (
    <SectionCard
      title="ربات‌های پیام‌رسان"
      desc="زیرساخت اتصال سایت به ربات تلگرام و بله — توکن و وضعیت همین‌جا ذخیره می‌شود؛ اتصال کاربران از تب «تنظیمات» پروفایل انجام می‌شود و اعلان‌ها به کاربران متصل ارسال می‌گردد."
      icon={Bot}
      collapsible
    >
      <div className="grid gap-3 lg:grid-cols-2">
        <BotCard
          kind="telegram"
          title="ربات تلگرام"
          desc="توکن را از @BotFather تلگرام بگیرید. توکن رمزنگاری‌شده در دیتابیس ذخیره می‌شود و هرگز به مرورگر برنمی‌گردد."
          bot={bots?.telegram}
          token={tokens.telegram}
          ready={!!bots}
          onTokenChange={(v) => setTokens((t) => ({ ...t, telegram: v }))}
          onSave={(k, v) => void saveBot(k, v)}
        />
        <BotCard
          kind="bale"
          title="ربات بله"
          desc="توکن را از BotFather بله بگیرید. ساختار همان تلگرام است (Bot API سازگار)."
          bot={bots?.bale}
          token={tokens.bale}
          ready={!!bots}
          onTokenChange={(v) => setTokens((t) => ({ ...t, bale: v }))}
          onSave={(k, v) => void saveBot(k, v)}
        />
      </div>
      <p className="mt-3 rounded-xl border border-dashed border-line bg-sand/50 px-3.5 py-2.5 text-[11px] leading-5 text-smoke">
        کاربران از پروفایل ← تنظیمات ← «دسترسی به ربات تلگرام و بله» حسابشان را متصل می‌کنند و در تب اعلانات پروفایل مشخص می‌کنند کدام اعلان‌ها به ربات برسد.
      </p>
    </SectionCard>
  );
}
