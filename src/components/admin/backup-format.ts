import { faDateParts, toFa } from "@/lib/fa";

/** تاریخ و ساعت محلی به شکل «۵ آبان ۱۴۰۵ ساعت ۰۳:۰۰». */
export function formatBackupDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const pad = (n: number) => String(n).padStart(2, "0");
  const local = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parts = faDateParts(local, d);
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return parts ? `${parts.yearLabel} ساعت ${toFa(time)}` : d.toLocaleString("fa-IR");
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${toFa(n)} بایت`;
  if (n < 1024 * 1024) return `${toFa((n / 1024).toFixed(1))} کیلوبایت`;
  return `${toFa((n / (1024 * 1024)).toFixed(1))} مگابایت`;
}
