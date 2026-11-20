"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Eye, EyeOff, Inbox, Mail, Phone } from "lucide-react";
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

const PAGE_SIZE = 20;

export function MessagesSection() {
  const qc = useQueryClient();
  const [page, setPage] = useState(0);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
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

  const toggle = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  if (isPending || !items) return <AdminLoading />;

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
        <div className="overflow-hidden rounded-2xl border border-line bg-card shadow-card">
          <div className="grid gap-3 p-4 lg:grid-cols-2">
            {pageRows.map((m) => {
              const isOpen = expanded.has(m.id);
              return (
                <article key={m.id} className="flex flex-col rounded-xl border border-line bg-sand/50 p-4 transition-colors hover:border-forest/25">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="min-w-0 truncate text-[14px] font-extrabold text-forest-ink" dir="auto">
                      {m.subject || "بدون موضوع"}
                    </h3>
                    <span className="shrink-0 text-[10.5px] text-smoke tabular-fa">
                      {faDateParts(String(m.createdAt).slice(0, 10))?.yearLabel ?? "—"}
                    </span>
                  </div>

                  <p className="mt-1 text-[12px] font-bold text-ink" dir="auto">
                    {m.name}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-smoke">
                    <span className="flex items-center gap-1.5" dir="ltr">
                      <Mail className="size-3 shrink-0" aria-hidden />
                      {m.email}
                    </span>
                    {m.phone ? (
                      <span className="flex items-center gap-1.5 tabular-fa" dir="ltr">
                        <Phone className="size-3 shrink-0" aria-hidden />
                        {toFa(m.phone)}
                      </span>
                    ) : null}
                  </div>

                  {isOpen ? (
                    <p className="mt-2.5 whitespace-pre-wrap text-right text-xs leading-6 text-ink" dir="auto">
                      {m.message}
                    </p>
                  ) : (
                    <p className="mt-2.5 truncate text-right text-xs leading-6 text-ink/80" dir="auto">
                      {m.message}
                    </p>
                  )}

                  <div className="mt-3 flex items-center justify-end gap-1 border-t border-line pt-2">
                    <button
                      type="button"
                      onClick={() => toggle(m.id)}
                      title={isOpen ? "بستن متن" : "مشاهدهٔ متن کامل"}
                      aria-label={isOpen ? "بستن متن" : "مشاهدهٔ متن کامل"}
                      aria-expanded={isOpen}
                      className="grid size-8 place-items-center rounded-lg text-smoke transition-colors hover:bg-lake-tint hover:text-forest"
                    >
                      {isOpen ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                    <DeleteButton onConfirm={() => void remove(m)} message={`پیام «${m.subject || m.name}» حذف شود؟`} />
                  </div>
                </article>
              );
            })}
          </div>
          <AdminPager page={safePage} pageCount={pageCount} total={items.length} unit="پیام" onPage={setPage} />
        </div>
      )}
    </div>
  );
}
