"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Ticket } from "lucide-react";
import { toast } from "sonner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AdminLoading, DeleteButton, EmptyHint } from "@/components/admin/admin-ui";
import { adminApi } from "@/components/admin/api";
import { faDateParts, toFa } from "@/lib/fa";

interface BookingRow {
  id: string;
  programSlug: string;
  fullName: string;
  phone: string;
  email: string;
  guests: number;
  trackingCode: string;
  status: string;
  createdAt: string;
}

const STATUS_OPTIONS = ["تاییدشده", "لغوشده"] as const;

function StatusSelect({ booking, onDone }: { booking: BookingRow; onDone: () => void }) {
  const change = async (status: string) => {
    if (status === booking.status) return;
    const res = await adminApi("/api/admin/bookings", { method: "PUT", body: { id: booking.id, status } });
    if (!res) return;
    toast.success(
      status === "لغوشده"
        ? `رزرو ${toFa(booking.trackingCode)} لغو و صندلی‌ها آزاد شد.`
        : `وضعیت رزرو ${toFa(booking.trackingCode)} به «تاییدشده» تغییر کرد.`
    );
    onDone();
  };

  return (
    <Select value={booking.status} onValueChange={(v) => void change(v)} dir="rtl">
      <SelectTrigger
        size="sm"
        aria-label={`وضعیت رزرو ${toFa(booking.trackingCode)}`}
        className={`h-8 w-32 border-0 text-[11px] font-bold ${
          booking.status === "لغوشده" ? "bg-bad-tint text-bad" : "bg-ok-tint text-ok"
        }`}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {STATUS_OPTIONS.map((s) => (
          <SelectItem key={s} value={s}>
            {s}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function BookingsSection() {
  const { data: items, isPending, refetch } = useQuery({
    queryKey: ["admin-bookings"],
    queryFn: () => adminApi<{ items: BookingRow[] }>("/api/admin/bookings").then((d) => d?.items ?? []),
  });

  const remove = async (b: BookingRow) => {
    const res = await adminApi(`/api/admin/bookings?id=${encodeURIComponent(b.id)}`, { method: "DELETE" });
    if (!res) return;
    toast.success(`رزرو ${toFa(b.trackingCode)} حذف شد.`);
    void refetch();
  };

  if (isPending || !items) return <AdminLoading />;

  return (
    <div className="rounded-2xl border border-line bg-card shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5">
        <p className="text-sm font-extrabold text-forest-ink">{toFa(items.length)} رزرو ثبت شده</p>
      </div>

      {items.length === 0 ? (
        <EmptyHint icon={Ticket} title="هنوز رزروی ثبت نشده است." />
      ) : (
        <div className="scrollbar-slim overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="border-line bg-sand/50 hover:bg-transparent">
                <TableHead className="text-right">کد پیگیری</TableHead>
                <TableHead className="text-right">نام</TableHead>
                <TableHead className="text-right">تماس</TableHead>
                <TableHead className="text-right">برنامه</TableHead>
                <TableHead className="text-right">نفرات</TableHead>
                <TableHead className="text-right">وضعیت</TableHead>
                <TableHead className="text-right">تاریخ ثبت</TableHead>
                <TableHead className="text-right">حذف</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((b) => (
                <TableRow key={b.id} className="border-line">
                  <TableCell className="whitespace-nowrap tabular-fa font-bold">{toFa(b.trackingCode)}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    <p className="font-bold text-forest-ink">{b.fullName}</p>
                    <p className="text-[11px] text-smoke">{b.email}</p>
                  </TableCell>
                  <TableCell className="tabular-fa whitespace-nowrap text-xs" dir="ltr">
                    {toFa(b.phone)}
                  </TableCell>
                  <TableCell className="max-w-40 truncate text-xs text-smoke">{b.programSlug}</TableCell>
                  <TableCell className="tabular-fa">{toFa(b.guests)}</TableCell>
                  <TableCell>
                    <StatusSelect booking={b} onDone={() => void refetch()} />
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-smoke">
                    {faDateParts(String(b.createdAt).slice(0, 10))?.yearLabel ?? "—"}
                  </TableCell>
                  <TableCell>
                    <DeleteButton
                      onConfirm={() => void remove(b)}
                      message={`رزرو ${toFa(b.trackingCode)} (${b.fullName}) حذف شود؟ صندلی‌ها بازگردانده نمی‌شوند.`}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
