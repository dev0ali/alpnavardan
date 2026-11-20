"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CalendarClock, Download, KeyRound, Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Field, SectionCard, useExclusiveOpen } from "@/components/admin/admin-ui";
import { BackupSectionsPicker } from "@/components/admin/backup-settings";
import { adminApi } from "@/components/admin/api";
import { formatBackupDateTime, formatBytes } from "@/components/admin/backup-format";
import { cn } from "@/lib/utils";
import { toFa } from "@/lib/fa";

interface Schedule {
  enabled: boolean;
  everyDays: number;
  time: string;
  retention: number;
  /** بخش‌های منتخب بکاپ خودکار — مثل بکاپ دستی (خواستهٔ صاحب سایت) */
  sections: string[];
  lastRunAt: string | null;
  lastStatus: string;
  lastFile: string | null;
}

interface BackupSectionInfo {
  key: string;
  label: string;
  description: string;
  rows: number;
  files: number;
}

interface ScheduleResponse {
  ok: boolean;
  schedule: Schedule;
  nextRunAt: string | null;
  keyConfigured: boolean;
  /** v2 = هش + رمز بازیابی‌پذیر؛ v1 = هش قدیمی (نیازمند ارتقا با تغییر رمز) */
  keyFormat?: "v1" | "v2" | null;
}

export interface AutoBackupFile {
  name: string;
  size: number;
  createdAt: string;
}

export const AUTO_LIST_KEY = ["admin-backup-auto-list"] as const;

/** بکاپ خودکار: زمان‌بندی، نگهداری، فهرست نسخه‌ها و تغییر کلید. */
export function AutoBackupCard() {
  const [open, setOpen] = useExclusiveOpen("settings-backup");
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["admin-backup-schedule"],
    queryFn: () => adminApi<ScheduleResponse>("/api/admin/backup/schedule"),
  });
  const { data: autoList } = useQuery({
    queryKey: AUTO_LIST_KEY,
    queryFn: () => adminApi<{ ok: boolean; items: AutoBackupFile[] }>("/api/admin/backup/auto"),
  });
  // فهرست بخش‌ها — همان کش بکاپ دستی (admin-backup-sections)
  const { data: sectionsData } = useQuery({
    queryKey: ["admin-backup-sections"],
    queryFn: () => adminApi<{ ok: boolean; sections: BackupSectionInfo[] }>("/api/admin/backup"),
  });
  const sections = sectionsData?.sections ?? [];

  const [draft, setDraft] = useState<Schedule | null>(null);
  const [sectionsDraft, setSectionsDraft] = useState<string[] | null>(null);
  const [saving, setSaving] = useState(false);
  const form: Schedule | null = draft ?? data?.schedule ?? null;
  const selectedSections = sectionsDraft ?? form?.sections ?? sections.map((s) => s.key);

  const patch = (p: Partial<Schedule>) => {
    if (form) setDraft({ ...form, ...p });
  };
  const toggleSection = (key: string, on: boolean) => {
    const base = selectedSections;
    setSectionsDraft(on ? [...base.filter((k) => k !== key), key] : base.filter((k) => k !== key));
  };

  const save = async () => {
    if (!form) return;
    if (selectedSections.length === 0) {
      toast.error("حداقل یک بخش برای بکاپ خودکار انتخاب کنید.");
      return;
    }
    setSaving(true);
    const res = await adminApi<ScheduleResponse>("/api/admin/backup/schedule", {
      method: "PUT",
      body: {
        enabled: form.enabled,
        everyDays: Number(form.everyDays),
        time: form.time,
        retention: Number(form.retention),
        sections: selectedSections,
      },
    });
    setSaving(false);
    if (res?.ok) {
      setDraft(null);
      setSectionsDraft(null);
      qc.setQueryData(["admin-backup-schedule"], res);
      toast.success("تنظیمات بکاپ خودکار ذخیره شد.", {
        description:
          selectedSections.length >= sections.length && sections.length > 0
            ? "هر بار از کل سایت بکاپ گرفته می‌شود."
            : `هر بار فقط از ${toFa(selectedSections.length)} بخش انتخابی بکاپ گرفته می‌شود.`,
      });
    }
  };

  if (isLoading || !form)
    return (
      <SectionCard
        title="بکاپ خودکار"
        desc="زمان‌بندی ذخیره خودکار در پوشه سرور"
        icon={CalendarClock}
        onHeaderToggle={() => setOpen((v) => !v)}
        headerExpanded={open}
      >
        <p className="text-xs text-smoke">در حال بارگذاری…</p>
      </SectionCard>
    );

  const dirty = draft !== null || sectionsDraft !== null;
  const files = autoList?.items ?? [];

  return (
    <SectionCard
      title="بکاپ خودکار"
      desc="زمان‌بندی، نگهداری نسخه‌ها و تغییر کلید"
      icon={CalendarClock}
      onHeaderToggle={() => setOpen((v) => !v)}
      headerExpanded={open}
      action={
        <label
          className="flex items-center gap-2 text-xs font-bold text-forest-ink"
          onClick={(e) => e.stopPropagation()}
        >
          {form.enabled ? "روشن" : "خاموش"}
          <Switch checked={form.enabled} onCheckedChange={(v) => patch({ enabled: v })} />
        </label>
      }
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
        پیش‌فرض خاموش است. وقتی روشن شود، بخش‌های انتخابی در زمان مقرر گرفته و در پوشهٔ سرور ذخیره می‌شود —
        مثل بکاپ دستی می‌توانید بخش‌ها را تعیین کنید (پیش‌فرض: کل سایت).
      </p>

      {!data?.keyConfigured && (
        <p className="rounded-xl bg-sun-tint px-3 py-2 text-[11px] text-sun-deep">
          رمز بکاپ خودکار هنوز تنظیم نشده است. پیش از روشن کردن، رمز را از بخش «تغییر رمز بکاپ خودکار» تعیین کنید.
        </p>
      )}

      {data?.keyConfigured && data.keyFormat === "v1" && (
        <p className="rounded-xl bg-sun-tint px-3 py-2 text-[11px] leading-5 text-sun-deep">
          کلید ذخیره‌شده از نسل قدیمی است (فقط هش). یک‌بار رمز را از بخش «تغییر رمز بکاپ خودکار» عوض کنید تا به فرمت جدید
          ارتقا یابد و بکاپ‌های خودکار تازه با «رمز» قفل شوند — یعنی حتی با حذف <span dir="ltr">BACKUP_KEY</span> از
          <span dir="ltr"> .env</span>، با رمزِ درست در ریستور باز شوند.
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="هر چند روز یک‌بار" hint="بین ۱ تا ۳۰ روز">
          <Input
            type="number"
            min={1}
            max={30}
            value={form.everyDays}
            onChange={(e) => patch({ everyDays: Number(e.target.value) })}
          />
        </Field>
        <Field label="ساعت اجرا" hint="ساعت محلی سرور">
          <Input type="time" dir="ltr" value={form.time} onChange={(e) => patch({ time: e.target.value })} />
        </Field>
        <Field label="حداکثر تعداد نسخه" hint="قدیمی‌ترها خودکار حذف می‌شوند">
          <Input
            type="number"
            min={1}
            max={5}
            value={form.retention}
            onChange={(e) => patch({ retention: Number(e.target.value) })}
          />
        </Field>
      </div>

      {/* بخش‌های بکاپ خودکار — کشویی و پیش‌فرض بسته (مثل بکاپ دستی) */}
      {sections.length > 0 ? (
        <BackupSectionsPicker
          sections={sections}
          selected={selectedSections}
          onToggle={toggleSection}
          onSelectAll={() => setSectionsDraft(sections.map((s) => s.key))}
          onSelectNone={() => setSectionsDraft([])}
        />
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] text-smoke">
        <p>
          اجرای بعدی: <span className="font-bold text-forest-ink">{data?.nextRunAt ? formatBackupDateTime(data.nextRunAt) : "—"}</span>
        </p>
        <p>
          آخرین اجرا: {formatBackupDateTime(form.lastRunAt)}
          {form.lastStatus && <span className="mr-1 font-bold">({form.lastStatus})</span>}
        </p>
      </div>

      <div className="flex justify-end">
        <Button size="sm" className="bg-forest hover:bg-forest-deep" disabled={!dirty || saving} onClick={() => void save()}>
          {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
          ذخیره زمان‌بندی
        </Button>
      </div>

      <div className="space-y-2 border-t border-line pt-4">
        <p className="text-xs font-bold text-forest-ink">بکاپ‌های خودکار ذخیره‌شده ({toFa(files.length)})</p>
        {files.length === 0 ? (
          <p className="text-[11px] text-smoke">هنوز بکاپ خودکاری گرفته نشده است.</p>
        ) : (
          <ul className="divide-y divide-line rounded-xl border border-line">
            {files.map((f) => (
              <li key={f.name} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[12px]">
                <span className="min-w-0">
                  <span dir="ltr" className="block truncate font-bold text-forest-ink">
                    {f.name}
                  </span>
                  <span className="text-[11px] text-smoke">
                    {formatBackupDateTime(f.createdAt)} · {formatBytes(f.size)}
                  </span>
                </span>
                <a
                  href={`/api/admin/backup/auto/${encodeURIComponent(f.name)}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1 text-[11px] font-bold text-forest-ink hover:bg-sand/60"
                >
                  <Download className="size-3.5" />
                  دانلود
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ChangeKeyForm keyConfigured={!!data?.keyConfigured} />
          </div>
        </div>
      </div>
    </SectionCard>
  );
}

function ChangeKeyForm({ keyConfigured }: { keyConfigured: boolean }) {
  const [adminPassword, setAdminPassword] = useState("");
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);

  const canSubmit =
    !busy && adminPassword.length > 0 && next.length >= 10 && next === confirm && (!keyConfigured || current.length > 0);

  const submit = async () => {
    setBusy(true);
    const res = await adminApi<{ ok: boolean; warning?: string }>("/api/admin/backup/key", {
      method: "PUT",
      body: {
        adminPassword,
        currentBackupPassword: current,
        newBackupPassword: next,
        confirmBackupPassword: confirm,
      },
    });
    setBusy(false);
    if (res?.ok) {
      toast.success("رمز بکاپ خودکار تغییر کرد.", { description: res.warning });
      setAdminPassword("");
      setCurrent("");
      setNext("");
      setConfirm("");
    }
  };

  return (
    <details className="rounded-xl border border-line bg-sand/30 p-3">
      <summary className="flex cursor-pointer items-center gap-1.5 text-xs font-bold text-forest-ink">
        <KeyRound className="size-3.5" />
        تغییر رمز بکاپ خودکار
      </summary>
      <div className="mt-3 space-y-3">
        <p className="text-[11px] leading-5 text-smoke">
          پیش‌فرض هیچ رمزی روی سرور نیست و متغیر <span dir="ltr">BACKUP_KEY</span> در
          <span dir="ltr"> .env</span> ساخته نمی‌شود؛ همین‌جا که رمز تعیین کنید ساخته می‌شود. بکاپ‌های خودکار با همین
          «رمز» قفل می‌شوند — حتی اگر روزی <span dir="ltr">BACKUP_KEY</span> حذف شود، در ریستور با وارد کردن همین رمز باز
          می‌شوند و رمز غلط خطای رمز عبور می‌دهد. بکاپ‌های قدیمی‌تر فقط با رمزِ زمانِ ساخت‌شان باز می‌شوند.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {keyConfigured && (
            <Field label="رمز فعلی بکاپ خودکار">
              <Input type="password" dir="ltr" autoComplete="off" value={current} onChange={(e) => setCurrent(e.target.value)} />
            </Field>
          )}
          <Field label="رمز حساب مدیر">
            <Input type="password" autoComplete="current-password" value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} />
          </Field>
          <Field label="رمز جدید بکاپ خودکار" hint="حداقل ۱۰ نویسه">
            <Input type="password" dir="ltr" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
          </Field>
          <Field label="تکرار رمز جدید">
            <Input type="password" dir="ltr" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </Field>
        </div>
        <div className="flex justify-end">
          <Button size="sm" variant="outline" disabled={!canSubmit} onClick={() => void submit()}>
            {busy && <Loader2 className="size-4 animate-spin" />}
            تغییر رمز
          </Button>
        </div>
      </div>
    </details>
  );
}
