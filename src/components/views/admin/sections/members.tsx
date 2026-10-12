"use client";

import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Inbox } from "lucide-react";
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

interface MemberRow {
  id: string;
  fullName: string;
  nationalId: string;
  birthLabel: string;
  phone: string;
  email: string;
  plan: string;
  city: string;
  experience: string;
  trackingCode: string;
  createdAt: string;
}

export function MembersSection() {
  const { data: items, isPending, refetch } = useQuery({
    queryKey: ["admin-members"],
    queryFn: () => adminApi<{ items: MemberRow[] }>("/api/admin/members").then((d) => d?.items ?? []),
  });

  const remove = async (m: MemberRow) => {
    const res = await adminApi(`/api/admin/members?id=${encodeURIComponent(m.id)}`, { method: "DELETE" });
    if (!res) return;
    toast.success(`عضویت «${m.fullName}» حذف شد.`);
    void refetch();
  };

  if (isPending || !items) return <AdminLoading />;

  return (
    <div className="rounded-2xl border border-line bg-card shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5">
        <p className="text-sm font-extrabold text-forest-ink">{toFa(items.length)} عضو باشگاه</p>
      </div>

      {items.length === 0 ? (
        <EmptyHint icon={Inbox} title="هنوز عضوی ثبت نشده است." />
      ) : (
        <div className="scrollbar-slim overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="border-line bg-sand/50 hover:bg-transparent">
                <TableHead className="text-right">نام</TableHead>
                <TableHead className="text-right">کد عضویت</TableHead>
                <TableHead className="text-right">نقشه عضویت</TableHead>
                <TableHead className="text-right">تماس</TableHead>
                <TableHead className="text-right">شهر</TableHead>
                <TableHead className="text-right">تجربه</TableHead>
                <TableHead className="text-right">تاریخ عضویت</TableHead>
                <TableHead className="text-right">حذف</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((m) => (
                <TableRow key={m.id} className="border-line">
                  <TableCell className="whitespace-nowrap font-bold text-forest-ink">{m.fullName}</TableCell>
                  <TableCell className="whitespace-nowrap tabular-fa">{toFa(m.trackingCode)}</TableCell>
                  <TableCell>
                    <span className="inline-block whitespace-nowrap rounded-full bg-forest-tint px-2.5 py-0.5 text-[11px] font-bold text-forest-ink">
                      {m.plan}
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs">
                    <p className="tabular-fa" dir="ltr">{toFa(m.phone)}</p>
                    <p className="text-[11px] text-smoke" dir="ltr">{m.email}</p>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs">{m.city}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-smoke">{m.experience}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-smoke">
                    {faDateParts(String(m.createdAt).slice(0, 10))?.yearLabel ?? "—"}
                  </TableCell>
                  <TableCell>
                    <DeleteButton
                      onConfirm={() => void remove(m)}
                      message={`کارت عضویت «${m.fullName}» برای همیشه حذف می‌شود. مطمئنید؟`}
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
