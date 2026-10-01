"use client";

import { type ComponentType } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  BookOpen,
  Images,
  Inbox,
  LayoutDashboard,
  MessageSquare,
  Mountain,
  Newspaper,
  Rss,
  Ticket,
  Users,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AdminLoading, EmptyHint } from "@/components/admin/admin-ui";
import { adminApi } from "@/components/admin/api";
import { faDateParts, toFa } from "@/lib/fa";

interface AdminBooking {
  id: string;
  programSlug: string;
  fullName: string;
  phone: string;
  guests: number;
  trackingCode: string;
  status: string;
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
    team: number;
    bookings: number;
    members: number;
    messages: number;
    comments: number;
    newsletter: number;
  };
  latestBookings: AdminBooking[];
  latestMessages: AdminMessage[];
}

const STAT_META: { key: keyof StatsData["counts"]; label: string; icon: ComponentType<{ className?: string }>; go: string }[] = [
  { key: "programs", label: "برنامه‌ها", icon: Mountain, go: "programs" },
  { key: "bookings", label: "رزروها", icon: Ticket, go: "bookings" },
  { key: "articles", label: "مقالات و صفحات", icon: Newspaper, go: "articles" },
  { key: "reports", label: "گزارش سفرها", icon: BookOpen, go: "reports" },
  { key: "gallery", label: "تصاویر گالری", icon: Images, go: "gallery" },
  { key: "team", label: "اعضای گروه", icon: Users, go: "team" },
  { key: "messages", label: "پیام‌ها", icon: Inbox, go: "messages" },
  { key: "comments", label: "دیدگاه‌ها", icon: MessageSquare, go: "comments" },
  { key: "newsletter", label: "مشترکان خبرنامه", icon: Rss, go: "newsletter" },
];

const QUICK_LINKS = ["programs", "articles", "reports", "gallery", "bookings"] as const;

function faIso(iso: string): string {
  return faDateParts(String(iso).slice(0, 10))?.yearLabel ?? toFa(String(iso).slice(0, 10));
}

function StatusBadge({ status }: { status: string }) {
  const cls =
    status === "لغوشده" ? "bg-bad-tint text-bad" : status === "تاییدشده" ? "bg-ok-tint text-ok" : "bg-sand text-smoke";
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

      <div className="grid gap-5 xl:grid-cols-2">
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
                      <TableHead className="text-right">کد پیگیری</TableHead>
                      <TableHead className="text-right">نام</TableHead>
                      <TableHead className="text-right">برنامه</TableHead>
                      <TableHead className="text-right">نفرات</TableHead>
                      <TableHead className="text-right">وضعیت</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.latestBookings.map((b) => (
                      <TableRow key={b.id} className="border-line">
                        <TableCell className="whitespace-nowrap font-bold tabular-fa">{toFa(b.trackingCode)}</TableCell>
                        <TableCell className="whitespace-nowrap">{b.fullName}</TableCell>
                        <TableCell className="max-w-40 truncate text-xs text-smoke">{b.programSlug}</TableCell>
                        <TableCell>{toFa(b.guests)}</TableCell>
                        <TableCell>
                          <StatusBadge status={b.status} />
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
