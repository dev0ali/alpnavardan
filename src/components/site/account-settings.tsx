"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { BadgeCheck, ImagePlus, KeyRound, Loader2, Mail, Pencil, Phone, Save, Trash2, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useUi } from "@/lib/store";
import { useAuth, type SessionUser } from "@/lib/admin-auth-client";
import { AvatarCropDialog } from "@/components/admin/avatar-crop-dialog";
import { CaptchaBox, type CaptchaValue } from "@/components/site/captcha-box";
import { ROLE_FA, type PanelRole } from "@/lib/roles";
import { InitialsAvatar } from "@/components/site/ui-bits";
import { normalizeDigits, toFa } from "@/lib/fa";

/**
 * تنظیمات حساب در پنل کاربری — تغییر عکس پروفایل، نام نمایشی و رمز عبور.
 * همه‌چیز با کوکی نشست cg_session به /api/auth/* می‌رود؛ رمزها هش scrypt
 * سمت سرور ذخیره می‌شوند و آواتار به‌صورت dataURL فشرده (≤۳۰۰KB) نگه داشته می‌شود.
 */

function applyProfile(user: SessionUser) {
  useAuth.getState().setUser(user);
  useUi.getState().setUser({ name: user.fullName, phone: user.phone, email: user.email || undefined });
}

export function AccountSettings() {
  const session = useAuth((s) => s.user);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const fallbackName = (session?.fullName ?? "").trim().split(/\s+/).filter(Boolean);
  const [firstName, setFirstName] = useState(session?.firstName ?? fallbackName[0] ?? "");
  const [lastName, setLastName] = useState(session?.lastName ?? fallbackName.slice(1).join(" ") ?? "");
  const [bio, setBio] = useState(session?.bio ?? "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [savingPw, setSavingPw] = useState(false);
  // موبایل/ایمیل + تأیید کد (کپچا فقط وقتی سرور دروازه بگذارد)
  // هر کدام با دکمهٔ «ویرایش» باز می‌شوند و تغییرشان با کد ۶ رقمی تازه تأیید می‌شود
  const [phone, setPhone] = useState(session?.phone ?? "");
  const [phoneCode, setPhoneCode] = useState("");
  const [phoneSent, setPhoneSent] = useState(false);
  const [phoneBusy, setPhoneBusy] = useState(false);
  const [editingPhone, setEditingPhone] = useState(false);
  const [email, setEmail] = useState(session?.email ?? "");
  const [emailCode, setEmailCode] = useState("");
  const [emailSent, setEmailSent] = useState(false);
  const [emailBusy, setEmailBusy] = useState(false);
  const [editingEmail, setEditingEmail] = useState(false);
  const [captcha, setCaptcha] = useState<CaptchaValue | null>(null);
  const [captchaKey, setCaptchaKey] = useState(0);
  const [captchaFor, setCaptchaFor] = useState<"phone" | "email" | null>(null);

  if (!session) {
    return (
      <div className="rounded-xl bg-sand border border-line px-4 py-5 text-center">
        <UserRound className="size-6 text-smoke mx-auto" />
        <p className="mt-2 text-sm leading-7 text-smoke">
          تنظیمات حساب (عکس پروفایل و رمز عبور) به حساب واقعی شما نیاز دارد.
          از دکمهٔ «ورود / ثبت‌نام» وارد شوید — با ثبت‌نام، حساب واقعی با رمز عبور برایتان ساخته می‌شود.
        </p>
      </div>
    );
  }

  const uploadAvatar = async (dataUrl: string) => {
    setUploading(true);
    try {
      const res = await fetch("/api/auth/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ avatar: dataUrl }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; user?: SessionUser; error?: string } | null;
      if (!res.ok || !data?.ok || !data.user) {
        toast.error(data?.error ?? "تغییر عکس پروفایل انجام نشد.");
        return;
      }
      applyProfile(data.user);
      toast.success("عکس پروفایل به‌روزرسانی شد.");
    } catch {
      toast.error("ذخیرهٔ تصویر ممکن نشد.");
    } finally {
      setUploading(false);
    }
  };

  const pickAvatar = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("فقط فایل تصویری انتخاب کنید.");
      return;
    }
    // پیش از آپلود، تصویر داخل دیالوگ برش دایره‌ای تنظیم می‌شود
    setCropFile(file);
    if (fileRef.current) fileRef.current.value = "";
  };

  const removeAvatar = async () => {
    setUploading(true);
    try {
      const res = await fetch("/api/auth/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ avatar: "" }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; user?: SessionUser; error?: string } | null;
      if (!res.ok || !data?.ok || !data.user) {
        toast.error(data?.error ?? "حذف عکس انجام نشد.");
        return;
      }
      applyProfile(data.user);
      toast.success("عکس پروفایل حذف شد.");
    } finally {
      setUploading(false);
    }
  };

  const profileDirty =
    !!session &&
    (firstName.trim() !== (session.firstName || "") ||
      lastName.trim() !== (session.lastName || "") ||
      bio.trim().slice(0, 300) !== (session.bio || ""));

  const saveProfile = async () => {
    if (firstName.trim().length < 2) {
      toast.error("نام را کامل وارد کنید.");
      return;
    }
    if (lastName.trim().length < 2) {
      toast.error("نام خانوادگی را کامل وارد کنید.");
      return;
    }
    setSavingProfile(true);
    try {
      const res = await fetch("/api/auth/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ firstName: firstName.trim(), lastName: lastName.trim(), bio: bio.trim() }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; user?: SessionUser; error?: string } | null;
      if (!res.ok || !data?.ok || !data.user) {
        toast.error(data?.error ?? "ذخیره مشخصات انجام نشد.");
        return;
      }
      applyProfile(data.user);
      toast.success("مشخصات به‌روزرسانی شد.");
    } finally {
      setSavingProfile(false);
    }
  };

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
    } finally {
      setSavingPw(false);
    }
  };

  type GateData = { captchaRequired?: boolean; banned?: boolean; error?: string } | null;
  /** دروازهٔ کپچا/بن — true یعنی پاسخ مصرف شد. */
  const handleGate = (flow: "phone" | "email", data: GateData): boolean => {
    if (!data) return false;
    if (data.banned || data.captchaRequired) {
      setCaptchaFor(flow);
      setCaptchaKey((k) => k + 1);
      setCaptcha(null);
      toast.info(data.error ?? "برای ادامه، کد امنیتی تصویری را وارد کنید.");
      return true;
    }
    return false;
  };

  const startEditPhone = () => {
    setPhone(session?.phone ?? "");
    setPhoneCode("");
    setPhoneSent(false);
    setEditingPhone(true);
  };
  const cancelEditPhone = () => {
    setPhone(session?.phone ?? "");
    setPhoneCode("");
    setPhoneSent(false);
    setEditingPhone(false);
  };

  const sendPhoneCode = async () => {
    const p = normalizeDigits(phone).trim();
    if (!/^09\d{9}$/.test(p)) {
      toast.error("شماره موبایل معتبر (۰۹xxxxxxxxx) وارد کنید.");
      return;
    }
    setPhoneBusy(true);
    try {
      const res = await fetch("/api/auth/phone/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: p, ...(captcha?.answer && captchaFor === "phone" ? { captcha } : {}) }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string; captchaRequired?: boolean; banned?: boolean } | null;
      if (!res.ok || !data?.ok) {
        if (!handleGate("phone", data)) toast.error(data?.error ?? "ارسال کد ناموفق بود.");
        return;
      }
      setPhoneSent(true);
      setPhoneCode("");
      setCaptchaFor(null);
      setCaptcha(null);
      toast.success("کد تأیید ۶ رقمی پیامک شد (اعتبار ۱۰ دقیقه).");
    } catch {
      toast.error("ارتباط با سرور برقرار نشد.");
    } finally {
      setPhoneBusy(false);
    }
  };

  const confirmPhone = async () => {
    const p = normalizeDigits(phone).trim();
    if (normalizeDigits(phoneCode).length !== 6) {
      toast.error("کد ۶ رقمی را کامل وارد کنید.");
      return;
    }
    setPhoneBusy(true);
    try {
      const res = await fetch("/api/auth/phone/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: p, code: normalizeDigits(phoneCode) }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; user?: SessionUser; error?: string } | null;
      if (!res.ok || !data?.ok || !data.user) {
        toast.error(data?.error ?? "تأیید شماره ناموفق بود.");
        return;
      }
      applyProfile(data.user);
      setPhoneSent(false);
      setPhoneCode("");
      setEditingPhone(false);
      toast.success("شماره موبایل تأیید و ثبت شد.");
    } catch {
      toast.error("ارتباط با سرور برقرار نشد.");
    } finally {
      setPhoneBusy(false);
    }
  };

  const startEditEmail = () => {
    setEmail(session?.email ?? "");
    setEmailCode("");
    setEmailSent(false);
    setEditingEmail(true);
  };
  const cancelEditEmail = () => {
    setEmail(session?.email ?? "");
    setEmailCode("");
    setEmailSent(false);
    setEditingEmail(false);
  };

  const sendEmailCode = async () => {
    const m = normalizeDigits(email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m)) {
      toast.error("ایمیل معتبر وارد کنید.");
      return;
    }
    setEmailBusy(true);
    try {
      const res = await fetch("/api/auth/email/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: m, ...(captcha?.answer && captchaFor === "email" ? { captcha } : {}) }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string; captchaRequired?: boolean; banned?: boolean } | null;
      if (!res.ok || !data?.ok) {
        if (!handleGate("email", data)) toast.error(data?.error ?? "ارسال کد ناموفق بود.");
        return;
      }
      setEmailSent(true);
      setEmailCode("");
      setCaptchaFor(null);
      setCaptcha(null);
      toast.success("کد تأیید ۶ رقمی به ایمیل ارسال شد (اعتبار ۱۰ دقیقه).");
    } catch {
      toast.error("ارتباط با سرور برقرار نشد.");
    } finally {
      setEmailBusy(false);
    }
  };

  const confirmEmail = async () => {
    const m = normalizeDigits(email).trim().toLowerCase();
    if (normalizeDigits(emailCode).length !== 6) {
      toast.error("کد ۶ رقمی را کامل وارد کنید.");
      return;
    }
    setEmailBusy(true);
    try {
      const res = await fetch("/api/auth/email/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: m, code: normalizeDigits(emailCode) }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; user?: SessionUser; error?: string } | null;
      if (!res.ok || !data?.ok || !data.user) {
        toast.error(data?.error ?? "تأیید ایمیل ناموفق بود.");
        return;
      }
      applyProfile(data.user);
      setEmailSent(false);
      setEmailCode("");
      setEditingEmail(false);
      toast.success("ایمیل تأیید و ثبت شد.");
    } catch {
      toast.error("ارتباط با سرور برقرار نشد.");
    } finally {
      setEmailBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* شناسنامه حساب */}
      <div className="rounded-xl border border-line bg-card px-4 py-3.5 flex flex-wrap items-center gap-3">
        <BadgeCheck className="size-5 text-ok" />
        <div className="min-w-0 flex-1 text-xs text-smoke">
          <span dir="ltr" className="block truncate text-left">{session.email || session.phone || "بدون ایمیل/موبایل"}</span>
        </div>
        <span className="rounded-full bg-forest-tint px-2.5 py-1 text-[11px] font-bold text-forest-ink">
          سطح دسترسی: {ROLE_FA[session.role as PanelRole] ?? session.role}
        </span>
      </div>

      {/* عکس پروفایل */}
      <div className="rounded-xl border border-line bg-card p-4">
        <h3 className="font-bold text-[15px]">عکس پروفایل</h3>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          {session.avatar ? (
            <img src={session.avatar} alt="عکس پروفایل" className="size-16 rounded-full border border-line object-cover" />
          ) : (
            <InitialsAvatar name={session.fullName} size={64} />
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => void pickAvatar(e.target.files?.[0])}
          />
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => fileRef.current?.click()} disabled={uploading}>
            {uploading ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
            انتخاب تصویر
          </Button>
          {session.avatar ? (
            <Button variant="ghost" size="sm" className="gap-1.5 text-bad hover:text-bad hover:bg-bad-tint" onClick={() => void removeAvatar()} disabled={uploading}>
              <Trash2 className="size-4" />
              حذف
            </Button>
          ) : null}
          <p className="text-[11px] text-smoke">تصویر را داخل دایره بکشید و بزرگ‌نمایی کنید — خروجی ۵۱۲×۵۱۲.</p>
          <AvatarCropDialog
            file={cropFile}
            onClose={() => setCropFile(null)}
            onCropped={(dataUrl) => void uploadAvatar(dataUrl)}
          />
        </div>
      </div>

      {/* نام و معرفی */}
      <div className="rounded-xl border border-line bg-card p-4">
        <h3 className="font-bold text-[15px]">نام و معرفی</h3>
        <p className="text-xs text-smoke mt-0.5">این نام در هدر، پروفایل و به‌عنوان نویسندهٔ محتواها استفاده می‌شود.</p>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
          <Input value={firstName} onChange={(e) => setFirstName(e.target.value)} className="h-10" placeholder="نام" aria-label="نام" />
          <Input value={lastName} onChange={(e) => setLastName(e.target.value)} className="h-10" placeholder="نام خانوادگی" aria-label="نام خانوادگی" />
        </div>
        <Textarea
          value={bio}
          onChange={(e) => setBio(e.target.value.slice(0, 300))}
          placeholder="معرفی کوتاه از خود — زیر عکس پروفایل نمایش داده می‌شود"
          rows={3}
          className="mt-2.5 resize-none"
          aria-label="معرفی کوتاه"
        />
        <div className="mt-3">
          <Button size="sm" className="h-10 gap-1.5" onClick={() => void saveProfile()} disabled={savingProfile || !profileDirty}>
            {savingProfile ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
            ذخیره
          </Button>
        </div>
      </div>

      {/* شماره موبایل — نمایش + ویرایش؛ هر تغییر با کد ۶ رقمی پیامک تأیید می‌شود */}
      <div className="rounded-xl border border-line bg-card p-4">
        <h3 className="flex items-center gap-2 font-bold text-[15px]">
          <Phone className="size-4 text-forest" />
          شماره موبایل
          {session.phone && session.phoneVerified ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-ok-tint px-2 py-0.5 text-[10px] font-bold text-ok">
              <BadgeCheck className="size-3" />
              تأیید شده
            </span>
          ) : null}
        </h3>
        <p className="text-xs text-smoke mt-0.5">با دکمهٔ ویرایش، شمارهٔ تازه را وارد کنید؛ کد ۶ رقمی پیامک می‌شود (اعتبار ۱۰ دقیقه).</p>
        {!editingPhone && !phoneSent ? (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span dir="ltr" className="tabular-fa text-sm font-bold text-forest-ink">
              {session.phone ? toFa(session.phone) : "—"}
            </span>
            <Button size="sm" variant="outline" className="h-9 gap-1.5" onClick={startEditPhone}>
              <Pencil className="size-3.5" />
              ویرایش
            </Button>
          </div>
        ) : (
          <div className="mt-3 space-y-2.5">
            <div className="flex gap-2">
              <Input
                dir="ltr"
                inputMode="numeric"
                className="text-left h-10 tabular-fa"
                placeholder="۰۹۱۲…"
                aria-label="شماره موبایل"
                value={toFa(phone)}
                onChange={(e) => {
                  setPhone(e.target.value.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))));
                  setPhoneSent(false);
                }}
              />
              <Button size="sm" className="h-10 shrink-0" onClick={() => void sendPhoneCode()} disabled={phoneBusy}>
                {phoneBusy ? <Loader2 className="size-4 animate-spin" /> : "ارسال کد"}
              </Button>
            </div>
            {phoneSent ? (
              <div className="flex gap-2">
                <Input
                  dir="ltr"
                  inputMode="numeric"
                  className="text-left h-10 tabular-fa"
                  placeholder="کد ۶ رقمی"
                  aria-label="کد تأیید موبایل"
                  value={toFa(phoneCode)}
                  onChange={(e) => setPhoneCode(e.target.value.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))))}
                />
                <Button size="sm" variant="outline" className="h-10 shrink-0" onClick={() => void confirmPhone()} disabled={phoneBusy}>
                  تأیید
                </Button>
              </div>
            ) : null}
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" className="h-9" onClick={cancelEditPhone} disabled={phoneBusy}>
                انصراف
              </Button>
            </div>
            {captchaFor === "phone" ? <CaptchaBox onChange={setCaptcha} resetKey={captchaKey} /> : null}
          </div>
        )}
      </div>

      {/* ایمیل — نمایش + ویرایش؛ هر تغییر با کد ۶ رقمی تازه تأیید می‌شود */}
      <div className="rounded-xl border border-line bg-card p-4">
        <h3 className="flex items-center gap-2 font-bold text-[15px]">
          <Mail className="size-4 text-forest" />
          ایمیل
          {session.email && session.emailVerified ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-ok-tint px-2 py-0.5 text-[10px] font-bold text-ok">
              <BadgeCheck className="size-3" />
              تأیید شده
            </span>
          ) : null}
        </h3>
        <p className="text-xs text-smoke mt-0.5">با دکمهٔ ویرایش، ایمیل تازه را وارد کنید؛ کد ۶ رقمی ارسال می‌شود (اعتبار ۱۰ دقیقه).</p>
        {!editingEmail && !emailSent ? (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span dir="ltr" className="text-sm font-bold text-forest-ink">
              {session.email || "—"}
            </span>
            <Button size="sm" variant="outline" className="h-9 gap-1.5" onClick={startEditEmail}>
              <Pencil className="size-3.5" />
              ویرایش
            </Button>
          </div>
        ) : (
          <div className="mt-3 space-y-2.5">
            <div className="flex gap-2">
              <Input
                type="email"
                dir="ltr"
                className="text-left h-10"
                placeholder="you@example.com"
                aria-label="ایمیل"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setEmailSent(false);
                }}
              />
              <Button size="sm" className="h-10 shrink-0" onClick={() => void sendEmailCode()} disabled={emailBusy}>
                {emailBusy ? <Loader2 className="size-4 animate-spin" /> : "ارسال کد"}
              </Button>
            </div>
            {emailSent ? (
              <div className="flex gap-2">
                <Input
                  dir="ltr"
                  inputMode="numeric"
                  className="text-left h-10 tabular-fa"
                  placeholder="کد ۶ رقمی"
                  aria-label="کد تأیید ایمیل"
                  value={toFa(emailCode)}
                  onChange={(e) => setEmailCode(e.target.value.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))))}
                />
                <Button size="sm" variant="outline" className="h-10 shrink-0" onClick={() => void confirmEmail()} disabled={emailBusy}>
                  تأیید
                </Button>
              </div>
            ) : null}
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" className="h-9" onClick={cancelEditEmail} disabled={emailBusy}>
                انصراف
              </Button>
            </div>
            {captchaFor === "email" ? <CaptchaBox onChange={setCaptcha} resetKey={captchaKey} /> : null}
          </div>
        )}
      </div>

      {/* رمز عبور */}
      <div className="rounded-xl border border-line bg-card p-4">
        <h3 className="font-bold text-[15px]">{session.hasPassword ? "تغییر رمز عبور" : "تنظیم رمز عبور"}</h3>
        <p className="text-xs text-smoke mt-0.5">
          {session.hasPassword
            ? "رمز تازه را وارد و تأیید کنید."
            : "حساب شما رمز ندارد (ورود با کد نمایشی) — با تنظیم رمز، ورود با رمز عبور فعال می‌شود."}
        </p>
        <div className="mt-3 space-y-2.5">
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
      </div>
    </div>
  );
}
