"use client";

import { type ComponentType } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  BookOpen,
  Car,
  Check,
  Images,
  Inbox,
  LayoutDashboard,
  MessageSquare,
  Mountain,
  Newspaper,
  Ticket,
  X,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AdminLoading, EmptyHint } from "@/components/admin/admin-ui";
import { adminApi } from "@/components/admin/api";
import { faDateParts, toFa } from "@/lib/fa";

interface AdminBooking {
  id: string;
  programSlug: string;
  programTitle: string;
  fullName: string;
  phone: string;
  guests: number;
  trackingCode: string;
  status: string;
  hasVehicle: boolean;
  createdAt: string;
}

interface AdminMessage {
  id: string;
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  createdAt: string;
}

interface StatsData {
  counts: {
    programs: number;
    articles: number;
    reports: number;
    gallery: number;
    bookings: number;
    members: number;
    messages: number;
    comments: number;
  };
  latestBookings: AdminBooking[];
  latestMessages: AdminMessage[];
}

const STAT_META: { key: keyof StatsData["counts"]; label: string; icon: ComponentType<{ className?: string }>; go: string }[] = [
  { key: "programs", label: "برنامه‌ها", icon: Mountain, go: "programs" },
  { key: "bookings", label: "رزروها", icon: Ticket, go: "bookings" },
  { key: "articles", label: "مقالات و صفحات", icon: Newspaper, go: "articles" },
  { key: "reports", label: "گزارش سفرها", icon: BookOpen, go: "reports" },
  { key: "gallery", label: "تصاویر رسانه‌ها", icon: Images, go: "media" },
  { key: "messages", label: "پیام‌ها", icon: Inbox, go: "messages" },
  { key: "comments", label: "دیدگاه‌ها", icon: MessageSquare, go: "comments" },
];

const QUICK_LINKS = ["programs", "articles", "reports", "media", "bookings"] as const;

function faIso(iso: string): string {
  return faDateParts(String(iso).slice(0, 10))?.yearLabel ?? toFa(String(iso).slice(0, 10));
}

function StatusBadge({ status }: { status: string }) {
  const cls =
    status === "لغوشده"
      ? "bg-bad-tint text-bad"
      : status === "تاییدشده"
        ? "bg-ok-tint text-ok"
        : status === "در حال بررسی"
          ? "bg-sun-tint text-[#8a5f0a]"
          : "bg-sand text-smoke";
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${cls}`}>{status}</span>;
}

export function DashboardSection({ go }: { go?: (s: string) => void }) {
  const { data } = useQuery({
    queryKey: ["admin-stats"],
    queryFn: () => adminApi<StatsData>("/api/admin/stats"),
  });

  if (!data) return <AdminLoading />;

  return (
    <div className="space-y-5">
      {/* Stat cards */}
      <section aria-label="آمار کلی">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
          {STAT_META.map(({ key, label, icon: Icon }) => (
            <div key={key} className="rounded-2xl border border-line bg-card p-4 shadow-card">
              <div className="flex items-center justify-between gap-2">
                <span className="flex size-9 items-center justify-center rounded-xl bg-forest-tint text-forest-ink">
                  <Icon className="size-4.5" />
                </span>
                <span className="font-display text-2xl text-forest-ink">{toFa(data.counts[key])}</span>
              </div>
              <p className="mt-2.5 text-xs font-bold text-smoke">{label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Quick links */}
      <section aria-label="دسترسی سریع" className="rounded-2xl border border-line bg-card p-4 shadow-card">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-forest-ink">
          <LayoutDashboard className="size-4 text-forest" />
          دسترسی سریع
        </h2>
        <div className="flex flex-wrap gap-2">
          {QUICK_LINKS.map((k) => {
            const meta = STAT_META.find((m) => m.go === k)!;
            const Icon = meta.icon;
            return (
              <button
                key={k}
                type="button"
                onClick={() => go?.(k)}
                className="flex items-center gap-2 rounded-xl border border-line bg-sand px-3.5 py-2 text-xs font-bold text-forest-ink transition-colors hover:bg-forest-tint"
              >
                <Icon className="size-4" />
                {meta.label}
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid gap-5">
        {/* Latest bookings */}
        <Card className="overflow-hidden rounded-2xl border-line shadow-card">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-extrabold text-forest-ink">
              <Ticket className="size-4 text-forest" />
              آخرین رزروها
            </CardTitle>
          </CardHeader>
          <CardContent>
            {data.latestBookings.length === 0 ? (
              <EmptyHint icon={Ticket} title="هنوز رزروی ثبت نشده است." />
            ) : (
              <div className="scrollbar-slim -mx-2 overflow-x-auto px-2">
                <Table>
                  <TableHeader>
                    <TableRow className="border-line hover:bg-transparent">
                      <TableHead className="text-right">برنامه</TableHead>
                      <TableHead className="text-right">نام</TableHead>
                      <TableHead className="text-right">نفرات</TableHead>
                      <TableHead className="text-right">وضعیت</TableHead>
                      <TableHead className="text-right">تاریخ ثبت</TableHead>
                      <TableHead className="w-10 px-2 text-center" title="وسیله نقلیه">
                        <Car className="mx-auto size-4 text-smoke" aria-label="وسیله نقلیه" />
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.latestBookings.map((b) => (
                      <TableRow key={b.id} className="border-line">
                        <TableCell>
                          <p className="text-[13px] font-bold leading-6 text-forest-ink">
                            <a
                              href={`/programs/${b.programSlug}`}
                              title="مشاهدهٔ برنامه"
                              className="transition-colors hover:text-forest hover:underline underline-offset-4"
                            >
                              {b.programTitle}
                            </a>
                          </p>
                          <p className="text-[11px] leading-5 text-smoke">
                            <a
                              href={`/programs/${b.programSlug}`}
                              title="مشاهدهٔ برنامه"
                              className="transition-colors hover:text-forest-ink hover:underline underline-offset-4"
                              dir="auto"
                            >
                              /{b.programSlug}
                            </a>
                            <span className="tabular-fa"> · کد {toFa(b.trackingCode)}</span>
                          </p>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-[13px] font-bold text-forest-ink">{b.fullName}</TableCell>
                        <TableCell className="tabular-fa text-[13px]">{toFa(b.guests)}</TableCell>
                        <TableCell>
                          <StatusBadge status={b.status} />
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs text-smoke">
                          {faDateParts(String(b.createdAt).slice(0, 10))?.yearLabel ?? "—"}
                        </TableCell>
                        <TableCell className="px-2 text-center">
                          {b.hasVehicle ? (
                            <Check className="mx-auto size-4 text-ok" aria-label="وسیله نقلیه به همراه دارد" />
                          ) : (
                            <X className="mx-auto size-4 text-bad" aria-label="بدون وسیله نقلیه" />
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Latest messages */}
        <Card className="overflow-hidden rounded-2xl border-line shadow-card">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-extrabold text-forest-ink">
              <Inbox className="size-4 text-forest" />
              آخرین پیام‌ها
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {data.latestMessages.length === 0 ? (
              <EmptyHint icon={Inbox} title="صندوق پیام خالی است." />
            ) : (
              data.latestMessages.map((m) => (
                <div key={m.id} className="rounded-xl border border-line bg-sand/60 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-bold text-forest-ink">{m.subject || "بدون موضوع"}</p>
                    <span className="text-[11px] text-smoke">{faIso(m.createdAt)}</span>
                  </div>
                  <p className="mt-1 text-xs text-smoke">
                    {m.name} — {m.email}
                  </p>
                  <p className="mt-1.5 line-clamp-2 text-xs leading-6 text-ink">{m.message}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
