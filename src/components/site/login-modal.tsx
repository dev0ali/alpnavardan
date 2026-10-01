"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { InputOTP, InputOTPGroup, InputOTPSeparator, InputOTPSlot } from "@/components/ui/input-otp";
import { useUi, type LoginMode } from "@/lib/store";
import { toast } from "sonner";
import { toFa, isValidPhone, isValidEmail, normalizeDigits } from "@/lib/fa";
import { useSettings } from "@/lib/use-settings";
import { Phone, Mail, ShieldCheck, ArrowLeft, ArrowRight, UserRound } from "lucide-react";
import { LogoMark } from "./header";

/**
 * Login / Register modal (B5 + D8):
 * - ورود with موبایل OR ایمیل (+ OTP demo code 1234)
 * - ثبت‌نام entry directly below the login form
 * - terms sentence links to /terms and /privacy
 */

/** Detect phone vs email identifier. */
const kindOf = (v: string): "phone" | "email" | null => {
  const raw = normalizeDigits(v).trim();
  if (/^09\d{9}$/.test(raw)) return "phone";
  if (isValidEmail(raw)) return "email";
  return null;
};

export function LoginModal() {
  const { loginOpen, loginMode, closeLogin, setLoginMode, setUser } = useUi();
  const settings = useSettings();
  const [step, setStep] = useState<"entry" | "otp">("entry");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);

  const reset = () => {
    setStep("entry");
    setCode("");
    setLoading(false);
  };

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      closeLogin();
      setTimeout(reset, 200);
    }
  };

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
    }
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      setStep("otp");
      toast.success("کد تایید ارسال شد.", { description: "کد نمونه برای نمایش: ۱۲۳۴" });
    }, 700);
  };

  const verify = () => {
    if (normalizeDigits(code) !== "1234") {
      toast.error("کد واردشده صحیح نیست.", { description: "کد نمونه برای نمایش: ۱۲۳۴" });
      return;
    }
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      const id = normalizeDigits(identifier).trim();
      const isPhone = kindOf(id) === "phone";
      setUser({
        name: loginMode === "register" ? name.trim() : isPhone ? "کوهنورد همراه" : id.split("@")[0],
        phone: isPhone ? id : "",
        email: isPhone ? loginMode === "register" ? email.trim() || undefined : undefined : id,
      });
      toast.success(
        loginMode === "register" ? "ثبت‌نام شما انجام شد؛ خوش آمدید!" : "خوش آمدید! ورود شما با موفقیت انجام شد."
      );
    }, 600);
  };

  const modeTitle = loginMode === "login" ? `ورود به ${settings.clubName}` : `ثبت‌نام در ${settings.clubName}`;
  const idKind = kindOf(normalizeDigits(identifier).trim());

  return (
    <Dialog open={loginOpen} onOpenChange={handleOpenChange}>
      <DialogContent dir="rtl" className="sm:max-w-[400px] bg-cream rounded-2xl">
        <DialogHeader className="text-right">
          <div className="flex items-center gap-2.5 mb-1">
            <LogoMark className="h-9 w-9" />
            <DialogTitle className="font-display text-2xl text-forest-ink pt-1">
              {step === "entry" ? modeTitle : "کد تایید"}
            </DialogTitle>
          </div>
          <DialogDescription className="text-sm leading-7 text-smoke">
            {step === "entry"
              ? loginMode === "login"
                ? "شماره موبایل یا ایمیل خود را وارد کنید تا کد یک‌بارمصرف برای شما ارسال شود."
                : "اطلاعات خود را وارد کنید؛ کد تایید برای شما ارسال می‌شود."
              : `کد ۴ رقمی ارسال‌شده به ${toFa(normalizeDigits(identifier).trim())} را وارد کنید.`}
          </DialogDescription>
        </DialogHeader>

        {step === "entry" ? (
          <div className="space-y-4">
            {loginMode === "register" && (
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
                  onKeyDown={(e) => e.key === "Enter" && sendOtp()}
                  autoComplete={loginMode === "login" ? "username" : "tel"}
                />
              </div>
            </div>

            {loginMode === "register" && (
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

            <Button className="w-full h-12 bg-forest hover:bg-forest-deep text-base" onClick={sendOtp} disabled={loading}>
              {loading ? "در حال ارسال…" : "دریافت کد تایید"}
              {!loading && <ArrowLeft className="size-4" />}
            </Button>

            {/* Register entry sits below the login form (B5) */}
            <div className="rounded-xl bg-card border border-line p-3 text-center">
              {loginMode === "login" ? (
                <p className="text-[13px] text-smoke">
                  حساب ندارید؟{" "}
                  <button onClick={() => setLoginMode("register")} className="font-bold text-forest-ink hover:underline underline-offset-4">
                    ثبت‌نام کنید
                  </button>
                </p>
              ) : (
                <p className="text-[13px] text-smoke">
                  قبلاً ثبت‌نام کرده‌اید؟{" "}
                  <button onClick={() => setLoginMode("login")} className="font-bold text-forest-ink hover:underline underline-offset-4">
                    وارد شوید
                  </button>
                </p>
              )}
            </div>

            {/* D8 — terms & privacy are real links */}
            <p className="text-xs text-smoke leading-6 text-center">
              با ادامه،{" "}
              <a href="/terms" className="text-forest-ink font-bold underline underline-offset-4 hover:text-forest-ink-strong">
                شرایط استفاده
              </a>{" "}
              و{" "}
              <a href="/privacy" className="text-forest-ink font-bold underline underline-offset-4 hover:text-forest-ink-strong">
                حریم خصوصی
              </a>{" "}
              را می‌پذیرید.
            </p>
          </div>
        ) : (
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
              <Button className="flex-1 h-12 bg-forest hover:bg-forest-deep" onClick={verify} disabled={loading || code.length < 4}>
                {loading ? "در حال بررسی…" : loginMode === "register" ? "تکمیل ثبت‌نام" : "ورود"}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
