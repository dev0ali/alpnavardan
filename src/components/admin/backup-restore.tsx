"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, Loader2, RotateCcw, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Field, SectionCard, useExclusiveOpen } from "@/components/admin/admin-ui";
import { cn } from "@/lib/utils";
import { adminApi } from "@/components/admin/api";
import { AUTO_LIST_KEY, type AutoBackupFile } from "@/components/admin/backup-auto";
import { formatBackupDateTime, formatBytes } from "@/components/admin/backup-format";
import { toFa } from "@/lib/fa";

interface SectionInfo {
  key: string;
  label: string;
  description: string;
  rows: number;
  files: number;
}

const CONFIRM_WORD = "بازیابی";
const MAX_BYTES = 300 * 1024 * 1024;

/** ریستور بکاپ: کل سایت یا بخش‌های انتخابی، از فایل آپلودی یا از بکاپ‌های خودکار سرور. */
export function RestoreCard() {
  const [open, setOpen] = useExclusiveOpen("settings-backup");
  const { data: sectionsData } = useQuery({
    queryKey: ["admin-backup-sections"],
    queryFn: () => adminApi<{ ok: boolean; sections: SectionInfo[] }>("/api/admin/backup"),
  });
  const { data: autoData } = useQuery({
    queryKey: AUTO_LIST_KEY,
    queryFn: () => adminApi<{ ok: boolean; items: AutoBackupFile[] }>("/api/admin/backup/auto"),
  });
  const sections = sectionsData?.sections ?? [];
  const autos = autoData?.items ?? [];

  const [source, setSource] = useState<"file" | "auto">("file");
  const [file, setFile] = useState<File | null>(null);
  const [autoName, setAutoName] = useState("");
  const [picked, setPicked] = useState<string[] | null>(null);
  const [backupPassword, setBackupPassword] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [mediaSync, setMediaSync] = useState<{ added: number; removed: number } | null>(null);

  const selected = picked ?? sections.map((s) => s.key);
  const toggle = (key: string, on: boolean) => {
    const base = picked ?? sections.map((s) => s.key);
    setPicked(on ? [...base.filter((k) => k !== key), key] : base.filter((k) => k !== key));
  };

  const hasSource = source === "file" ? !!file : !!autoName;
  const fileTooBig = !!file && file.size > MAX_BYTES;
  const canSubmit =
    !busy &&
    hasSource &&
    !fileTooBig &&
    selected.length > 0 &&
    backupPassword.length > 0 &&
    adminPassword.length > 0 &&
    confirm === CONFIRM_WORD;

  const restore = async () => {
    setBusy(true);
    try {
      const form = new FormData();
      if (source === "file" && file) form.set("file", file);
      if (source === "auto") form.set("autoName", autoName);
      form.set("backupPassword", backupPassword);
      form.set("adminPassword", adminPassword);
      form.set("sections", JSON.stringify(selected));
      form.set("confirm", confirm);
      const res = await fetch("/api/admin/backup/restore", { method: "POST", body: form });
      const json = (await res.json().catch(() => null)) as
        | { ok?: boolean; error?: string; safetyFile?: string; files?: number; mediaSync?: { added: number; removed: number } }
        | null;
      if (!res.ok || !json?.ok) {
        toast.error(json?.error ?? "ریستور ناموفق بود.");
        return;
      }
      setDone(json.safetyFile ?? "");
      setMediaSync(json.mediaSync ?? null);
      toast.success("ریستور با موفقیت انجام شد.", { description: "صفحه تا چند ثانیه دیگر بارگذاری می‌شود." });
      setBackupPassword("");
      setAdminPassword("");
      setConfirm("");
      setTimeout(() => window.location.reload(), 3000);
    } catch {
      toast.error("ارتباط با سرور برقرار نشد. وضعیت سایت را بررسی کنید.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SectionCard
      title="ریستور (بازیابی)"
      desc="جایگزینی داده‌های بخش‌های انتخابی با بکاپ — با بکاپ ایمنی خودکار"
      icon={RotateCcw}
      onHeaderToggle={() => setOpen((v) => !v)}
      headerExpanded={open}
    >
      <div
        className={cn(
          "grid transition-all duration-300",
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
        )}
      >
        <div className="overflow-hidden">
          <div className="space-y-4 pt-1">
      <p className="text-[11px] leading-5 text-smoke">
        داده‌های بخش‌های انتخابی با بکاپ جایگزین می‌شوند. پیش از ریستور، وضعیت فعلی به‌صورت خودکار در
        <span dir="ltr"> db/pre-restore </span>
        ذخیره می‌شود و در صورت خطا به‌طور خودکار برمی‌گردد.
      </p>

      <div className="flex gap-2 rounded-xl bg-red-50 px-3.5 py-3 text-[12px] leading-6 text-red-800">
        <AlertTriangle className="mt-1 size-4 shrink-0" />
        <p>
          در حین ریستور سایت برای بازدیدکنندگان در حالت تعمیر است و بعد از پایان، صفحه بارگذاری مجدد می‌شود. اگر نشست شما
          با تغییر کاربران بی‌اعتبار شد، دوباره وارد شوید.
        </p>
      </div>

      <div className="flex gap-2">
        <Button size="sm" variant={source === "file" ? "default" : "outline"} onClick={() => setSource("file")}>
          <Upload className="size-4" />
          فایل از دستگاه
        </Button>
        <Button size="sm" variant={source === "auto" ? "default" : "outline"} onClick={() => setSource("auto")}>
          بکاپ خودکار سرور
        </Button>
      </div>

      {source === "file" ? (
        <Field label="فایل بکاپ (.alpbak)" hint={fileTooBig ? "حجم فایل بیش از ۳۰۰ مگابایت است." : undefined}>
          <Input type="file" accept=".alpbak" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </Field>
      ) : (
        <Field label="انتخاب بکاپ خودکار">
          {autos.length === 0 ? (
            <p className="text-[11px] text-smoke">بکاپ خودکاری روی سرور نیست.</p>
          ) : (
            <select
              dir="ltr"
              className="h-9 rounded-md border border-line bg-card px-2 text-[12px]"
              value={autoName}
              onChange={(e) => setAutoName(e.target.value)}
            >
              <option value="">— انتخاب کنید —</option>
              {autos.map((a) => (
                <option key={a.name} value={a.name}>
                  {a.name} — {formatBackupDateTime(a.createdAt)} ({formatBytes(a.size)})
                </option>
              ))}
            </select>
          )}
        </Field>
      )}

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-xs font-bold text-forest-ink">بخش‌هایی که ریستور می‌شوند</p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setPicked(sections.map((s) => s.key))}>
              همه
            </Button>
            <Button variant="outline" size="sm" onClick={() => setPicked([])}>
              هیچ‌کدام
            </Button>
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {sections.map((s) => (
            <label
              key={s.key}
              className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-line px-3 py-2 text-[12px] hover:bg-sand/40"
            >
              <Checkbox checked={selected.includes(s.key)} onCheckedChange={(v) => toggle(s.key, v === true)} />
              <span className="font-bold text-forest-ink">{s.label}</span>
              <span className="mr-auto text-[11px] text-smoke">{toFa(s.rows)} رکورد</span>
            </label>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="رمز بکاپ"
          hint="همان رمزی که هنگام ساخت بکاپ وارد شد — برای بکاپ خودکار: رمز بکاپ خودکار (حتی اگر BACKUP_KEY از .env حذف شده باشد)"
        >
          <Input type="password" dir="ltr" autoComplete="off" value={backupPassword} onChange={(e) => setBackupPassword(e.target.value)} />
        </Field>
        <Field label="رمز حساب مدیر">
          <Input type="password" autoComplete="current-password" value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} />
        </Field>
      </div>

      <Field label={`برای تأیید، عبارت «${CONFIRM_WORD}» را بنویسید`}>
        <Input value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </Field>

      {done !== null && (
        <p className="rounded-xl bg-forest-tint px-3 py-2 text-[12px] text-forest-ink">
          ریستور انجام شد. بکاپ ایمنی از وضعیت قبل: <span dir="ltr">{done || "—"}</span>
        </p>
      )}

      {done !== null && mediaSync ? (
        <p className="rounded-xl bg-sun-tint px-3 py-2 text-[12px] text-sun-deep">
          کتابخانهٔ رسانه‌ها بعد از ریستور با فایل‌های دیسک همگام شد — {toFa(mediaSync.added)} تصویر بی‌رکورد ثبت و{" "}
          {toFa(mediaSync.removed)} رکورد بدون فایل حذف شد.
        </p>
      ) : null}

      <div className="flex justify-end border-t border-line pt-4">
        <Button className="bg-red-700 hover:bg-red-800" disabled={!canSubmit} onClick={() => void restore()}>
          {busy && <Loader2 className="size-4 animate-spin" />}
          {busy ? "در حال ریستور…" : "شروع ریستور"}
        </Button>
      </div>
          </div>
        </div>
      </div>
    </SectionCard>
  );
}
