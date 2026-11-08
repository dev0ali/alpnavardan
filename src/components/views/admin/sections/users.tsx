"use client";

import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownToLine,
  Ban,
  BadgeCheck,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Eye,
  FileCheck2,
  FileText,
  ImagePlus,
  Info,
  Loader2,
  Mountain,
  Plus,
  Search,
  SendHorizonal,
  ShieldCheck,
  Star,
  Tag,
  Trash2,
  UserCog,
  UserPlus,
  Users as UsersIcon,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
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
  AdminPager,
  DeleteButton,
  EmptyHint,
  Field,
  SectionCard,
  TextField,
} from "@/components/admin/admin-ui";
import { TabbedEditorDialog, type EditorTabDef } from "@/components/admin/tabbed-editor";
import { adminApi } from "@/components/admin/api";
import { useAuth } from "@/lib/admin-auth-client";
import { useUi } from "@/lib/store";
import { ROLE_FA, type PanelRole } from "@/lib/roles";
import { toFa, faDateParts } from "@/lib/fa";
import { AvatarCropDialog } from "@/components/admin/avatar-crop-dialog";
import { cn } from "@/lib/utils";
import { previewSrc } from "@/lib/media-preview";

/**
 * بخش «کاربران» — فقط مدیر سایت (سمت سرور guardAdmin).
 * ویرایش کامل هر کاربر در ادیتور تب‌دار بزرگ (هم‌الگو با ادیتور گزارش/برنامه):
 * اطلاعات پایه (نام/ایمیل/موبایل/رمز/سطح دسترسی)، پروفایل (عکس + لیبل و رنگ)،
 * مدارک (آپلود/مشاهده/حذف) و ثبت‌نام‌های انجام‌شده.
 */

interface DocFile {
  name: string;
  url: string;
  ext: string;
  dateLabel: string;
}

/** ردیف مدرک — ارسالی (گروه ← کاربر) یا دریافتی (کاربر ← گروه با تایید ادمین). */
interface UserDoc {
  id: string;
  tplId?: string;
  name: string;
  kind: "send" | "receive";
  global: boolean;
  userFile: DocFile | null;
  userStatus: "none" | "pending" | "approved";
  adminFile: DocFile | null;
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
  /** نام ثبت‌نام‌کننده */
  fullName: string;
  /** اعضای همراه ثبت‌نام‌شده */
  companions: { firstName: string; lastName: string }[];
  hasVehicle: boolean;
}

interface UserRow {
  id: string;
  fullName: string;
  firstName: string;
  lastName: string;
  bio: string;
  teamRole: string;
  isActive: boolean;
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

export type { UserRow, UserDoc, DocFile, BookingRow as UserBookingRow };

interface UserForm {
  id: string;
  firstName: string;
  lastName: string;
  bio: string;
  teamRole: string;
  isActive: boolean;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
  role: string;
  avatar: string;
  label: string;
  labelColor: string;
  docs: UserDoc[];
}

const ROLE_OPTIONS: { value: PanelRole; label: string; hint: string }[] = [
  { value: "admin", label: "مدیر", hint: "دسترسی کامل پنل + کاربران و تنظیمات (خودش هم عضو ویژه است)" },
  { value: "editor", label: "ویرایشگر", hint: "محتوای پنل — بدون کاربران/تنظیمات (خودش هم عضو ویژه است)" },
  { value: "special", label: "عضو ویژه", hint: "عضویت ویژهٔ سایت — بدون دسترسی به پنل" },
  { value: "member", label: "کاربر", hint: "کاربر عادی سایت — بدون دسترسی به پنل" },
];

const LABEL_PRESETS: { name: string; color: string }[] = [
  { name: "کوهنورد تازه‌کار", color: "#8BC34A" },
  { name: "کوهنورد", color: "#4CAF50" },
  { name: "قله‌پیما", color: "#2196F3" },
  { name: "آلپ نوردان طلایی", color: "#E8A838" },
  { name: "سرپرست صعود", color: "#9C27B0" },
  { name: "مربی کوهنوردی", color: "#009688" },
];

const roleFa = (r: string) => ROLE_FA[r as PanelRole] ?? "کاربر";

const roleChip = (r: string) =>
  cn(
    "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold",
    r === "admin" && "bg-forest-tint text-forest-ink",
    r === "editor" && "bg-lake-tint text-lake",
    r === "special" && "bg-sun-tint text-sun-deep",
    r !== "admin" && r !== "editor" && r !== "special" && "bg-sand text-smoke"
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
  { key: "profile", label: "پروفایل و نقش", icon: UserCog },
  { key: "docs", label: "مدارک", icon: FileCheck2 },
  { key: "bookings", label: "ثبت‌نام‌ها", icon: CalendarDays },
];

const MIN_NAME_LEN = 2;
const MIN_PASSWORD_LEN = 8;
const MAX_BIO_LEN = 300;

/** نام نمایشی از روی فیلدهای جدا — برای ردیف‌های قدیمی بدون نام جدا. */
export const displayNameOf = (u: { fullName?: string; firstName?: string; lastName?: string }) => {
  const joined = `${u.firstName ?? ""} ${u.lastName ?? ""}`.trim().replace(/\s+/g, " ");
  return joined || u.fullName || "";
};

export const formOf = (u: UserRow): UserForm => {
  let firstName = u.firstName?.trim() ?? "";
  let lastName = u.lastName?.trim() ?? "";
  if (!firstName && !lastName && u.fullName) {
    const parts = u.fullName.trim().split(/\s+/).filter(Boolean);
    firstName = parts[0] ?? "";
    lastName = parts.slice(1).join(" ");
  }
  return {
    id: u.id,
    firstName,
    lastName,
    bio: u.bio ?? "",
    teamRole: u.teamRole ?? "",
    isActive: u.isActive !== false,
    email: u.email,
    phone: u.phone,
    password: "",
    confirmPassword: "",
    role: u.role,
    avatar: u.avatar,
    label: u.label,
    labelColor: u.labelColor,
    docs: u.docs,
  };
};

/* ── تب ۱: اطلاعات پایه ── */
function BasicTab({ f, set, isMe }: { f: UserForm; set: <K extends keyof UserForm>(k: K, v: UserForm[K]) => void; isMe: boolean }) {
  return (
    <SectionCard title="اطلاعات پایه" desc="نام، راه‌های ورود، رمز عبور، وضعیت حساب و سطح دسترسی" icon={Info}>
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label="نام *" value={f.firstName} onChange={(v) => set("firstName", v)} placeholder="مثلاً سارا" />
        <TextField label="نام خانوادگی *" value={f.lastName} onChange={(v) => set("lastName", v)} placeholder="مثلاً محمدی" />
        <TextField label="ایمیل *" value={f.email} onChange={(v) => set("email", v)} placeholder="name@example.com" dir="ltr" className="[&_input]:text-left" />
        <TextField label="شماره موبایل *" value={f.phone} onChange={(v) => set("phone", v)} placeholder="09123456789" dir="ltr" className="[&_input]:text-left" />
        <TextField
          label="رمز عبور جدید"
          value={f.password}
          onChange={(v) => set("password", v)}
          placeholder="خالی بماند = بدون تغییر"
          hint={`دست‌کم ${toFa(MIN_PASSWORD_LEN)} نویسه — با ثبت، رمز قبلی جایگزین می‌شود. خالی بماند یعنی رمز عوض نمی‌شود.`}
          dir="ltr"
          type="password"
          autoComplete="new-password"
          className="[&_input]:text-left"
        />
        <TextField
          label="تکرار رمز عبور جدید"
          value={f.confirmPassword}
          onChange={(v) => set("confirmPassword", v)}
          placeholder="تکرار رمز عبور"
          hint="باید دقیقاً با رمز عبور یکسان باشد."
          dir="ltr"
          type="password"
          autoComplete="new-password"
          className="[&_input]:text-left"
        />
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
        <Field
          label="وضعیت حساب"
          hint={isMe ? "حساب خودتان را نمی‌توانید غیرفعال کنید." : f.isActive ? "حساب فعال است و می‌تواند وارد شود." : "حساب غیرفعال است — ورود و نشست او بسته می‌شود."}
        >
          <div className="flex h-10 items-center gap-2.5 rounded-lg border border-line bg-card px-3">
            <Switch checked={f.isActive} onCheckedChange={(v) => set("isActive", v)} disabled={isMe} aria-label="وضعیت فعال بودن حساب" />
            <span className={`text-[13px] font-bold ${f.isActive ? "text-ok" : "text-bad"}`}>
              {f.isActive ? "فعال" : "غیرفعال"}
            </span>
          </div>
        </Field>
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
  /** فایل انتخاب‌شده برای برش دایره‌ای — پیش از ثبت، داخل دیالوگ تنظیم می‌شود */
  const [cropFile, setCropFile] = useState<File | null>(null);

  const pick = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("فقط فایل تصویری انتخاب کنید.");
      return;
    }
    setCropFile(file);
    if (fileRef.current) fileRef.current.value = "";
  };

  return (
    <div className="space-y-4">
      <SectionCard title="عکس پروفایل" desc="تصویر را داخل دایره بکشید و بزرگ‌نمایی کنید — خروجی ۵۱۲×۵۱۲" icon={ImagePlus}>
        <div className="flex flex-wrap items-center gap-4">
          {f.avatar ? (
            <img src={previewSrc(f.avatar)} alt="" className="size-20 rounded-full border border-line object-cover" />
          ) : (
            <span className="grid size-20 place-items-center rounded-full bg-forest-tint text-xl font-extrabold text-forest-ink">
              {`${f.firstName} ${f.lastName}`.trim().charAt(0) || "؟"}
            </span>
          )}
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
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
        <AvatarCropDialog
          file={cropFile}
          onClose={() => setCropFile(null)}
          onCropped={(dataUrl) => {
            set("avatar", dataUrl);
            toast.success("برش انجام شد — با «ذخیره» ثبت می‌شود.");
          }}
        />
      </SectionCard>

      <SectionCard title="نقش کاربر در گروه" desc="مثل «سرپرست صعود» یا «مربی کوهنوردی» — از بخش قدیمی اعضای گروه منتقل شده است" icon={UserCog}>
        <TextField label="نقش کاربر" value={f.teamRole} onChange={(v) => set("teamRole", v)} placeholder="مثلاً سرپرست صعودهای فنی" />
      </SectionCard>

      <SectionCard title="معرفی کوتاه" desc="زیر عکس پروفایل نمایش داده می‌شود — حداکثر ۳۰۰ نویسه" icon={FileText}>
        <Field label="معرفی کوتاه از خود">
          <Textarea
            value={f.bio}
            onChange={(e) => set("bio", e.target.value.slice(0, MAX_BIO_LEN))}
            placeholder="مثلاً کوهنورد و عکاس طبیعت؛ پنج سال سابقه صعودهای زمستانی…"
            rows={3}
            className="resize-none bg-card"
            aria-label="معرفی کوتاه"
          />
        </Field>
        <p className="mt-1.5 text-[11px] text-smoke tabular-fa">
          {toFa(f.bio.trim().length)} از {toFa(MAX_BIO_LEN)} نویسه
        </p>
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

const KindBadge = ({ kind }: { kind: "send" | "receive" }) =>
  kind === "send" ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-lake-tint px-2 py-0.5 text-[10.5px] font-bold text-lake">
      <SendHorizonal className="size-3" />
      ارسالی — برای کاربر
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-sun-tint px-2 py-0.5 text-[10.5px] font-bold text-[#8a5f0a]">
      <ArrowDownToLine className="size-3" />
      دریافتی — از کاربر
    </span>
  );

function DocsTab({
  docs,
  userId,
  onChange,
}: {
  docs: UserDoc[];
  userId: string;
  onChange: (docs: UserDoc[]) => void;
}) {
  const qc = useQueryClient();
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [fieldName, setFieldName] = useState("");
  const [fieldKind, setFieldKind] = useState<"send" | "receive">("receive");
  const [fieldForAll, setFieldForAll] = useState(false);
  const [adding, setAdding] = useState(false);

  const patch = (id: string, patchDoc: Partial<UserDoc>) =>
    onChange(docs.map((d) => (d.id === id ? { ...d, ...patchDoc } : d)));

  /** آپلود فایل ادمین برای یک ردیف (ارسال به کاربر یا بایگانی دریافتی) */
  const uploadAdminFile = async (doc: UserDoc, file: File | undefined) => {
    if (!file) return;
    setUploadingId(doc.id);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/admin/users/docs", { method: "POST", body: fd });
      const out = (await res.json().catch(() => null)) as { ok?: boolean; url?: string; ext?: string; error?: string } | null;
      if (!res.ok || !out?.ok || !out.url) {
        toast.error(out?.error ?? "آپلود فایل انجام نشد.");
        return;
      }
      const dateLabel = (() => {
        try {
          return new Intl.DateTimeFormat("fa-IR", { dateStyle: "long" }).format(new Date());
        } catch {
          return "";
        }
      })();
      // برچسب نمایشی = نام خود مدرک — نام اصلی فایل آپلودی ذخیره نمی‌شود (پچ ۲۰۲۶-۱۱-۰۸)
      patch(doc.id, {
        adminFile: { name: doc.name, url: out.url, ext: out.ext ?? "", dateLabel },
      });
      toast.success("فایل آپلود شد — با «ذخیره» برای کاربر ثبت می‌شود.");
    } finally {
      setUploadingId(null);
    }
  };

  /** افزودن فیلد سفارشی — با تیک «برای همه» به همه کاربران هم اضافه می‌شود */
  const addField = async () => {
    setAdding(true);
    const res = await adminApi<{ item: UserRow }>("/api/admin/users", {
      method: "PUT",
      body: { id: userId, newField: { name: fieldName.trim(), kind: fieldKind, forAll: fieldForAll } },
    });
    setAdding(false);
    if (!res) return;
    onChange(res.item.docs);
    setFieldName("");
    setFieldForAll(false);
    toast.success(fieldForAll ? `فیلد «${fieldName.trim()}» برای همه کاربران اضافه شد.` : `فیلد «${fieldName.trim()}» اضافه شد.`);
    void qc.invalidateQueries({ queryKey: ["admin-users"] });
  };

  return (
    <div className="space-y-4">
      <SectionCard title="مدارک کاربر" desc="ارسالی: فایل برای کاربر می‌فرستید (دانلود برای او آزاد است) · دریافتی: کاربر آپلود می‌کند و شما تایید می‌کنید" icon={FileCheck2}>
        {docs.length === 0 ? (
          <EmptyHint icon={FileText} title="فیلدی وجود ندارد." desc="از فرم پایین فیلد جدید بسازید." />
        ) : (
          <div className="space-y-3">
            {docs.map((d) => (
              <div key={d.id} className="rounded-xl border border-line bg-card p-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-extrabold text-forest-ink">{d.name}</p>
                  <KindBadge kind={d.kind} />
                  {d.global ? (
                    <span className="rounded-full bg-forest-tint px-2 py-0.5 text-[10px] font-bold text-forest-ink">پیش‌فرض همه</span>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => onChange(docs.filter((x) => x.id !== d.id))}
                    className="ms-auto grid size-7 place-items-center rounded-lg text-smoke transition-colors hover:bg-bad-tint hover:text-bad"
                    aria-label={`حذف فیلد ${d.name}`}
                    title="حذف فیلد"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>

                <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                  {/* فایل ادمین */}
                  <div className="rounded-lg border border-line bg-sand/50 p-2.5">
                    <p className="mb-1.5 text-[10.5px] font-bold text-smoke">فایل گروه (ارسال به کاربر)</p>
                    {d.adminFile ? (
                      <div className="flex items-center gap-2">
                        <FileText className="size-4 shrink-0 text-forest-ink" />
                        <span className="min-w-0 flex-1 truncate text-xs font-bold text-ink">{d.adminFile.name}</span>
                        <a href={d.adminFile.url} target="_blank" rel="noreferrer" className="grid size-7 place-items-center rounded-lg border border-line text-forest-ink hover:bg-forest-tint" title="مشاهده فایل">
                          <Eye className="size-3.5" />
                        </a>
                        <button type="button" onClick={() => patch(d.id, { adminFile: null })} className="grid size-7 place-items-center rounded-lg text-smoke hover:bg-bad-tint hover:text-bad" title="حذف فایل">
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    ) : (
                      <AdminFileUpload busy={uploadingId === d.id} onFile={(f) => void uploadAdminFile(d, f)} />
                    )}
                  </div>

                  {/* فایل کاربر */}
                  <div className="rounded-lg border border-line bg-sand/50 p-2.5">
                    <p className="mb-1.5 text-[10.5px] font-bold text-smoke">فایل کاربر</p>
                    {d.userFile ? (
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2">
                          <FileText className="size-4 shrink-0 text-forest-ink" />
                          <span className="min-w-0 flex-1 truncate text-xs font-bold text-ink">{d.userFile.name}</span>
                          <a href={d.userFile.url} target="_blank" rel="noreferrer" className="grid size-7 place-items-center rounded-lg border border-line text-forest-ink hover:bg-forest-tint" title="مشاهده مدرک کاربر">
                            <Eye className="size-3.5" />
                          </a>
                        </div>
                        {d.userStatus === "approved" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-ok-tint px-2 py-0.5 text-[10.5px] font-bold text-ok">
                            <CheckCircle2 className="size-3" /> تایید شده
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-sun-tint px-2 py-0.5 text-[10.5px] font-bold text-[#8a5f0a]">در انتظار تایید</span>
                        )}
                        <div className="flex gap-1.5">
                          {d.userStatus !== "approved" && (
                            <Button type="button" size="sm" className="h-7 gap-1 text-[11px]" onClick={() => patch(d.id, { userStatus: "approved" })}>
                              <CheckCircle2 className="size-3" />
                              تایید
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 gap-1 border-bad-tint text-[11px] text-bad hover:bg-bad-tint"
                            onClick={() => patch(d.id, { userFile: null, userStatus: "none" })}
                          >
                            <XCircle className="size-3" />
                            رد و حذف
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <p className="py-1 text-[11px] text-smoke">فایلی از کاربر دریافت نشده است.</p>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      {/* افزودن فیلد جدید */}
      <SectionCard title="افزودن فیلد مدرک" desc="نام فیلد را بنویسید و نوع آن را انتخاب کنید — ارسالی برای کاربر یا دریافتی از کاربر" icon={Plus}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="نام فیلد">
            <Input value={fieldName} onChange={(e) => setFieldName(e.target.value)} placeholder="مثلاً گواهی فدراسیون" aria-label="نام فیلد" />
          </Field>
          <Field label="نوع فیلد">
            <Select value={fieldKind} onValueChange={(v) => setFieldKind(v as "send" | "receive")}>
              <SelectTrigger className="w-full bg-card">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="receive">دریافتی — کاربر آپلود می‌کند، شما تایید می‌کنید</SelectItem>
                <SelectItem value="send">ارسالی — شما آپلود می‌کنید، کاربر دانلود می‌کند</SelectItem>
              </SelectContent>
            </Select>
          </Field>
        </div>
        <label className="mt-3 flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-sand/60 px-3 py-2.5">
          <input type="checkbox" checked={fieldForAll} onChange={(e) => setFieldForAll(e.target.checked)} className="size-4 accent-[#2D5016]" />
          <span className="text-xs font-bold text-forest-ink">این فیلد برای همه کاربران اضافه شود</span>
          <span className="text-[11px] text-smoke">(و برای کاربران تازه به‌صورت خودکار باشد)</span>
        </label>
        <Button type="button" size="sm" className="mt-3 gap-1.5" onClick={() => void addField()} disabled={adding || fieldName.trim().length < 2}>
          {adding ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
          افزودن فیلد
        </Button>
      </SectionCard>
    </div>
  );
}

/** ورودی فایل کوچک برای ردیف ادمین */
function AdminFileUpload({ busy, onFile }: { busy: boolean; onFile: (f: File | undefined) => void }) {
  const ref = useRef<HTMLInputElement | null>(null);
  return (
    <>
      <input
        ref={ref}
        type="file"
        accept=".pdf,image/*"
        className="hidden"
        onChange={(e) => {
          onFile(e.target.files?.[0]);
          if (ref.current) ref.current.value = "";
        }}
      />
      <button
        type="button"
        onClick={() => ref.current?.click()}
        disabled={busy}
        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-dashed border-forest/40 bg-forest-tint/40 px-2.5 text-[11px] font-bold text-forest-ink transition-colors hover:bg-forest-tint"
      >
        {busy ? <Loader2 className="size-3.5 animate-spin" /> : <ImagePlus className="size-3.5" />}
        آپلود فایل
      </button>
    </>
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
    <SectionCard title="برنامه‌های ثبت‌نام‌شده" desc={`${toFa(bookings.length)} ثبت‌نام — برنامه، تاریخ ثبت‌نام و اعضای همراه`} icon={CalendarDays}>
      <div className="space-y-2">
        {bookings.map((b) => {
          const cancelled = b.status === "لغوشده";
          const regDate = faDateParts(String(b.createdAt).slice(0, 10));
          const people = [
            b.fullName,
            ...b.companions.map((c) => [c.firstName, c.lastName].filter(Boolean).join(" ")),
          ].filter(Boolean);
          return (
            <div key={b.id} className={cn("rounded-xl border border-line bg-card px-3 py-2.5", cancelled && "opacity-70")}>
              <div className="flex flex-wrap items-center gap-3">
                {b.programImage ? (
                  <img src={previewSrc(b.programImage)} alt="" className="size-10 shrink-0 rounded-lg border border-line object-cover" />
                ) : (
                  <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-forest-tint text-forest-ink">
                    <Mountain className="size-4.5" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-forest-ink">{b.programTitle}</p>
                  <p className="text-[11px] text-smoke">
                    {b.startDateLabel ? `حرکت: ${b.startDateLabel} · ` : ""}
                    ثبت‌نام: {regDate ? regDate.yearLabel : "—"}
                  </p>
                </div>
                {cancelled ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-sand px-2.5 py-0.5 text-[11px] font-bold text-smoke">
                    <Ban className="size-3" />
                    لغو شده
                  </span>
                ) : b.status === "تاییدشده" || !b.status ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-ok-tint px-2.5 py-0.5 text-[11px] font-bold text-ok">
                    <BadgeCheck className="size-3" />
                    تاییدشده
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-sun-tint px-2.5 py-0.5 text-[11px] font-bold text-[#8a5f0a]">
                    <Clock3 className="size-3" />
                    {b.status}
                  </span>
                )}
                <a href={`/programs/${b.programSlug}`} className="text-xs font-bold text-forest-ink hover:underline underline-offset-4">
                  صفحهٔ برنامه ‹
                </a>
              </div>
              <div className="mt-2 flex flex-wrap items-start gap-x-3 gap-y-1 border-t border-line/70 pt-2 text-[11px] leading-6 text-smoke">
                <span>
                  <b className="text-forest-ink">ثبت‌نام‌کننده:</b> {b.fullName || "—"}
                </span>
                <span className="min-w-0">
                  <b className="text-forest-ink">اعضای ثبت‌نام‌شده ({toFa(b.guests)} نفر):</b>{" "}
                  {people.length > 0 ? people.map((n, i) => (
                    <span key={i}>
                      {i > 0 ? "، " : ""}
                      {n}
                    </span>
                  )) : "—"}
                </span>
                {b.hasVehicle ? (
                  <span className="font-bold text-forest-ink">وسیله نقلیه دارد</span>
                ) : null}
                <span>کد پیگیری {toFa(b.trackingCode)}</span>
              </div>
            </div>
          );
        })}
      </div>
    </SectionCard>
  );
}

/* ── ادیتور تب‌دار کاربر ── */
export function UserEditor({
  form,
  initialTab,
  onClose,
  onSaved,
}: {
  form: UserForm;
  /** تب آغازین — مثلاً "docs" وقتی از بخش «مدارک ارسالی» باز می‌شود */
  initialTab?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [f, setF] = useState<UserForm>(form);
  const [busy, setBusy] = useState(false);
  const me = useAuth((s) => s.user);
  const isMe = me?.id === f.id;

  const set = <K extends keyof UserForm>(key: K, value: UserForm[K]) =>
    setF((prev) => ({ ...prev, [key]: value }));

  const save = async () => {
    if (f.firstName.trim().length < MIN_NAME_LEN) {
      toast.error("نام را کامل وارد کنید.");
      return;
    }
    if (f.lastName.trim().length < MIN_NAME_LEN) {
      toast.error("نام خانوادگی را کامل وارد کنید.");
      return;
    }
    if (!f.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) {
      toast.error("ایمیل معتبر الزامی است.");
      return;
    }
    if (!/^09\d{9}$/.test(f.phone.trim())) {
      toast.error("شماره موبایل معتبر الزامی است (۰۹xxxxxxxxx).");
      return;
    }
    if (f.password || f.confirmPassword) {
      if (f.password.length < MIN_PASSWORD_LEN) {
        toast.error(`رمز عبور جدید باید دست‌کم ${toFa(MIN_PASSWORD_LEN)} نویسه باشد.`);
        return;
      }
      if (f.password !== f.confirmPassword) {
        toast.error("تکرار رمز عبور با رمز عبور یکسان نیست.");
        return;
      }
    }
    setBusy(true);
    const out = await adminApi<{
      item: {
        id: string;
        fullName: string;
        firstName: string;
        lastName: string;
        bio: string;
        teamRole: string;
        isActive: boolean;
        email: string;
        phone: string;
        role: string;
        avatar: string;
        hasPassword: boolean;
        label: string;
        labelColor: string;
      };
    }>("/api/admin/users", {
      method: "PUT",
      body: {
        id: f.id,
        firstName: f.firstName.trim(),
        lastName: f.lastName.trim(),
        bio: f.bio.trim(),
        teamRole: f.teamRole.trim(),
        isActive: f.isActive,
        email: f.email,
        phone: f.phone,
        ...(f.password ? { password: f.password, confirmPassword: f.confirmPassword } : {}),
        role: f.role,
        avatar: f.avatar,
        label: f.label,
        labelColor: f.labelColor,
        docs: f.docs,
      },
    });
    setBusy(false);
    if (!out) return;
    // ویرایش حساب خودِ مدیر — نشست کلاینت بی‌درنگ تازه شود (لیبل کنار نام پروفایل)
    if (isMe && out.item) {
      // فقط فیلدهای ویرایش‌شده عوض می‌شوند؛ بقیهٔ نشست (مثل تنظیمات اعلان) دست‌نخورده می‌ماند
      const current = useAuth.getState().user;
      if (current) {
        useAuth.getState().setUser({
          ...current,
          id: out.item.id,
          fullName: out.item.fullName,
          firstName: out.item.firstName,
          lastName: out.item.lastName,
          bio: out.item.bio,
          teamRole: out.item.teamRole,
          isActive: out.item.isActive,
          email: out.item.email,
          phone: out.item.phone,
          role: out.item.role,
          avatar: out.item.avatar,
          hasPassword: out.item.hasPassword,
          label: out.item.label,
          labelColor: out.item.labelColor,
        });
      }
      useUi.getState().setUser({ name: out.item.fullName, phone: out.item.phone, email: out.item.email || undefined });
    }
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
      title={`ویرایش کاربر: ${displayNameOf(f)}`}
      description="اطلاعات کاربر را در تب‌های زیر کامل کنید — همهٔ تغییرها با «ذخیره» ثبت می‌شوند."
      tabs={EDITOR_TABS}
      initialTab={initialTab}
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
  const [f, setF] = useState({ firstName: "", lastName: "", email: "", phone: "", password: "", confirmPassword: "", role: "editor" as PanelRole });
  const [busy, setBusy] = useState(false);

  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim());
  const phoneOk = /^09\d{9}$/.test(f.phone.trim());
  const canSubmit =
    !busy &&
    f.firstName.trim().length >= MIN_NAME_LEN &&
    f.lastName.trim().length >= MIN_NAME_LEN &&
    emailOk &&
    phoneOk &&
    f.password.length >= MIN_PASSWORD_LEN &&
    f.password === f.confirmPassword;

  const add = async () => {
    if (!canSubmit) return;
    setBusy(true);
    const res = await adminApi("/api/admin/users", {
      method: "POST",
      body: {
        firstName: f.firstName.trim(),
        lastName: f.lastName.trim(),
        email: f.email.trim(),
        phone: f.phone.trim(),
        password: f.password,
        confirmPassword: f.confirmPassword,
        role: f.role,
      },
    });
    setBusy(false);
    if (!res) return;
    toast.success(`حساب «${f.firstName.trim()} ${f.lastName.trim()}» ساخته شد.`);
    setF({ firstName: "", lastName: "", email: "", phone: "", password: "", confirmPassword: "", role: "editor" });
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
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField label="نام *" value={f.firstName} onChange={(v) => setF((p) => ({ ...p, firstName: v }))} placeholder="مثلاً سارا" />
            <TextField label="نام خانوادگی *" value={f.lastName} onChange={(v) => setF((p) => ({ ...p, lastName: v }))} placeholder="مثلاً محمدی" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField label="ایمیل *" value={f.email} onChange={(v) => setF((p) => ({ ...p, email: v }))} placeholder="name@example.com" dir="ltr" className="[&_input]:text-left" />
            <TextField label="موبایل *" value={f.phone} onChange={(v) => setF((p) => ({ ...p, phone: v }))} placeholder="09123456789" dir="ltr" className="[&_input]:text-left" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField label={`رمز عبور (دست‌کم ${toFa(MIN_PASSWORD_LEN)} نویسه) *`} value={f.password} onChange={(v) => setF((p) => ({ ...p, password: v }))} placeholder="••••••••" dir="ltr" type="password" autoComplete="new-password" className="[&_input]:text-left" />
            <TextField label="تکرار رمز عبور *" value={f.confirmPassword} onChange={(v) => setF((p) => ({ ...p, confirmPassword: v }))} placeholder="••••••••" dir="ltr" type="password" autoComplete="new-password" className="[&_input]:text-left" />
          </div>
          {f.confirmPassword && f.password !== f.confirmPassword ? (
            <p className="text-[11px] font-bold text-bad">تکرار رمز عبور با رمز عبور یکسان نیست.</p>
          ) : null}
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
          <Button onClick={() => void add()} disabled={!canSubmit} className="gap-2">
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
  const [page, setPage] = useState(0);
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
    () => (needle ? users.filter((u) => displayNameOf(u).includes(needle) || u.email.includes(needle) || u.phone.includes(needle)) : users),
    [users, needle]
  );
  // مدیران همیشه بالا، بعد ویرایشگرها، بعد اعضای ویژه، بعد کاربران — ترتیب درون هر گروه مثل قبل (تازه‌ترین اول)
  const ROLE_ORDER: Record<string, number> = { admin: 0, editor: 1, special: 2, member: 3 };
  const sorted = useMemo(
    () => [...filtered].sort((a, b) => (ROLE_ORDER[a.role] ?? 9) - (ROLE_ORDER[b.role] ?? 9)),
    [filtered]
  );
  const PAGE_SIZE = 8;
  const pageCount = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageRows = sorted.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  const removeUser = async (u: UserRow) => {
    setBusyId(u.id);
    const res = await adminApi(`/api/admin/users?id=${encodeURIComponent(u.id)}`, { method: "DELETE" });
    setBusyId(null);
    if (!res) return;
    toast.success(`حساب «${displayNameOf(u)}» حذف شد.`);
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
            <Input value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} placeholder="جستجوی نام، ایمیل یا موبایل…" className="h-9 pr-10 text-sm" aria-label="جستجوی کاربر" />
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
          {pageRows.map((u) => {
            const isMe = me?.id === u.id;
            return (
              <div key={u.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-card p-3 shadow-card sm:flex-nowrap">
                {u.avatar ? (
                  <img src={previewSrc(u.avatar)} alt="" className="size-10 shrink-0 rounded-full border border-line object-cover" />
                ) : (
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-forest-tint text-[13px] font-bold text-forest-ink">
                    {displayNameOf(u).trim().charAt(0) || "؟"}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 truncate text-[13px] text-forest-ink">
                    {displayNameOf(u)}
                    {u.isActive === false ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-bad-tint px-2.5 py-0.5 text-[11px] font-bold text-bad">
                        <Ban className="size-3" />
                        غیرفعال
                      </span>
                    ) : null}
                    <span className={roleChip(u.role)}>
                      {u.role === "admin" ? <ShieldCheck className="size-3" /> : null}
                      {u.role === "special" ? <Star className="size-3" /> : null}
                      {roleFa(u.role)}
                    </span>
                    <span className="text-[10px] font-medium text-smoke">
                      عضو از {faDateParts(String(u.createdAt).slice(0, 10))?.yearLabel ?? "—"}
                    </span>
                    {u.label ? <LabelChip label={u.label} color={u.labelColor} /> : null}
                    {isMe ? <span className="rounded-full bg-sun/20 px-2 py-0.5 text-[10px] font-bold text-[#8a5f0a]">شما</span> : null}
                  </p>
                  {u.teamRole ? (
                    <p className="mt-0.5 truncate text-[11px] text-forest-ink">{u.teamRole}</p>
                  ) : null}
                  <p className="mt-1 truncate text-[11px] text-smoke">
                    {u.email || "—"}
                    {u.phone ? ` · ${u.phone}` : ""}
                    {u.hasPassword ? "" : " · بدون رمز"}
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
                        message={`حساب «${displayNameOf(u)}» برای همیشه حذف می‌شود. این عمل قابل بازگشت نیست. مطمئنید؟`}
                      />
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="rounded-2xl border border-line bg-card shadow-card">
        <AdminPager page={safePage} pageCount={pageCount} total={filtered.length} unit="کاربر" onPage={setPage} />
      </div>

      {editing ? (
        <UserEditor
          key={editing.id}
          form={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void qc.invalidateQueries({ queryKey: ["admin-users"] });
            // برچسب کاربر = نقش سرپرست برنامه — کش‌های عمومی هم تازه شوند
            void qc.invalidateQueries({ queryKey: ["programs"] });
            void qc.invalidateQueries({ queryKey: ["bookings"] });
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
