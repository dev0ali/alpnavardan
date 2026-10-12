"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/lib/admin-auth-client";
import { cn } from "@/lib/utils";

/**
 * اکشن‌های دیدگاه خود نویسنده — ویرایش/حذف تا ۵ دقیقه پس از ثبت.
 * سرور هم همین محدودیت را اعمال می‌کند (PATCH/DELETE /api/comments/[id])؛
 * ادمین/ویرایشگر از پنل مدیریت بدون محدودیت زمانی دسترسی دارند.
 */

export const COMMENT_EDIT_WINDOW_MS = 5 * 60 * 1000;

export interface CommentLike {
  id: string;
  ownerId?: string | null;
  createdAt?: string | null;
  body: string;
}

export function canEditOwn(comment: CommentLike, sessionId: string | undefined): boolean {
  return Boolean(
    sessionId &&
    comment.ownerId &&
    comment.ownerId === sessionId &&
    comment.createdAt &&
    Date.now() - new Date(comment.createdAt).getTime() <= COMMENT_EDIT_WINDOW_MS
  );
}

/** تیک هر ۱۵ ثانیه — دکمه‌ها بعد از پایان مهلت محو شوند. */
export function useEditWindowTicker() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const i = setInterval(() => setTick((t) => t + 1), 15_000);
    return () => clearInterval(i);
  }, []);
}

export function OwnCommentActions({
  comment,
  onEdited,
  onDeleted,
  className,
}: {
  comment: CommentLike;
  onEdited: (id: string, body: string, dateLabel: string) => void;
  onDeleted: (id: string) => void;
  className?: string;
}) {
  const session = useAuth((s) => s.user);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(comment.body);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const confirmTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (confirmTimer.current) clearTimeout(confirmTimer.current); }, []);

  if (!canEditOwn(comment, session?.id)) return null;

  const save = async () => {
    if (draft.trim().length < 5) {
      toast.error("متن دیدگاه دست‌کم ۵ نویسه باشد.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/comments/${comment.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: draft.trim() }),
      });
      const out = (await res.json().catch(() => null)) as { ok?: boolean; comment?: { dateLabel: string }; error?: string } | null;
      if (!res.ok || !out?.ok) {
        toast.error(out?.error ?? "ویرایش دیدگاه انجام نشد.");
        return;
      }
      onEdited(comment.id, draft.trim(), out.comment?.dateLabel ?? comment.body);
      setEditing(false);
      toast.success("دیدگاه شما ویرایش شد.");
    } catch {
      toast.error("ارتباط با سرور برقرار نشد.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!confirming) {
      setConfirming(true);
      if (confirmTimer.current) clearTimeout(confirmTimer.current);
      confirmTimer.current = setTimeout(() => setConfirming(false), 3500);
      return;
    }
    if (confirmTimer.current) clearTimeout(confirmTimer.current);
    setBusy(true);
    try {
      const res = await fetch(`/api/comments/${comment.id}`, { method: "DELETE" });
      const out = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !out?.ok) {
        toast.error(out?.error ?? "حذف دیدگاه انجام نشد.");
        return;
      }
      onDeleted(comment.id);
      toast.success("دیدگاه شما حذف شد.");
    } catch {
      toast.error("ارتباط با سرور برقرار نشد.");
    } finally {
      setBusy(false);
    }
  };

  if (editing) {
    return (
      <div className={cn("mt-2 space-y-2", className)}>
        <Textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={3} aria-label="ویرایش دیدگاه" />
        <div className="flex gap-2">
          <Button type="button" size="sm" className="h-8 gap-1.5 text-xs" onClick={() => void save()} disabled={busy}>
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : null}
            ذخیره ویرایش
          </Button>
          <Button type="button" size="sm" variant="ghost" className="h-8 text-xs" onClick={() => { setEditing(false); setDraft(comment.body); }} disabled={busy}>
            انصراف
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className={cn("flex items-center gap-1", className)}>
      <button
        type="button"
        onClick={() => { setDraft(comment.body); setEditing(true); }}
        className="grid size-7 place-items-center rounded-lg text-smoke hover:bg-forest-tint hover:text-forest-ink transition-colors"
        aria-label="ویرایش دیدگاه من"
        title="ویرایش (تا ۵ دقیقه پس از ثبت)"
      >
        <Pencil className="size-3.5" />
      </button>
      <button
        type="button"
        onClick={() => void remove()}
        disabled={busy}
        className={cn(
          "inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-bold transition-colors",
          confirming ? "bg-bad text-white" : "text-smoke hover:bg-bad-tint hover:text-bad"
        )}
        aria-label="حذف دیدگاه من"
        title={confirming ? "برای تایید حذف دوباره بزنید" : "حذف (تا ۵ دقیقه پس از ثبت)"}
      >
        {busy ? <Loader2 className="size-3.5 animate-spin" /> : confirming ? null : <Trash2 className="size-3.5" />}
        {confirming ? "مطمئنید؟" : ""}
      </button>
    </div>
  );
}
