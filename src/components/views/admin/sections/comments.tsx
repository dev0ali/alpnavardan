"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, Eye, MessageSquare, Pencil, Star } from "lucide-react";
import { AdminLoading, AdminPager, DeleteButton, EmptyHint, Field, MiniIconBtn } from "@/components/admin/admin-ui";
import { TestimonialsSection } from "@/components/views/admin/sections/testimonials";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { adminApi } from "@/components/admin/api";
import { toFa } from "@/lib/fa";
import { cn } from "@/lib/utils";

interface CommentRow {
  id: string;
  reportSlug: string;
  articleSlug?: string | null;
  name: string;
  body: string;
  dateLabel: string;
  createdAt: string;
  approved?: boolean;
  approvedAt?: string | null;
}

/** نشانی صفحهٔ نمایشی دیدگاه — گزارش سفر یا مقاله */
function targetHref(c: CommentRow): string {
  return c.articleSlug ? `/articles/${c.articleSlug}` : `/reports/${c.reportSlug}`;
}

/** ساعت ثبت دیدگاه (HH:mm با ارقام فارسی) از createdAt — خالی = ناموجود */
function timeLabel(createdAt?: string | null): string {
  if (!createdAt) return "";
  const d = new Date(createdAt);
  if (Number.isNaN(d.getTime())) return "";
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return toFa(`${hh}:${mm}`);
}

/** فقط خط اول متن دیدگاه — برای نمایش فشرده در لیست */
function firstLineOf(body: string): string {
  return (body ?? "").split("\n")[0].trim();
}

/** آیا ادامهٔ متن (خط دوم به بعد یا ادامهٔ طول) وجود دارد؟ */
function bodyHasMore(body: string): boolean {
  const first = firstLineOf(body);
  return body.length > first.length;
}

export function CommentsSection() {
  const [page, setPage] = useState(0);
  /** کامنت در حال ویرایش متن */
  const [editing, setEditing] = useState<CommentRow | null>(null);
  const [editBody, setEditBody] = useState("");
  const [editName, setEditName] = useState("");
  const [busy, setBusy] = useState(false);
  /** کامنت در حال مشاهدهٔ متن کامل (آیکون چشم) */
  const [viewing, setViewing] = useState<CommentRow | null>(null);
  /** فیلتر وضعیت — همه / منتظر تایید / تایید شده */
  const [filter, setFilter] = useState<"all" | "pending" | "approved">("all");

  const { data: payload, isPending, refetch } = useQuery({
    queryKey: ["admin-comments"],
    queryFn: () =>
      adminApi<{ items: CommentRow[]; pending: number }>("/api/admin/comments").then((d) => ({
        items: d?.items ?? [],
        pending: d?.pending ?? 0,
      })),
  });
  const items = payload?.items ?? [];

  const remove = async (c: CommentRow) => {
    const res = await adminApi(`/api/admin/comments?id=${encodeURIComponent(c.id)}`, { method: "DELETE" });
    if (!res) return;
    toast.success("دیدگاه حذف شد.");
    void refetch();
  };

  /** تایید/رد — تاییدشده‌ها در گزارش/مقاله عمومی می‌آیند */
  const moderate = async (c: CommentRow, approve: boolean) => {
    const res = await adminApi("/api/admin/comments", { method: "POST", body: { id: c.id, approve } });
    if (!res) return;
    toast.success(approve ? "دیدگاه تایید شد و در گزارش نمایش داده می‌شود." : "دیدگاه رد شد و از صفحات عمومی پنهان می‌شود.");
    void refetch();
  };

  const openEdit = (c: CommentRow) => {
    setEditBody(c.body);
    setEditName(c.name);
    setEditing(c);
  };

  const saveEdit = async () => {
    if (!editing) return;
    setBusy(true);
    const res = await adminApi("/api/admin/comments", {
      method: "PUT",
      body: { id: editing.id, body: editBody, name: editName },
    });
    setBusy(false);
    if (!res) return;
    toast.success("دیدگاه ویرایش شد.");
    setEditing(null);
    void refetch();
  };

  if (isPending || !payload) return <AdminLoading />;

  const filtered = items.filter((c) =>
    filter === "all" ? true : filter === "pending" ? !c.approved : c.approved
  );
  const PAGE_SIZE = 8;
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageRows = filtered.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  /** لباس فیلتر وضعیت */
  const chips: { key: "all" | "pending" | "approved"; label: string }[] = [
    { key: "all", label: `همه (${toFa(items.length)})` },
    { key: "pending", label: `در انتظار تایید (${toFa(payload.pending)})` },
    { key: "approved", label: `تایید شده (${toFa(items.length - payload.pending)})` },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-card px-4 py-3.5 shadow-card">
        <p className="text-sm font-extrabold text-forest-ink">
          {toFa(items.length)} دیدگاه ثبت شده
          {payload.pending > 0 ? ` · ${toFa(payload.pending)} مورد در انتظار تایید` : ""}
        </p>
        <div className="flex flex-wrap gap-1.5">
          {chips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => {
                setFilter(chip.key);
                setPage(0);
              }}
              className={cn(
                "rounded-full border px-3 py-1 text-[11px] font-bold transition-colors",
                filter === chip.key
                  ? "border-forest bg-forest text-white"
                  : "border-line bg-card text-smoke hover:text-forest-ink"
              )}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-line bg-card shadow-card">
          <EmptyHint icon={MessageSquare} title="دیدگاهی برای بازبینی نیست." />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyHint icon={Check} title="دیدگاهی با این وضعیت نیست." desc="فیلتر دیگری را امتحان کنید." />
      ) : (
        <>
          <div className="space-y-3">
            {pageRows.map((c) => {
              const isArticle = Boolean(c.articleSlug);
              const source = isArticle ? c.articleSlug : c.reportSlug;
              const approved = c.approved !== false;
              return (
                <article key={c.id} className="flex flex-col gap-1.5 rounded-xl border border-line bg-card p-3 shadow-card sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {/* نام نویسنده — هم‌اندازهٔ عنوان برنامه در جدول ثبت‌نام‌ها */}
                      <p className="text-[13px] font-bold leading-6 text-forest-ink">{c.name}</p>
                      {/* اسلاگ → هایپرلینک به صفحهٔ نمایشی گزارش/مقاله */}
                      <a
                        href={targetHref(c)}
                        target="_blank"
                        rel="noreferrer"
                        title="رفتن به صفحهٔ نمایشی این دیدگاه (تب جدید)"
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold underline underline-offset-4 hover:opacity-80",
                          isArticle ? "bg-lake-tint text-lake" : "bg-forest-tint text-forest-ink"
                        )}
                      >
                        {isArticle ? "مقاله" : "گزارش سفر"}: {source}
                      </a>
                      {/* وضعیت تایید */}
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-bold",
                          approved ? "bg-forest text-white" : "bg-warn-tint text-warn"
                        )}
                      >
                        {approved ? "تایید شده" : "در انتظار تایید"}
                      </span>
                      <span className="text-[11px] text-smoke">
                        {/* ساعت ثبت دیدگاه — جلوی تاریخ */}
                        {timeLabel(c.createdAt) ? <span className="me-2 tabular-fa">{timeLabel(c.createdAt)} ·</span> : null}
                        {c.dateLabel}
                      </span>
                    </div>
                    {/* فقط خط اول متن — اگر ادامه دارد «…»; استایل هم‌سان کد پیگیری در جدول ثبت‌نام */}
                    <p className="mt-0.5 truncate text-[11px] leading-5 text-smoke" title="برای دیدن متن کامل، آیکون چشم را بزنید">
                      {firstLineOf(c.body)}
                      {bodyHasMore(c.body) ? "…" : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    {/* فقط تایید برای دیدگاه در انتظار — رد برای تاییدشده‌ها لازم نیست */}
                    {approved ? null : (
                      <Button type="button" size="sm" className="gap-1.5" onClick={() => void moderate(c, true)}>
                        <Check className="size-4" />
                        تایید
                      </Button>
                    )}
                    <MiniIconBtn icon={Eye} title="نمایش متن کامل" onClick={() => setViewing(c)} />
                    <MiniIconBtn icon={Pencil} title="ویرایش متن" onClick={() => openEdit(c)} />
                    <DeleteButton onConfirm={() => void remove(c)} message={`دیدگاه «${c.name}» حذف شود؟`} />
                  </div>
                </article>
              );
            })}
          </div>
          <div className="rounded-2xl border border-line bg-card shadow-card">
            <AdminPager page={safePage} pageCount={pageCount} total={filtered.length} unit="دیدگاه" onPage={setPage} />
          </div>
        </>
      )}

      {/* دیالوگ مشاهدهٔ متن کامل دیدگاه */}
      <Dialog open={!!viewing} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent dir="rtl" className="max-w-[min(480px,calc(100%-2rem))]">
          <DialogHeader className="text-right">
            <DialogTitle className="flex items-center gap-2 font-display text-lg text-forest-ink">
              <Eye className="size-5 text-forest" />
              دیدگاه {viewing?.name}
            </DialogTitle>
            <DialogDescription className="tabular-fa">
              {viewing ? `${timeLabel(viewing.createdAt)} · ${viewing.dateLabel} — ${viewing.approved !== false ? "تایید شده" : "در انتظار تایید"}` : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[50vh] overflow-y-auto rounded-xl bg-sand/40 p-3 text-[13px] leading-7 whitespace-pre-wrap text-forest-ink scrollbar-slim">
            {viewing?.body}
          </div>
          <DialogFooter className="gap-2">
            {viewing && viewing.approved !== false ? (
              <MiniIconBtn
                icon={Pencil}
                title="ویرایش متن"
                onClick={() => {
                  const c = viewing;
                  setViewing(null);
                  openEdit(c);
                }}
              />
            ) : null}
            {viewing && viewing.approved !== false ? null : (
              <Button
                type="button"
                size="sm"
                disabled={busy}
                onClick={() => {
                  const c = viewing;
                  setViewing(null);
                  if (c) void moderate(c, true);
                }}
              >
                <Check className="size-4" />
                تایید
              </Button>
            )}
            <Button type="button" variant="ghost" size="sm" onClick={() => setViewing(null)}>
              بستن
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* دیالوگ ویرایش متن دیدگاه */}
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent dir="rtl" className="max-w-[min(560px,calc(100%-2rem))]">
          <DialogHeader className="text-right">
            <DialogTitle className="flex items-center gap-2 font-display text-xl text-forest-ink">
              <Pencil className="size-5 text-forest" />
              ویرایش دیدگاه — {editing?.name}
            </DialogTitle>
            <DialogDescription>
              متن و نام نمایشی دیدگاه را اصلاح کنید — نسخهٔ قبل جایگزین می‌شود.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Field label="نام نمایشی">
              <input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                maxLength={60}
                aria-label="نام نمایشی"
                className="h-10 w-full rounded-lg border border-line bg-card px-3 text-sm"
              />
            </Field>
            <Field label="متن دیدگاه" hint={`${toFa(editBody.length)} نویسه از حداکثر ۸۰۰`}>
              <Textarea rows={5} value={editBody} onChange={(e) => setEditBody(e.target.value)} maxLength={800} aria-label="متن دیدگاه" />
            </Field>
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" size="sm" disabled={busy} onClick={() => void saveEdit()}>
              ذخیره
            </Button>
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => setEditing(null)}>
              انصراف
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ── دیدگاه/نظرسنجی — ادغام دو بخش قدیمی در یک صفحهٔ دوتبه (۲۰۲۶-۱۱-۰۸) ── */

/**
 * CommentsPollsSection — آیتم واحد سایدبار «دیدگاه/نظرسنجی»:
 * تب اول دیدگاه‌های سایت (بازبینی/ویرایش) و تب دوم نظرسنجی کوهنوردان.
 * پیش‌فرض همان تب اول است؛ نشان قرمز دیدگاه‌های خوانده‌نشده سر جایش می‌ماند.
 */
export function CommentsPollsSection() {
  const [tab, setTab] = useState<"comments" | "polls">("comments");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-card px-4 py-3.5 shadow-card">
        <div role="tablist" aria-label="دیدگاه/نظرسنجی" className="flex flex-wrap gap-1.5">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "comments"}
            onClick={() => setTab("comments")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-[12px] font-bold transition-colors",
              tab === "comments"
                ? "border-forest bg-forest text-white"
                : "border-line bg-card text-smoke hover:text-forest-ink"
            )}
          >
            <MessageSquare className="size-3.5" />
            دیدگاه‌ها
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "polls"}
            onClick={() => setTab("polls")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-[12px] font-bold transition-colors",
              tab === "polls"
                ? "border-forest bg-forest text-white"
                : "border-line bg-card text-smoke hover:text-forest-ink"
            )}
          >
            <Star className="size-3.5" />
            نظرسنجی‌ها
          </button>
        </div>
        <p className="text-[11px] text-smoke">
          {tab === "comments"
            ? "بازبینی و ویرایش دیدگاه‌های گزارش‌ها و مقاله‌ها"
            : "نظرات امتیازدار کوهنوردان — همان نظرسنجی‌های قدیمی"}
        </p>
      </div>
      {tab === "comments" ? <CommentsSection /> : <TestimonialsSection />}
    </div>
  );
}
