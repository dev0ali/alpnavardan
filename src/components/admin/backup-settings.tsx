"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, ChevronDown, Download, HardDriveDownload, ListChecks, Loader2, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { AdminLoading, Field, SectionCard, useExclusiveOpen } from "@/components/admin/admin-ui";
import { cn } from "@/lib/utils";
import { adminApi } from "@/components/admin/api";
import { AutoBackupCard } from "@/components/admin/backup-auto";
import { RestoreCard } from "@/components/admin/backup-restore";
import { toFa } from "@/lib/fa";

interface BackupSectionInfo {
  key: string;
  label: string;
  description: string;
  rows: number;
  files: number;
}

const BACKUP_PASSWORD_MIN = 10;

/** تب «پشتیبانی و بازیابی»: بکاپ دستی، بکاپ خودکار و ریستور. */
export function BackupSettingsTab() {
  return (
    <div className="space-y-6">
      <ManualBackupCard />
      <AutoBackupCard />
      <RestoreCard />
    </div>
  );
}

/** انتخاب بخش‌های بکاپ — کشویی و پیش‌فرض بسته (خواستهٔ صاحب سایت)؛ مشترک بین بکاپ دستی و خودکار. */
export function BackupSectionsPicker({
  sections,
  selected,
  onToggle,
  onSelectAll,
  onSelectNone,
}: {
  sections: BackupSectionInfo[];
  selected: string[];
  onToggle: (key: string, on: boolean) => void;
  onSelectAll: () => void;
  onSelectNone: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-sand/30">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        title={open ? "بستن فهرست بخش‌ها" : "باز کردن فهرست بخش‌ها"}
        className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5"
      >
        <span className="flex items-center gap-1.5 text-xs font-bold text-forest-ink">
          <ListChecks className="size-4 text-forest" />
          بخش‌های بکاپ
        </span>
        <span className="flex items-center gap-2">
          <span className="text-[11px] text-smoke">
            {toFa(selected.length)} از {toFa(sections.length)} بخش انتخاب شده
          </span>
          <ChevronDown className={cn("size-4 shrink-0 text-smoke transition-transform duration-300", open && "rotate-180")} />
        </span>
      </button>
      <div
        className={cn(
          "grid transition-all duration-300",
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
        )}
      >
        <div className="overflow-hidden">
          <div className="space-y-2 border-t border-line px-3.5 py-3">
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={onSelectAll}>
                انتخاب همه
              </Button>
              <Button variant="outline" size="sm" onClick={onSelectNone}>
                هیچ‌کدام
              </Button>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {sections.map((s) => (
                <label
                  key={s.key}
                  className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-card px-3.5 py-3 hover:bg-sand/40"
                >
                  <Checkbox
                    className="mt-0.5"
                    checked={selected.includes(s.key)}
                    onCheckedChange={(v) => onToggle(s.key, v === true)}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-extrabold text-forest-ink">{s.label}</span>
                    <span className="block text-[11px] leading-5 text-smoke">{s.description}</span>
                    <span className="mt-1 block text-[11px] text-smoke">
                      {toFa(s.rows)} رکورد
                      {s.files > 0 ? ` · ${toFa(s.files)} فایل` : ""}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** بکاپ دستی: دانلود فایل .alpbak رمزگذاری‌شده برای کل سایت یا بخش‌های انتخابی. */
function ManualBackupCard() {
  const [open, setOpen] = useExclusiveOpen("settings-backup");
  const { data, isLoading } = useQuery({
    queryKey: ["admin-backup-sections"],
    queryFn: () => adminApi<{ ok: boolean; sections: BackupSectionInfo[] }>("/api/admin/backup"),
  });
  const sections = data?.sections ?? [];
  const [picked, setPicked] = useState<string[] | null>(null);
  const selected = picked ?? sections.map((s) => s.key);

  const [adminPassword, setAdminPassword] = useState("");
  const [backupPassword, setBackupPassword] = useState("");
  const [backupConfirm, setBackupConfirm] = useState("");
  const [busy, setBusy] = useState(false);

  const toggle = (key: string, on: boolean) => {
    const base = picked ?? sections.map((s) => s.key);
    setPicked(on ? [...base.filter((k) => k !== key), key] : base.filter((k) => k !== key));
  };

  const passwordsOk =
    backupPassword.length >= BACKUP_PASSWORD_MIN && backupPassword === backupConfirm && adminPassword.length > 0;
  const canDownload = passwordsOk && selected.length > 0 && !busy;

  const download = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminPassword, backupPassword, sections: selected }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => null)) as { error?: string } | null;
        toast.error(err?.error ?? "ساخت بکاپ ناموفق بود.");
        return;
      }
      const blob = await res.blob();
      const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? "backup.alpbak";
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success("بکاپ آماده و دانلود شد.", { description: name });
      setAdminPassword("");
      setBackupPassword("");
      setBackupConfirm("");
    } catch {
      toast.error("ارتباط با سرور برقرار نشد.");
    } finally {
      setBusy(false);
    }
  };

  if (isLoading)
    return (
      <SectionCard
        title="بکاپ دستی"
        desc="دانلود فایل رمزگذاری‌شده برای کل سایت یا بخش‌های انتخابی"
        icon={HardDriveDownload}
        onHeaderToggle={() => setOpen((v) => !v)}
        headerExpanded={open}
      >
        <AdminLoading />
      </SectionCard>
    );

  return (
    <SectionCard
      title="بکاپ دستی"
      desc="فایل را با رمزی که خودتان تعیین می‌کنید دانلود کنید"
      icon={HardDriveDownload}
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
          <div className="space-y-5 pt-1">

      <div className="flex gap-2.5 rounded-xl border border-sun/40 bg-sun-tint px-3.5 py-3 text-[12px] leading-6 text-sun-deep">
        <AlertTriangle className="mt-1 size-4 shrink-0" />
        <p>
          فایل بکاپ شامل اطلاعات شخصی اعضا، مدارک هویتی و هش رمز عبور است. فایل را روی سیستم امن نگه دارید و رمز بکاپ را جدا
          از فایل ذخیره کنید؛ بدون آن بازیابی ممکن نیست. فایل <span dir="ltr">.env</span> در بکاپ نیست.
        </p>
      </div>

      <BackupSectionsPicker
        sections={sections}
        selected={selected}
        onToggle={toggle}
        onSelectAll={() => setPicked(sections.map((s) => s.key))}
        onSelectNone={() => setPicked([])}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="رمز حساب مدیر" hint="برای تأیید هویت شما وارد کنید.">
          <Input type="password" autoComplete="current-password" value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} />
        </Field>
        <span className="hidden sm:block" />
        <Field label="رمز بکاپ" hint={`حداقل ${toFa(BACKUP_PASSWORD_MIN)} نویسه. هنگام بازیابی لازم است.`}>
          <Input type="password" autoComplete="new-password" dir="ltr" value={backupPassword} onChange={(e) => setBackupPassword(e.target.value)} />
        </Field>
        <Field label="تکرار رمز بکاپ">
          <Input type="password" autoComplete="new-password" dir="ltr" value={backupConfirm} onChange={(e) => setBackupConfirm(e.target.value)} />
        </Field>
      </div>

      {backupConfirm && backupPassword !== backupConfirm && (
        <p className="text-[11px] text-red-700">رمز بکاپ و تکرار آن یکسان نیستند.</p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <p className="flex items-center gap-1.5 text-[11px] text-smoke">
          <Lock className="size-3.5" />
          فایل با AES-256-GCM رمزگذاری می‌شود.
        </p>
        <Button className="bg-forest hover:bg-forest-deep" disabled={!canDownload} onClick={() => void download()}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
          {busy ? "در حال ساخت بکاپ…" : "ساخت و دانلود بکاپ"}
        </Button>
      </div>
          </div>
        </div>
      </div>
    </SectionCard>
  );
}
