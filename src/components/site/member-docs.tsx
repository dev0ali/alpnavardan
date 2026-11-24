"use client";

import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownToLine,
  Ban,
  CheckCircle2,
  Download,
  FileText,
  ImagePlus,
  Loader2,
  SendHorizonal,
  UploadCloud,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { toFa } from "@/lib/fa";

/**
 * مدارک من — در پنل کاربری:
 * - «دریافتی»: کاربر فایل را آپلود می‌کند (پیش‌نمایش بندانگشتی قبل از ارسال +
 *   امکان پاک‌کردن و انتخاب مجدد) و پس از ارسال فقط نام فایل و وضعیت تایید
 *   ادمین را می‌بیند (فایل آپلودی خودش دانلودشدنی نیست).
 * - «ارسالی»: فایلی که گروه برای کاربر فرستاده (مثل بیمه ورزشی) — با دکمهٔ
 *   دانلود، بدون هیچ محدودیتی برای کاربر.
 */

interface DocFile {
  name: string;
  url: string;
  ext: string;
  dateLabel: string;
}

interface UserDoc {
  id: string;
  name: string;
  kind: "send" | "receive";
  global: boolean;
  userFile: DocFile | null;
  userStatus: "none" | "pending" | "approved";
  adminFile: DocFile | null;
}

interface PendingFile {
  file: File;
  previewUrl: string;
}

export function MemberDocs() {
  const qc = useQueryClient();
  const [pending, setPending] = useState<Record<string, PendingFile | null>>({});
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});

  const { data: docs, isPending, isError, refetch } = useQuery({
    queryKey: ["my-docs"],
    queryFn: () =>
      fetch("/api/auth/docs")
        .then((r) => (r.ok ? (r.json() as Promise<{ docs?: UserDoc[] }>) : Promise.reject(new Error("401"))))
        .then((d) => (Array.isArray(d.docs) ? d.docs : [])),
  });

  const pick = (id: string, file: File | undefined) => {
    if (!file) return;
    if (!/^(image\/|application\/pdf$)/.test(file.type) && !/\.(pdf|jpe?g|png|webp)$/i.test(file.name)) {
      toast.error("فقط فایل PDF یا تصویر مجاز است.");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      toast.error("حجم فایل بیش از حد مجاز است (۸ مگابایت).");
      return;
    }
    // پیش‌نمایش بندانگشتی محلی — تا قبل از ارسال، قابل پاک‌کردن و تعویض است
    setPending((p) => ({ ...p, [id]: { file, previewUrl: URL.createObjectURL(file) } }));
  };

  const clearPending = (id: string) => {
    setPending((p) => {
      const cur = p[id];
      if (cur) URL.revokeObjectURL(cur.previewUrl);
      return { ...p, [id]: null };
    });
    if (inputs.current[id]) inputs.current[id]!.value = "";
  };

  const send = async (doc: UserDoc) => {
    const cur = pending[doc.id];
    if (!cur) return;
    setUploadingId(doc.id);
    try {
      const fd = new FormData();
      fd.append("file", cur.file);
      fd.append("docId", doc.id);
      const res = await fetch("/api/auth/docs", { method: "POST", body: fd });
      const out = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !out?.ok) {
        toast.error(out?.error ?? "ارسال مدرک انجام نشد.");
        return;
      }
      clearPending(doc.id);
      toast.success("مدرک شما ارسال شد و در انتظار تایید گروه است.");
      void qc.invalidateQueries({ queryKey: ["my-docs"] });
    } catch {
      toast.error("ارتباط با سرور برقرار نشد.");
    } finally {
      setUploadingId(null);
    }
  };

  if (isPending) {
    return (
      <div className="flex items-center gap-2 py-6 text-sm text-smoke" role="status">
        <Loader2 className="size-4 animate-spin" />
        در حال بارگذاری مدارک…
      </div>
    );
  }

  if (isError) {
    return (
      <div className="rounded-2xl border border-bad/25 bg-bad-tint/40 p-6 text-center">
        <FileText className="mx-auto size-6 text-bad" aria-hidden="true" />
        <p className="mt-2 text-sm font-bold text-forest-ink">دریافت فهرست مدارک انجام نشد.</p>
        <p className="mt-1 text-xs text-smoke">ارتباط با سرور یا وضعیت نشست کاربری را بررسی کنید و دوباره تلاش کنید.</p>
        <Button type="button" variant="outline" size="sm" className="mt-4" onClick={() => void refetch()}>
          تلاش مجدد
        </Button>
      </div>
    );
  }

  const docList = Array.isArray(docs) ? docs : [];

  if (docList.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-line bg-sand/40 p-6 text-center">
        <FileText className="size-6 text-smoke mx-auto" />
        <p className="mt-2 text-sm font-bold text-forest-ink">مدرکی برای شما تعریف نشده است.</p>
        <p className="text-xs text-smoke mt-1">مدارک درخواستی گروه اینجا نمایش داده می‌شود.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {docList.map((d) => {
        const cur = pending[d.id];
        return (
          <div key={d.id} className="rounded-2xl border border-line bg-card p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <p className="text-[15px] font-extrabold text-forest-ink">{d.name}</p>
                <span aria-hidden="true" className="text-line">·</span>
                {d.kind === "send" ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-lake">
                    <SendHorizonal className="size-3.5" aria-hidden="true" />
                    ارسالی از گروه
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-smoke">
                    <ArrowDownToLine className="size-3.5" aria-hidden="true" />
                    دریافتی از شما
                  </span>
                )}
              </div>

              {d.kind === "receive" ? (
                d.userStatus === "approved" ? (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-ok">
                    <CheckCircle2 className="size-3.5" aria-hidden="true" />
                    تاییدشده
                  </span>
                ) : d.userStatus === "pending" ? (
                  <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                    در انتظار تایید گروه
                  </span>
                ) : (
                  <span className="text-xs font-medium text-smoke">ارسال نشده</span>
                )
              ) : d.adminFile ? (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-ok">
                  <CheckCircle2 className="size-3.5" aria-hidden="true" />
                  آماده دانلود
                </span>
              ) : (
                <span className="text-xs font-medium text-smoke">در انتظار ارسال گروه</span>
              )}
            </div>

            <div className="mt-3">
              {/* مدرک ارسالی گروه — قابل دانلود برای کاربر */}
              {d.kind === "send" ? (
                d.adminFile ? (
                  <a
                    href={d.adminFile.url}
                    download
                    className="inline-flex items-center gap-2 rounded-lg bg-forest px-4 h-10 text-sm font-bold text-white hover:bg-forest-deep transition-colors"
                  >
                    <Download className="size-4" />
                    دانلود {d.name}
                  </a>
                ) : (
                  <p className="text-xs text-smoke leading-6 rounded-xl bg-sand/60 border border-line px-3 py-2.5">
                    هنوز از سوی گروه ارسال نشده است — به‌محض آماده‌شدن، دکمهٔ دانلود همین‌جا قرار می‌گیرد.
                  </p>
                )
              ) : (
                /* مدرک دریافتی از کاربر — آپلود با پیش‌نمایش، بدون دانلود مجدد */
                <div className="space-y-2.5">
                  {d.userFile && !cur ? (
                    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-sand/50 px-3 py-2.5">
                      <FileText className="size-4 shrink-0 text-forest-ink" />
                      <span className="min-w-0 flex-1 truncate text-xs font-bold text-ink">{d.userFile.name}</span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 gap-1.5 text-xs"
                        onClick={() => inputs.current[d.id]?.click()}
                      >
                        <UploadCloud className="size-3.5" />
                        ارسال نسخهٔ جدید
                      </Button>
                    </div>
                  ) : null}

                  {/* پیش‌نمایش محلی قبل از ارسال */}
                  {cur ? (
                    <div className="rounded-lg border border-forest/30 bg-forest-tint/30 p-3">
                      <div className="flex items-center gap-3">
                        {cur.file.type.startsWith("image/") ? (
                          <img src={cur.previewUrl} alt="پیش‌نمایش مدرک" className="size-14 rounded-lg border border-line object-cover" />
                        ) : (
                          <span className="grid size-14 place-items-center rounded-lg border border-line bg-card text-bad">
                            <FileText className="size-6" />
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold text-ink">{cur.file.name}</p>
                          <p className="text-[11px] text-smoke mt-0.5">پیش‌نمایش — پیش از ارسال می‌توانید حذفش کنید</p>
                        </div>
                        <Button type="button" variant="ghost" size="sm" className="size-8 p-0 text-bad hover:text-bad hover:bg-bad-tint" onClick={() => clearPending(d.id)} aria-label="حذف فایل انتخابی" title="حذف و انتخاب مجدد">
                          <Ban className="size-4" />
                        </Button>
                      </div>
                      <Button type="button" size="sm" className="mt-2.5 w-full gap-1.5" onClick={() => void send(d)} disabled={uploadingId === d.id}>
                        {uploadingId === d.id ? <Loader2 className="size-4 animate-spin" /> : <UploadCloud className="size-4" />}
                        ارسال برای تایید گروه
                      </Button>
                    </div>
                  ) : null}

                  <input
                    ref={(el) => {
                      inputs.current[d.id] = el;
                    }}
                    type="file"
                    accept=".pdf,image/*"
                    className="hidden"
                    onChange={(e) => pick(d.id, e.target.files?.[0])}
                  />
                  {!d.userFile && !cur ? (
                    <button
                      type="button"
                      onClick={() => inputs.current[d.id]?.click()}
                      className="w-full rounded-xl border border-dashed border-forest/35 bg-forest-tint/40 hover:bg-forest-tint transition-colors p-4 text-center"
                    >
                      <ImagePlus className="size-6 text-forest-ink mx-auto" />
                      <span className="block mt-1.5 text-sm font-bold text-forest-ink">آپلود {d.name}</span>
                      <span className="block text-[11px] text-smoke mt-0.5">PDF یا تصویر — حداکثر ۸ مگابایت</span>
                    </button>
                  ) : null}
                  {d.userStatus === "approved" ? (
                    <p className="text-[11px] text-ok flex items-center gap-1.5">
                      <CheckCircle2 className="size-3.5" />
                      مدرک شما توسط گروه تایید شده است؛ برای به‌روزرسانی می‌توانید نسخهٔ جدید بفرستید.
                    </p>
                  ) : null}
                </div>
              )}
            </div>
          </div>
        );
      })}
      <p className="text-[11px] text-smoke leading-6">
        {toFa(docList.filter((d) => d.kind === "receive").length)} مدرک در انتظار/دریافتی از شما · فایل‌های آپلودی شما پس از ارسال فقط با نام نمایش داده می‌شوند و قابل دانلود مجدد نیستند.
      </p>
    </div>
  );
}
