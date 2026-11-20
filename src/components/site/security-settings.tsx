"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { toast } from "sonner";
import {
  BadgeCheck,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Monitor,
  RefreshCcw,
  ScanLine,
  ShieldCheck,
  Smartphone,
  Tablet,
  Trash2,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useAuth, type SessionUser } from "@/lib/admin-auth-client";
import { toFa } from "@/lib/fa";
import { cn } from "@/lib/utils";

/**
 * تب «امنیت» پروفایل من — چهار ابزار:
 *  ۱) تغییر/تنظیم رمز عبور (منتقل‌شده از تب تنظیمات) — با تغییر رمز، همهٔ
 *     دستگاه‌های دیگر بی‌درنگ قطع می‌شوند.
 *  ۲) نشست‌های فعال و دستگاه‌های واردشده — دیدن و ابطال هر نشست غیر از
 *     نشست فعلی (خروج از همهٔ دستگاه‌های دیگر هم اینجاست).
 *  ۳) کد یکبارمصرف آفلاین (TOTP) برای اپلیکیشن‌های احراز هویت — الگوریتم
 *     همان کد پیامکی است؛ فقط با موبایلِ تأییدشده با پیامک قابل
 *     فعال‌سازی است (نکتهٔ امنیتی صاحب سایت).
 *  ۴) ورود دو مرحله‌ای — هر دو مسیر ورود دو عامل می‌خواهند؛ پیش‌نیاز:
 *     رمز عبور + کد آفلاین اپلیکیشن؛ تغییر با کد ۶ رقمی.
 */

/* ── اشکال مشترک ── */

function Card({
  title,
  icon,
  hint,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-line bg-card p-4">
      <h3 className="flex items-center gap-2 font-bold text-[15px]">
        {icon}
        {title}
      </h3>
      {hint ? <p className="text-xs text-smoke mt-0.5 leading-6">{hint}</p> : null}
      <div className="mt-3">{children}</div>
    </div>
  );
}

/** «۵ دقیقه پیش» — زمان نسبی فارسی. */
function timeAgoFa(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return "";
  const min = Math.floor(ms / 60_000);
  if (min < 1) return "همین حالا";
  if (min < 60) return `${toFa(min)} دقیقه پیش`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${toFa(h)} ساعت پیش`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${toFa(d)} روز پیش`;
  return "بیش از یک ماه پیش";
}

/* ── مدل‌ها ── */

interface SessionRow {
  id: string;
  device: string;
  browser: string;
  ip: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  current: boolean;
  legacy: boolean;
}

type TotpStatus = {
  ok?: boolean;
  phoneVerified?: boolean;
  enabled?: boolean;
  enrolledAt?: string | null;
  pending?: { secret: string; otpauth: string; issuer: string; account: string } | null;
};

function deviceIcon(device: string) {
  if (device.includes("موبایل")) return <Smartphone className="size-4" />;
  if (device.includes("تبلت")) return <Tablet className="size-4" />;
  return <Monitor className="size-4" />;
}

/* ═══ کامپوننت اصلی ═══ */

export function AccountSecurity() {
  const session = useAuth((s) => s.user);
  // سیگنال تازه‌سازی مشترک — تغییر رمز/اپلیکیشن، وضعیت پیش‌نیازهای ۲FA را عوض می‌کند
  const [tick, setTick] = useState(0);
  const bump = useCallback(() => setTick((t) => t + 1), []);

  if (!session) {
    return (
      <div className="rounded-xl bg-sand border border-line px-4 py-5 text-center">
        <UserRound className="size-6 text-smoke mx-auto" />
        <p className="mt-2 text-sm leading-7 text-smoke">
          ابزارهای امنیتی (رمز عبور، نشست‌های فعال و کد آفلاین) به حساب واقعی شما نیاز دارد.
          از دکمهٔ «ورود / ثبت‌نام» وارد شوید.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PasswordCard session={session} onChanged={bump} />
      <SessionsCard />
      <TotpCard session={session} onChanged={bump} />
      <TwoFactorCard tick={tick} onChanged={bump} />
    </div>
  );
}

/* ═══ ۱) رمز عبور ═══ */

function PasswordCard({ session, onChanged }: { session: SessionUser; onChanged?: () => void }) {
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [savingPw, setSavingPw] = useState(false);

  const savePassword = async () => {
    // رمز فعلی اختیاری است — اگر کاربر یادش نباشد، فقط رمز تازه کافی است
    // (نشست معتبر، خودش احراز هویت است)
    if (next.length < 8) {
      toast.error("رمز عبور جدید باید دست‌کم ۸ نویسه باشد.");
      return;
    }
    if (next !== confirm) {
      toast.error("تکرار رمز عبور با رمز جدید یکسان نیست.");
      return;
    }
    setSavingPw(true);
    try {
      const res = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ next }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; message?: string; error?: string } | null;
      if (!res.ok || !data?.ok) {
        toast.error(data?.error ?? "تغییر رمز انجام نشد.");
        return;
      }
      toast.success(data.message ?? "رمز عبور به‌روزرسانی شد.");
      setNext("");
      setConfirm("");
      useAuth.getState().setUser({ ...session, hasPassword: true });
      onChanged?.();
    } catch {
      toast.error("ارتباط با سرور برقرار نشد.");
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <Card
      title={session.hasPassword ? "تغییر رمز عبور" : "تنظیم رمز عبور"}
      icon={<KeyRound className="size-4 text-forest" />}
      hint={
        session.hasPassword
          ? "رمز تازه را وارد و تأیید کنید — با تغییر رمز، اتصال همهٔ دستگاه‌های دیگر هم قطع می‌شود."
          : "حساب شما رمز ندارد (ورود با کد یک‌بارمصرف) — با تنظیم رمز، ورود با رمز عبور هم فعال می‌شود."
      }
    >
      <div className="space-y-2.5">
        <div className="grid gap-2.5 sm:grid-cols-2">
          <Input
            type="password"
            dir="ltr"
            className="text-left h-10"
            placeholder="رمز عبور جدید (دست‌کم ۸ نویسه)"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            autoComplete="new-password"
          />
          <Input
            type="password"
            dir="ltr"
            className="text-left h-10"
            placeholder="تکرار رمز عبور جدید"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="new-password"
          />
        </div>
        <Button size="sm" className="gap-1.5" onClick={() => void savePassword()} disabled={savingPw}>
          {savingPw ? <Loader2 className="size-4 animate-spin" /> : <KeyRound className="size-4" />}
          {session.hasPassword ? "تغییر رمز" : "تنظیم رمز"}
        </Button>
      </div>
    </Card>
  );
}

/* ═══ ۲) نشست‌های فعال و دستگاه‌ها ═══ */

function SessionsCard() {
  const [rows, setRows] = useState<SessionRow[] | null>(null);
  // شروع true چون همین اول بارگذاری انجام می‌شود؛ setLoading داخل افکتِ mount
  // صدا زده نمی‌شود (قاعدهٔ react-hooks/set-state-in-effect)
  const [loading, setLoading] = useState(true);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [confirmAll, setConfirmAll] = useState(false);
  const mounted = useRef(true);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/sessions");
      const data = (await res.json().catch(() => null)) as { ok?: boolean; sessions?: SessionRow[] } | null;
      if (mounted.current) setRows(res.ok && data?.ok ? data.sessions ?? [] : []);
    } catch {
      if (mounted.current) setRows([]);
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    // فراخوانی از طریق IIFE async — قاعدهٔ react-hooks/set-state-in-effect
    // فراخوانی مستقیمِ تابع useCallbackای حاوی setState را رد می‌کند؛ همهٔ
    // setStateهای load بعد از اولین await (غیرهمگام) اجرا می‌شوند.
    void (async () => { await load(); })();
    return () => {
      mounted.current = false;
    };
  }, [load]);

  const revokeOne = async (id: string) => {
    setRevokingId(id);
    try {
      const res = await fetch("/api/auth/sessions", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; message?: string; error?: string } | null;
      if (!res.ok || !data?.ok) {
        toast.error(data?.error ?? "ابطال نشست انجام نشد.");
        return;
      }
      toast.success(data.message ?? "نشست باطل شد.");
      await load();
    } catch {
      toast.error("ارتباط با سرور برقرار نشد.");
    } finally {
      setRevokingId(null);
    }
  };

  const revokeOthers = async () => {
    setConfirmAll(false);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/sessions", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; message?: string; error?: string } | null;
      if (!res.ok || !data?.ok) {
        toast.error(data?.error ?? "عملیات انجام نشد.");
        return;
      }
      toast.success(data.message ?? "اتصال دستگاه‌های دیگر قطع شد.");
      await load();
    } catch {
      toast.error("ارتباط با سرور برقرار نشد.");
    } finally {
      setLoading(false);
    }
  };

  const others = (rows ?? []).filter((r) => !r.current).length;

  return (
    <Card
      title="نشست‌های فعال و دستگاه‌های واردشده"
      icon={<ShieldCheck className="size-4 text-forest" />}
      hint="هر دستگاهی که با حساب شما وارد شده اینجا دیده می‌شود؛ هر نشست غیر از نشست فعلی را می‌توانید فوراً باطل کنید."
    >
      <div className="space-y-2.5">
        {rows === null ? (
          <div className="flex items-center justify-center gap-2 rounded-lg bg-sand py-6 text-sm text-smoke">
            <Loader2 className="size-4 animate-spin" />
            در حال بارگذاری دستگاه‌ها…
          </div>
        ) : rows.length === 0 ? (
          <p className="rounded-lg bg-sand px-3 py-4 text-center text-sm text-smoke">
            نشست فعلی شما در فهرست نیست — دوباره تازه‌سازی کنید.
          </p>
        ) : (
          <ul className="divide-y divide-line rounded-lg border border-line">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 px-3.5 py-3">
                <span
                  className={cn(
                    "grid size-9 shrink-0 place-items-center rounded-full",
                    r.current ? "bg-forest-tint text-forest" : "bg-sand text-smoke"
                  )}
                  title={r.device}
                >
                  {deviceIcon(r.device)}
                </span>
                <div className="min-w-[180px] flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-forest-ink">
                    {r.device}
                    <span className="font-normal text-smoke">— {r.browser}</span>
                    {r.current ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-forest-tint px-2 py-0.5 text-[10px] font-bold text-forest">
                        <BadgeCheck className="size-3" />
                        نشست فعلی
                      </span>
                    ) : null}
                  </p>
                  <p className="mt-0.5 flex flex-wrap gap-x-3 text-[11px] text-smoke">
                    {r.ip ? <span dir="ltr">IP: {r.ip}</span> : null}
                    <span>ورود: {timeAgoFa(r.createdAt)}</span>
                    <span>آخرین فعالیت: {timeAgoFa(r.lastSeenAt)}</span>
                    {r.legacy ? <span>(پیش از به‌روزرسانی امنیتی)</span> : null}
                  </p>
                </div>
                {!r.current ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 gap-1.5 border-bad/40 text-bad hover:bg-bad-tint hover:text-bad"
                    onClick={() => void revokeOne(r.id)}
                    disabled={revokingId === r.id}
                  >
                    {revokingId === r.id ? <Loader2 className="size-3.5 animate-spin" /> : <LogOut className="size-3.5" />}
                    ابطال
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            className="h-9 gap-1.5"
            disabled={loading}
            onClick={() => {
              setLoading(true);
              void load();
            }}
          >
            {loading ? <Loader2 className="size-4 animate-spin" /> : <RefreshCcw className="size-3.5" />}
            تازه‌سازی
          </Button>
          {others > 0 ? (
            <Button
              size="sm"
              variant="outline"
              className="h-9 gap-1.5 border-bad/40 text-bad hover:bg-bad-tint hover:text-bad"
              onClick={() => setConfirmAll(true)}
            >
              <Trash2 className="size-3.5" />
              خروج از همهٔ دستگاه‌های دیگر ({toFa(others)})
            </Button>
          ) : null}
        </div>
      </div>

      <AlertDialog open={confirmAll} onOpenChange={setConfirmAll}>
        <AlertDialogContent dir="rtl" className="sm:max-w-[400px]">
          <AlertDialogHeader className="text-right">
            <AlertDialogTitle className="flex items-center gap-2 text-forest-ink">
              <LogOut className="size-5 text-bad" />
              خروج از همهٔ دستگاه‌های دیگر؟
            </AlertDialogTitle>
            <AlertDialogDescription className="leading-7">
              اتصال {toFa(others)} دستگاه دیگر به حساب شما قطع می‌شود و برای ورود دوباره باید کد/رمز بگیرند.
              همین نشست فعلی شما فعال می‌ماند.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:flex-row-reverse sm:justify-start">
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void revokeOthers();
              }}
              className="bg-bad text-white hover:bg-bad/90 focus-visible:ring-bad/40"
            >
              بله، قطع کن
            </AlertDialogAction>
            <AlertDialogCancel className="mt-0 sm:mt-0">انصراف</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

/* ═══ ۳) کد یکبارمصرف آفلاین (اپلیکیشن احراز هویت) ═══ */

function TotpCard({ session, onChanged }: { session: SessionUser; onChanged?: () => void }) {
  const [status, setStatus] = useState<TotpStatus | null>(null);
  // شروع true چون همین اول بارگذاری انجام می‌شود
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState("");
  const [qrSrc, setQrSrc] = useState<string | null>(null);
  const [showSecret, setShowSecret] = useState(false);
  const [disabling, setDisabling] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const mounted = useRef(true);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/totp");
      const data = (await res.json().catch(() => null)) as TotpStatus | null;
      if (mounted.current) setStatus(res.ok && data?.ok ? data : null);
    } catch {
      if (mounted.current) setStatus(null);
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void (async () => { await load(); })();
    return () => {
      mounted.current = false;
    };
  }, [load]);

  // QR از نشانی otpauth — همان الگوی کد پیگیری، سمت کلاینت.
  // ریستِ qrSrc هنگام عوض‌شدن uri با الگوی رسمی «تنظیم state هنگام رندر»
  // انجام می‌شود تا setState همگام داخل افکت نداشته باشیم.
  const pendingUri = status?.pending?.otpauth ?? null;
  const [qrForUri, setQrForUri] = useState<string | null>(null);
  if (qrForUri !== pendingUri) {
    setQrForUri(pendingUri);
    setQrSrc(null);
  }
  useEffect(() => {
    let alive = true;
    if (!qrForUri) return;
    QRCode.toDataURL(qrForUri, {
      width: 420,
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#14284a", light: "#ffffff" },
    })
      .then((url) => {
        if (alive) setQrSrc(url);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [qrForUri]);

  // شمارندهٔ تعویض کد (۳۰ ثانیه) — فقط برای نمایش
  useEffect(() => {
    if (!status?.enabled && !status?.pending) return;
    const t = setInterval(() => {
      setCountdown(30 - (Math.floor(Date.now() / 1000) % 30));
    }, 1000);
    return () => clearInterval(t);
  }, [status?.enabled, status?.pending]);

  const post = async (body: Record<string, unknown>) => {
    setBusy(true);
    try {
      const res = await fetch("/api/auth/totp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; message?: string; error?: string } & TotpStatus & { pending?: TotpStatus["pending"] } | null;
      if (!res.ok || !data?.ok) {
        toast.error(data?.error ?? "عملیات انجام نشد.");
        return false;
      }
      if (data.message) toast.success(data.message);
      onChanged?.();
      return true;
    } catch {
      toast.error("ارتباط با سرور برقرار نشد.");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const setup = async () => {
    const ok = await post({ action: "setup" });
    if (ok) {
      setCode("");
      await load();
    }
  };

  const confirmCode = async () => {
    if (code.length !== 6) {
      toast.error("کد ۶ رقمی اپلیکیشن را کامل وارد کنید.");
      return;
    }
    const ok = await post({ action: "confirm", code });
    if (ok) {
      setCode("");
      await load();
    }
  };

  const cancelSetup = async () => {
    const ok = await post({ action: "cancel" });
    if (ok) {
      setCode("");
      await load();
    }
  };

  const disable = async () => {
    if (code.length !== 6) {
      toast.error("کد ۶ رقمی فعلی (اپلیکیشن یا پیامک) را وارد کنید.");
      return;
    }
    const ok = await post({ action: "disable", code });
    if (ok) {
      setCode("");
      setDisabling(false);
      await load();
    }
  };

  const copySecret = async () => {
    const s = status?.pending?.secret;
    if (!s) return;
    try {
      await navigator.clipboard.writeText(s);
      toast.success("رمز پایه کپی شد.");
    } catch {
      toast.error("کپی ممکن نشد — دستی انتخاب و کپی کنید.");
    }
  };

  const phoneVerified = status?.phoneVerified ?? false;
  const enabled = status?.enabled ?? false;
  const pending = status?.pending ?? null;

  return (
    <Card
      title="کد یکبارمصرف آفلاین (اپلیکیشن احراز هویت)"
      icon={<Smartphone className="size-4 text-forest" />}
      hint="با Google Authenticator، Aegis، FreeOTP و… — همان کدی که پیامک می‌شود، آفلاین روی گوشی شما ساخته می‌شود؛ برای ورود، کد اپلیکیشن یا کد پیامکی هر کدام را داشتید وارد کنید."
    >
      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-lg bg-sand py-6 text-sm text-smoke">
          <Loader2 className="size-4 animate-spin" />
          در حال بارگذاری وضعیت…
        </div>
      ) : !phoneVerified ? (
        /* قفل امنیتی: اول تأیید پیامکی شماره، بعد اپلیکیشن */
        <div className="flex items-start gap-3 rounded-lg border border-sun/40 bg-sun-tint px-3.5 py-3 text-sm leading-7 text-[#8a5f0a]">
          <Lock className="size-5 shrink-0" />
          <p>
            برای فعال‌سازی کد آفلاین، ابتدا باید شماره موبایل خود را با پیامک تأیید کنید — از تب «تنظیمات»،
            بخش «شماره موبایل» ویرایش و کد پیامکی را تأیید کنید. این تضمین می‌کند اولین احراز هویت همیشه
            با پیامکِ خودِ شماره انجام شود و اپلیکیشن فقط برای دفعات بعد قابل استفاده باشد.
          </p>
        </div>
      ) : enabled ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-ok/30 bg-ok-tint px-3.5 py-3 text-sm text-ok">
            <BadgeCheck className="size-5 shrink-0" />
            <p className="font-bold">کد آفلاین فعال است</p>
            <span className="text-[11px] text-ok/80">
              {countdown > 0 ? `کد فعلی تا ${toFa(countdown)} ثانیهٔ دیگر عوض می‌شود` : ""}
            </span>
          </div>
          <ul className="list-disc space-y-1.5 pr-5 text-[13px] leading-7 text-smoke">
            <li>در صفحهٔ ورود با «کد یکبارمصرف»، کد اپلیکیشن را بدون درخواست پیامک وارد کنید.</li>
            <li>اگر پیامک بخواهید، همان کدِ اپلیکیشن پیامک می‌شود — دو مجرا، یک کد.</li>
            <li>گوشی را گم کردید؟ با پیامک وارد شوید و کد آفلاین را غیرفعال یا از نو فعال کنید.</li>
          </ul>
          {disabling ? (
            <div className="space-y-2.5 rounded-lg border border-line bg-sand p-3">
              <p className="text-xs leading-6 text-smoke">
                برای غیرفعال‌سازی، کد ۶ رقمی فعلی (اپلیکیشن یا پیامک) را وارد کنید:
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <div dir="ltr">
                  <InputOTP maxLength={6} value={code} onChange={setCode} dir="ltr">
                    <InputOTPGroup>
                      {Array.from({ length: 6 }, (_, i) => (
                        <InputOTPSlot key={i} index={i} className="h-10 w-9" />
                      ))}
                    </InputOTPGroup>
                  </InputOTP>
                </div>
                <Button size="sm" variant="outline" className="h-10 gap-1.5 border-bad/40 text-bad hover:bg-bad-tint hover:text-bad" onClick={() => void disable()} disabled={busy}>
                  {busy ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                  غیرفعال‌سازی
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-10"
                  onClick={() => {
                    setDisabling(false);
                    setCode("");
                  }}
                  disabled={busy}
                >
                  انصراف
                </Button>
              </div>
            </div>
          ) : (
            <Button size="sm" variant="outline" className="h-9 gap-1.5 border-bad/40 text-bad hover:bg-bad-tint hover:text-bad" onClick={() => setDisabling(true)}>
              <Trash2 className="size-3.5" />
              غیرفعال‌سازی کد آفلاین
            </Button>
          )}
        </div>
      ) : pending ? (
        /* جریان فعال‌سازی: QR + رمز متنی + تأیید کد */
        <div className="space-y-4">
          <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
            <span className="inline-grid size-[172px] shrink-0 place-items-center rounded-xl bg-white p-2 shadow-card ring-1 ring-line">
              {qrSrc ? (
                <img src={qrSrc} alt="کد QR فعال‌سازی" width={156} height={156} className="rounded-sm" />
              ) : (
                <Loader2 className="size-6 animate-spin text-smoke" />
              )}
            </span>
            <div className="min-w-0 flex-1 space-y-2 text-[13px] leading-7 text-smoke">
              <p className="font-bold text-forest-ink">
                <ScanLine className="ml-1 inline size-4 text-forest" />
                سه مرحله فعال‌سازی:
              </p>
              <ol className="list-decimal space-y-1 pr-5">
                <li>کد QR را با اپلیکیشن احراز هویت اسکن کنید (یا رمز متنی را دستی وارد کنید).</li>
                <li>کد ۶ رقمی که اپلیکیشن نشان می‌دهد را در کادر پایین وارد کنید.</li>
                <li>از این به بعد، همان کد برای ورود با کد یکبارمصرف کافی است — آفلاین.</li>
              </ol>
              <div className="rounded-lg border border-line bg-sand p-2.5">
                <p className="text-[11px] text-smoke">رمز پایه (برای ورود دستی در اپلیکیشن):</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <code dir="ltr" className="min-w-0 flex-1 break-all rounded bg-white px-2 py-1.5 font-mono text-[12px] tracking-wider text-forest-ink ring-1 ring-line">
                    {showSecret ? (pending.secret.match(/.{1,4}/g) ?? [pending.secret]).join(" ") : "•".repeat(32)}
                  </code>
                  <Button size="sm" variant="ghost" className="size-8 p-0" onClick={() => setShowSecret((v) => !v)} aria-label={showSecret ? "پنهان‌کردن رمز" : "نمایش رمز"}>
                    {showSecret ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </Button>
                  <Button size="sm" variant="ghost" className="size-8 p-0" onClick={() => void copySecret()} aria-label="کپی رمز پایه">
                    <Copy className="size-4" />
                  </Button>
                </div>
              </div>
            </div>
          </div>
          <div className="space-y-2.5 rounded-lg border border-line bg-sand p-3">
            <p className="text-xs leading-6 text-smoke">
              کد ۶ رقمی فعلی اپلیکیشن را وارد کنید تا فعال‌سازی نهایی شود:
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <div dir="ltr">
                <InputOTP maxLength={6} value={code} onChange={setCode} dir="ltr">
                  <InputOTPGroup>
                    {Array.from({ length: 6 }, (_, i) => (
                      <InputOTPSlot key={i} index={i} className="h-10 w-9" />
                    ))}
                  </InputOTPGroup>
                </InputOTP>
              </div>
              <Button size="sm" className="h-10 gap-1.5" onClick={() => void confirmCode()} disabled={busy || code.length < 6}>
                {busy ? <Loader2 className="size-4 animate-spin" /> : <BadgeCheck className="size-4" />}
                تأیید و فعال‌سازی
              </Button>
              <Button size="sm" variant="ghost" className="h-10" onClick={() => void cancelSetup()} disabled={busy}>
                انصراف
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-sand px-3.5 py-3">
          <p className="text-[13px] leading-6 text-smoke">
            فعال نیست — با فعال‌سازی، کد ۶ رقمی‌ای که پیامک می‌شود روی گوشی شما هم (آفلاین) ساخته می‌شود.
          </p>
          <Button size="sm" className="gap-1.5" onClick={() => void setup()} disabled={busy}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <ScanLine className="size-4" />}
            فعال‌سازی
          </Button>
        </div>
      )}
      <p className="mt-2 text-[11px] leading-5 text-smoke">
        شمارهٔ تأییدشدهٔ شما: <span dir="ltr" className="font-bold">{session.phone || "—"}</span> — الگوریتم:
        TOTP (SHA1، ۶ رقم، هر ۳۰ ثانیه) — دقیقاً همان کد پیامکی.
      </p>
    </Card>
  );
}

/* ═══ ۴) ورود دو مرحله‌ای ═══ */

type TwoFactorStatus = {
  ok?: boolean;
  enabled?: boolean;
  enabledAt?: string | null;
  hasPassword?: boolean;
  hasTotp?: boolean;
};

function TwoFactorCard({ tick, onChanged }: { tick: number; onChanged?: () => void }) {
  const [status, setStatus] = useState<TwoFactorStatus | null>(null);
  // شروع true چون همین اول بارگذاری انجام می‌شود؛ تازه‌سازی با tick هم
  // بی‌صدا است تا اسپینر کل کارت چشمک نزند
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState("");
  const [mode, setMode] = useState<"enable" | "disable" | null>(null);
  const mounted = useRef(true);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/2fa");
      const data = (await res.json().catch(() => null)) as TwoFactorStatus | null;
      if (mounted.current) setStatus(res.ok && data?.ok ? data : null);
    } catch {
      if (mounted.current) setStatus(null);
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void (async () => { await load(); })();
    return () => {
      mounted.current = false;
    };
  }, [load, tick]);

  const apply = async (action: "enable" | "disable") => {
    if (code.length !== 6) {
      toast.error("کد ۶ رقمی فعلی (اپلیکیشن یا پیامک) را وارد کنید.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/2fa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, code }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; message?: string; error?: string } | null;
      if (!res.ok || !data?.ok) {
        toast.error(data?.error ?? "عملیات انجام نشد.");
        return;
      }
      toast.success(data.message ?? "تنظیمات ورود دو مرحله‌ای به‌روزرسانی شد.");
      setCode("");
      setMode(null);
      await load();
      onChanged?.();
    } catch {
      toast.error("ارتباط با سرور برقرار نشد.");
    } finally {
      setBusy(false);
    }
  };

  const enabled = status?.enabled ?? false;
  const hasPassword = status?.hasPassword ?? false;
  const hasTotp = status?.hasTotp ?? false;
  const eligible = hasPassword && hasTotp;

  return (
    <Card
      title="ورود دو مرحله‌ای (2FA)"
      icon={<Lock className="size-4 text-forest" />}
      hint="با فعال‌سازی، هر دو مسیر ورود دو عامل می‌خواهند: رمز عبور + کد ۶ رقمی اپلیکیشن، یا کد یکبارمصرف + رمز عبور."
    >
      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-lg bg-sand py-6 text-sm text-smoke">
          <Loader2 className="size-4 animate-spin" />
          در حال بارگذاری وضعیت…
        </div>
      ) : !eligible ? (
        /* پیش‌نیازها ناقص است */
        <div className="space-y-2 rounded-lg border border-sun/40 bg-sun-tint px-3.5 py-3 text-sm leading-7 text-[#8a5f0a]">
          <p className="flex items-center gap-2 font-bold">
            <Lock className="size-5 shrink-0" />
            برای فعال‌سازی ورود دو مرحله‌ای، این دو پیش‌نیاز لازم است:
          </p>
          <ul className="list-disc space-y-1 pr-9">
            <li className={hasPassword ? "text-ok line-through decoration-ok/50" : ""}>
              {hasPassword ? "رمز عبور تعیین شده ✓" : "رمز عبور — از بخش «تغییر رمز عبور» همین تب تعیین کنید."}
            </li>
            <li className={hasTotp ? "text-ok line-through decoration-ok/50" : ""}>
              {hasTotp ? "کد آفلاین اپلیکیشن فعال ✓" : "کد یکبارمصرف آفلاین (اپلیکیشن احراز هویت) — کارت بالا."}
            </li>
          </ul>
        </div>
      ) : enabled ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-ok/30 bg-ok-tint px-3.5 py-3 text-sm text-ok">
            <BadgeCheck className="size-5 shrink-0" />
            <p className="font-bold">ورود دو مرحله‌ای فعال است</p>
            {status?.enabledAt ? (
              <span className="text-[11px] text-ok/80">از {timeAgoFa(status.enabledAt)} پیش</span>
            ) : null}
          </div>
          <ul className="list-disc space-y-1.5 pr-5 text-[13px] leading-7 text-smoke">
            <li>ورود با رمز عبور: بعد از رمزِ درست، کد ۶ رقمی اپلیکیشن پرسیده می‌شود (پیامکی نیست).</li>
            <li>ورود با کد یکبارمصرف: بعد از کدِ درست (پیامک یا اپلیکیشن)، رمز عبور پرسیده می‌شود.</li>
            <li>بازیابی رمز با ایمیل، رمز را عوض می‌کند اما ورود خودکار نمی‌سازد — دو عامل لازم می‌ماند.</li>
          </ul>
          {mode === "disable" ? (
            <div className="space-y-2.5 rounded-lg border border-line bg-sand p-3">
              <p className="text-xs leading-6 text-smoke">
                برای غیرفعال‌سازی، کد ۶ رقمی فعلی (اپلیکیشن یا پیامک) را وارد کنید:
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <div dir="ltr">
                  <InputOTP maxLength={6} value={code} onChange={setCode} dir="ltr">
                    <InputOTPGroup>
                      {Array.from({ length: 6 }, (_, i) => (
                        <InputOTPSlot key={i} index={i} className="h-10 w-9" />
                      ))}
                    </InputOTPGroup>
                  </InputOTP>
                </div>
                <Button size="sm" variant="outline" className="h-10 gap-1.5 border-bad/40 text-bad hover:bg-bad-tint hover:text-bad" onClick={() => void apply("disable")} disabled={busy}>
                  {busy ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                  غیرفعال‌سازی
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-10"
                  onClick={() => {
                    setMode(null);
                    setCode("");
                  }}
                  disabled={busy}
                >
                  انصراف
                </Button>
              </div>
            </div>
          ) : (
            <Button size="sm" variant="outline" className="h-9 gap-1.5 border-bad/40 text-bad hover:bg-bad-tint hover:text-bad" onClick={() => setMode("disable")}>
              <Trash2 className="size-3.5" />
              غیرفعال‌سازی ورود دو مرحله‌ای
            </Button>
          )}
        </div>
      ) : mode === "enable" ? (
        <div className="space-y-2.5 rounded-lg border border-line bg-sand p-3">
          <p className="text-xs leading-6 text-smoke">
            برای فعال‌سازی، کد ۶ رقمی فعلی (اپلیکیشن یا پیامک) را وارد کنید:
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <div dir="ltr">
              <InputOTP maxLength={6} value={code} onChange={setCode} dir="ltr">
                <InputOTPGroup>
                  {Array.from({ length: 6 }, (_, i) => (
                    <InputOTPSlot key={i} index={i} className="h-10 w-9" />
                  ))}
                </InputOTPGroup>
              </InputOTP>
            </div>
            <Button size="sm" className="h-10 gap-1.5" onClick={() => void apply("enable")} disabled={busy || code.length < 6}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <BadgeCheck className="size-4" />}
              فعال‌سازی
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-10"
              onClick={() => {
                setMode(null);
                setCode("");
              }}
              disabled={busy}
            >
              انصراف
            </Button>
          </div>
          <p className="text-[11px] leading-5 text-smoke">
            از این به بعد ورود همیشه دو مرحله‌ای است — رمز و کد را با هم داشته باشید.
          </p>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-sand px-3.5 py-3">
          <p className="text-[13px] leading-6 text-smoke">
            فعال نیست — با فعال‌سازی، نداشتنِ فقط یکی از دو عامل (رمز یا کد) برای ورود کافی نمی‌ماند.
          </p>
          <Button size="sm" className="gap-1.5" onClick={() => setMode("enable")}>
            <ShieldCheck className="size-4" />
            فعال‌سازی ورود دو مرحله‌ای
          </Button>
        </div>
      )}
    </Card>
  );
}
