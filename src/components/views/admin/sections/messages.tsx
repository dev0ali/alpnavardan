"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Inbox, Mail, Phone } from "lucide-react";
import { AdminLoading, AdminPager, DeleteButton, EmptyHint } from "@/components/admin/admin-ui";
import { adminApi } from "@/components/admin/api";
import { faDateParts, toFa } from "@/lib/fa";

interface MessageRow {
  id: string;
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  createdAt: string;
}

export function MessagesSection() {
  const qc = useQueryClient();
  const [page, setPage] = useState(0);
  const { data: items, isPending, refetch } = useQuery({
    queryKey: ["admin-messages"],
    queryFn: () => adminApi<{ items: MessageRow[] }>("/api/admin/messages").then((d) => d?.items ?? []),
  });

  // با باز شدن بخش، نشان قرمز پیام‌های تازه پاک می‌شود
  useEffect(() => {
    let alive = true;
    adminApi<{ ok: boolean }>("/api/admin/messages", { method: "POST" }).then((r) => {
      if (alive && r) void qc.invalidateQueries({ queryKey: ["admin-unseen"] });
    });
    return () => {
      alive = false;
    };
  }, [qc]);

  const remove = async (m: MessageRow) => {
    const res = await adminApi(`/api/admin/messages?id=${encodeURIComponent(m.id)}`, { method: "DELETE" });
    if (!res) return;
    toast.success("پیام حذف شد.");
    void refetch();
  };

  if (isPending || !items) return <AdminLoading />;

  const PAGE_SIZE = 15;
  const pageCount = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageRows = items.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-card px-4 py-3.5 shadow-card">
        <p className="text-sm font-extrabold text-forest-ink">{toFa(items.length)} پیام در صندوق</p>
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-line bg-card shadow-card">
          <EmptyHint icon={Inbox} title="صندوق پیام خالی است." desc="پیام‌های فرم «تماس با ما» اینجا نمایش داده می‌شوند." />
        </div>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            {pageRows.map((m) => (
              <article key={m.id} className="flex flex-col rounded-2xl border border-line bg-card p-4 shadow-card">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="truncate font-extrabold text-forest-ink">{m.subject || "بدون موضوع"}</h3>
                  <p className="mt-0.5 text-xs font-bold text-ink">{m.name}</p>
                </div>
                <span className="whitespace-nowrap text-[11px] text-smoke">
                  {faDateParts(String(m.createdAt).slice(0, 10))?.yearLabel ?? "—"}
                </span>
              </div>

              <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-smoke">
                <span className="flex items-center gap-1.5 rounded-lg bg-sand px-2 py-1" dir="ltr">
                  <Mail className="size-3" />
                  {m.email}
                </span>
                {m.phone ? (
                  <span className="flex items-center gap-1.5 rounded-lg bg-sand px-2 py-1 tabular-fa" dir="ltr">
                    <Phone className="size-3" />
                    {toFa(m.phone)}
                  </span>
                ) : null}
              </div>

              <p className="mt-3 flex-1 whitespace-pre-wrap rounded-xl bg-sand/60 p-3 text-xs leading-6 text-ink">
                {m.message}
              </p>

              <div className="mt-3 flex justify-end border-t border-line pt-2">
                <DeleteButton onConfirm={() => void remove(m)} message={`پیام «${m.subject || m.name}» حذف شود؟`} />
              </div>
            </article>
          ))}
          </div>
          <div className="rounded-2xl border border-line bg-card shadow-card">
            <AdminPager page={safePage} pageCount={pageCount} total={items.length} unit="پیام" onPage={setPage} />
          </div>
        </>
      )}
    </div>
  );
}
