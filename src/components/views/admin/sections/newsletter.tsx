"use client";

import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Rss } from "lucide-react";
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

interface SubscriberRow {
  id: string;
  email: string;
  createdAt: string;
}

export function NewsletterSection() {
  const { data: items, isPending, refetch } = useQuery({
    queryKey: ["admin-newsletter"],
    queryFn: () => adminApi<{ items: SubscriberRow[] }>("/api/admin/newsletter").then((d) => d?.items ?? []),
  });

  const remove = async (s: SubscriberRow) => {
    const res = await adminApi(`/api/admin/newsletter?id=${encodeURIComponent(s.id)}`, { method: "DELETE" });
    if (!res) return;
    toast.success(`${s.email} از خبرنامه حذف شد.`);
    void refetch();
  };

  if (isPending || !items) return <AdminLoading />;

  return (
    <div className="rounded-2xl border border-line bg-card shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5">
        <p className="text-sm font-extrabold text-forest-ink">{toFa(items.length)} مشترک خبرنامه</p>
      </div>

      {items.length === 0 ? (
        <EmptyHint icon={Rss} title="هنوز مشترکی ثبت نشده است." />
      ) : (
        <div className="scrollbar-slim overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="border-line bg-sand/50 hover:bg-transparent">
                <TableHead className="text-right">ایمیل</TableHead>
                <TableHead className="text-right">تاریخ عضویت</TableHead>
                <TableHead className="text-right">حذف</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((s) => (
                <TableRow key={s.id} className="border-line">
                  <TableCell dir="ltr" className="text-left font-bold text-forest-ink">
                    {s.email}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-smoke">
                    {faDateParts(String(s.createdAt).slice(0, 10))?.yearLabel ?? "—"}
                  </TableCell>
                  <TableCell>
                    <DeleteButton onConfirm={() => void remove(s)} message={`${s.email} از خبرنامه حذف شود؟`} />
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
