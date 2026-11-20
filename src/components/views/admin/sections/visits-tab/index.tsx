"use client";

/**
 * visits-tab — تب «بازدیدهای سایت» در گزارش فعالیت‌ها (نسخهٔ ۶).
 *
 * چیدمان از بالا به پایین (الگوبرداری از طراحی مرجع صاحب سایت — فقط همین تب):
 *  ۱) نوار فیلتر فشرده: بازه، سوئیچ بدون ربات، «به‌روزرسانی»، CSV، راهنمای ⓘ
 *     + خط «بازهٔ گزارش» با تاریخ شمسی و ارقام فارسی
 *  ۲) ۵ کارت شاخص با مقایسهٔ بازهٔ قبل و اسپارک‌لاین
 *  ۳) نمودار روند (دو سری: بازدید صفحات و یکتا)
 *     + ستون «فعال در ۳۰ دقیقهٔ اخیر»
 *  ۴) جدول تمام‌عرض بازدیدکنندگان (تب‌ها، مرتب‌سازی، صفحه‌بندی
 *     سمت سرور ۸تایی، دیالوگ جزئیات)
 *  ۵) ردیف دوتایی: صفحات پربازدید / منابع ورود
 *  ۶) ردیف سه‌تایی هم‌اندازه: نوع بازدیدکنندگان / دستگاه-مرورگر /
 *     ترافیک ربات‌ها (واحد «درخواست»، مستقل از فیلتر)
 *
 * مدیران همیشه و در همهٔ بخش‌ها کنار گذاشته می‌شوند (سوئیچ/پارامتر حذف
 * شد — سیاست صاحب سایت). نقشهٔ حرارتی حذف شده است.
 *
 * سیاست IP (نسخهٔ ۴): IP فقط برای اعضای واردشده ذخیره می‌شود (نگهداری ۹۰
 * روزه) و فقط در همین پنل/CSV برای مدیر نمایش می‌یابد؛ هر نمایشش AuditLog
 * می‌شود. IP مهمان و ربات هرگز ذخیره نمی‌شود.
 */

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, HelpCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { adminApi } from "@/components/admin/api";
import { toFa, faIsoShort, FA_MONTHS, isoToJalali, jalaliToGregorian, jalaliMonthLength } from "@/lib/fa";
import { cn } from "@/lib/utils";
import { type VisitsData } from "./helpers";
import { KpiCards } from "./kpis";
import { TrendSection } from "./trend-chart";
import { VisitorsTable } from "./visitors-table";
import { TopBoxes } from "./boxes";
import { BottomBoxes } from "./device-browser";

const RANGE_OPTIONS = [
  { value: "1", label: "امروز" },
  { value: "7", label: "۷ روز اخیر" },
  { value: "30", label: "۳۰ روز اخیر" },
  { value: "90", label: "۹۰ روز اخیر" },
  { value: "custom", label: "بازهٔ دلخواه…" },
];

const pad = (n: number) => String(n).padStart(2, "0");

/** انتخابگر تاریخ شمسی فشرده — همان الگوی JalaliDateField (روز/ماه/سال). */
function JalaliDatePick({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (iso: string) => void;
  label: string;
}) {
  const j = isoToJalali(value);
  const today = new Date();
  const jToday = isoToJalali(`${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`);
  const years = Array.from({ length: 8 }, (_, i) => (jToday?.jy ?? 1405) - 5 + i);

  const setPart = (jy?: number, jm?: number, jd?: number) => {
    const ny = jy ?? j?.jy ?? (jToday?.jy ?? 1405);
    const nm = jm ?? j?.jm ?? 1;
    const nd = Math.min(Math.max(1, jd ?? j?.jd ?? 1), jalaliMonthLength(ny, nm));
    const [gy, gm, gd] = jalaliToGregorian(ny, nm, nd);
    onChange(`${gy}-${pad(gm)}-${pad(gd)}`);
  };

  const SELECT_CLS = "h-9 rounded-xl border border-line bg-card px-2 text-xs text-forest-ink outline-none focus:border-forest/50";

  return (
    <span className="flex items-center gap-1" role="group" aria-label={label}>
      <Select dir="rtl" value={j ? String(j.jd) : ""} onValueChange={(v) => setPart(undefined, undefined, Number(v))}>
        <SelectTrigger className="h-9 w-[72px] text-xs" aria-label={`${label} — روز`}>
          <SelectValue placeholder="روز" />
        </SelectTrigger>
        <SelectContent className="max-h-60">
          {Array.from({ length: j ? jalaliMonthLength(j.jy, j.jm) : 31 }, (_, i) => i + 1).map((d) => (
            <SelectItem key={d} value={String(d)}>{toFa(d)}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select dir="rtl" value={j ? String(j.jm) : ""} onValueChange={(v) => setPart(undefined, Number(v))}>
        <SelectTrigger className="h-9 w-[104px] text-xs" aria-label={`${label} — ماه`}>
          <SelectValue placeholder="ماه" />
        </SelectTrigger>
        <SelectContent className="max-h-72">
          {FA_MONTHS.map((m, i) => (
            <SelectItem key={m} value={String(i + 1)}>{m}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select dir="rtl" value={j ? String(j.jy) : ""} onValueChange={(v) => setPart(Number(v))}>
        <SelectTrigger className="h-9 w-[86px] text-xs" aria-label={`${label} — سال`}>
          <SelectValue placeholder="سال" />
        </SelectTrigger>
        <SelectContent className="max-h-60">
          {years.map((y) => (
            <SelectItem key={y} value={String(y)}>{toFa(y)}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </span>
  );
}

export function VisitsTab() {
  const [range, setRange] = useState("30");
  const [fromInput, setFromInput] = useState("");
  const [toInput, setToInput] = useState("");
  // پیش‌فرض: بدون ربات — در state صفحه حفظ می‌شود (مدیران همیشه کنارند)
  const [botsMode, setBotsMode] = useState<"exclude" | "include" | "only">("exclude");
  const [csvBusy, setCsvBusy] = useState(false);

  const customActive =
    range === "custom" && /^\d{4}-\d{2}-\d{2}$/.test(fromInput) && /^\d{4}-\d{2}-\d{2}$/.test(toInput);

  const qs = useMemo(() => {
    const p = new URLSearchParams();
    if (customActive) {
      p.set("from", fromInput <= toInput ? fromInput : toInput);
      p.set("to", fromInput <= toInput ? toInput : fromInput);
    } else {
      p.set("days", range === "custom" ? "30" : range);
    }
    p.set("bots", botsMode);
    return p.toString();
  }, [customActive, fromInput, toInput, range, botsMode]);

  const { data, isPending, isFetching, refetch, isError } = useQuery({
    queryKey: ["admin-visits", "overview", qs],
    queryFn: () => adminApi<VisitsData>(`/api/admin/visits?${qs}`),
    placeholderData: (prev) => prev,
    enabled: range !== "custom" || customActive,
  });
  const loading = isPending || isFetching;
  // adminApi در شکست null برمی‌گرداند — نرمال به undefined برای اجزای فرزند
  const report = data ?? undefined;

  /* ─── خروجی CSV — دریافت با fetch و دانلود Blob ─── */
  const downloadCsv = async () => {
    setCsvBusy(true);
    try {
      const res = await fetch(`/api/admin/visits?${qs}&format=csv`);
      if (res.status === 401 || res.status === 403) {
        toast.error("نشست شما منقضی شده است — دوباره وارد شوید.");
        return;
      }
      if (!res.ok) {
        toast.error("دریافت گزارش CSV ناموفق بود.");
        return;
      }
      const blob = await res.blob();
      const name =
        /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1]
        ?? `visit-report-${data?.from ?? "report"}.csv`;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success("گزارش CSV دانلود شد.", { description: name });
    } catch {
      toast.error("ارتباط با سرور برقرار نشد.");
    } finally {
      setCsvBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* ۱) نوار فیلتر فشرده */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-card p-3 shadow-sm">
        <Select value={range} onValueChange={setRange}>
          <SelectTrigger className="h-9 w-32 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {RANGE_OPTIONS.map((o) => (
              <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {range === "custom" && (
          <span className="flex flex-wrap items-center gap-1.5">
            <JalaliDatePick value={fromInput} onChange={setFromInput} label="از تاریخ" />
            <span className="text-[11px] text-smoke">تا</span>
            <JalaliDatePick value={toInput} onChange={setToInput} label="تا تاریخ" />
            {!customActive && <span className="text-[10.5px] text-warn">هر دو تاریخ را انتخاب کنید</span>}
          </span>
        )}

        <span className="mx-1 h-6 w-px bg-line" aria-hidden />

        {/* سوئیچ بدون ربات — فیلتر باز/بسته ربات‌ها در کل گزارش */}
        <label
          className="flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-card px-2.5 py-1.5 transition-colors hover:bg-sand/50"
        >
          <Switch
            checked={botsMode === "exclude"}
            onCheckedChange={(v) => setBotsMode(v ? "exclude" : "include")}
            aria-label="بدون ربات‌ها"
          />
          <span className="text-[11px] font-bold text-forest-ink">بدون ربات‌ها</span>
        </label>

        <span className="mx-1 h-6 w-px bg-line" aria-hidden />

        <Button
          variant="outline"
          className="h-9 gap-1.5 rounded-xl text-xs"
          onClick={() => void downloadCsv()}
          disabled={csvBusy}
          title="خروجی CSV با همان فیلترهای جاری — IP فقط برای اعضا"
        >
          <Download className={cn("size-3.5", csvBusy && "animate-pulse")} />
          CSV
        </Button>
        <Button variant="outline" size="sm" onClick={() => void refetch()} className="h-9 gap-1.5 rounded-xl text-xs">
          <RefreshCw className={cn("size-4", loading && "animate-spin")} />
          به‌روزرسانی
        </Button>

        {/* راهنمای ⓘ */}
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="grid size-8 place-items-center rounded-full text-smoke transition-colors hover:bg-sand hover:text-forest-ink"
              aria-label="راهنمای گزارش بازدید"
            >
              <HelpCircle className="size-4" />
            </button>
          </PopoverTrigger>
          <PopoverContent side="bottom" align="end" className="w-80 text-[11.5px] leading-6">
            <p className="mb-1.5 font-bold text-forest-ink">این گزارش چگونه شمرده می‌شود؟</p>
            <ul className="list-disc space-y-1 pe-4 text-smoke">
              <li>بازدیدکنندهٔ یکتا با کوکی مرورگر شمرده می‌شود، نه IP — عضو با حساب کاربری و مهمان با کوکی «alenord_vid».</li>
              <li>نشست = پنجرهٔ ۳۰ دقیقه‌ای غیرفعالی (کوکی لغزنده).</li>
              <li>مسیرهای پنل مدیریت و صفحات شخصی (اعلان‌ها/پروفایل/علاقه‌مندی‌ها) از آمار مستثنا هستند.</li>
              <li>بازدید مدیران در همهٔ بخش‌ها کنار گذاشته می‌شود تا آمار «بازدیدکنندهٔ واقعی» را نشان دهد.</li>
              <li>آی‌پی فقط برای اعضای واردشده ذخیره و ۹۰ روز نگه داشته می‌شود و تنها برای مدیر نمایش داده می‌شود؛ آی‌پی مهمان و ربات هرگز ذخیره نمی‌شود.</li>
              <li>روزهای گزارش به وقت تهران بسته‌بندی می‌شوند.</li>
            </ul>
          </PopoverContent>
        </Popover>
      </div>

      {/* خط بازهٔ گزارش — شمسی با ارقام فارسی */}
      {data && (
        <p className="text-[11px] text-smoke tabular-fa">
          بازهٔ گزارش: <span className="font-bold text-forest-ink">{faIsoShort(data.from)}</span> تا{" "}
          <span className="font-bold text-forest-ink">{faIsoShort(data.to)}</span> — {toFa(data.days)} روز
        </p>
      )}

      {isError && (
        <p className="rounded-xl border border-bad/30 bg-bad-tint/50 px-3 py-2 text-xs text-bad">
          دریافت گزارش ناموفق بود — دوباره تلاش کنید.
        </p>
      )}

      {/* ۲) کارت‌های شاخص */}
      <KpiCards data={report} loading={loading} />

      {/* ۳) نمودار روند + آنلاین */}
      <TrendSection data={report} loading={loading} />

      {/* ۴) جدول بازدیدکنندگان — تمام‌عرض، بالاتر از کارت‌ها */}
      <VisitorsTable qs={qs} botsMode={botsMode} />

      {/* ۵) ردیف دوتایی: صفحات پربازدید / منابع ورود */}
      <TopBoxes data={report} loading={loading} />

      {/* ۶) ردیف سه‌تایی: نوع بازدیدکنندگان / دستگاه-مرورگر / ترافیک ربات‌ها */}
      <BottomBoxes data={report} loading={loading} />
    </div>
  );
}
