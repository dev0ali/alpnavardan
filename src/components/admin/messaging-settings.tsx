"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Code2, Loader2, Lock, Mail, MessageSquareText, RotateCcw, Save, Send, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { AdminLoading, Field, SectionCard, SelectField, TextField, useExclusiveOpen } from "@/components/admin/admin-ui";
import { cn } from "@/lib/utils";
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

/** مقدار پیش‌فرض قالب ایمیل — فقط برای دکمهٔ «بازگردانی پیش‌فرض» (سرور همین را دارد). */
const DEFAULT_EMAIL_TEMPLATE_VALUE = `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f2efe6;font-family:Tahoma,'Segoe UI',Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f2efe6;padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e3ded0;">
        <tr><td style="background:#2D5016;padding:22px 28px;text-align:center;">
          <div style="color:#ffffff;font-size:20px;font-weight:bold;letter-spacing:0.5px;">{نام_گروه}</div>
        </td></tr>
        <tr><td style="padding:28px;">
          <h2 style="margin:0 0 14px;color:#2D5016;font-size:18px;line-height:1.8;">{عنوان}</h2>
          <div style="color:#3f3f46;font-size:14px;line-height:2.1;white-space:pre-line;">{متن}</div>
        </td></tr>
        <tr><td style="background:#f7f5ee;padding:16px 28px;text-align:center;color:#8a8a8a;font-size:12px;line-height:1.9;">
          این پیام به‌صورت خودکار از سوی {نام_گروه} ارسال شده است.
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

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


/* ── قالب ایمیل — باکس آخر تب «ایمیل و SMS» (خواستهٔ کاربر) ── */

/**
 * قالب HTML ایمیل‌های سایت — همهٔ ایمیل‌های اعلان‌ها (تایید ثبت‌نام، لغو
 * برنامه، بازیابی رمز و…) داخل همین قالب ارسال می‌شوند. جای‌نگهدارها:
 * {عنوان}، {متن} و {نام_گروه}. پیش‌نمایش زنده با نمونهٔ واقعی رندر می‌شود.
 * خودکفا است (دکمهٔ ذخیرهٔ خودش را دارد) و با نوار ذخیرهٔ تب تداخل ندارد.
 */
function EmailTemplateBox() {
  const qc = useQueryClient();
  const { data, isPending } = useQuery({
    queryKey: ["notify-channels"],
    queryFn: () => adminApi<{ ok: boolean; emailTemplate: string; clubName: string }>("/api/admin/notify-channels"),
    retry: false,
    select: (d) => (d && typeof d.emailTemplate === "string" ? d : undefined),
  });

  const [tpl, setTpl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useExclusiveOpen("settings-messaging");

  const saved = data?.emailTemplate ?? "";
  const current = tpl ?? saved;
  const dirty = tpl !== null && tpl !== saved;

  // پیش‌نمایش — جای‌نگهدارها با نمونه پر می‌شوند
  const previewHtml = useMemo(
    () =>
      current
        .replaceAll("{عنوان}", "نمونهٔ عنوان ایمیل")
        .replaceAll("{متن}", "این یک پیش‌نمایش زندهٔ قالب ایمیل است — متن واقعی اعلان اینجا می‌نشیند.")
        .replaceAll("{نام_گروه}", (data?.clubName || "گروه کوهنوردی").trim()),
    [current, data?.clubName]
  );

  const save = async (value?: string) => {
    if (saving) return;
    setSaving(true);
    const res = await adminApi<{ ok: boolean }>("/api/admin/notify-channels", {
      method: "PUT",
      body: { emailTemplate: value ?? current },
    });
    setSaving(false);
    if (res?.ok) {
      setTpl(null);
      toast.success("قالب ایمیل ذخیره شد.", { description: "همهٔ ایمیل‌های اعلان‌ها از این پس با این قالب ارسال می‌شوند." });
      void qc.invalidateQueries({ queryKey: ["notify-channels"] });
    }
  };

  if (isPending) return <AdminLoading label="در حال بارگذاری قالب ایمیل…" />;

  return (
    <SectionCard
      title="قالب ایمیل"
      desc="کد HTML قالب همهٔ ایمیل‌های اعلان‌ها — با جای‌نگهدارهای {عنوان}، {متن} و {نام_گروه}"
      icon={Code2}
      onHeaderToggle={() => setOpen((v) => !v)}
      headerExpanded={open}
    >
      <div
        className={cn(
          "grid transition-all duration-300",
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        )}
      >
        <div className="overflow-hidden">
          <div className="pt-1">
            <Field
              label="کد HTML قالب ایمیل"
              hint="حتماً جدول‌بندی و استایل درون‌خطی (مثل style=...) استفاده کنید — سرویس‌های ایمیل CSS خارجی را پشتیبانی نمی‌کنند. سه جای‌نگهدار مجاز است: {عنوان}، {متن}، {نام_گروه}."
            >
              <textarea
                dir="ltr"
                rows={12}
                value={current}
                onChange={(e) => setTpl(e.target.value)}
                spellCheck={false}
                className="w-full resize-y rounded-lg border border-line bg-card p-3 font-mono text-[11px] leading-5 text-left text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest/30"
                aria-label="کد HTML قالب ایمیل"
              />
            </Field>

            {/* پیش‌نمایش زنده — iframe ایزوله تا استایل قالب به پنل نشت نکند */}
            <div className="mt-3">
              <p className="mb-1.5 text-xs font-bold text-forest-ink">پیش‌نمایش زنده (با دادهٔ نمونه)</p>
              <div className="overflow-hidden rounded-xl border border-line bg-sand/40">
                <iframe
                  title="پیش‌نمایش قالب ایمیل"
                  srcDoc={previewHtml}
                  className="h-[340px] w-full border-0 bg-transparent"
                  sandbox=""
                />
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-smoke">
                {dirty ? "تغییرات ذخیره‌نشده دارید." : "قالب ذخیره شده."}
              </p>
              <div className="flex items-center gap-2">
                {dirty ? (
                  <Button type="button" variant="outline" size="sm" onClick={() => setTpl(null)}>
                    <RotateCcw className="size-4" />
                    انصراف
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={saving}
                  onClick={() => {
                    if (window.confirm("قالب به پیش‌فرض کارخانه بازگردانده شود؟")) void save(DEFAULT_EMAIL_TEMPLATE_VALUE);
                  }}
                >
                  <RotateCcw className="size-4" />
                  بازگردانی پیش‌فرض
                </Button>
                <Button type="button" size="sm" className="gap-1.5" disabled={!dirty || saving} onClick={() => void save()}>
                  {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                  ذخیرهٔ قالب
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </SectionCard>
  );
}

export interface MessagingTabApi {
  save: () => Promise<void>;
  reset: () => void;
}

export function MessagingSettingsTab({
  apiRef,
  onStatus,
}: {
  apiRef?: React.MutableRefObject<MessagingTabApi | null>;
  onStatus?: (s: { isDirty: boolean; saving: boolean }) => void;
}) {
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
  return <MessagingEditor key={dataUpdatedAt} initial={data} apiRef={apiRef} onStatus={onStatus} />;
}

function MessagingEditor({
  initial,
  apiRef,
  onStatus,
}: {
  initial: MessagingData;
  apiRef?: React.MutableRefObject<MessagingTabApi | null>;
  onStatus?: (s: { isDirty: boolean; saving: boolean }) => void;
}) {
  const queryClient = useQueryClient();
  const [loaded, setLoaded] = useState(initial);
  const [smtp, setSmtp] = useState<SmtpForm>(initial.smtp);
  const [sms, setSms] = useState<SmsForm>(initial.sms);
  const [secrets, setSecrets] = useState(EMPTY_SECRETS);
  const [saving, setSaving] = useState(false);
  const [testMailTo, setTestMailTo] = useState("");
  const [testSmsTo, setTestSmsTo] = useState("");
  const [testing, setTesting] = useState<"mail" | "sms" | null>(null);
  const [mailOpen, setMailOpen] = useExclusiveOpen("settings-messaging");
  const [smsOpen, setSmsOpen] = useExclusiveOpen("settings-messaging");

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

  // نوار ذخیرهٔ بیرونی (SettingsEditor) این تب را ذخیره می‌کند —
  // نوار داخلی حذف شده تا دو دکمهٔ موازی وجود نداشته باشد.
  useEffect(() => {
    onStatus?.({ isDirty, saving });
  }, [isDirty, saving, onStatus]);

  useEffect(() => {
    if (apiRef) apiRef.current = { save, reset };
    return () => {
      if (apiRef) apiRef.current = null;
    };
  });

  useEffect(() => {
    return () => {
      onStatus?.({ isDirty: false, saving: false });
    };
  }, []);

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
      <SectionCard
        title="سرور ایمیل (SMTP)"
        desc="برای ارسال ایمیل از هر بخش سایت — مثل اطلاع‌رسانی ثبت‌نام و بازیابی رمز."
        icon={Mail}
        onHeaderToggle={() => setMailOpen((v) => !v)}
        headerExpanded={mailOpen}
        action={
          <label className="flex items-center gap-2 text-xs font-bold text-forest-ink" onClick={(e) => e.stopPropagation()}>
            {smtp.enabled ? "روشن" : "خاموش"}
            <Switch checked={smtp.enabled} onCheckedChange={(v) => setS("enabled", v)} aria-label="فعال‌سازی ایمیل" />
          </label>
        }
      >
        <div
          className={cn(
            "grid transition-all duration-300",
            mailOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
          )}
        >
          <div className="overflow-hidden">
            <div className="pt-1">
        <div className="grid gap-4 sm:grid-cols-2">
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
            </div>
          </div>
        </div>
      </SectionCard>

      {/* ── SMS ── */}
      <SectionCard
        title="پنل پیامک (SMS)"
        desc="کلید و خط اختصاصی پنل پیامک — برای اطلاع‌رسانی و کدهای تأیید."
        icon={MessageSquareText}
        onHeaderToggle={() => setSmsOpen((v) => !v)}
        headerExpanded={smsOpen}
        action={
          <label className="flex items-center gap-2 text-xs font-bold text-forest-ink" onClick={(e) => e.stopPropagation()}>
            {sms.enabled ? "روشن" : "خاموش"}
            <Switch checked={sms.enabled} onCheckedChange={(v) => setM("enabled", v)} aria-label="فعال‌سازی پیامک" />
          </label>
        }
      >
        <div
          className={cn(
            "grid transition-all duration-300",
            smsOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
          )}
        >
          <div className="overflow-hidden">
            <div className="pt-1">
        <div className="grid gap-4 sm:grid-cols-2">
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
            </div>
          </div>
        </div>
      </SectionCard>

      {/* قالب ایمیل — آخرین باکس تب (خواستهٔ کاربر) */}
      <EmailTemplateBox />
    </div>
  );
}
