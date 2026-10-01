"use client";

import Image from "next/image";
import { AppLink as Link } from "@/components/site/app-link";
import { useQuery } from "@tanstack/react-query";
import { Scale, X, ArrowLeft, BadgeCheck, Flame, Plus } from "lucide-react";
import { useCompare, MAX_COMPARE } from "@/lib/compare";
import { EmptyState, DifficultyBadge, Stars } from "@/components/site/ui-bits";
import { faNumber, faPrice, toFa } from "@/lib/fa";
import { navigate } from "@/hooks/use-hash-route";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { Program } from "@/lib/types";

/**
 * #/compare — مقایسهٔ کنار‌به‌کنار برنامه‌ها (تا ۳ برنامه).
 * RTL table: labels column sticky on the RIGHT, program columns flow leftward.
 * Lowest member price gets a «کمترین قیمت» chip.
 */
export function CompareView() {
  const { slugs, remove, clear, toggle } = useCompare();

  const { data, isLoading } = useQuery({
    queryKey: ["programs", "all"],
    queryFn: () => fetch("/api/programs?pageSize=100").then((r) => r.json() as Promise<{ items: Program[] }>),
  });

  const picked = slugs
    .map((s) => data?.items.find((p) => p.slug === s))
    .filter((p): p is Program => !!p);

  const minPrice = picked.length > 1 ? Math.min(...picked.map((p) => p.priceMember)) : null;

  /* پیشنهاد هوشمند: score every candidate against ALL picked programs —
     same peak is the strongest pairing signal (+3), then difficulty/province
     (+2 each), price proximity (≤1.5), popularity as a light tiebreaker. */
  const anchor = picked[0];
  const suggestion = (() => {
    const pool = (data?.items ?? []).filter((p) => !slugs.includes(p.slug));
    if (pool.length === 0) return undefined;
    if (picked.length > 0) {
      const score = (p: Program) =>
        picked.reduce((sum, a) => {
          let s = 0;
          if (p.peakName === a.peakName) s += 3;
          if (p.difficulty === a.difficulty) s += 2;
          if (p.province === a.province) s += 2;
          const diff = Math.abs(p.priceMember - a.priceMember);
          const rel = diff / Math.max(p.priceMember, a.priceMember, 1);
          s += (1 - rel) * 1.5;
          return sum + s;
        }, 0) + p.booked * 0.1;
      return [...pool].sort((a, b) => score(b) - score(a))[0];
    }
    return [...pool].sort((a, b) => b.booked - a.booked)[0];
  })();
  const relatedPick =
    !!anchor &&
    !!suggestion &&
    (suggestion.peakName === anchor.peakName || suggestion.difficulty === anchor.difficulty || suggestion.province === anchor.province);

  const quickAdd = (slug: string, title: string) => {
    const result = toggle(slug);
    if (result === "added") toast.success(`«${title}» به مقایسه افزوده شد.`);
    else if (result === "full") toast.info(`حداکثر ${toFa(MAX_COMPARE)} برنامه را هم‌زمان می‌توان مقایسه کرد.`);
  };

  if (!isLoading && picked.length === 0) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 md:px-6 py-14 space-y-8">
        <EmptyState
          title="هنوز برنامه‌ای برای مقایسه انتخاب نکرده‌اید"
          text="روی نشان ترازوی برنامه‌ها بزنید تا به مقایسه افزوده شوند؛ می‌توانید تا سه برنامه را هم‌زمان بسنجید."
          actionLabel="مرور برنامه‌های صعود"
          onAction={() => navigate("/programs")}
        />
        {suggestion && (
          <div className="max-w-2xl mx-auto">
            <QuickAddCard program={suggestion} onAdd={quickAdd} />
          </div>
        )}
      </div>
    );
  }

  const rows: { label: string; cell: (p: Program) => React.ReactNode }[] = [
    {
      label: "قله و استان",
      cell: (p) => (
        <span className="text-sm">
          {p.peakName}
          <span className="text-smoke"> · {p.province}</span>
        </span>
      ),
    },
    { label: "دسته‌بندی", cell: (p) => <span className="text-sm">{p.category}</span> },
    { label: "درجه سختی", cell: (p) => <DifficultyBadge difficulty={p.difficulty} /> },
    {
      label: "مدت برنامه",
      cell: (p) => (
        <span className="text-sm font-medium">
          {toFa(p.durationDays)} روز / {toFa(p.nights)} شب
        </span>
      ),
    },
    {
      label: "بیشینهٔ ارتفاع",
      cell: (p) => <span className="text-sm font-medium tabular-fa">{faNumber(p.maxAlt)} متر</span>,
    },
    {
      label: "تاریخ حرکت",
      cell: (p) => (
        <span className="text-sm">
          {p.startDateLabel}
          <span className="text-smoke text-xs block mt-0.5">بازگشت: {p.endDateLabel}</span>
        </span>
      ),
    },
    {
      label: "ظرفیت باقی‌مانده",
      cell: (p) => {
        const left = p.capacity - p.booked;
        return (
          <span
            className={cn(
              "inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold",
              left <= 2 ? "bg-bad-tint text-bad" : left <= 5 ? "bg-warn-tint text-warn" : "bg-ok-tint text-ok"
            )}
          >
            {toFa(left)} جای باقی‌مانده
          </span>
        );
      },
    },
    {
      label: "امتیاز کاربران",
      cell: (p) => (
        <span className="inline-flex flex-col gap-1">
          <Stars rating={p.rating} />
          <span className="text-xs text-smoke">
            {toFa(p.rating.toFixed(1))} ({toFa(p.reviewsCount)} دیدگاه)
          </span>
        </span>
      ),
    },
    {
      label: "هزینهٔ عضو گروه",
      cell: (p) => (
        <span className="inline-flex flex-col items-start gap-1">
          <b className="text-forest-ink text-[15px]">{faPrice(p.priceMember)}</b>
          {minPrice !== null && p.priceMember === minPrice && (
            <span className="inline-flex items-center gap-1 rounded-full bg-sun-tint text-sun-deep px-2 py-0.5 text-[11px] font-bold">
              <BadgeCheck className="size-3" />
              کمترین قیمت
            </span>
          )}
        </span>
      ),
    },
    {
      label: "هزینهٔ مهمان",
      cell: (p) => <span className="text-sm text-smoke">{faPrice(p.priceGuest)}</span>,
    },
    {
      label: "خدمات همراه برنامه",
      cell: (p) => (
        <ul className="space-y-1">
          {p.includes.slice(0, 3).map((inc) => (
            <li key={inc} className="text-[13px] flex items-start gap-1.5 text-ink/85">
              <BadgeCheck className="size-3.5 text-ok shrink-0 mt-1" />
              {inc}
            </li>
          ))}
          {p.includes.length > 3 && (
            <li className="text-xs text-smoke">+ {toFa(p.includes.length - 3)} مورد دیگر</li>
          )}
        </ul>
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-[1200px] px-4 md:px-6 py-10 animate-in-fa">
      {/* header */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <span className="size-12 grid place-items-center rounded-2xl bg-forest-tint text-forest-ink">
            <Scale className="size-6" />
          </span>
          <div>
            <h1 className="font-display text-3xl text-forest-ink leading-none pt-1.5">مقایسهٔ برنامه‌ها</h1>
            <p className="text-sm text-smoke mt-1.5">
              {picked.length > 1
                ? `${toFa(picked.length)} برنامه را کنار‌به‌کنار می‌سنجید`
                : `یک برنامهٔ دیگر انتخاب کنید (تا ${toFa(MAX_COMPARE)} برنامه)`}
            </p>
          </div>
        </div>
        {picked.length > 0 && (
          <button
            onClick={clear}
            className="text-sm text-smoke hover:text-bad transition-colors inline-flex items-center gap-1.5"
          >
            <X className="size-4" />
            خالی کردن مقایسه
          </button>
        )}
      </div>

      {/* comparison table */}
      <div className="rounded-2xl border border-line bg-card overflow-hidden shadow-card">
        <div className="overflow-x-auto scrollbar-slim">
          <table className="w-full border-collapse" style={{ minWidth: picked.length > 2 ? 880 : 640 }}>
            <thead>
              <tr>
                <th className="sticky right-0 z-10 bg-sand/80 backdrop-blur text-right text-xs text-smoke font-medium py-4 px-4 w-40 align-bottom">
                  ویژگی‌ها
                </th>
                {picked.map((p) => (
                  <th key={p.slug} className="p-4 min-w-[230px] align-top border-r border-line">
                    <div className="relative rounded-xl overflow-hidden aspect-[16/8] mb-3 group">
                      <Image src={p.image} alt={p.title} fill sizes="260px" className="object-cover transition-transform duration-500 group-hover:scale-105" />
                      <button
                        onClick={() => remove(p.slug)}
                        aria-label={`حذف ${p.title} از مقایسه`}
                        className="absolute top-2 left-2 size-7 grid place-items-center rounded-full bg-ink/55 text-white hover:bg-bad transition-colors"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                    <Link href={`/programs/${p.slug}`} className="text-right font-bold text-[15px] leading-7 hover:text-forest-ink transition-colors block">
                      {p.title}
                    </Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={row.label} className={cn("border-t border-line", i % 2 === 1 && "bg-cream/50")}>
                  <th scope="row" className="sticky right-0 z-10 bg-inherit text-right text-[13px] text-smoke font-medium py-3.5 px-4 whitespace-nowrap">
                    {row.label}
                  </th>
                  {picked.map((p) => (
                    <td key={p.slug} className="py-3.5 px-4 align-top border-r border-line">
                      {row.cell(p)}
                    </td>
                  ))}
                </tr>
              ))}
              {/* action row */}
              <tr className="border-t border-line">
                <th scope="row" className="sticky right-0 z-10 bg-inherit text-right text-[13px] text-smoke font-medium py-4 px-4">
                  اقدام
                </th>
                {picked.map((p) => (
                  <td key={p.slug} className="py-4 px-4 border-r border-line">
                    <Link
                      href={`/programs/${p.slug}`}
                      className="inline-flex items-center justify-center gap-2 w-full max-w-[210px] rounded-lg bg-sun hover:bg-sun-deep text-ink-on-sun font-bold h-10 text-sm transition-colors"
                    >
                      جزئیات و ثبت‌نام
                      <ArrowLeft className="size-4" />
                    </Link>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <p className="text-xs text-smoke mt-4 flex items-center gap-1.5">
        <Scale className="size-3.5" />
        قیمت‌ها برای هر نفر و شامل خدمات ذکرشده در صفحهٔ هر برنامه است.
      </p>

      {/* پیشنهاد افزودن برنامهٔ محبوب (وقتی جا هست) */}
      {suggestion && picked.length < MAX_COMPARE && (
        <div className="mt-8">
          <QuickAddCard program={suggestion} onAdd={quickAdd} related={relatedPick} />
        </div>
      )}
    </div>
  );
}

/* ── کارت پیشنهاد: نزدیک‌ترین به انتخاب شما یا محبوب‌ترین برنامهٔ فصل ── */
function QuickAddCard({
  program,
  onAdd,
  related = false,
}: {
  program: Program;
  onAdd: (slug: string, title: string) => void;
  related?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-sun/40 bg-gradient-to-l from-sun-tint to-card p-4 md:p-5 flex flex-wrap items-center gap-4">
      <div className="relative w-20 h-20 rounded-xl overflow-hidden shrink-0 shadow-card">
        <Image src={program.image} alt={program.title} fill sizes="80px" className="object-cover" />
      </div>
      <div className="flex-1 min-w-[200px]">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-sun/15 text-sun-deep px-2.5 py-0.5 text-[11px] font-bold">
          <Flame className="size-3" />
          {related ? "پیشنهاد ما — نزدیک به انتخاب شما" : "پیشنهاد ما — محبوب‌ترین برنامهٔ فصل"}
        </span>
        <h3 className="font-bold text-forest-ink mt-1.5 leading-6">
          <Link href={`/programs/${program.slug}`} className="hover:underline underline-offset-4">
            {program.title}
          </Link>
        </h3>
        <p className="text-xs text-smoke mt-1">
          {toFa(program.booked)} ثبت‌نام · {faPrice(program.priceMember)} · {toFa(program.capacity - program.booked)} جای باقی‌مانده
        </p>
      </div>
      <button
        onClick={() => onAdd(program.slug, program.title)}
        className="inline-flex items-center gap-1.5 rounded-xl bg-forest hover:bg-forest-deep text-white font-bold text-sm h-11 px-5 transition-colors shrink-0"
      >
        <Plus className="size-4" />
        افزودن به مقایسه
      </button>
    </div>
  );
}
