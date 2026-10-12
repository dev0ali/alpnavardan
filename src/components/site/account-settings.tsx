"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { BadgeCheck, ImagePlus, KeyRound, Loader2, Save, Trash2, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useUi } from "@/lib/store";
import { useAuth, type SessionUser } from "@/lib/admin-auth-client";
import { AvatarCropDialog } from "@/components/admin/avatar-crop-dialog";
import { ROLE_FA, type PanelRole } from "@/lib/roles";
import { InitialsAvatar } from "@/components/site/ui-bits";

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
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [savingPw, setSavingPw] = useState(false);

  if (!session) {
    return (
      <div className="rounded-xl bg-sand border border-line px-4 py-5 text-center max-w-xl">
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
    if (session.hasPassword && !current) {
      toast.error("رمز عبور فعلی را وارد کنید.");
      return;
    }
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
        body: JSON.stringify({ current, next }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; message?: string; error?: string } | null;
      if (!res.ok || !data?.ok) {
        toast.error(data?.error ?? "تغییر رمز انجام نشد.");
        return;
      }
      toast.success(data.message ?? "رمز عبور به‌روزرسانی شد.");
      setCurrent("");
      setNext("");
      setConfirm("");
      useAuth.getState().setUser({ ...session, hasPassword: true });
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <div className="max-w-xl space-y-4">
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

      {/* رمز عبور */}
      <div className="rounded-xl border border-line bg-card p-4">
        <h3 className="font-bold text-[15px]">{session.hasPassword ? "تغییر رمز عبور" : "تنظیم رمز عبور"}</h3>
        <p className="text-xs text-smoke mt-0.5">
          {session.hasPassword
            ? "با رمز فعلی و رمز جدید، ورود با رمز را به‌روزرسانی کنید."
            : "حساب شما رمز ندارد (ورود با کد نمایشی) — با تنظیم رمز، ورود با رمز عبور فعال می‌شود."}
        </p>
        <div className="mt-3 space-y-2.5">
          {session.hasPassword && (
            <Input
              type="password"
              dir="ltr"
              className="text-left h-10"
              placeholder="رمز عبور فعلی"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              autoComplete="current-password"
            />
          )}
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
