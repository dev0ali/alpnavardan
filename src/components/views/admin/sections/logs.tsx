"use client";

/**
 * تب‌های لاگ پنل ادمین (داخل «گزارش فعالیت‌ها»):
 *  ۱) پیامک‌ها — هر SMS ارسالی از هر بخش (تاریخ، متن، مقصد، بخش، فرستنده، وضعیت)
 *  ۲) ایمیل‌ها — مقصد، موضوع، تاریخ، بخش، فرستنده، وضعیت
 *  ۳) هواشناسی کوهستان — فراخوانی‌های کرال mountain-forecast (کش/کرال/خطا)
 *  ۴) ورود و ثبت‌نام — تلاش‌های موفق/ناموفق با IP کلاینت
 *  ۵) بازدیدهای سایت — به فایل مستقل visits-tab/ منتقل شد (نسخهٔ ۴).
 */

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { adminApi } from "@/components/admin/api";
import { toFa } from "@/lib/fa";
import { cn } from "@/lib/utils";

const fmt = new Intl.DateTimeFormat("fa-IR", { dateStyle: "short", timeStyle: "short" });
const fmtDay = new Intl.DateTimeFormat("fa-IR", { day: "numeric", month: "short" });

function when(iso: string): string {
  const d = new Date(iso);
  return Number.isFinite(d.getTime()) ? fmt.format(d) : "—";
}

/** دکمهٔ به‌روزرسانی مشترک همهٔ تب‌ها */
function RefreshBtn({ onClick, loading }: { onClick: () => void; loading: boolean }) {
  return (
    <Button variant="outline" size="sm" onClick={onClick} className="gap-1.5">
      <RefreshCw className={cn("size-4", loading && "animate-spin")} />
      به‌روزرسانی
    </Button>
  );
}

function EmptyState({ text }: { text: string }) {
  return <p className="py-10 text-center text-sm text-smoke">{text}</p>;
}

const HEAD_CLS = "sticky top-0 bg-card text-[11px] text-smoke";
const TR_CLS = "border-b border-line/60 last:border-0 hover:bg-sand/50";

/* ── ۱) پیامک‌ها ── */

interface MessageLogRow {
  id: string;
  channel: string;
  section: string;
  destination: string;
  subject: string;
  body: string;
  actor: string;
  status: string;
  error: string;
  createdAt: string;
}

const MSG_STATUS: Record<string, { label: string; cls: string }> = {
  sent: { label: "ارسال شد", cls: "bg-ok-tint text-ok" },
  failed: { label: "ناموفق", cls: "bg-bad-tint text-bad" },
  skipped: { label: "رد شد", cls: "bg-warn-tint text-warn" },
};

export function SmsLogTab() {
  const { data, isPending, isFetching, refetch } = useQuery({
    queryKey: ["admin-logs", "messages", "sms"],
    queryFn: () => adminApi<{ items: MessageLogRow[] }>("/api/admin/logs?type=messages&channel=sms&take=300"),
    placeholderData: (prev) => prev,
  });
  const rows = Array.isArray(data?.items) ? data.items : [];
  const loading = isPending || isFetching;
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12px] text-smoke">هر پیامکی که از هر بخش سایت ارسال می‌شود با تاریخ، متن، مقصد و بخش فرستنده ثبت می‌شود.</p>
        <RefreshBtn onClick={() => void refetch()} loading={loading} />
      </div>
      {loading && rows.length === 0 ? (
        <EmptyState text="در حال بارگذاری…" />
      ) : rows.length === 0 ? (
        <EmptyState text="هنوز پیامکی ارسال نشده است." />
      ) : (
        <div className="max-h-[560px] overflow-y-auto scrollbar-slim">
          <table className="w-full text-right text-sm">
            <thead className={HEAD_CLS}>
              <tr className="border-b border-line">
                <th className="px-2 py-2.5 font-bold">زمان</th>
                <th className="px-2 py-2.5 font-bold">بخش</th>
                <th className="px-2 py-2.5 font-bold">مقصد</th>
                <th className="px-2 py-2.5 font-bold">متن پیامک</th>
                <th className="px-2 py-2.5 font-bold">فرستنده</th>
                <th className="px-2 py-2.5 font-bold">وضعیت</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const st = MSG_STATUS[r.status] ?? { label: r.status, cls: "bg-forest-tint text-forest-ink" };
                return (
                  <tr key={r.id} className={TR_CLS}>
                    <td className="whitespace-nowrap px-2 py-2.5 text-xs text-smoke tabular-fa" dir="ltr">{when(r.createdAt)}</td>
                    <td className="whitespace-nowrap px-2 py-2.5 text-xs font-bold text-forest-ink">{r.section || "—"}</td>
                    <td className="whitespace-nowrap px-2 py-2.5 text-xs" dir="ltr">{toFa(r.destination)}</td>
                    <td className="max-w-[360px] truncate px-2 py-2.5 text-xs text-smoke" title={r.body}>{r.body || "—"}</td>
                    <td className="whitespace-nowrap px-2 py-2.5 text-xs">{r.actor || "سیستم خودکار"}</td>
                    <td className="px-2 py-2.5">
                      <Badge className={`border-0 ${st.cls}`} variant="secondary" title={r.error || undefined}>{st.label}</Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ── ۲) ایمیل‌ها ── */

export function EmailLogTab() {
  const { data, isPending, isFetching, refetch } = useQuery({
    queryKey: ["admin-logs", "messages", "email"],
    queryFn: () => adminApi<{ items: MessageLogRow[] }>("/api/admin/logs?type=messages&channel=email&take=300"),
    placeholderData: (prev) => prev,
  });
  const rows = Array.isArray(data?.items) ? data.items : [];
  const loading = isPending || isFetching;
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12px] text-smoke">هر ایمیلی که سایت ارسال می‌کند با ایمیل مقصد، موضوع و تاریخ ارسال ثبت می‌شود.</p>
        <RefreshBtn onClick={() => void refetch()} loading={loading} />
      </div>
      {loading && rows.length === 0 ? (
        <EmptyState text="در حال بارگذاری…" />
      ) : rows.length === 0 ? (
        <EmptyState text="هنوز ایمیلی ارسال نشده است." />
      ) : (
        <div className="max-h-[560px] overflow-y-auto scrollbar-slim">
          <table className="w-full text-right text-sm">
            <thead className={HEAD_CLS}>
              <tr className="border-b border-line">
                <th className="px-2 py-2.5 font-bold">زمان</th>
                <th className="px-2 py-2.5 font-bold">بخش</th>
                <th className="px-2 py-2.5 font-bold">ایمیل مقصد</th>
                <th className="px-2 py-2.5 font-bold">موضوع</th>
                <th className="px-2 py-2.5 font-bold">فرستنده</th>
                <th className="px-2 py-2.5 font-bold">وضعیت</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const st = MSG_STATUS[r.status] ?? { label: r.status, cls: "bg-forest-tint text-forest-ink" };
                return (
                  <tr key={r.id} className={TR_CLS}>
                    <td className="whitespace-nowrap px-2 py-2.5 text-xs text-smoke tabular-fa" dir="ltr">{when(r.createdAt)}</td>
                    <td className="whitespace-nowrap px-2 py-2.5 text-xs font-bold text-forest-ink">{r.section || "—"}</td>
                    <td className="max-w-[200px] truncate px-2 py-2.5 text-xs" dir="ltr" title={r.destination}>{r.destination}</td>
                    <td className="max-w-[240px] truncate px-2 py-2.5 text-xs" title={r.subject}>{r.subject || "—"}</td>
                    <td className="whitespace-nowrap px-2 py-2.5 text-xs">{r.actor || "سیستم خودکار"}</td>
                    <td className="px-2 py-2.5">
                      <Badge className={`border-0 ${st.cls}`} variant="secondary" title={r.error || undefined}>{st.label}</Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ── ۳) هواشناسی کوهستان ── */

interface WeatherLogRow {
  id: string;
  url: string;
  peak: string;
  status: string;
  durationMs: number;
  detail: string;
  requestedBy: string;
  createdAt: string;
}

const WEATHER_STATUS: Record<string, { label: string; cls: string }> = {
  ok: { label: "کرال موفق", cls: "bg-ok-tint text-ok" },
  cache: { label: "از کش", cls: "bg-lake-tint text-lake" },
  error: { label: "خطا", cls: "bg-bad-tint text-bad" },
  invalid: { label: "لینک نامعتبر", cls: "bg-warn-tint text-warn" },
  "no-url": { label: "بدون لینک", cls: "bg-warn-tint text-warn" },
};

export function WeatherLogTab() {
  const { data, isPending, isFetching, refetch } = useQuery({
    queryKey: ["admin-logs", "weather"],
    queryFn: () => adminApi<{ items: WeatherLogRow[] }>("/api/admin/logs?type=weather&take=300"),
    placeholderData: (prev) => prev,
  });
  const rows = Array.isArray(data?.items) ? data.items : [];
  const loading = isPending || isFetching;
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12px] text-smoke">فراخوانی‌های وضعیت آب و هوای کوهستان (کرال از mountain-forecast و پاسخ‌های کش) — داده در سرور ذخیره می‌شود.</p>
        <RefreshBtn onClick={() => void refetch()} loading={loading} />
      </div>
      {loading && rows.length === 0 ? (
        <EmptyState text="در حال بارگذاری…" />
      ) : rows.length === 0 ? (
        <EmptyState text="هنوز فراخوانی ثبت نشده است." />
      ) : (
        <div className="max-h-[560px] overflow-y-auto scrollbar-slim">
          <table className="w-full text-right text-sm">
            <thead className={HEAD_CLS}>
              <tr className="border-b border-line">
                <th className="px-2 py-2.5 font-bold">زمان</th>
                <th className="px-2 py-2.5 font-bold">نتیجه</th>
                <th className="px-2 py-2.5 font-bold">قله/برنامه</th>
                <th className="px-2 py-2.5 font-bold">منبع</th>
                <th className="px-2 py-2.5 font-bold">مدت</th>
                <th className="px-2 py-2.5 font-bold">درخواست‌کننده</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const st = WEATHER_STATUS[r.status] ?? { label: r.status, cls: "bg-bad-tint text-bad" };
                return (
                  <tr key={r.id} className={TR_CLS}>
                    <td className="whitespace-nowrap px-2 py-2.5 text-xs text-smoke tabular-fa" dir="ltr">{when(r.createdAt)}</td>
                    <td className="px-2 py-2.5">
                      <Badge className={`border-0 ${st.cls}`} variant="secondary" title={r.detail || undefined}>{st.label}</Badge>
                    </td>
                    <td className="max-w-[140px] truncate px-2 py-2.5 text-xs font-bold text-forest-ink" title={r.peak}>{r.peak || "—"}</td>
                    <td className="max-w-[240px] truncate px-2 py-2.5 text-xs text-smoke" dir="ltr" title={r.url}>{r.url || "—"}</td>
                    <td className="whitespace-nowrap px-2 py-2.5 text-xs tabular-fa">{toFa(r.durationMs)} م‌ث</td>
                    <td className="whitespace-nowrap px-2 py-2.5 text-xs">{r.requestedBy || "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ── ۴) ورود و ثبت‌نام ── */

interface AuthLogRow {
  id: string;
  event: string;
  method: string;
  username: string;
  success: boolean;
  reason: string;
  ip: string;
  userAgent: string;
  role: string;
  createdAt: string;
}

const AUTH_EVENT: Record<string, string> = {
  login: "ورود با رمز",
  register: "ثبت‌نام",
  "register-code": "کد ثبت‌نام",
  "otp-request": "درخواست کد",
  "otp-verify": "تایید کد",
  "totp-setup": "فعال‌سازی کد آفلاین",
  "totp-confirm": "تایید کد آفلاین",
  "totp-disable": "حذف کد آفلاین",
  "login-2fa": "ورود دو مرحله‌ای",
  "2fa-enable": "فعال‌سازی ۲FA",
  "2fa-disable": "غیرفعال‌سازی ۲FA",
  "session-revoke": "ابطال نشست",
};

export function AuthLogTab() {
  const [onlyFail, setOnlyFail] = useState<"all" | "fail">("all");
  const { data, isPending, isFetching, refetch } = useQuery({
    queryKey: ["admin-logs", "auth"],
    queryFn: () => adminApi<{ items: AuthLogRow[] }>("/api/admin/logs?type=auth&take=400"),
    placeholderData: (prev) => prev,
  });
  const rows = useMemo(() => {
    const items = Array.isArray(data?.items) ? data.items : [];
    return onlyFail === "fail" ? items.filter((r) => !r.success) : items;
  }, [data, onlyFail]);
  const loading = isPending || isFetching;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[12px] text-smoke">تلاش‌های موفق و ناموفق ورود/ثبت‌نام از پنل ورود سایت — به همراه IP کلاینت.</p>
        <div className="flex items-center gap-2">
          <Select value={onlyFail} onValueChange={(v) => setOnlyFail(v as "all" | "fail")}>
            <SelectTrigger className="h-9 w-36 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">همهٔ تلاش‌ها</SelectItem>
              <SelectItem value="fail">فقط ناموفق‌ها</SelectItem>
            </SelectContent>
          </Select>
          <RefreshBtn onClick={() => void refetch()} loading={loading} />
        </div>
      </div>
      {loading && rows.length === 0 ? (
        <EmptyState text="در حال بارگذاری…" />
      ) : rows.length === 0 ? (
        <EmptyState text="هنوز تلاشی ثبت نشده است." />
      ) : (
        <div className="max-h-[560px] overflow-y-auto scrollbar-slim">
          <table className="w-full text-right text-sm">
            <thead className={HEAD_CLS}>
              <tr className="border-b border-line">
                <th className="px-2 py-2.5 font-bold">زمان</th>
                <th className="px-2 py-2.5 font-bold">رویداد</th>
                <th className="px-2 py-2.5 font-bold">شناسه</th>
                <th className="px-2 py-2.5 font-bold">نتیجه</th>
                <th className="px-2 py-2.5 font-bold">توضیح</th>
                <th className="px-2 py-2.5 font-bold">IP</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className={TR_CLS}>
                  <td className="whitespace-nowrap px-2 py-2.5 text-xs text-smoke tabular-fa" dir="ltr">{when(r.createdAt)}</td>
                  <td className="whitespace-nowrap px-2 py-2.5 text-xs font-bold text-forest-ink">{AUTH_EVENT[r.event] ?? r.event}</td>
                  <td className="max-w-[180px] truncate px-2 py-2.5 text-xs" dir="ltr" title={r.username}>{r.username || "—"}</td>
                  <td className="px-2 py-2.5">
                    {r.success ? (
                      <Badge className="border-0 bg-ok-tint text-ok" variant="secondary">
                        موفق{r.role === "admin" ? " (مدیر)" : r.role === "editor" ? " (ویرایشگر)" : ""}
                      </Badge>
                    ) : (
                      <Badge className="border-0 bg-bad-tint text-bad" variant="secondary">ناموفق</Badge>
                    )}
                  </td>
                  <td className="max-w-[300px] truncate px-2 py-2.5 text-xs text-smoke" title={r.userAgent ? `${r.reason || "—"} — ${r.userAgent}` : r.reason}>{r.reason || "—"}</td>
                  <td className="whitespace-nowrap px-2 py-2.5 text-xs tabular-fa" dir="ltr">{r.ip || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
