"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { MessageSquare } from "lucide-react";
import { AdminLoading, AdminPager, DeleteButton, EmptyHint } from "@/components/admin/admin-ui";
import { adminApi } from "@/components/admin/api";
import { faDateParts, toFa } from "@/lib/fa";

interface CommentRow {
  id: string;
  reportSlug: string;
  articleSlug?: string | null;
  name: string;
  body: string;
  dateLabel: string;
  createdAt: string;
}

export function CommentsSection() {
  const [page, setPage] = useState(0);
  const { data: items, isPending, refetch } = useQuery({
    queryKey: ["admin-comments"],
    queryFn: () => adminApi<{ items: CommentRow[] }>("/api/admin/comments").then((d) => d?.items ?? []),
  });

  const remove = async (c: CommentRow) => {
    const res = await adminApi(`/api/admin/comments?id=${encodeURIComponent(c.id)}`, { method: "DELETE" });
    if (!res) return;
    toast.success("دیدگاه حذف شد.");
    void refetch();
  };

  if (isPending || !items) return <AdminLoading />;

  const PAGE_SIZE = 8;
  const pageCount = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageRows = items.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-card px-4 py-3.5 shadow-card">
        <p className="text-sm font-extrabold text-forest-ink">{toFa(items.length)} دیدگاه ثبت شده</p>
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-line bg-card shadow-card">
          <EmptyHint icon={MessageSquare} title="دیدگاهی برای بازبینی نیست." />
        </div>
      ) : (
        <>
          <div className="space-y-3">
            {pageRows.map((c) => {
              const isArticle = Boolean(c.articleSlug);
              const source = isArticle ? c.articleSlug : c.reportSlug;
              return (
              <article key={c.id} className="flex flex-col gap-2 rounded-2xl border border-line bg-card p-4 shadow-card sm:flex-row sm:items-start">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-bold text-forest-ink">{c.name}</p>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        isArticle ? "bg-lake-tint text-lake" : "bg-forest-tint text-forest-ink"
                      }`}
                    >
                      {isArticle ? "مقاله" : "گزارش سفر"}: {source}
                    </span>
                    <span className="text-[11px] text-smoke">{c.dateLabel}</span>
                  </div>
                  <p className="mt-2 text-xs leading-6 text-ink">{c.body}</p>
                </div>
                <DeleteButton onConfirm={() => void remove(c)} message={`دیدگاه «${c.name}» حذف شود؟`} />
              </article>
            );
          })}
          </div>
          <div className="rounded-2xl border border-line bg-card shadow-card">
            <AdminPager page={safePage} pageCount={pageCount} total={items.length} unit="دیدگاه" onPage={setPage} />
          </div>
        </>
      )}
    </div>
  );
}
