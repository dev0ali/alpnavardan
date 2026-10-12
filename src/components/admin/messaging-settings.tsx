"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Lock, Mail, MessageSquareText, RotateCcw, Save, Send, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { AdminLoading, Field, SectionCard, SelectField, TextField } from "@/components/admin/admin-ui";
import { adminApi } from "@/components/admin/api";

/**
 * تب «ایمیل و SMS» تنظیمات سایت — SMTP ارسال ایمیل + پنل پیامک.
 *
 * امنیت:
 * - رمزها (password-type) هرگز از سرور خوانده نمی‌شوند؛ فقط پرچم «ثبت شده»
 *   می‌آید و فیلد خالی یعنی «نگه‌داشتن مقدار قبلی».
 * - در دیتابیس با AES-256-GCM رمزنگاری می‌شوند (lib/secrets).
 * - endpoint عمومی /api/settings این کلیدها را اصلاً نمی‌شناسد.
 */

interface SmtpForm {
  enabled: boolean;
  host: string;
  port: string;
  encryption: "starttls" | "ssl";
  user: string;
  from: string;
  fromName: string;
  hasPass: boolean;
}

interface SmsForm {
  enabled: boolean;
  provider: "custom" | "kavenegar" | "ghasedak";
  baseUrl: string;
  sender: string;
  username: string;
  hasApiKey: boolean;
  hasPassword: boolean;
}

interface MessagingData {
  ok: boolean;
  smtp: SmtpForm;
  sms: SmsForm;
}

const EMPTY_SECRETS = { smtpPass: "", smsApiKey: "", smsPassword: "" };

const ENCRYPTION_OPTIONS = ["STARTTLS (پورت ۵۸۷)", "SSL (پورت ۴۶۵)"] as const;
const PROVIDER_OPTIONS = ["سفارشی (POST با JSON)", "کاوه‌نگار", "قاصدک"] as const;

const encToLabel = (e: string) => (e === "ssl" ? ENCRYPTION_OPTIONS[1] : ENCRYPTION_OPTIONS[0]);
const encFromLabel = (l: string): "starttls" | "ssl" => (l === ENCRYPTION_OPTIONS[1] ? "ssl" : "starttls");
const provToLabel = (p: string) =>
  p === "kavenegar" ? PROVIDER_OPTIONS[1] : p === "ghasedak" ? PROVIDER_OPTIONS[2] : PROVIDER_OPTIONS[0];
const provFromLabel = (l: string): SmsForm["provider"] =>
  l === PROVIDER_OPTIONS[1] ? "kavenegar" : l === PROVIDER_OPTIONS[2] ? "ghasedak" : "custom";

function SecretField({
  label,
  value,
  onChange,
  hasValue,
  placeholder,
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  hasValue: boolean;
  placeholder?: string;
  hint?: string;
}) {
  return (
    <Field
      label={
        <span className="inline-flex items-center gap-1.5">
          {label}
          {hasValue ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-ok-tint px-2 py-0.5 text-[10px] font-bold text-ok">
              <Lock className="size-3" />
              ثبت شده
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-sand px-2 py-0.5 text-[10px] font-bold text-smoke">
              ثبت نشده
            </span>
          )}
        </span>
      }
      hint={hint ?? (hasValue ? "خالی بگذارید تا مقدار قبلی حفظ شود." : undefined)}
    >
      <Input
        type="password"
        dir="ltr"
        className="text-left"
        autoComplete="new-password"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  );
}

export function MessagingSettingsTab() {
  const queryClient = useQueryClient();
  const { data, isPending, dataUpdatedAt, refetch } = useQuery({
    queryKey: ["admin-messaging"],
    queryFn: () => adminApi<MessagingData>("/api/admin/messaging"),
    retry: false,
  });

  if (isPending) return <AdminLoading label="در حال بارگذاری تنظیمات پیام‌رسانی…" />;
  if (!data?.smtp || !data?.sms) {
    return (
      <div className="rounded-2xl border border-line bg-card p-10 text-center shadow-card">
        <p className="text-sm font-bold text-forest-ink">بارگذاری تنظیمات ممکن نشد.</p>
        <Button variant="outline" size="sm" className="mt-4" onClick={() => void refetch()}>
          <RotateCcw className="size-4" />
          تلاش دوباره
        </Button>
      </div>
    );
  }
  return <MessagingEditor key={dataUpdatedAt} initial={data} />;
}

function MessagingEditor({ initial }: { initial: MessagingData }) {
  const queryClient = useQueryClient();
  const [loaded, setLoaded] = useState(initial);
  const [smtp, setSmtp] = useState<SmtpForm>(initial.smtp);
  const [sms, setSms] = useState<SmsForm>(initial.sms);
  const [secrets, setSecrets] = useState(EMPTY_SECRETS);
  const [saving, setSaving] = useState(false);
  const [testMailTo, setTestMailTo] = useState("");
  const [testSmsTo, setTestSmsTo] = useState("");
  const [testing, setTesting] = useState<"mail" | "sms" | null>(null);

  const isDirty =
    JSON.stringify({ smtp, sms, secrets }) !== JSON.stringify({ smtp: loaded.smtp, sms: loaded.sms, secrets: EMPTY_SECRETS });

  const setS = <K extends keyof SmtpForm>(k: K, v: SmtpForm[K]) => setSmtp((d) => ({ ...d, [k]: v }));
  const setM = <K extends keyof SmsForm>(k: K, v: SmsForm[K]) => setSms((d) => ({ ...d, [k]: v }));

  const reset = () => {
    setSmtp(loaded.smtp);
    setSms(loaded.sms);
    setSecrets(EMPTY_SECRETS);
    toast.info("تغییرات به حالت قبل برگشت.");
  };

  const save = async () => {
    if (!isDirty || saving) return;
    setSaving(true);
    const res = await adminApi<MessagingData>("/api/admin/messaging", {
      method: "PUT",
      body: {
        smtp: {
          enabled: smtp.enabled,
          host: smtp.host,
          port: smtp.port,
          encryption: smtp.encryption,
          user: smtp.user,
          pass: secrets.smtpPass,
          from: smtp.from,
          fromName: smtp.fromName,
        },
        sms: {
          enabled: sms.enabled,
          provider: sms.provider,
          baseUrl: sms.baseUrl,
          apiKey: secrets.smsApiKey,
          sender: sms.sender,
          username: sms.username,
          password: secrets.smsPassword,
        },
      },
    });
    if (res?.smtp && res?.sms) {
      setLoaded(res);
      setSmtp(res.smtp);
      setSms(res.sms);
      setSecrets(EMPTY_SECRETS);
      toast.success("تنظیمات پیام‌رسانی ذخیره شد.");
      queryClient.setQueryData(["admin-messaging"], res);
    }
    setSaving(false);
  };

  const sendTest = async (channel: "email" | "sms") => {
    const to = (channel === "email" ? testMailTo : testSmsTo).trim();
    if (!to) {
      toast.error(channel === "email" ? "ایمیل مقصد را وارد کنید." : "شماره موبایل مقصد را وارد کنید.");
      return;
    }
    setTesting(channel === "email" ? "mail" : "sms");
    const res = await adminApi<{ ok: boolean; message?: string; error?: string }>("/api/admin/messaging/test", {
      method: "POST",
      body: { channel, to },
    });
    setTesting(null);
    if (res?.ok) toast.success(res.message ?? "ارسال آزمایشی موفق بود.");
  };

  return (
    <div className="space-y-4">
      <p className="flex items-start gap-2 rounded-xl border border-forest/25 bg-forest-tint/60 px-3.5 py-2.5 text-[11px] leading-6 text-forest-ink">
        <ShieldCheck className="mt-0.5 size-4 shrink-0" />
        رمز عبور SMTP و کلیدهای پیامک با رمزنگاری AES-256-GCM در دیتابیس ذخیره می‌شوند، هرگز به مرورگر ارسال
        نمی‌شوند و در endpoint عمومی سایت هم وجود ندارند. فیلد خالیِ رمز یعنی «حفظ مقدار قبلی».
      </p>

      {/* ── SMTP ── */}
      <SectionCard title="سرور ایمیل (SMTP)" desc="برای ارسال ایمیل از هر بخش سایت — مثل اطلاع‌رسانی ثبت‌نام و بازیابی رمز." icon={Mail}>
        <div className="flex items-center justify-between gap-3 rounded-xl bg-sand/60 px-3.5 py-2.5">
          <span className="text-xs font-bold text-forest-ink">ارسال ایمیل فعال باشد</span>
          <Switch checked={smtp.enabled} onCheckedChange={(v) => setS("enabled", v)} aria-label="فعال‌سازی ایمیل" />
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <TextField label="هاست SMTP" value={smtp.host} onChange={(v) => setS("host", v)} placeholder="mail.example.ir" dir="ltr" hint="معمولاً mail.دامنه یا smtp.دامنه — از هاست ایمیل‌تان بگیرید." />
          <TextField label="پورت" value={smtp.port} onChange={(v) => setS("port", v)} placeholder="587" dir="ltr" />
          <SelectField label="نوع رمزنگاری" value={encToLabel(smtp.encryption)} onChange={(v) => setS("encryption", encFromLabel(v))} options={ENCRYPTION_OPTIONS} hint="با پورت ۵۸۷ معمولاً STARTTLS و با ۴۶۵ معمولاً SSL." />
          <TextField label="نام کاربری" value={smtp.user} onChange={(v) => setS("user", v)} placeholder="info@example.ir" dir="ltr" hint="معمولاً همان ایمیل فرستنده است." />
          <SecretField label="رمز عبور" value={secrets.smtpPass} onChange={(v) => setSecrets((s) => ({ ...s, smtpPass: v }))} hasValue={smtp.hasPass} placeholder={smtp.hasPass ? "••••••" : "رمز حساب ایمیل"} />
          <TextField label="ایمیل فرستنده" value={smtp.from} onChange={(v) => setS("from", v)} placeholder="info@example.ir" dir="ltr" />
          <TextField label="نام فرستنده" value={smtp.fromName} onChange={(v) => setS("fromName", v)} placeholder="آلپ نوردان تهران" />
        </div>
        <div className="mt-4 flex flex-col gap-2 rounded-xl border border-line bg-card p-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <Field label="ارسال ایمیل آزمایشی">
              <Input type="email" dir="ltr" className="text-left" value={testMailTo} onChange={(e) => setTestMailTo(e.target.value)} placeholder="you@example.com" />
            </Field>
          </div>
          <Button size="sm" variant="outline" className="gap-1.5" disabled={testing !== null} onClick={() => void sendTest("email")}>
            {testing === "mail" ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
            ارسال تست
          </Button>
        </div>
      </SectionCard>

      {/* ── SMS ── */}
      <SectionCard title="پنل پیامک (SMS)" desc="کلید و خط اختصاصی پنل پیامک — برای اطلاع‌رسانی و کدهای تأیید." icon={MessageSquareText}>
        <div className="flex items-center justify-between gap-3 rounded-xl bg-sand/60 px-3.5 py-2.5">
          <span className="text-xs font-bold text-forest-ink">ارسال پیامک فعال باشد</span>
          <Switch checked={sms.enabled} onCheckedChange={(v) => setM("enabled", v)} aria-label="فعال‌سازی پیامک" />
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <SelectField label="سرویس پیامک" value={provToLabel(sms.provider)} onChange={(v) => setM("provider", provFromLabel(v))} options={PROVIDER_OPTIONS} hint="پروتکل ارسال متناسب با سرویس انتخاب می‌شود؛ «سفارشی» یعنی POST سراسری JSON." />
          <TextField label="نشانی API" value={sms.baseUrl} onChange={(v) => setM("baseUrl", v)} placeholder="https://…" dir="ltr" hint="خالی = نشانی پیش‌فرض همان سرویس." />
          <SecretField label="کلید API" value={secrets.smsApiKey} onChange={(v) => setSecrets((s) => ({ ...s, smsApiKey: v }))} hasValue={sms.hasApiKey} placeholder={sms.hasApiKey ? "••••••" : "کلید پنل پیامک"} />
          <TextField label="شماره خط فرستنده" value={sms.sender} onChange={(v) => setM("sender", v)} placeholder="3000…" dir="ltr" />
          <TextField label="نام کاربری پنل (اختیاری)" value={sms.username} onChange={(v) => setM("username", v)} placeholder="" dir="ltr" hint="فقط اگر پنل شما جدا از کلید، نام کاربری می‌خواهد." />
          <SecretField label="رمز پنل (اختیاری)" value={secrets.smsPassword} onChange={(v) => setSecrets((s) => ({ ...s, smsPassword: v }))} hasValue={sms.hasPassword} placeholder={sms.hasPassword ? "••••••" : ""} />
        </div>
        <div className="mt-4 flex flex-col gap-2 rounded-xl border border-line bg-card p-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <Field label="ارسال پیامک آزمایشی">
              <Input dir="ltr" className="text-left" inputMode="numeric" value={testSmsTo} onChange={(e) => setTestSmsTo(e.target.value)} placeholder="09xxxxxxxxx" />
            </Field>
          </div>
          <Button size="sm" variant="outline" className="gap-1.5" disabled={testing !== null} onClick={() => void sendTest("sms")}>
            {testing === "sms" ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
            ارسال تست
          </Button>
        </div>
      </SectionCard>

      {/* sticky save bar */}
      <div className="sticky bottom-4 z-20">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-card/95 px-4 py-3 shadow-card backdrop-blur">
          <p className="flex items-center gap-1.5 text-xs text-smoke">
            <Lock className="size-3.5" />
            {isDirty ? "تغییرات ذخیره‌نشده دارید." : "همهٔ تغییرات ذخیره شده‌اند."}
          </p>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" disabled={!isDirty || saving} onClick={reset}>
              <RotateCcw className="size-4" />
              انصراف
            </Button>
            <Button size="sm" className="bg-forest hover:bg-forest-deep" disabled={!isDirty || saving} onClick={() => void save()}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
              {saving ? "در حال ذخیره…" : "ذخیره تغییرات"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
