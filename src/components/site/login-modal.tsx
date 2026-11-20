"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { useUi, type LoginMode } from "@/lib/store";
import { useAuth, type SessionUser } from "@/lib/admin-auth-client";
import { CaptchaBox, type CaptchaValue } from "@/components/site/captcha-box";
import { toast } from "sonner";
import { toFa, isValidPhone, isValidEmail, normalizeDigits } from "@/lib/fa";
import { useSettings } from "@/lib/use-settings";
import { staticPageSlug } from "@/lib/site-settings";
import { isPanelRole } from "@/lib/roles";
import { Phone, Mail, ShieldCheck, ArrowLeft, ArrowRight, UserRound, KeyRound } from "lucide-react";
import { LogoMark } from "./header";
import { cn } from "@/lib/utils";

/**
 * Login / Register modal (B5 + D8) — مسیرهای واقعی با حساب سمت سرور:
 * - ورود با رمز عبور (ایمیل/موبایل + رمز) — مسیر اصلی، از جمله حساب مدیر
 * - ورود واقعی با کد یک‌بارمصرف (دو مرحله‌ای سمت سرور — برای همهٔ حساب‌ها،
 *   رمزدار یا بدون رمز؛ تحویل کد فقط پیامک یا در حالت توسعه لاگ سرور)
 * - ثبت‌نام واقعی (نام + شناسه + رمز) — مرحلهٔ کد نمایشی فقط UX است
 * پس از موفقیت، کوکی نشست httpOnly «cg_session» ست می‌شود.
 */

type LoginWay = "password" | "otp";

/** Detect phone vs email identifier. */
const kindOf = (v: string): "phone" | "email" | null => {
  const raw = normalizeDigits(v).trim();
  if (/^09\d{9}$/.test(raw)) return "phone";
  if (isValidEmail(raw)) return "email";
  return null;
};

/** سینک دو استور (نشست سرور + کاربر نمایشی سایت) پس از ورود موفق. */
function adoptSession(user: SessionUser) {
  useAuth.getState().setUser(user);
  useUi.getState().setUser({
    name: user.fullName,
    phone: user.phone,
    email: user.email || undefined,
  });
}

export function LoginModal() {
  const { loginOpen, loginMode, closeLogin, setLoginMode } = useUi();
  const settings = useSettings();
  const [way, setWay] = useState<LoginWay>("password");
  const [step, setStep] = useState<"entry" | "otp" | "2fa" | "forgot" | "forgot-code">("entry");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [otpInfo, setOtpInfo] = useState<{ delivered?: string; expiresInSec?: number; totp?: boolean; smsFailed?: boolean } | null>(null);
  // ورود دو مرحله‌ای — توکن نیمه‌وارد + اینکه کدام عامل دوم مانده
  const [pending2fa, setPending2fa] = useState<{ token: string; needs: "totp" | "password" } | null>(null);
  // کپچا — وقتی سرور دروازه بگذارد (تلاش‌های مکرر) نمایش داده می‌شود
  const [captcha, setCaptcha] = useState<CaptchaValue | null>(null);
  const [captchaKey, setCaptchaKey] = useState(0);
  const [showCaptcha, setShowCaptcha] = useState(false);
  // فراموشی رمز عبور — ایمیل + کد ۸ رقمی + رمز تازه
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotTtl, setForgotTtl] = useState<number | null>(null);
  const [newPass, setNewPass] = useState("");
  const [confirmPass, setConfirmPass] = useState("");

  const reset = () => {
    setStep("entry");
    setCode("");
    setPassword("");
    setLoading(false);
    setOtpInfo(null);
    setPending2fa(null);
    setCaptcha(null);
    setShowCaptcha(false);
    setForgotEmail("");
    setForgotTtl(null);
    setNewPass("");
    setConfirmPass("");
  };

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      closeLogin();
      setTimeout(reset, 200);
    }
  };

  const applyAuth = (data: { user?: SessionUser }) => {
    if (!data.user) return;
    adoptSession(data.user);
    toast.success(
      loginMode === "register" ? "ثبت‌نام شما انجام شد؛ خوش آمدید!" : "خوش آمدید! ورود شما با موفقیت انجام شد.",
      isPanelRole(data.user.role)
        ? { description: "دکمهٔ «پنل ادمین» در نوار بالا فعال شد." }
        : undefined
    );
  };

  /** دروازهٔ کپچا/بن سرور — true یعنی پاسخ مصرف شد و نباید ادامه داد. */
  const handleGate = (data: { captchaRequired?: boolean; banned?: boolean; error?: string } | null): boolean => {
    if (!data) return false;
    if (data.banned) {
      toast.error(data.error ?? "دسترسی شما موقتاً محدود شده است.");
      return true;
    }
    if (data.captchaRequired) {
      setShowCaptcha(true);
      setCaptchaKey((k) => k + 1);
      setCaptcha(null);
      toast.info(data.error ?? "برای ادامه، کد امنیتی تصویری را وارد کنید.");
      return true;
    }
    return false;
  };

  /** ورود با رمز عبور — POST /api/auth/login */
  const loginWithPassword = async () => {
    const id = normalizeDigits(identifier).trim();
    if (!kindOf(id)) {
      toast.error("شماره موبایل (۰۹xxxxxxxxx) یا ایمیل معتبر وارد کنید.");
      return;
    }
    if (!password) {
      toast.error("رمز عبور را وارد کنید.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: id, password, ...(captcha?.answer ? { captcha } : {}) }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; user?: SessionUser; error?: string; captchaRequired?: boolean; banned?: boolean; noPassword?: boolean; requires2fa?: boolean; needs?: "totp" | "password"; token?: string } | null;
      if (!res.ok || !data?.ok) {
        if (!handleGate(data)) {
          if (data?.noPassword) {
            // حساب وجود دارد ولی رمز عبور ندارد — تنها راه ورود، کد یکبارمصرف است
            setPassword("");
            setWay("otp");
            toast.info(data.error ?? "این حساب رمز عبور ندارد؛ از «کد یکبارمصرف» استفاده کنید.", {
              description: "برای دریافت کد، دکمهٔ «دریافت کد تایید» را بزنید.",
            });
          } else {
            toast.error(data?.error ?? "ورود ناموفق بود.");
          }
        }
        return;
      }
      // ورود دو مرحله‌ای — رمز درست بود؛ کد ۶ رقمی اپلیکیشن مانده (بدون پیامک)
      if (data.requires2fa && data.token) {
        setPassword("");
        setCode("");
        setPending2fa({ token: data.token, needs: data.needs === "password" ? "password" : "totp" });
        setStep("2fa");
        toast.info("رمز عبور درست بود — مرحلهٔ دوم: کد ۶ رقمی اپلیکیشن.");
        return;
      }
      applyAuth(data);
      handleOpenChange(false);
    } catch {
      toast.error("ارتباط با سرور برقرار نشد.");
    } finally {
      setLoading(false);
    }
  };

  /**
   * مرحلهٔ اول کد — برای ورود OTP: درخواست واقعی سمت سرور (کد هرگز در پاسخ
   * نمی‌آید؛ تحویل فقط پیامک یا لاگ توسعه). برای ثبت‌نام:
   *  - با شماره موبایل: کد تأیید پیامکی واقعی (نکتهٔ امنیتی: مالکیت شماره
   *    باید پیش از ساخت حساب احراز شود — /api/auth/register/code)
   *  - با ایمیل: مرحلهٔ نمایشی فقط UX (کد نمونهٔ ۱۲۳۴)
   */
  const sendOtp = async () => {
    const id = normalizeDigits(identifier).trim();
    if (!kindOf(id)) {
      toast.error("شماره موبایل (۰۹xxxxxxxxx) یا ایمیل معتبر وارد کنید.");
      return;
    }
    if (loginMode === "register") {
      if (name.trim().length < 3) {
        toast.error("نام و نام خانوادگی را کامل وارد کنید.");
        return;
      }
      if (kindOf(id) === "phone" && email && !isValidEmail(email)) {
        toast.error("ایمیل واردشده معتبر نیست.");
        return;
      }
      if (password.length < 8) {
        toast.error("رمز عبور باید دست‌کم ۸ نویسه باشد.");
        return;
      }
      // ثبت‌نام با موبایل — کد پیامکی واقعی برای احراز مالکیت شماره
      if (kindOf(id) === "phone") {
        setLoading(true);
        try {
          const res = await fetch("/api/auth/register/code", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ phone: id, ...(captcha?.answer ? { captcha } : {}) }),
          });
          const data = (await res.json().catch(() => null)) as
            | { ok?: boolean; error?: string; expiresInSec?: number; captchaRequired?: boolean; banned?: boolean }
            | null;
          if (!res.ok || !data?.ok) {
            if (!handleGate(data)) toast.error(data?.error ?? "ارسال کد ناموفق بود.");
            return;
          }
          setOtpInfo({ delivered: "sms", expiresInSec: data.expiresInSec });
          setStep("otp");
          toast.success("کد تأیید پیامک شد.", {
            description: "کد ۶ رقمی به شماره موبایل شما ارسال شد (اعتبار ۱۰ دقیقه).",
          });
        } catch {
          toast.error("ارتباط با سرور برقرار نشد.");
        } finally {
          setLoading(false);
        }
        return;
      }
      // ثبت‌نام با ایمیل — مرحلهٔ نمایشی
      setLoading(true);
      setTimeout(() => {
        setLoading(false);
        setStep("otp");
        toast.success("کد تایید ارسال شد.", { description: "کد نمونه برای نمایش: ۱۲۳۴" });
      }, 500);
      return;
    }

    // ورود با کد — مرحلهٔ ۱: درخواست کد از سرور
    setLoading(true);
    try {
      const res = await fetch("/api/auth/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: id, ...(captcha?.answer ? { captcha } : {}) }),
      });
      const data = (await res.json().catch(() => null)) as
        | { ok?: boolean; error?: string; delivered?: string; expiresInSec?: number; totp?: boolean; smsFailed?: boolean; captchaRequired?: boolean; banned?: boolean }
        | null;
      if (!res.ok || !data?.ok) {
        if (!handleGate(data)) toast.error(data?.error ?? "ارسال کد ناموفق بود.");
        return;
      }
      setOtpInfo({ delivered: data.delivered, expiresInSec: data.expiresInSec, totp: data.totp, smsFailed: data.smsFailed });
      setStep("otp");
      if (data.smsFailed) {
        // پیامک نرفت ولی کاربر اپلیکیشن احراز هویت دارد — صفحهٔ کد باز است
        toast.error("ارسال پیامک ناموفق بود.", {
          description: "اگر اپلیکیشن احراز هویت دارید، همان کد ۶ رقمی را وارد کنید.",
        });
      } else {
        toast.success("کد تایید ساخته شد.", {
          description:
            data.delivered === "sms"
              ? "کد ۶ رقمی برای شما ارسال شد."
              : "حالت پیش‌نمایش: سرویس پیامک تنظیم نشده — کد در لاگ سرور نوشته شد.",
        });
      }
    } catch {
      toast.error("ارتباط با سرور برقرار نشد.");
    } finally {
      setLoading(false);
    }
  };

  /** تکمیل کد → ورود OTP واقعی یا ثبت‌نام نهایی */
  const verify = async () => {
    setLoading(true);
    try {
      const id = normalizeDigits(identifier).trim();
      if (loginMode === "register") {
        if (kindOf(id) === "phone") {
          // ثبت‌نام با موبایل — کد پیامکی واقعی سمت سرور تأیید می‌شود
          const res = await fetch("/api/auth/register", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: name.trim(),
              identifier: id,
              email: email.trim(),
              password,
              code: normalizeDigits(code),
            }),
          });
          const data = (await res.json().catch(() => null)) as { ok?: boolean; user?: SessionUser; error?: string } | null;
          if (!res.ok || !data?.ok) {
            toast.error(data?.error ?? "ثبت‌نام انجام نشد.");
            return;
          }
          applyAuth(data);
          handleOpenChange(false);
        } else {
          // مرحلهٔ نمایشی ثبت‌نام با ایمیل (بدون ادعای امنیتی — حساب با رمز ساخته می‌شود)
          if (normalizeDigits(code) !== "1234") {
            toast.error("کد واردشده صحیح نیست.", { description: "کد نمونه برای نمایش: ۱۲۳۴" });
            return;
          }
          const res = await fetch("/api/auth/register", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: name.trim(), identifier: id, email: "", password }),
          });
          const data = (await res.json().catch(() => null)) as { ok?: boolean; user?: SessionUser; error?: string } | null;
          if (!res.ok || !data?.ok) {
            toast.error(data?.error ?? "ثبت‌نام انجام نشد.");
            return;
          }
          applyAuth(data);
          handleOpenChange(false);
        }
      } else {
        // ورود OTP — مرحلهٔ ۲: تأیید کد سمت سرور → نشست
        const res = await fetch("/api/auth/otp", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ identifier: id, code: normalizeDigits(code) }),
        });
        const data = (await res.json().catch(() => null)) as { ok?: boolean; user?: SessionUser; error?: string; captchaRequired?: boolean; banned?: boolean; requires2fa?: boolean; needs?: "totp" | "password"; token?: string } | null;
        if (!res.ok || !data?.ok) {
          if (!handleGate(data)) toast.error(data?.error ?? "ورود ناموفق بود.");
          return;
        }
        // ورود دو مرحله‌ای — کد درست بود؛ رمز عبور مانده
        if (data.requires2fa && data.token) {
          setCode("");
          setPassword("");
          setPending2fa({ token: data.token, needs: data.needs === "totp" ? "totp" : "password" });
          setStep("2fa");
          toast.info("کد یکبارمصرف درست بود — مرحلهٔ دوم: رمز عبور.");
          return;
        }
        applyAuth(data);
        handleOpenChange(false);
      }
    } catch {
      toast.error("ارتباط با سرور برقرار نشد.");
    } finally {
      setLoading(false);
    }
  };

  /** ورود دو مرحله‌ای — مرحلهٔ ۲: عامل دوم (کد اپلیکیشن یا رمز عبور) */
  const verify2fa = async () => {
    if (!pending2fa) return;
    if (pending2fa.needs === "totp" && normalizeDigits(code).length !== 6) {
      toast.error("کد ۶ رقمی را کامل وارد کنید.");
      return;
    }
    if (pending2fa.needs === "password" && !password) {
      toast.error("رمز عبور را وارد کنید.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/2fa/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          pending2fa.needs === "totp"
            ? { token: pending2fa.token, code: normalizeDigits(code) }
            : { token: pending2fa.token, password }
        ),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; user?: SessionUser; error?: string; banned?: boolean } | null;
      if (!res.ok || !data?.ok) {
        if (!handleGate(data)) toast.error(data?.error ?? "تأیید ناموفق بود.");
        // توکن منقضی/نامعتبر → برگشت به شروع
        if (res.status === 400) {
          setPending2fa(null);
          setStep("entry");
        }
        return;
      }
      applyAuth(data);
      handleOpenChange(false);
    } catch {
      toast.error("ارتباط با سرور برقرار نشد.");
    } finally {
      setLoading(false);
    }
  };

  /** فراموشی رمز — مرحلهٔ ۱: ارسال کد ۸ رقمی به ایمیل */
  const forgotSend = async () => {
    const mail = normalizeDigits(forgotEmail).trim().toLowerCase();
    if (!isValidEmail(mail)) {
      toast.error("ایمیل معتبر وارد کنید.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/password/forgot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: mail, ...(captcha?.answer ? { captcha } : {}) }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; message?: string; error?: string; expiresInSec?: number; captchaRequired?: boolean; banned?: boolean } | null;
      if (!res.ok || !data?.ok) {
        if (!handleGate(data)) toast.error(data?.error ?? "ارسال کد ناموفق بود.");
        return;
      }
      setForgotTtl(data.expiresInSec ?? 900);
      setStep("forgot-code");
      toast.success(data.message ?? "کد بازیابی ارسال شد.");
    } catch {
      toast.error("ارتباط با سرور برقرار نشد.");
    } finally {
      setLoading(false);
    }
  };

  /** فراموشی رمز — مرحلهٔ ۲: کد + رمز تازه → ورود خودکار */
  const forgotReset = async () => {
    const mail = normalizeDigits(forgotEmail).trim().toLowerCase();
    if (normalizeDigits(code).length !== 8) {
      toast.error("کد ۸ رقمی را کامل وارد کنید.");
      return;
    }
    if (newPass.length < 8) {
      toast.error("رمز عبور جدید باید دست‌کم ۸ نویسه باشد.");
      return;
    }
    if (newPass !== confirmPass) {
      toast.error("تکرار رمز عبور با رمز عبور یکسان نیست.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/password/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: mail, code: normalizeDigits(code), newPassword: newPass }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; user?: SessionUser; error?: string; banned?: boolean; loggedIn?: boolean } | null;
      if (!res.ok || !data?.ok) {
        if (!handleGate(data)) toast.error(data?.error ?? "بازیابی رمز ناموفق بود.");
        return;
      }
      // ورود دو مرحله‌ای فعال است — نشست صادر نشده؛ ورود از اول (رمز + کد اپلیکیشن)
      if (data.loggedIn === false || !data.user) {
        toast.success("رمز عبور شما تعیین شد.", {
          description: "ورود دومرحله‌ای شما فعال است — حالا از صفحهٔ ورود با رمز جدید وارد شوید؛ کد اپلیکیشن هم پرسیده می‌شود.",
        });
        setStep("entry");
        setWay("password");
        setPassword("");
        setCode("");
        return;
      }
      applyAuth(data);
      handleOpenChange(false);
      toast.success("رمز عبور شما تعیین شد؛ خوش آمدید!");
    } catch {
      toast.error("ارتباط با سرور برقرار نشد.");
    } finally {
      setLoading(false);
    }
  };

  const isForgot = step === "forgot" || step === "forgot-code";
  const modeTitle = isForgot
    ? "بازیابی رمز عبور"
    : loginMode === "login"
      ? `ورود به ${settings.clubName}`
      : `ثبت‌نام در ${settings.clubName}`;
  const idKind = kindOf(normalizeDigits(identifier).trim());
  const isRegister = loginMode === "register";
  // ثبت‌نام با موبایل = کد پیامکی واقعی ۶ رقمی؛ ثبت‌نام با ایمیل = نمایشی ۴ رقمی
  const otpLength = isRegister && idKind !== "phone" ? 4 : 6;
  const useOtpStep = step === "otp" && (isRegister || way === "otp");
  const use2faStep = step === "2fa" && !!pending2fa;

  return (
    <Dialog open={loginOpen} onOpenChange={handleOpenChange}>
      <DialogContent dir="rtl" className="sm:max-w-[400px] bg-cream rounded-2xl">
        <DialogHeader className="text-right">
          <div className="flex items-center gap-2.5 mb-1">
            <LogoMark className="h-9 w-9" />
            <DialogTitle className="font-display text-2xl text-forest-ink pt-1">
              {use2faStep ? "تأیید دومرحله‌ای" : useOtpStep ? "کد تایید" : modeTitle}
            </DialogTitle>
          </div>
          <DialogDescription className="text-sm leading-7 text-smoke">
            {use2faStep
              ? pending2fa?.needs === "totp"
                ? "رمز عبور تأیید شد — مرحلهٔ دوم: کد ۶ رقمی اپلیکیشن احراز هویت (یا همان کد پیامکی) را وارد کنید."
                : "کد یکبارمصرف تأیید شد — مرحلهٔ دوم: رمز عبور حساب خود را وارد کنید."
              : isForgot
              ? step === "forgot"
                ? "ایمیل حساب خود را وارد کنید تا کد ۸ رقمی بازیابی (اعتبار ۱۵ دقیقه) ارسال شود."
                : `کد ۸ رقمی ارسال‌شده به ${toFa(normalizeDigits(forgotEmail).trim())} را وارد و رمز تازه تعیین کنید.`
              : useOtpStep
                ? isRegister
                  ? idKind === "phone"
                    ? `کد ۶ رقمی پیامک‌شده به ${toFa(normalizeDigits(identifier).trim())} را وارد کنید تا ثبت‌نام با تأیید مالکیت شماره کامل شود.`
                    : `کد نمایشی ۴ رقمی را وارد کنید تا ثبت‌نام ${toFa(normalizeDigits(identifier).trim())} تکمیل شود.`
                  : otpInfo?.smsFailed
                    ? "پیامک ارسال نشد — کد ۶ رقمی اپلیکیشن احراز هویت خود را وارد کنید."
                    : `کد ۶ رقمی پیامک‌شده به ${toFa(normalizeDigits(identifier).trim())} را وارد کنید.`
                : isRegister
                  ? "اطلاعات خود را وارد کنید؛ حساب واقعی با رمز عبور برای شما ساخته می‌شود."
                  : way === "password"
                    ? "با ایمیل/شماره موبایل و رمز عبور حساب خود وارد شوید."
                    : "شماره موبایل یا ایمیل خود را وارد کنید تا کد یک‌بارمصرف ساخته شود."}
          </DialogDescription>
        </DialogHeader>

        {use2faStep ? (
          /* ── مرحلهٔ دوم ورود دو مرحله‌ای ── */
          <div className="space-y-5">
            {pending2fa?.needs === "totp" ? (
              <div className="flex justify-center" dir="ltr">
                <InputOTP maxLength={6} value={code} onChange={setCode} dir="ltr">
                  <InputOTPGroup>
                    {Array.from({ length: 6 }, (_, i) => (
                      <InputOTPSlot key={i} index={i} className="h-12 w-11 text-lg" />
                    ))}
                  </InputOTPGroup>
                </InputOTP>
              </div>
            ) : (
              <div className="relative">
                <KeyRound className="absolute right-3 top-1/2 -translate-y-1/2 size-4 text-smoke" />
                <Input
                  type="password"
                  dir="ltr"
                  className="text-left h-12 pr-9"
                  placeholder="رمز عبور حساب"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  onKeyDown={(e) => e.key === "Enter" && void verify2fa()}
                />
              </div>
            )}
            <div className="flex items-center justify-center gap-2 text-xs text-smoke text-center">
              <ShieldCheck className="size-4 text-forest shrink-0" />
              {pending2fa?.needs === "totp" ? (
                <span>کد اپلیکیشن هر ۳۰ ثانیه تازه می‌شود — اعتبار این مرحله ۵ دقیقه است.</span>
              ) : (
                <span>اعتبار این مرحله ۵ دقیقه است.</span>
              )}
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1 h-12"
                onClick={() => {
                  setPending2fa(null);
                  setCode("");
                  setPassword("");
                  setStep("entry");
                }}
              >
                <ArrowRight className="size-4" />
                شروع دوباره
              </Button>
              <Button
                className="flex-1 h-12 bg-forest hover:bg-forest-deep"
                onClick={() => void verify2fa()}
                disabled={loading || (pending2fa?.needs === "totp" ? code.length < 6 : !password)}
              >
                {loading ? "در حال بررسی…" : "ورود"}
              </Button>
            </div>
          </div>
        ) : useOtpStep ? (
          <div className="space-y-5">
            <div className="flex justify-center" dir="ltr">
              <InputOTP maxLength={otpLength} value={code} onChange={setCode} dir="ltr">
                <InputOTPGroup>
                  {Array.from({ length: otpLength }, (_, i) => (
                    <InputOTPSlot key={i} index={i} className="h-12 w-11 text-lg" />
                  ))}
                </InputOTPGroup>
              </InputOTP>
            </div>
            <div className="flex items-center justify-center gap-2 text-xs text-smoke text-center">
              <ShieldCheck className={cn("size-4 shrink-0", otpInfo?.smsFailed && !isRegister ? "text-amber-500" : "text-ok")} />
              {isRegister ? (
                idKind === "phone" ? (
                  <span>کد ۶ رقمی به شماره موبایل شما پیامک شد؛ اعتبار ۱۰ دقیقه.</span>
                ) : (
                  <span>
                    کد نمایشی برای پیش‌نمایش: <span className="font-bold text-forest-ink">{toFa("1234")}</span>
                  </span>
                )
              ) : otpInfo?.smsFailed ? (
                <span>پیامک ارسال نشد — کد اپلیکیشن هر ۳۰ ثانیه تازه می‌شود؛ منتظر پیامک نمانید.</span>
              ) : otpInfo?.delivered === "sms" ? (
                otpInfo?.totp ? (
                  <span>کد ارسال‌شده همان کد اپلیکیشن احراز هویت شماست — اعتبار حدود ۲ دقیقه.</span>
                ) : (
                  <span>کد ۶ رقمی برای شما ارسال شد؛ اعتبار ۵ دقیقه.</span>
                )
              ) : (
                <span>حالت پیش‌نمایش — سرویس پیامک تنظیم نشده؛ کد در لاگ سرور ثبت شده است.</span>
              )}
            </div>
            {!isRegister ? (
              <p className="text-center text-[11px] leading-5 text-smoke">
                اپلیکیشن احراز هویت (کد آفلاین) دارید؟ همان کد ۶ رقمی را بدون درخواست پیامک وارد کنید —
                فعال‌سازی از پروفایل، تب «امنیت».
              </p>
            ) : null}
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1 h-12" onClick={() => setStep("entry")}>
                <ArrowRight className="size-4" />
                ویرایش اطلاعات
              </Button>
              <Button
                className="flex-1 h-12 bg-forest hover:bg-forest-deep"
                onClick={() => void verify()}
                disabled={loading || code.length < otpLength}
              >
                {loading ? "در حال بررسی…" : isRegister ? "تکمیل ثبت‌نام" : "ورود"}
              </Button>
            </div>
            {!isRegister ? (
              <button
                type="button"
                className="mx-auto block text-xs text-forest underline underline-offset-4 hover:text-forest-deep"
                onClick={() => {
                  setCode("");
                  void sendOtp();
                }}
              >
                ارسال مجدد کد پیامکی
              </button>
            ) : null}
          </div>
        ) : isForgot ? (
          /* ── بازیابی رمز عبور ── */
          <div className="space-y-4">
            {step === "forgot" ? (
              <>
                <div className="space-y-2">
                  <Label htmlFor="auth-forgot-email" className="text-right block">
                    ایمیل حساب
                  </Label>
                  <div className="relative">
                    <Mail className="absolute right-3 top-1/2 -translate-y-1/2 size-4 text-smoke" />
                    <Input
                      id="auth-forgot-email"
                      type="email"
                      dir="ltr"
                      className="pr-10 text-left h-12"
                      placeholder="you@example.com"
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && void forgotSend()}
                      autoComplete="email"
                    />
                  </div>
                </div>
                {showCaptcha ? <CaptchaBox onChange={setCaptcha} resetKey={captchaKey} /> : null}
                <Button
                  className="w-full h-12 bg-forest hover:bg-forest-deep text-base"
                  onClick={() => void forgotSend()}
                  disabled={loading}
                >
                  {loading ? "در حال ارسال…" : "ارسال کد بازیابی"}
                  {!loading && <ArrowLeft className="size-4" />}
                </Button>
                <Button variant="outline" className="w-full h-11" onClick={() => { setStep("entry"); setShowCaptcha(false); setCaptcha(null); }}>
                  <ArrowRight className="size-4" />
                  بازگشت به ورود
                </Button>
              </>
            ) : (
              <>
                <div className="flex justify-center" dir="ltr">
                  <InputOTP maxLength={8} value={code} onChange={setCode} dir="ltr">
                    <InputOTPGroup>
                      {Array.from({ length: 8 }, (_, i) => (
                        <InputOTPSlot key={i} index={i} className="h-11 w-9 text-base" />
                      ))}
                    </InputOTPGroup>
                  </InputOTP>
                </div>
                <p className="flex items-center justify-center gap-1.5 text-xs text-smoke text-center">
                  <ShieldCheck className="size-4 text-ok shrink-0" />
                  اعتبار کد {toFa(Math.max(1, Math.ceil((forgotTtl ?? 900) / 60)))} دقیقه است.
                </p>
                <div className="space-y-2">
                  <Label htmlFor="auth-new-pass" className="text-right block">
                    رمز عبور جدید (دست‌کم ۸ نویسه)
                  </Label>
                  <div className="relative">
                    <KeyRound className="absolute right-3 top-1/2 -translate-y-1/2 size-4 text-smoke" />
                    <Input
                      id="auth-new-pass"
                      type="password"
                      dir="ltr"
                      className="pr-10 text-left h-12"
                      placeholder="••••••••"
                      value={newPass}
                      onChange={(e) => setNewPass(e.target.value)}
                      autoComplete="new-password"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="auth-confirm-pass" className="text-right block">
                    تکرار رمز عبور جدید
                  </Label>
                  <div className="relative">
                    <KeyRound className="absolute right-3 top-1/2 -translate-y-1/2 size-4 text-smoke" />
                    <Input
                      id="auth-confirm-pass"
                      type="password"
                      dir="ltr"
                      className="pr-10 text-left h-12"
                      placeholder="••••••••"
                      value={confirmPass}
                      onChange={(e) => setConfirmPass(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && void forgotReset()}
                      autoComplete="new-password"
                    />
                  </div>
                </div>
                <Button
                  className="w-full h-12 bg-forest hover:bg-forest-deep text-base"
                  onClick={() => void forgotReset()}
                  disabled={loading}
                >
                  {loading ? "در حال بررسی…" : "تعیین رمز و ورود"}
                </Button>
                <div className="flex gap-2">
                  <Button variant="outline" className="flex-1 h-11" onClick={() => { setStep("forgot"); setCode(""); }}>
                    <ArrowRight className="size-4" />
                    ویرایش ایمیل
                  </Button>
                  <Button variant="outline" className="flex-1 h-11" onClick={() => void forgotSend()} disabled={loading}>
                    ارسال دوباره کد
                  </Button>
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {/* انتخاب روش ورود — فقط در حالت ورود */}
            {!isRegister && (
              <div className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-card p-1" role="group" aria-label="روش ورود">
                <button
                  type="button"
                  onClick={() => setWay("password")}
                  className={cn(
                    "h-9 rounded-lg text-[13px] font-bold transition-colors inline-flex items-center justify-center gap-1.5",
                    way === "password" ? "bg-forest text-white" : "text-smoke hover:text-forest-ink"
                  )}
                >
                  <KeyRound className="size-3.5" />
                  رمز عبور
                </button>
                <button
                  type="button"
                  onClick={() => setWay("otp")}
                  className={cn(
                    "h-9 rounded-lg text-[13px] font-bold transition-colors inline-flex items-center justify-center gap-1.5",
                    way === "otp" ? "bg-forest text-white" : "text-smoke hover:text-forest-ink"
                  )}
                >
                  <ShieldCheck className="size-3.5" />
                  کد یک‌بارمصرف
                </button>
              </div>
            )}

            {isRegister && (
              <div className="space-y-2">
                <Label htmlFor="auth-name" className="text-right block">
                  نام و نام خانوادگی
                </Label>
                <div className="relative">
                  <UserRound className="absolute right-3 top-1/2 -translate-y-1/2 size-4 text-smoke" />
                  <Input
                    id="auth-name"
                    className="pr-10 h-12"
                    placeholder="مثلاً سارا محمدی"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="auth-id" className="text-right block">
                شماره موبایل یا ایمیل
              </Label>
              <div className="relative">
                {idKind === "email" ? (
                  <Mail className="absolute right-3 top-1/2 -translate-y-1/2 size-4 text-smoke" />
                ) : (
                  <Phone className="absolute right-3 top-1/2 -translate-y-1/2 size-4 text-smoke" />
                )}
                <Input
                  id="auth-id"
                  dir="ltr"
                  className="pr-10 text-left h-12"
                  placeholder="۰۹۱۲۳۴۵۶۷۸۹ یا you@example.com"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && (isRegister || way === "otp" ? void sendOtp() : loginWithPassword())}
                  autoComplete={isRegister ? "tel" : "username"}
                />
              </div>
            </div>

            {isRegister && kindOf(normalizeDigits(identifier).trim()) === "phone" && (
              <div className="space-y-2">
                <Label htmlFor="auth-email" className="text-right block">
                  ایمیل (اختیاری — اگر با موبایل ثبت‌نام می‌کنید)
                </Label>
                <Input
                  id="auth-email"
                  type="email"
                  dir="ltr"
                  className="text-left h-12"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            )}

            {/* رمز عبور — در ثبت‌نام الزامی، در ورود با روش رمزی */}
            {(isRegister || way === "password") && (
              <div className="space-y-2">
                <Label htmlFor="auth-password" className="text-right block">
                  {isRegister ? "رمز عبور (دست‌کم ۸ نویسه)" : "رمز عبور"}
                </Label>
                <div className="relative">
                  <KeyRound className="absolute right-3 top-1/2 -translate-y-1/2 size-4 text-smoke" />
                  <Input
                    id="auth-password"
                    type="password"
                    dir="ltr"
                    className="pr-10 text-left h-12"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && !isRegister && loginWithPassword()}
                    autoComplete={isRegister ? "new-password" : "current-password"}
                  />
                </div>
              </div>
            )}

            <Button
              className="w-full h-12 bg-forest hover:bg-forest-deep text-base"
              onClick={() => (isRegister || way === "otp" ? void sendOtp() : void loginWithPassword())}
              disabled={loading}
            >
              {isRegister || way === "otp" ? (loading ? "در حال ارسال…" : "دریافت کد تایید") : loading ? "در حال ورود…" : "ورود"}
              {!loading && <ArrowLeft className="size-4" />}
            </Button>

            {!isRegister && showCaptcha ? <CaptchaBox onChange={setCaptcha} resetKey={captchaKey} /> : null}

            {/* Register entry sits below the login form (B5) */}
            <div className="rounded-xl bg-card border border-line p-3 text-center">
              {isRegister ? (
                <p className="text-[13px] text-smoke">
                  قبلاً ثبت‌نام کرده‌اید؟{" "}
                  <button onClick={() => setLoginMode("login")} className="font-bold text-forest-ink hover:underline underline-offset-4">
                    وارد شوید
                  </button>
                </p>
              ) : (
                <p className="text-[13px] leading-7 text-smoke">
                  حساب ندارید؟{" "}
                  <button onClick={() => setLoginMode("register")} className="font-bold text-forest-ink hover:underline underline-offset-4">
                    ثبت‌نام کنید
                  </button>
                  <span className="mx-2 text-line">·</span>
                  <button
                    onClick={() => { setStep("forgot"); setShowCaptcha(false); setCaptcha(null); setCode(""); }}
                    className="font-bold text-forest-ink hover:underline underline-offset-4"
                  >
                    فراموشی رمز عبور
                  </button>
                </p>
              )}
            </div>

            {/* D8 — terms & privacy are real links */}
            <p className="text-xs text-smoke leading-6 text-center">
              با ادامه،{" "}
              <a href={`/${staticPageSlug(settings, "terms")}`} className="text-forest-ink font-bold underline underline-offset-4 hover:text-forest-ink-strong">
                قوانین گروه
              </a>{" "}
              و{" "}
              <a href={`/${staticPageSlug(settings, "privacy")}`} className="text-forest-ink font-bold underline underline-offset-4 hover:text-forest-ink-strong">
                حریم خصوصی
              </a>{" "}
              را می‌پذیرید.
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
