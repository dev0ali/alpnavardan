"use client";

import { useEffect } from "react";
import { LogoMark } from "@/components/site/header";
import { TrackingQr } from "@/components/site/qr-code";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { faNumber, faToday, toFa } from "@/lib/fa";
import { downloadCertificateImage } from "@/lib/certificate-image";
import { useSettings } from "@/lib/use-settings";
import { toast } from "sonner";
import { Printer, X, Mountain, ImageDown, Loader2 } from "lucide-react";
import { useState } from "react";

/**
 * گواهی ثبت‌نام صعود — printable registration certificate.
 * Ornate double border, corner flourishes, guilloche-style backdrop, official
 * seal + tracking QR. The `.cert-print` block is the only visible element
 * while printing (see globals.css @media print rules).
 */

export interface CertBooking {
  fullName: string;
  guests: number;
  trackingCode: string;
  createdAt: string;
  program: {
    title: string;
    peakName: string;
    startDateLabel: string;
    endDateLabel: string;
    difficulty: string;
    durationDays: number;
    maxAlt: number;
    guide: { name: string; role: string } | null;
  } | null;
}

/** Decorative corner flourish (L-shaped double curl). */
function Corner({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <path d="M2 38 V10 Q2 2 10 2 H38" fill="none" stroke="currentColor" strokeWidth="2.5" />
      <path d="M8 38 V14 Q8 8 14 8 H38" fill="none" stroke="currentColor" strokeWidth="1.2" opacity=".65" />
      <circle cx="10" cy="10" r="2.4" fill="currentColor" opacity=".8" />
    </svg>
  );
}

export function SummitCertificateDialog({
  open,
  onOpenChange,
  booking,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  booking: CertBooking | null;
}) {
  const [imgBusy, setImgBusy] = useState(false);
  const settings = useSettings();

  // Marks <body> while open — the @media print rules key off this class so the
  // certificate is the only visible element on paper.
  useEffect(() => {
    document.body.classList.toggle("certificate-open", open);
    return () => document.body.classList.remove("certificate-open");
  }, [open]);

  if (!booking?.program) return null;
  const p = booking.program;

  /** PNG دانلود — shareable image rendered client-side (perfect RTL shaping). */
  const grabImage = async () => {
    setImgBusy(true);
    try {
      await downloadCertificateImage(booking);
      toast.success("تصویر گواهی ذخیره شد.", { description: "فایل PNG آمادهٔ اشتراک‌گذاری در شبکه‌های اجتماعی است." });
    } catch {
      toast.error("ساخت تصویر گواهی ممکن نشد؛ دوباره تلاش کنید.");
    } finally {
      setImgBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[calc(100%-2rem)] min-[50rem]:max-w-3xl bg-cream p-0 max-h-[92vh] overflow-y-auto scrollbar-slim" dir="rtl">
        <DialogHeader className="sr-only">
          <DialogTitle>گواهی ثبت‌نام صعود — {booking.fullName}</DialogTitle>
          <DialogDescription>گواهی رسمی ثبت‌نام در برنامهٔ {p.title} از {settings.clubName}</DialogDescription>
        </DialogHeader>

        {/* action bar — never printed */}
        <div className="flex items-center justify-between gap-3 px-5 pt-4 print:hidden">
          <span className="text-sm text-smoke flex items-center gap-1.5">
            <Mountain className="size-4 text-forest-ink" />
            گواهی قابل چاپ — مناسب قاب‌گرفتن و یادگاری
          </span>
          <div className="flex items-center gap-2">
            {/* the print copy lives OUTSIDE the dialog (profile view) — printing
                a scrolled/transformed dialog crops content in Chrome */}
            <Button
              size="sm"
              variant="outline"
              className="border-sun/60 text-[#8a5f0a] hover:bg-sun-tint hover:text-[#8a5f0a]"
              onClick={grabImage}
              disabled={imgBusy}
              title="خروجی PNG برای اشتراک‌گذاری"
            >
              {imgBusy ? <Loader2 className="size-4 animate-spin" /> : <ImageDown className="size-4" />}
              {imgBusy ? "در حال ساخت تصویر…" : "دانلود تصویر"}
            </Button>
            <Button size="sm" className="bg-forest hover:bg-forest-deep" onClick={() => window.print()}>
              <Printer className="size-4" />
              چاپ گواهی
            </Button>
            <Button size="sm" variant="outline" onClick={() => onOpenChange(false)} aria-label="بستن">
              <X className="size-4" />
            </Button>
          </div>
        </div>

        {/* ── on-screen preview (printing uses .cert-print-copy outside the dialog) ── */}
        <div className="cert-print p-5 pt-4 sm:p-8">
          <CertificateDocument booking={booking} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** The ornate certificate document itself — used in the dialog preview AND in
 *  the print-only copy mounted outside the scrollable dialog. */
export function CertificateDocument({ booking }: { booking: CertBooking }) {
  const settings = useSettings();
  if (!booking?.program) return null;
  const p = booking.program;

  const details: [string, string][] = [
    ["قله مقصد", p.peakName],
    ["تاریخ صعود", `${p.startDateLabel} تا ${p.endDateLabel}`],
    ["مدت برنامه", `${toFa(p.durationDays)} روز`],
    ["ارتفاع قله", `${faNumber(p.maxAlt)} متر`],
    ["تعداد نفرات", `${toFa(booking.guests)} نفر`],
    ["سطح دشواری", p.difficulty],
  ];

  return (
    <div className="relative rounded-xl border-[3px] border-forest/70 bg-cream p-1.5 shadow-none">
            <div className="cert-pattern relative rounded-lg border border-sun/70 px-5 py-7 sm:px-9 sm:py-10 text-ink overflow-hidden">
              <Corner className="absolute top-2 right-2 size-9 text-sun" />
              <Corner className="absolute top-2 left-2 size-9 text-sun -scale-x-100" />
              <Corner className="absolute bottom-2 right-2 size-9 text-sun -scale-y-100" />
              <Corner className="absolute bottom-2 left-2 size-9 text-sun -scale-100" />

              {/* letterhead */}
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <LogoMark className="h-11 w-11" />
                  <div>
                    <p className="font-display text-lg text-forest-ink leading-none pt-1">گروه کوهنوردی {settings.clubName}</p>
                    <p className="text-[11px] text-smoke mt-1">{settings.clubName} — مجری تخصصی برنامه‌های صعود قله‌های ایران</p>
                  </div>
                </div>
                <p className="text-[11px] text-smoke text-left leading-relaxed">
                  شماره گواهی
                  <span className="block font-bold text-ink tabular-fa text-[13px]">{toFa(booking.trackingCode)}</span>
                </p>
              </div>

              {/* title */}
              <div className="text-center mt-8">
                <span className="peak-divider h-3 w-[72px] inline-block" aria-hidden="true" />
                <h3 className="font-display text-3xl sm:text-4xl text-forest-ink mt-3">گواهی ثبت‌نام صعود</h3>
                <p className="text-sm text-smoke mt-2 max-w-md mx-auto text-balance-fa">
                  بدین‌وسیله گواهی می‌شود هم‌راه گرامی، ثبت‌نام رسمی خود در گروه {settings.clubShortName} را انجام داده است
                </p>
              </div>

              {/* name */}
              <p className="text-center mt-6">
                <span className="text-sm text-smoke">سرکار خانم / جناب آقای</span>
                <span className="block font-display text-3xl sm:text-[34px] text-forest-ink mt-2 leading-none pt-1">
                  {booking.fullName}
                </span>
              </p>

              {/* details grid */}
              <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-4 mt-8 max-w-xl mx-auto">
                {details.map(([k, v]) => (
                  <div key={k} className="text-center">
                    <dt className="text-[11px] text-smoke">{k}</dt>
                    <dd className="text-[14px] font-bold text-ink mt-1 tabular-fa">{v}</dd>
                  </div>
                ))}
              </dl>

              <p className="text-center text-[13px] text-smoke mt-6">
                برنامهٔ <span className="font-bold text-forest-ink">«{p.title}»</span> با راهنمایی
                <span className="font-bold text-forest-ink"> {p.guide?.name ?? "تیم راهنمایان گروه"} </span>
                برگزار می‌شود؛ صعود افرین بر مسیر شما باد.
              </p>

              {/* seal + qr + signature */}
              <div className="mt-9 flex flex-wrap items-end justify-between gap-6">
                <div className="text-center">
                  <TrackingQr value={booking.trackingCode} size={72} className="mx-auto" />
                  <p className="text-[10px] text-smoke mt-1.5">کد پیگیری — در ورودی گروه اسکن شود</p>
                </div>

                <div
                  aria-hidden="true"
                  className="relative size-24 shrink-0 rotate-[-12deg] rounded-full border-2 border-forest/50 grid place-items-center text-center text-forest/70 select-none"
                >
                  <div className="absolute inset-1.5 rounded-full border border-dashed border-forest/40" />
                  <div className="text-[9.5px] font-bold leading-relaxed px-3">
                    تایید شد
                    <span className="block text-[8.5px] font-medium opacity-80">گروه کوهنوردی {settings.clubShortName}</span>
                    <span className="block text-[8.5px] opacity-80 tabular-fa">سال {faToday().split(" ")[2]}</span>
                  </div>
                </div>

                <div className="text-center min-w-[130px]">
                  <p className="text-[12px] text-smoke">مدیر گروه</p>
                  <p className="font-display text-lg text-forest-ink mt-1.5 leading-none pt-0.5">م. کوه‌آور</p>
                  <p className="text-[10px] text-smoke mt-1 tabular-fa">صادره در {faToday(new Date(booking.createdAt))}</p>
                </div>
              </div>
            </div>
    </div>
  );
}
