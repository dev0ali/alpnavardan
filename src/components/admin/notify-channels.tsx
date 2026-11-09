"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Bell,
  Bot,
  Lock,
  Mail,
  MessageCircle,
  MessageSquareText,
  PencilLine,
  RotateCcw,
  Save,
  Send,
  Sparkles,
  UsersRound,
  Loader2,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AdminLoading, Field } from "@/components/admin/admin-ui";
import { adminApi } from "@/components/admin/api";
import { cn } from "@/lib/utils";
import { toFa } from "@/lib/fa";
import { smsCharCount, smsParts, type NotifyChannels, type NotifyTemplates } from "@/lib/notify-config";

/**
 * باکس «نوع ارسال پیام‌ها» + ویرایشگر «پیام خوش‌آمدگویی» — پنل اعلان‌ها.
 *
 * هر اعلان سایت (خوش‌آمدگویی، لغو برنامه، وضعیت ثبت‌نام، …) در یک فهرست
 * می‌آید و برای هرکدام مشخص می‌شود از چه کانال‌هایی برود: اعلان صندوق،
 * پیامک، ایمیل، ربات تلگرام یا ربات بله. قالب متنی هر کانال هم قابل
 * ویرایش است — با متغیرهایی مثل {نام_کوچک} و {نام_برنامه} و شمارش
 * پیامک بر اساس قاعدهٔ ۷۰ نویسهٔ فارسی (چندبخشی: ۶۷ نویسه در هر بخش).
 */

export interface NotifyTypeView {
  key: string;
  label: string;
  desc: string;
  audience: "user" | "admins";
  group: "member" | "admin" | "security";
  channels: NotifyChannels;
  templates: NotifyTemplates;
  vars: string[];
  lockedChannels?: boolean;
}

interface ChannelsData {
  ok: boolean;
  types: NotifyTypeView[];
  emailTemplate: string;
  emailTemplateIsDefault: boolean;
  bots: { telegram: { enabled: boolean; hasToken: boolean }; bale: { enabled: boolean; hasToken: boolean } };
  clubName: string;
}

const GROUP_LABEL: Record<NotifyTypeView["group"], string> = {
  member: "اعلان‌های کاربران",
  admin: "اعلان‌های مدیران",
  security: "پیام‌های امنیتی (کد ورود و تایید)",
};

const GROUP_ORDER: NotifyTypeView["group"][] = ["member", "admin", "security"];

/** دکمهٔ کانال — قرص‌های کوچک روشن/خاموش */
function ChannelPill({
  icon: Icon,
  label,
  on,
  onToggle,
  disabled,
  title,
}: {
  icon: LucideIcon;
  label: string;
  on: boolean;
  onToggle: () => void;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={disabled}
      aria-pressed={on}
      aria-label={label}
      title={title ?? label}
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-bold transition-colors",
        on
          ? "bg-forest text-white"
          : "bg-sand text-smoke hover:bg-forest-tint hover:text-forest-ink",
        disabled && "cursor-not-allowed opacity-60"
      )}
    >
      <Icon className="size-3" />
      {label}
    </button>
  );
}

/** شمارش پیامک — ۷۰ نویسهٔ فارسی = ۱ پیامک؛ بیشتر = هر بخش ۶۷ نویسه */
function SmsCounter({ text }: { text: string }) {
  const len = smsCharCount(text);
  const parts = smsParts(text);
  if (len === 0) return <p className="text-[10.5px] text-smoke">متن پیامک خالی است — پیامک ارسال نمی‌شود.</p>;
  return (
    <p className={cn("text-[10.5px] font-bold tabular-fa", parts > 1 ? "text-sun-deep" : "text-ok")}>
      {toFa(len)} نویسه ← {toFa(parts)} پیامک
      {parts > 1 ? " (بیش از ۷۰ نویسه؛ هر بخش ۶۷ نویسه حساب می‌شود)" : ""}
    </p>
  );
}

/** چیپ متغیر — کلیک = درج در انتهای متن فعال */
function VarChips({ vars, onInsert }: { vars: string[]; onInsert: (v: string) => void }) {
  if (vars.length === 0) return null;
  const all = ["نام_گروه", "تاریخ_حال", ...vars];
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-[10.5px] font-bold text-smoke">متغیرها (کلیک = درج):</span>
      {all.map((v) => (
        <button
          key={v}
          type="button"
          onClick={() => onInsert(v)}
          className="rounded-md bg-forest-tint px-1.5 py-0.5 font-mono text-[10px] font-bold text-forest-ink transition-transform hover:scale-105"
          dir="rtl"
        >
          {`{${v}}`}
        </button>
      ))}
    </div>
  );
}

/** دیالوگ ویرایش قالب یک اعلان — عنوان/متن اعلان + متن پیامک + شمارنده */
function TemplateDialog({
  type,
  onClose,
  onSave,
}: {
  type: NotifyTypeView;
  onClose: () => void;
  onSave: (key: string, templates: NotifyTemplates) => void;
}) {
  const [tpl, setTpl] = useState<NotifyTemplates>(type.templates);
  const isSecurity = type.group === "security";
  const hasSms = type.channels.sms;
  const hasInbox = type.channels.inbox || isSecurity;

  const insert = (field: "body" | "sms", v: string) =>
    setTpl((p) => ({ ...p, [field]: `${p[field]}{${v}}` }));

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent dir="rtl" className="max-h-[88vh] max-w-[640px] overflow-y-auto">
        <DialogHeader className="text-right">
          <DialogTitle className="text-forest-ink">ویرایش قالب: {type.label}</DialogTitle>
          <DialogDescription>
            متغیرها هنگام ارسال با مقدار واقعی جایگزین می‌شوند؛ متغیر ناشناخته دست‌نخورده می‌ماند.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3.5">
          {type.vars.length > 0 || true ? (
            <VarChips vars={type.vars} onInsert={(v) => insert("body", v)} />
          ) : null}

          {hasInbox ? (
            <>
              <Field label="عنوان اعلان (و موضوع ایمیل)">
                <Input value={tpl.title} onChange={(e) => setTpl((p) => ({ ...p, title: e.target.value }))} maxLength={160} />
              </Field>
              <Field label="متن اعلان صندوق (و بدنهٔ ایمیل)" hint="محدودیت کاراکتر ندارد — می‌تواند دو سه خط توضیح باشد.">
                <Textarea rows={5} value={tpl.body} onChange={(e) => setTpl((p) => ({ ...p, body: e.target.value }))} />
              </Field>
            </>
          ) : null}

          {isSecurity || hasSms ? (
            <div className="rounded-xl border border-line bg-sand/50 p-3">
              <VarChips vars={type.vars} onInsert={(v) => insert("sms", v)} />
              <div className="mt-2">
                <Field
                  label="متن پیامک"
                  hint="هر پیامک فارسی تا ۷۰ نویسه است؛ بیشتر از آن به چند پیامک تبدیل می‌شود (هر بخش ۶۷ نویسه)."
                >
                  <Textarea rows={3} value={tpl.sms} onChange={(e) => setTpl((p) => ({ ...p, sms: e.target.value }))} className="bg-card" />
                </Field>
                <div className="mt-1.5">
                  <SmsCounter text={tpl.sms} />
                </div>
              </div>
            </div>
          ) : null}
        </div>

        <DialogFooter className="gap-2 sm:justify-start">
          <Button type="button" className="gap-1.5" onClick={() => onSave(type.key, tpl)}>
            <Save className="size-4" />
            ذخیرهٔ قالب
          </Button>
          <Button type="button" variant="ghost" onClick={onClose}>
            انصراف
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ── باکس اصلی «نوع ارسال پیام‌ها» ── */

export function NotifyChannelsBox() {
  const qc = useQueryClient();
  const { data, isPending, dataUpdatedAt, refetch } = useQuery({
    queryKey: ["notify-channels"],
    queryFn: () => adminApi<ChannelsData>("/api/admin/notify-channels"),
    retry: false,
  });

  const [draft, setDraft] = useState<NotifyTypeView[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [editingKey, setEditingKey] = useState<string | null>(null);

  // محاسبهٔ سبک dirty بدون useMemo — کامپایلر React خودش در صورت نیاز
  // میو‌سازی می‌کند (useQuery دستی با deps اختیاری قابل حفظ نبود)
  const types0 = data?.types;
  const dirty = !!draft && !!types0 && JSON.stringify(draft) !== JSON.stringify(types0);

  if (isPending) return <AdminLoading label="در حال بارگذاری انواع اعلان…" />;
  if (!data?.types) {
    return (
      <div className="rounded-xl border border-line bg-card p-8 text-center">
        <p className="text-sm font-bold text-forest-ink">بارگذاری انواع اعلان ممکن نشد.</p>
        <Button variant="outline" size="sm" className="mt-3" onClick={() => void refetch()}>
          <RotateCcw className="size-4" />
          تلاش دوباره
        </Button>
      </div>
    );
  }

  // بعد از گاردهای بالا، data.types قطعاً موجود است
  const types: NotifyTypeView[] = draft ?? data.types;
  const editing = types.find((t) => t.key === editingKey) ?? null;

  const setChannels = (key: string, ch: Partial<NotifyChannels>) =>
    setDraft((prev) => {
      const base = prev ?? data.types;
      return base.map((t) => (t.key === key ? { ...t, channels: { ...t.channels, ...ch } } : t));
    });

  const setTemplates = (key: string, templates: NotifyTemplates) => {
    setDraft((prev) => {
      const base = prev ?? data.types;
      return base.map((t) => (t.key === key ? { ...t, templates } : t));
    });
    setEditingKey(null);
    toast.success("قالب ثبت شد — با «ذخیرهٔ تنظیمات ارسال» پایین باکس اعمال می‌شود.");
  };

  const save = async () => {
    if (!types || saving) return;
    setSaving(true);
    const config: Record<string, { channels: NotifyChannels; templates: NotifyTemplates }> = {};
    for (const t of types) {
      config[t.key] = { channels: t.channels, templates: t.templates };
    }
    const res = await adminApi<ChannelsData>("/api/admin/notify-channels", {
      method: "PUT",
      body: { config },
    });
    setSaving(false);
    if (res?.ok) {
      setDraft(null);
      toast.success("تنظیمات ارسال پیام‌ها ذخیره شد.");
      void qc.invalidateQueries({ queryKey: ["notify-channels"] });
    }
  };

  const botsReady = {
    telegram: data.bots?.telegram?.enabled && data.bots?.telegram?.hasToken,
    bale: data.bots?.bale?.enabled && data.bots?.bale?.hasToken,
  };

  return (
    <>
      <div className="space-y-4">
        <p className="flex items-start gap-2 rounded-xl border border-forest/25 bg-forest-tint/60 px-3.5 py-2.5 text-[11px] leading-6 text-forest-ink">
          <Sparkles className="mt-0.5 size-4 shrink-0" />
          برای هر اعلان مشخص کنید از چه کانال‌هایی برود: فقط اعلان صندوق (زنگولهٔ سایت)، یا همراه با پیامک، ایمیل،
          ربات تلگرام یا ربات بله. قالب متن هر کانال هم با دکمهٔ «ویرایش قالب» قابل تغییر است — با متغیرهایی مثل {"{نام_کوچک}"} و {"{نام_برنامه}"}.
          {(!botsReady.telegram || !botsReady.bale) ? " ارسال با ربات‌ها پس از اتصال و فعال‌سازی توکن در «تنظیمات ← ربات‌ها» انجام می‌شود." : ""}
        </p>

        {GROUP_ORDER.map((group) => {
          const rows = types.filter((t) => t.group === group);
          if (rows.length === 0) return null;
          return (
            <div key={group} className="space-y-2">
              <p className="flex items-center gap-1.5 text-[12px] font-extrabold text-forest-ink">
                {group === "member" ? <UsersRound className="size-4" /> : group === "admin" ? <ShieldCheck className="size-4" /> : <Lock className="size-4" />}
                {GROUP_LABEL[group]}
              </p>
              <div className="space-y-2">
                {rows.map((t) => (
                  <div key={t.key} className="rounded-xl border border-line bg-card p-3">
                    <div className="flex flex-wrap items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-2 text-[13px] font-bold text-forest-ink">
                          {t.label}
                          {t.audience === "admins" ? (
                            <span className="rounded-full bg-lake-tint px-2 py-0.5 text-[10px] font-bold text-lake">به مدیران</span>
                          ) : null}
                          {t.lockedChannels ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-sand px-2 py-0.5 text-[10px] font-bold text-smoke">
                              <Lock className="size-3" />
                              کانال همیشه فعال
                            </span>
                          ) : null}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-5 text-smoke">{t.desc}</p>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="shrink-0 gap-1.5"
                        onClick={() => setEditingKey(t.key)}
                      >
                        <PencilLine className="size-3.5" />
                        ویرایش قالب
                      </Button>
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      <ChannelPill
                        icon={Bell}
                        label="اعلان"
                        on={t.channels.inbox}
                        disabled={t.lockedChannels}
                        onToggle={() => setChannels(t.key, { inbox: !t.channels.inbox })}
                        title="اعلان صندوق (زنگولهٔ سایت)"
                      />
                      <ChannelPill
                        icon={MessageSquareText}
                        label="پیامک"
                        on={t.channels.sms}
                        disabled={t.lockedChannels}
                        onToggle={() => setChannels(t.key, { sms: !t.channels.sms })}
                      />
                      <ChannelPill
                        icon={Mail}
                        label="ایمیل"
                        on={t.channels.email}
                        disabled={t.lockedChannels}
                        onToggle={() => setChannels(t.key, { email: !t.channels.email })}
                      />
                      <ChannelPill
                        icon={Send}
                        label="تلگرام"
                        on={t.channels.telegram}
                        disabled={t.lockedChannels}
                        onToggle={() => setChannels(t.key, { telegram: !t.channels.telegram })}
                        title={botsReady.telegram ? "ربات تلگرام فعال است" : "نیازمند فعال‌سازی ربات در تنظیمات"}
                      />
                      <ChannelPill
                        icon={MessageCircle}
                        label="بله"
                        on={t.channels.bale}
                        disabled={t.lockedChannels}
                        onToggle={() => setChannels(t.key, { bale: !t.channels.bale })}
                        title={botsReady.bale ? "ربات بله فعال است" : "نیازمند فعال‌سازی ربات در تنظیمات"}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
          <p className="text-[11px] text-smoke">
            {dirty ? "تغییرات ذخیره‌نشده دارید." : "همهٔ تنظیمات ذخیره شده‌اند."}
          </p>
          <div className="flex items-center gap-2">
            {dirty ? (
              <Button type="button" variant="outline" size="sm" onClick={() => setDraft(null)}>
                <RotateCcw className="size-4" />
                انصراف
              </Button>
            ) : null}
            <Button type="button" size="sm" className="gap-1.5" disabled={!dirty || saving} onClick={() => void save()}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
              ذخیرهٔ تنظیمات ارسال
            </Button>
          </div>
        </div>
      </div>

      {editing ? (
        <TemplateDialog key={`${editing.key}-${dataUpdatedAt}`} type={editing} onClose={() => setEditingKey(null)} onSave={setTemplates} />
      ) : null}
    </>
  );
}

