"use client";

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Loader2, Search, ShieldCheck, UserCog, UserPlus } from "lucide-react";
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
import { AdminLoading, DeleteButton, EmptyHint, Field, SectionCard, TextField } from "@/components/admin/admin-ui";
import { adminApi } from "@/components/admin/api";
import { useAuth } from "@/lib/admin-auth-client";
import { ROLE_FA, type PanelRole } from "@/lib/roles";
import { toFa } from "@/lib/fa";
import { cn } from "@/lib/utils";

/**
 * بخش «کاربران» — فقط مدیر سایت (سمت سرور guardAdmin):
 * فهرست حساب‌ها، تعیین سطح دسترسی (مدیر/ویرایشگر/عضو)، ساخت حساب پنلی،
 * بازنشانی رمز و حذف حساب. حسابِ خودِ کاربر جاری قابل تنزل/حذف نیست
 * و سرور اجازه حذف آخرین مدیر را نمی‌دهد.
 */

interface UserRow {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: string;
  avatar: string;
  plan: string;
  trackingCode: string;
  createdAt: string;
  hasPassword: boolean;
}

const ROLE_OPTIONS: { value: PanelRole; label: string; hint: string }[] = [
  { value: "admin", label: "مدیر", hint: "دسترسی کامل پنل + کاربران و تنظیمات" },
  { value: "editor", label: "ویرایشگر", hint: "محتوای پنل — بدون کاربران/تنظیمات" },
  { value: "member", label: "عضو عادی", hint: "بدون دسترسی به پنل" },
];

const roleFa = (r: string) => ROLE_FA[r as PanelRole] ?? "عضو عادی";

const roleChip = (r: string) =>
  cn(
    "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold",
    r === "admin" && "bg-forest-tint text-forest-ink",
    r === "editor" && "bg-lake-tint text-lake",
    r !== "admin" && r !== "editor" && "bg-sand text-smoke"
  );

function RoleSelect({ value, disabled, onChange }: { value: string; disabled?: boolean; onChange: (r: PanelRole) => void }) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as PanelRole)} disabled={disabled}>
      <SelectTrigger className="h-8 w-32 bg-card text-xs" aria-label="سطح دسترسی">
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
  );
}

export function UsersSection() {
  const qc = useQueryClient();
  const me = useAuth((s) => s.user);
  const [q, setQ] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pwTarget, setPwTarget] = useState<UserRow | null>(null);
  const [pwValue, setPwValue] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [addForm, setAddForm] = useState({ fullName: "", email: "", phone: "", password: "", role: "editor" as PanelRole });
  const [adding, setAdding] = useState(false);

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

  const changeRole = async (u: UserRow, role: PanelRole) => {
    if (role === u.role) return;
    setBusyId(u.id);
    const res = await adminApi("/api/admin/users", { method: "PUT", body: { id: u.id, role } });
    setBusyId(null);
    if (!res) {
      void qc.invalidateQueries({ queryKey: ["admin-users"] });
      return;
    }
    toast.success(`سطح دسترسی «${u.fullName}» به ${roleFa(role)} تغییر کرد.`);
    void qc.invalidateQueries({ queryKey: ["admin-users"] });
  };

  const resetPassword = async () => {
    if (!pwTarget) return;
    if (pwValue.length < 6) {
      toast.error("رمز عبور باید دست‌کم ۶ نویسه باشد.");
      return;
    }
    setBusyId(pwTarget.id);
    const res = await adminApi("/api/admin/users", { method: "PUT", body: { id: pwTarget.id, password: pwValue } });
    setBusyId(null);
    if (!res) return;
    toast.success(`رمز عبور «${pwTarget.fullName}» بازنشانی شد.`);
    setPwTarget(null);
    setPwValue("");
    void qc.invalidateQueries({ queryKey: ["admin-users"] });
  };

  const addUser = async () => {
    setAdding(true);
    const res = await adminApi("/api/admin/users", { method: "POST", body: addForm });
    setAdding(false);
    if (!res) return;
    toast.success(`حساب «${addForm.fullName.trim()}» ساخته شد.`);
    setAddOpen(false);
    setAddForm({ fullName: "", email: "", phone: "", password: "", role: "editor" });
    void qc.invalidateQueries({ queryKey: ["admin-users"] });
  };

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
        desc="تعیین نقش کاربران — مدیر: دسترسی کامل پنل · ویرایشگر: فقط محتوا · عضو عادی: بدون پنل"
        icon={UserCog}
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
                    {isMe ? <span className="rounded-full bg-sun/20 px-2 py-0.5 text-[10px] font-bold text-[#8a5f0a]">شما</span> : null}
                  </p>
                  <p className="truncate text-xs text-smoke">
                    {u.email || "—"}
                    {u.phone ? ` · ${u.phone}` : ""}
                    {u.plan ? ` · طرح ${u.plan}` : ""}
                    {u.hasPassword ? "" : " · بدون رمز (ورود با کد نمایشی)"}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <RoleSelect
                    value={u.role}
                    disabled={busyId === u.id || isMe}
                    onChange={(r) => void changeRole(u, r)}
                  />
                  <Button variant="outline" size="sm" className="gap-1.5" onClick={() => { setPwTarget(u); setPwValue(""); }} title="تنظیم رمز عبور">
                    <KeyRound className="size-3.5" />
                    رمز
                  </Button>
                  {isMe ? null : (
                    busyId === u.id ? (
                      <Loader2 className="size-4 animate-spin text-smoke" aria-label="در حال ثبت" />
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

      {/* بازنشانی رمز */}
      <Dialog open={!!pwTarget} onOpenChange={(o) => !o && setPwTarget(null)}>
        <DialogContent dir="rtl" className="max-w-[420px]">
          <DialogHeader className="text-right">
            <DialogTitle className="text-forest-ink">تنظیم رمز عبور — {pwTarget?.fullName}</DialogTitle>
            <DialogDescription>رمز دست‌کم ۶ نویسه؛ حساب با همان رمز از صفحه ورود سایت وارد می‌شود.</DialogDescription>
          </DialogHeader>
          <Field label="رمز عبور جدید">
            <Input type="text" dir="ltr" className="text-left" value={pwValue} onChange={(e) => setPwValue(e.target.value)} placeholder="••••••••" autoComplete="off" />
          </Field>
          <DialogFooter className="gap-2 sm:justify-start">
            <Button onClick={() => void resetPassword()} disabled={busyId === pwTarget?.id || pwValue.length < 6} className="gap-2">
              {busyId === pwTarget?.id ? <Loader2 className="size-4 animate-spin" /> : <KeyRound className="size-4" />}
              ثبت رمز
            </Button>
            <Button variant="ghost" onClick={() => setPwTarget(null)}>انصراف</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* کاربر جدید */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent dir="rtl" className="max-w-[460px]">
          <DialogHeader className="text-right">
            <DialogTitle className="text-forest-ink">ساخت حساب کاربری</DialogTitle>
            <DialogDescription>برای همکاران پنلی، نقش «ویرایشگر» یا «مدیر» انتخاب کنید.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <TextField label="نام و نام خانوادگی" value={addForm.fullName} onChange={(v) => setAddForm((f) => ({ ...f, fullName: v }))} placeholder="مثلاً سارا محمدی" />
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField label="ایمیل (اختیاری)" value={addForm.email} onChange={(v) => setAddForm((f) => ({ ...f, email: v }))} placeholder="name@example.com" className="[&_input]:text-left" />
              <TextField label="موبایل (اختیاری)" value={addForm.phone} onChange={(v) => setAddForm((f) => ({ ...f, phone: v }))} placeholder="09123456789" className="[&_input]:text-left" />
            </div>
            <TextField label="رمز عبور (دست‌کم ۶ نویسه)" value={addForm.password} onChange={(v) => setAddForm((f) => ({ ...f, password: v }))} placeholder="••••••••" className="[&_input]:text-left" />
            <Field label="سطح دسترسی">
              <RoleSelect value={addForm.role} onChange={(r) => setAddForm((f) => ({ ...f, role: r }))} />
            </Field>
          </div>
          <DialogFooter className="gap-2 sm:justify-start">
            <Button onClick={() => void addUser()} disabled={adding || addForm.fullName.trim().length < 3 || addForm.password.length < 6 || (!addForm.email.trim() && !addForm.phone.trim())} className="gap-2">
              {adding ? <Loader2 className="size-4 animate-spin" /> : <UserPlus className="size-4" />}
              ساخت حساب
            </Button>
            <Button variant="ghost" onClick={() => setAddOpen(false)}>انصراف</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
