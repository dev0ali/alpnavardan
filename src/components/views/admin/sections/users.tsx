"use client";

import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Ban,
  BadgeCheck,
  CalendarDays,
  FileCheck2,
  FileText,
  ImagePlus,
  Info,
  Loader2,
  Mountain,
  Search,
  ShieldCheck,
  Tag,
  Trash2,
  UserCog,
  UserPlus,
  Users as UsersIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AdminLoading,
  DeleteButton,
  EmptyHint,
  Field,
  SectionCard,
  TextField,
} from "@/components/admin/admin-ui";
import { TabbedEditorDialog, type EditorTabDef } from "@/components/admin/tabbed-editor";
import { adminApi } from "@/components/admin/api";
import { useAuth } from "@/lib/admin-auth-client";
import { ROLE_FA, type PanelRole } from "@/lib/roles";
import { toFa } from "@/lib/fa";
import { fileToAvatarDataUrl } from "@/lib/avatar";
import { cn } from "@/lib/utils";

/**
 * بخش «کاربران» — فقط مدیر سایت (سمت سرور guardAdmin).
 * ویرایش کامل هر کاربر در ادیتور تب‌دار بزرگ (هم‌الگو با ادیتور گزارش/برنامه):
 * اطلاعات پایه (نام/ایمیل/موبایل/رمز/سطح دسترسی)، پروفایل (عکس + لیبل و رنگ)،
 * مدارک (آپلود/مشاهده/حذف) و ثبت‌نام‌های انجام‌شده.
 */

interface UserDoc {
  id: string;
  name: string;
  url: string;
  ext: string;
  dateLabel: string;
}

interface BookingRow {
  id: string;
  programSlug: string;
  programTitle: string;
  programImage: string;
  startDateLabel: string;
  guests: number;
  trackingCode: string;
  status: string;
  createdAt: string;
}

interface UserRow {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: string;
  avatar: string;
  label: string;
  labelColor: string;
  docs: UserDoc[];
  plan: string;
  city: string;
  experience: string;
  trackingCode: string;
  createdAt: string;
  hasPassword: boolean;
}

interface UserForm {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  password: string;
  role: string;
  avatar: string;
  label: string;
  labelColor: string;
  docs: UserDoc[];
}

const ROLE_OPTIONS: { value: PanelRole; label: string; hint: string }[] = [
  { value: "admin", label: "مدیر", hint: "دسترسی کامل پنل + کاربران و تنظیمات" },
  { value: "editor", label: "ویرایشگر", hint: "محتوای پنل — بدون کاربران/تنظیمات" },
  { value: "member", label: "عضو عادی", hint: "بدون دسترسی به پنل" },
];

const LABEL_PRESETS: { name: string; color: string }[] = [
  { name: "کوهنورد تازه‌کار", color: "#8BC34A" },
  { name: "کوهنورد", color: "#4CAF50" },
  { name: "قله‌پیما", color: "#2196F3" },
  { name: "آلپ نوردان طلایی", color: "#E8A838" },
  { name: "سرپرست صعود", color: "#9C27B0" },
  { name: "مربی کوهنوردی", color: "#009688" },
];

const roleFa = (r: string) => ROLE_FA[r as PanelRole] ?? "عضو عادی";

const roleChip = (r: string) =>
  cn(
    "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold",
    r === "admin" && "bg-forest-tint text-forest-ink",
    r === "editor" && "bg-lake-tint text-lake",
    r !== "admin" && r !== "editor" && "bg-sand text-smoke"
  );

/** چیپ لیبل کاربر — رنگ سفارشی مدیر یا رنگ پیش‌فرض. */
function LabelChip({ label, color, className }: { label: string; color?: string; className?: string }) {
  return (
    <span
      className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold", className)}
      style={color ? { backgroundColor: color, color: "#fff" } : undefined}
    >
      <Tag className="size-3" />
      {label}
    </span>
  );
}

const EDITOR_TABS: EditorTabDef[] = [
  { key: "basic", label: "اطلاعات پایه", icon: Info },
  { key: "profile", label: "پروفایل و لیبل", icon: UserCog },
  { key: "docs", label: "مدارک", icon: FileCheck2 },
  { key: "bookings", label: "ثبت‌نام‌ها", icon: CalendarDays },
];

const formOf = (u: UserRow): UserForm => ({
  id: u.id,
  fullName: u.fullName,
  email: u.email,
  phone: u.phone,
  password: "",
  role: u.role,
  avatar: u.avatar,
  label: u.label,
  labelColor: u.labelColor,
  docs: u.docs,
});

/* ── تب ۱: اطلاعات پایه ── */
function BasicTab({ f, set, isMe }: { f: UserForm; set: <K extends keyof UserForm>(k: K, v: UserForm[K]) => void; isMe: boolean }) {
  return (
    <SectionCard title="اطلاعات پایه" desc="نام، راه‌های ورود، رمز عبور و سطح دسترسی" icon={Info}>
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label="نام نمایشی" value={f.fullName} onChange={(v) => set("fullName", v)} placeholder="مثلاً سارا محمدی" />
        <Field label="سطح دسترسی" hint={isMe ? "نقش حساب خودتان قابل تغییر نیست." : ROLE_OPTIONS.find((o) => o.value === f.role)?.hint}>
          <Select value={f.role} onValueChange={(v) => set("role", v)} disabled={isMe}>
            <SelectTrigger className="w-full bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ROLE_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value} textValue={o.label}>
                  <span className="flex flex-col">
                    <span className="font-bold">{o.label}</span>
                    <span className="text-[10px] text-smoke">{o.hint}</span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <TextField label="ایمیل" value={f.email} onChange={(v) => set("email", v)} placeholder="name@example.com" className="[&_input]:text-left" />
        <TextField label="شماره موبایل" value={f.phone} onChange={(v) => set("phone", v)} placeholder="09123456789" className="[&_input]:text-left" />
        <TextField
          label="رمز عبور جدید (اختیاری)"
          value={f.password}
          onChange={(v) => set("password", v)}
          placeholder="خالی بماند = بدون تغییر"
          hint="حداقل ۶ نویسه — با ثبت، رمز قبلی جایگزین می‌شود."
          className="[&_input]:text-left"
        />
      </div>
    </SectionCard>
  );
}

/* ── تب ۲: پروفایل و لیبل ── */
function ProfileTab({
  f,
  set,
}: {
  f: UserForm;
  set: <K extends keyof UserForm>(k: K, v: UserForm[K]) => void;
}) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("فقط فایل تصویری انتخاب کنید.");
      return;
    }
    setBusy(true);
    try {
      set("avatar", await fileToAvatarDataUrl(file));
      toast.success("پیش‌نمایش عکس آماده شد — با «ذخیره» ثبت می‌شود.");
    } catch {
      toast.error("خواندن تصویر ممکن نشد.");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div className="space-y-4">
      <SectionCard title="عکس پروفایل" desc="تصویر مربعی خودکار برش می‌خورد (حداکثر ۲۵۶×۲۵۶)" icon={ImagePlus}>
        <div className="flex flex-wrap items-center gap-4">
          {f.avatar ? (
            <img src={f.avatar} alt="" className="size-20 rounded-full border border-line object-cover" />
          ) : (
            <span className="grid size-20 place-items-center rounded-full bg-forest-tint text-xl font-extrabold text-forest-ink">
              {f.fullName.trim().charAt(0) || "؟"}
            </span>
          )}
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
          <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => fileRef.current?.click()} disabled={busy}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
            {f.avatar ? "تغییر تصویر" : "افزودن تصویر"}
          </Button>
          {f.avatar ? (
            <Button type="button" variant="ghost" size="sm" className="gap-1.5 text-bad hover:text-bad hover:bg-bad-tint" onClick={() => set("avatar", "")} disabled={busy}>
              <Trash2 className="size-4" />
              حذف
            </Button>
          ) : null}
        </div>
      </SectionCard>

      <SectionCard title="لیبل کنار نام کاربر" desc="مثل «کوهنورد تازه‌کار» — همراه رنگ پس‌زمینه؛ خالی بماند سطح خودکار نمایش داده می‌شود" icon={Tag}>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="متن لیبل" value={f.label} onChange={(v) => set("label", v)} placeholder="مثلاً قله‌پیما" />
          <Field label="رنگ پس‌زمینه" hint="کد hex — مثل #E8A838">
            <div className="flex gap-2">
              <Input
                dir="ltr"
                className="text-left"
                value={f.labelColor}
                onChange={(e) => set("labelColor", e.target.value)}
                placeholder="#E8A838"
                aria-label="رنگ پس‌زمینه لیبل"
              />
              <span
                className="size-9.5 shrink-0 rounded-lg border border-line"
                style={{ backgroundColor: f.labelColor || "transparent" }}
                aria-hidden
              />
              <input
                type="color"
                value={/^#[0-9a-fA-F]{6}$/.test(f.labelColor) ? f.labelColor : "#E8A838"}
                onChange={(e) => set("labelColor", e.target.value)}
                className="size-9.5 shrink-0 cursor-pointer rounded-lg border border-line bg-card p-1"
                aria-label="انتخاب رنگ لیبل"
                title="انتخاب از پالت"
              />
            </div>
          </Field>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-[11px] text-smoke">پیش‌نمایش:</span>
          {f.label ? <LabelChip label={f.label} color={f.labelColor} /> : <span className="text-[11px] text-smoke">لیبلی تنظیم نشده — سطح خودکار نمایش داده می‌شود.</span>}
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {LABEL_PRESETS.map((p) => (
            <button
              key={p.name}
              type="button"
              onClick={() => {
                set("label", p.name);
                set("labelColor", p.color);
              }}
              className="rounded-full px-2.5 py-1 text-[11px] font-bold text-white transition-transform hover:scale-105"
              style={{ backgroundColor: p.color }}
            >
              {p.name}
            </button>
          ))}
        </div>
      </SectionCard>
    </div>
  );
}

/* ── تب ۳: مدارک ── */
function DocsTab({
  docs,
  userId,
  onChange,
}: {
  docs: UserDoc[];
  userId: string;
  onChange: (docs: UserDoc[]) => void;
}) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    if (!name.trim()) {
      toast.error("نام مدرک را وارد کنید (مثلاً کارت ملی).");
      return;
    }
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/admin/users/docs", { method: "POST", body: fd });
      const out = (await res.json().catch(() => null)) as { ok?: boolean; url?: string; ext?: string; error?: string } | null;
      if (!res.ok || !out?.ok || !out.url) {
        toast.error(out?.error ?? "آپلود مدرک انجام نشد.");
        return;
      }
      const dateLabel = (() => {
        try {
          return new Intl.DateTimeFormat("fa-IR", { dateStyle: "long" }).format(new Date());
        } catch {
          return "";
        }
      })();
      onChange([
        ...docs,
        { id: `doc-${Date.now()}`, name: name.trim(), url: out.url, ext: out.ext ?? "", dateLabel },
      ]);
      setName("");
      toast.success("مدرک آپلود شد — با «ذخیره» ثبت نهایی می‌شود.");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const remove = (id: string) => onChange(docs.filter((d) => d.id !== id));

  return (
    <SectionCard title="مدارک کاربر" desc="اسکن کارت ملی، بیمه‌نامه، گواهی سلامت و… (PDF یا تصویر تا ۸ مگابایت)" icon={FileCheck2}>
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-[180px] flex-1">
          <Field label="نام مدرک">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="مثلاً کارت ملی" aria-label="نام مدرک" />
          </Field>
        </div>
        <input ref={fileRef} type="file" accept=".pdf,image/*" className="hidden" onChange={(e) => void upload(e.target.files?.[0])} />
        <Button type="button" size="sm" className="gap-1.5" onClick={() => fileRef.current?.click()} disabled={busy}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <FileCheck2 className="size-4" />}
          آپلود مدرک
        </Button>
      </div>

      <div className="mt-3 space-y-2">
        {docs.length === 0 ? (
          <EmptyHint icon={FileText} title="مدرکی ثبت نشده است." desc="با فرم بالا اولین مدرک را آپلود کنید." />
        ) : (
          docs.map((d) => (
            <div key={d.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-card px-3 py-2.5">
              <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg text-[10px] font-extrabold", d.ext === "pdf" ? "bg-bad-tint text-bad" : "bg-forest-tint text-forest-ink")}>
                {d.ext === "pdf" ? "PDF" : "IMG"}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-forest-ink">{d.name}</p>
                <p className="text-[11px] text-smoke">{d.dateLabel ? `آپلود: ${d.dateLabel}` : ""}</p>
              </div>
              <a
                href={d.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-9 items-center rounded-lg border border-line px-3 text-xs font-bold text-forest-ink transition-colors hover:bg-forest-tint"
              >
                مشاهده
              </a>
              <Button type="button" variant="ghost" size="sm" className="size-9 p-0 text-bad hover:text-bad hover:bg-bad-tint" onClick={() => remove(d.id)} aria-label={`حذف ${d.name}`} title="حذف مدرک">
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))
        )}
        <p className="text-[11px] leading-5 text-smoke">
          آپلود فایل بلافاصله انجام می‌شود؛ فهرست نهایی با دکمهٔ «ذخیره» ثبت می‌شود. کاربر {toFa(docs.length)} مدرک دارد.
        </p>
      </div>
    </SectionCard>
  );
}

/* ── تب ۴: ثبت‌نام‌ها ── */
function BookingsTab({ userId }: { userId: string }) {
  const { data, isPending } = useQuery({
    queryKey: ["admin-user-bookings", userId],
    queryFn: () => adminApi<{ item: UserRow; bookings: BookingRow[] }>(`/api/admin/users?id=${encodeURIComponent(userId)}`).then((d) => d?.bookings ?? []),
  });

  if (isPending) return <AdminLoading label="در حال بارگذاری ثبت‌نام‌ها…" />;

  const bookings = data ?? [];
  if (bookings.length === 0) {
    return (
      <SectionCard title="برنامه‌های ثبت‌نام‌شده" desc="ثبت‌نام‌های این کاربر در برنامه‌های صعود" icon={CalendarDays}>
        <EmptyHint icon={Mountain} title="این کاربر هنوز در برنامی ثبت‌نام نکرده است." />
      </SectionCard>
    );
  }

  return (
    <SectionCard title="برنامه‌های ثبت‌نام‌شده" desc={`${toFa(bookings.length)} ثبت‌نام — تطبیق با ایمیل/موبایل حساب`} icon={CalendarDays}>
      <div className="space-y-2">
        {bookings.map((b) => {
          const cancelled = b.status === "لغوشده";
          return (
            <div key={b.id} className={cn("flex flex-wrap items-center gap-3 rounded-xl border border-line bg-card px-3 py-2.5", cancelled && "opacity-70")}>
              {b.programImage ? (
                <img src={b.programImage} alt="" className="size-10 shrink-0 rounded-lg border border-line object-cover" />
              ) : (
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-forest-tint text-forest-ink">
                  <Mountain className="size-4.5" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-forest-ink">{b.programTitle}</p>
                <p className="text-[11px] text-smoke">
                  {b.startDateLabel ? `${b.startDateLabel} · ` : ""}
                  {toFa(b.guests)} نفر · کد پیگیری {toFa(b.trackingCode)}
                </p>
              </div>
              {cancelled ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-sand px-2.5 py-0.5 text-[11px] font-bold text-smoke">
                  <Ban className="size-3" />
                  لغو شده
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-ok-tint px-2.5 py-0.5 text-[11px] font-bold text-ok">
                  <BadgeCheck className="size-3" />
                  {b.status || "تاییدشده"}
                </span>
              )}
              <a href={`/programs/${b.programSlug}`} className="text-xs font-bold text-forest-ink hover:underline underline-offset-4">
                صفحهٔ برنامه ‹
              </a>
            </div>
          );
        })}
      </div>
    </SectionCard>
  );
}

/* ── ادیتور تب‌دار کاربر ── */
function UserEditor({ form, onClose, onSaved }: { form: UserForm; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState<UserForm>(form);
  const [busy, setBusy] = useState(false);
  const me = useAuth((s) => s.user);
  const isMe = me?.id === f.id;

  const set = <K extends keyof UserForm>(key: K, value: UserForm[K]) =>
    setF((prev) => ({ ...prev, [key]: value }));

  const save = async () => {
    if (f.fullName.trim().length < 3) {
      toast.error("نام و نام خانوادگی را کامل وارد کنید.");
      return;
    }
    if (f.password && f.password.length < 6) {
      toast.error("رمز عبور جدید باید دست‌کم ۶ نویسه باشد.");
      return;
    }
    setBusy(true);
    const res = await adminApi("/api/admin/users", {
      method: "PUT",
      body: {
        id: f.id,
        fullName: f.fullName,
        email: f.email,
        phone: f.phone,
        ...(f.password ? { password: f.password } : {}),
        role: f.role,
        avatar: f.avatar,
        label: f.label,
        labelColor: f.labelColor,
        docs: f.docs,
      },
    });
    setBusy(false);
    if (!res) return;
    toast.success("اطلاعات کاربر ذخیره شد.");
    onSaved();
  };

  const renderTab = (activeKey: string) => {
    if (activeKey === "profile") return <ProfileTab f={f} set={set} />;
    if (activeKey === "docs") return <DocsTab docs={f.docs} userId={f.id} onChange={(docs) => set("docs", docs)} />;
    if (activeKey === "bookings") return <BookingsTab userId={f.id} />;
    return <BasicTab f={f} set={set} isMe={isMe} />;
  };

  return (
    <TabbedEditorDialog
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={`ویرایش کاربر: ${f.fullName}`}
      description="اطلاعات کاربر را در تب‌های زیر کامل کنید — همهٔ تغییرها با «ذخیره» ثبت می‌شوند."
      tabs={EDITOR_TABS}
      footer={
        <>
          <Button type="button" onClick={() => void save()} disabled={busy} className="min-w-32 gap-2">
            {busy ? <Loader2 className="size-4 animate-spin" /> : null}
            ذخیره
          </Button>
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
            انصراف
          </Button>
        </>
      }
    >
      {renderTab}
    </TabbedEditorDialog>
  );
}

/* ── ساخت کاربر جدید (فرم ساده) ── */
function AddUserDialog({ open, onOpenChange, onSaved }: { open: boolean; onOpenChange: (v: boolean) => void; onSaved: () => void }) {
  const [f, setF] = useState({ fullName: "", email: "", phone: "", password: "", role: "editor" as PanelRole });
  const [busy, setBusy] = useState(false);

  const add = async () => {
    setBusy(true);
    const res = await adminApi("/api/admin/users", { method: "POST", body: f });
    setBusy(false);
    if (!res) return;
    toast.success(`حساب «${f.fullName.trim()}» ساخته شد.`);
    setF({ fullName: "", email: "", phone: "", password: "", role: "editor" });
    onOpenChange(false);
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" className="max-w-[460px]">
        <DialogHeader className="text-right">
          <DialogTitle className="text-forest-ink">ساخت حساب کاربری</DialogTitle>
          <DialogDescription>برای همکاران پنلی، نقش «ویرایشگر» یا «مدیر» انتخاب کنید.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <TextField label="نام و نام خانوادگی" value={f.fullName} onChange={(v) => setF((p) => ({ ...p, fullName: v }))} placeholder="مثلاً سارا محمدی" />
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField label="ایمیل (اختیاری)" value={f.email} onChange={(v) => setF((p) => ({ ...p, email: v }))} placeholder="name@example.com" className="[&_input]:text-left" />
            <TextField label="موبایل (اختیاری)" value={f.phone} onChange={(v) => setF((p) => ({ ...p, phone: v }))} placeholder="09123456789" className="[&_input]:text-left" />
          </div>
          <TextField label="رمز عبور (دست‌کم ۶ نویسه)" value={f.password} onChange={(v) => setF((p) => ({ ...p, password: v }))} placeholder="••••••••" className="[&_input]:text-left" />
          <Field label="سطح دسترسی">
            <Select value={f.role} onValueChange={(v) => setF((p) => ({ ...p, role: v as PanelRole }))}>
              <SelectTrigger className="w-full bg-card">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ROLE_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
        <DialogFooter className="gap-2 sm:justify-start">
          <Button onClick={() => void add()} disabled={busy || f.fullName.trim().length < 3 || f.password.length < 6 || (!f.email.trim() && !f.phone.trim())} className="gap-2">
            {busy ? <Loader2 className="size-4 animate-spin" /> : <UserPlus className="size-4" />}
            ساخت حساب
          </Button>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>انصراف</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ── بخش اصلی ── */
export function UsersSection() {
  const qc = useQueryClient();
  const me = useAuth((s) => s.user);
  const [q, setQ] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editing, setEditing] = useState<UserForm | null>(null);
  const [addOpen, setAddOpen] = useState(false);

  const { data: items, isPending } = useQuery({
    queryKey: ["admin-users"],
    queryFn: () => adminApi<{ items: UserRow[] }>("/api/admin/users").then((d) => d?.items ?? []),
  });

  const users = items ?? [];
  const needle = q.trim();
  const filtered = useMemo(
    () => (needle ? users.filter((u) => u.fullName.includes(needle) || u.email.includes(needle) || u.phone.includes(needle)) : users),
    [users, needle]
  );

  const removeUser = async (u: UserRow) => {
    setBusyId(u.id);
    const res = await adminApi(`/api/admin/users?id=${encodeURIComponent(u.id)}`, { method: "DELETE" });
    setBusyId(null);
    if (!res) return;
    toast.success(`حساب «${u.fullName}» حذف شد.`);
    void qc.invalidateQueries({ queryKey: ["admin-users"] });
  };

  if (isPending) return <AdminLoading />;

  return (
    <div className="space-y-4">
      <SectionCard
        title="حساب‌ها و سطوح دسترسی"
        desc="ویرایش کامل کاربران — مشخصات، عکس، لیبل، مدارک و ثبت‌نام‌ها در ادیتور هر کاربر"
        icon={UsersIcon}
      >
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 size-4 text-smoke" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="جستجوی نام، ایمیل یا موبایل…" className="h-9 pr-10 text-sm" aria-label="جستجوی کاربر" />
          </div>
          <p className="text-sm font-extrabold text-forest-ink">{toFa(users.length)} حساب</p>
          <Button size="sm" className="ms-auto gap-1.5" onClick={() => setAddOpen(true)}>
            <UserPlus className="size-4" />
            کاربر جدید
          </Button>
        </div>
      </SectionCard>

      {users.length === 0 ? (
        <div className="rounded-2xl border border-line bg-card shadow-card">
          <EmptyHint icon={UserCog} title="هنوز حسابی ثبت نشده است." desc="با دکمهٔ «کاربر جدید» اولین حساب را بسازید." />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-line bg-card shadow-card">
          <EmptyHint icon={UserCog} title="کاربری با این مشخصات پیدا نشد." desc="عبارت جستجو را تغییر دهید." />
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((u) => {
            const isMe = me?.id === u.id;
            return (
              <div key={u.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-card p-3 shadow-card sm:flex-nowrap">
                {u.avatar ? (
                  <img src={u.avatar} alt="" className="size-11 shrink-0 rounded-full border border-line object-cover" />
                ) : (
                  <span className="grid size-11 shrink-0 place-items-center rounded-full bg-forest-tint text-sm font-extrabold text-forest-ink">
                    {u.fullName.trim().charAt(0) || "؟"}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 truncate font-extrabold text-forest-ink">
                    {u.fullName}
                    <span className={roleChip(u.role)}>
                      {u.role === "admin" ? <ShieldCheck className="size-3" /> : null}
                      {roleFa(u.role)}
                    </span>
                    {u.label ? <LabelChip label={u.label} color={u.labelColor} /> : null}
                    {isMe ? <span className="rounded-full bg-sun/20 px-2 py-0.5 text-[10px] font-bold text-[#8a5f0a]">شما</span> : null}
                  </p>
                  <p className="truncate text-xs text-smoke">
                    {u.email || "—"}
                    {u.phone ? ` · ${u.phone}` : ""}
                    {u.hasPassword ? "" : " · بدون رمز"}
                    {` · ${toFa(u.docs.length)} مدرک`}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setEditing(formOf(u))}>
                    <UserCog className="size-3.5" />
                    ویرایش
                  </Button>
                  {isMe ? null : (
                    busyId === u.id ? (
                      <Loader2 className="size-4 animate-spin text-smoke" aria-label="در حال حذف" />
                    ) : (
                      <DeleteButton
                        onConfirm={() => void removeUser(u)}
                        message={`حساب «${u.fullName}» برای همیشه حذف می‌شود. این عمل قابل بازگشت نیست. مطمئنید؟`}
                      />
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {editing ? (
        <UserEditor
          key={editing.id}
          form={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void qc.invalidateQueries({ queryKey: ["admin-users"] });
          }}
        />
      ) : null}

      <AddUserDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        onSaved={() => void qc.invalidateQueries({ queryKey: ["admin-users"] })}
      />
    </div>
  );
}
