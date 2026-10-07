"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { InputOTP, InputOTPGroup, InputOTPSeparator, InputOTPSlot } from "@/components/ui/input-otp";
import { useUi, type LoginMode } from "@/lib/store";
import { useAuth, type SessionUser } from "@/lib/admin-auth-client";
import { toast } from "sonner";
import { toFa, isValidPhone, isValidEmail, normalizeDigits } from "@/lib/fa";
import { useSettings } from "@/lib/use-settings";
import { staticPageSlug } from "@/lib/site-settings";
import { isPanelRole } from "@/lib/roles";
import { Phone, Mail, ShieldCheck, ArrowLeft, ArrowRight, UserRound, KeyRound } from "lucide-react";
import { LogoMark } from "./header";
import { cn } from "@/lib/utils";

/**
 * Login / Register modal (B5 + D8) — سه مسیر واقعی با حساب سمت سرور:
 * - ورود با رمز عبور (ایمیل/موبایل + رمز) — مسیر اصلی، از جمله حساب مدیر
 * - ورود با کد یک‌بارمصرف نمایشی (۱۲۳۴) برای حساب‌های بدون رمز
 * - ثبت‌نام واقعی (نام + شناسه + رمز)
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
  const [step, setStep] = useState<"entry" | "otp">("entry");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);

  const reset = () => {
    setStep("entry");
    setCode("");
    setPassword("");
    setLoading(false);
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
        body: JSON.stringify({ identifier: id, password }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; user?: SessionUser; error?: string } | null;
      if (!res.ok || !data?.ok) {
        toast.error(data?.error ?? "ورود ناموفق بود.");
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

  /** ثبت‌نام واقعی — کد نمایشی ۱۲۳۴ سپس POST /api/auth/register */
  const sendOtp = () => {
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
      if (password.length < 6) {
        toast.error("رمز عبور باید دست‌کم ۶ نویسه باشد.");
        return;
      }
    } else if (way === "otp") {
      // ورود با کد — اعتبارسنجی شناسه کافی است
    }
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      setStep("otp");
      toast.success("کد تایید ارسال شد.", { description: "کد نمونه برای نمایش: ۱۲۳۴" });
    }, 500);
  };

  /** تکمیل کد → ورود OTP یا ثبت‌نام نهایی */
  const verify = async () => {
    if (normalizeDigits(code) !== "1234") {
      toast.error("کد واردشده صحیح نیست.", { description: "کد نمونه برای نمایش: ۱۲۳۴" });
      return;
    }
    setLoading(true);
    try {
      const id = normalizeDigits(identifier).trim();
      if (loginMode === "register") {
        const res = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: name.trim(), identifier: id, email: kindOf(id) === "phone" ? email.trim() : "", password }),
        });
        const data = (await res.json().catch(() => null)) as { ok?: boolean; user?: SessionUser; error?: string } | null;
        if (!res.ok || !data?.ok) {
          toast.error(data?.error ?? "ثبت‌نام انجام نشد.");
          return;
        }
        applyAuth(data);
        handleOpenChange(false);
      } else {
        const res = await fetch("/api/auth/otp", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ identifier: id }),
        });
        const data = (await res.json().catch(() => null)) as { ok?: boolean; user?: SessionUser; error?: string } | null;
        if (!res.ok || !data?.ok) {
          toast.error(data?.error ?? "ورود ناموفق بود.");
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

  const modeTitle = loginMode === "login" ? `ورود به ${settings.clubName}` : `ثبت‌نام در ${settings.clubName}`;
  const idKind = kindOf(normalizeDigits(identifier).trim());
  const isRegister = loginMode === "register";
  const useOtpStep = step === "otp" && (isRegister || way === "otp");

  return (
    <Dialog open={loginOpen} onOpenChange={handleOpenChange}>
      <DialogContent dir="rtl" className="sm:max-w-[400px] bg-cream rounded-2xl">
        <DialogHeader className="text-right">
          <div className="flex items-center gap-2.5 mb-1">
            <LogoMark className="h-9 w-9" />
            <DialogTitle className="font-display text-2xl text-forest-ink pt-1">
              {useOtpStep ? "کد تایید" : modeTitle}
            </DialogTitle>
          </div>
          <DialogDescription className="text-sm leading-7 text-smoke">
            {useOtpStep
              ? `کد ۴ رقمی ارسال‌شده به ${toFa(normalizeDigits(identifier).trim())} را وارد کنید.`
              : isRegister
                ? "اطلاعات خود را وارد کنید؛ حساب واقعی با رمز عبور برای شما ساخته می‌شود."
                : way === "password"
                  ? "با ایمیل/شماره موبایل و رمز عبور حساب خود وارد شوید."
                  : "شماره موبایل یا ایمیل خود را وارد کنید تا کد یک‌بارمصرف ارسال شود."}
          </DialogDescription>
        </DialogHeader>

        {useOtpStep ? (
          <div className="space-y-5">
            <div className="flex justify-center" dir="ltr">
              <InputOTP maxLength={4} value={code} onChange={setCode} dir="ltr">
                <InputOTPGroup>
                  <InputOTPSlot index={0} className="h-12 w-12 text-lg" />
                  <InputOTPSlot index={1} className="h-12 w-12 text-lg" />
                  <InputOTPSeparator />
                  <InputOTPSlot index={2} className="h-12 w-12 text-lg" />
                  <InputOTPSlot index={3} className="h-12 w-12 text-lg" />
                </InputOTPGroup>
              </InputOTP>
            </div>
            <div className="flex items-center justify-center gap-2 text-xs text-smoke">
              <ShieldCheck className="size-4 text-ok" />
              کد نمایشی برای پیش‌نمایش: <span className="font-bold text-forest-ink">{toFa("1234")}</span>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1 h-12" onClick={() => setStep("entry")}>
                <ArrowRight className="size-4" />
                ویرایش اطلاعات
              </Button>
              <Button className="flex-1 h-12 bg-forest hover:bg-forest-deep" onClick={() => void verify()} disabled={loading || code.length < 4}>
                {loading ? "در حال بررسی…" : isRegister ? "تکمیل ثبت‌نام" : "ورود"}
              </Button>
            </div>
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
                  onKeyDown={(e) => e.key === "Enter" && (isRegister || way === "otp" ? sendOtp() : loginWithPassword())}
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
                  {isRegister ? "رمز عبور (دست‌کم ۶ نویسه)" : "رمز عبور"}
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
              onClick={() => (isRegister || way === "otp" ? sendOtp() : void loginWithPassword())}
              disabled={loading}
            >
              {isRegister || way === "otp" ? (loading ? "در حال ارسال…" : "دریافت کد تایید") : loading ? "در حال ورود…" : "ورود"}
              {!loading && <ArrowLeft className="size-4" />}
            </Button>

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
                <p className="text-[13px] text-smoke">
                  حساب ندارید؟{" "}
                  <button onClick={() => setLoginMode("register")} className="font-bold text-forest-ink hover:underline underline-offset-4">
                    ثبت‌نام کنید
                  </button>
                </p>
              )}
            </div>

            {/* D8 — terms & privacy are real links */}
            <p className="text-xs text-smoke leading-6 text-center">
              با ادامه،{" "}
              <a href={`/${staticPageSlug(settings, "terms")}`} className="text-forest-ink font-bold underline underline-offset-4 hover:text-forest-ink-strong">
                شرایط استفاده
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
