"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import Image from "next/image";
import { Heart, Footprints, Mountain, MountainSnow, Clock, Undo2, TrendingUp, Send, Loader2 } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Breadcrumb, InitialsAvatar, DifficultyBadge } from "@/components/site/ui-bits";
import { Lightbox } from "@/components/site/lightbox";
import { RichHtml } from "@/components/site/rich-html";
import { TrackView, type TrackData } from "@/components/site/track-view";
import { faNumber, toFa } from "@/lib/fa";
import { useUi } from "@/lib/store";
import { useAuth } from "@/lib/admin-auth-client";
import { OwnCommentActions, useEditWindowTicker } from "@/components/site/comment-actions";
import { useReading } from "@/lib/reading";
import type { Report, CommentItem, GalleryPhoto } from "@/lib/types";

interface Payload {
  report: Report;
  comments: CommentItem[];
  related: Report[];
}

/** «مسیر ثبت‌شده گزارش» — real Track file linked from the admin; skipped silently on 404.
 *  Constrained size (max-w-900, fixed map height) — the track used to render oversized. */
function ReportRealTrack({ trackSlug }: { trackSlug: string }) {
  const { data, isError } = useQuery({
    queryKey: ["track", trackSlug],
    queryFn: () => fetch(`/api/tracks/${encodeURIComponent(trackSlug)}`).then((r) => (r.ok ? (r.json() as Promise<{ track: TrackData }>) : null)),
    retry: false,
    staleTime: 60_000,
  });
  if (isError || !data?.track) return null;
  return (
    <section className="mx-auto mt-12 w-full max-w-[900px]" aria-labelledby="report-track">
      <h2 id="report-track" className="mb-5 text-2xl text-forest-ink">مسیر ثبت‌شده گزارش</h2>
      <TrackView track={data.track} size="compact" />
    </section>
  );
}

export function ReportDetailView({ slug }: { slug: string }) {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["report", slug],
    queryFn: () => fetch(`/api/reports/${slug}`).then((r) => r.json() as Promise<Payload>),
  });
  const recordReportRead = useReading((s) => s.recordReport);
  const user = useUi((s) => s.user);
  const session = useAuth((st) => st.user);
  useEditWindowTicker();
  const requireAuth = useUi((s) => s.requireAuth);

  // Track the read for the «راوی ارتفاعات» achievement (slug only, once per visit).
  useEffect(() => {
    if (data?.report) recordReportRead(data.report.slug);
  }, [data, recordReportRead]);

  const [liked, setLiked] = useState(false);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 py-16 space-y-4">
        <div className="h-8 w-2/3 rounded skeleton-fa" />
        <div className="aspect-[16/7] rounded-2xl skeleton-fa" />
        <div className="h-40 rounded-2xl skeleton-fa" />
      </div>
    );
  }
  if (!data?.report) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 py-24 text-center">
        <h1 className="text-2xl text-forest-ink">گزارش یافت نشد</h1>
        <a href="/reports" className="text-forest-ink underline underline-offset-4 mt-4 inline-block">بازگشت به گزارش‌ها</a>
      </div>
    );
  }

  const r = data.report;
  const location = [r.province, r.cityRegion].filter(Boolean).join(" - ");

  const like = async (e: React.MouseEvent) => {
    if (!requireAuth(e, "پسندیدن گزارش")) return;
    if (liked) return;
    setLiked(true);
    // optimistic local bump
    qc.setQueryData<Payload>(["report", slug], (old) =>
      old ? { ...old, report: { ...old.report, likes: old.report.likes + 1 } } : old
    );
  };

  const submitComment = async (e?: React.MouseEvent) => {
    if (e && !requireAuth(e, "ثبت دیدگاه")) return;
    // نام مؤثر — فیلد نام برای کاربر لاگین‌شده فقط‌خواندنی است و نام حساب را
    // نمایش می‌دهد؛ state فقط وقتی پر می‌شود که کاربر چیزی تایپ کرده باشد.
    const finalName = name.trim() || user?.name?.trim() || "";
    if (!finalName || body.trim().length < 5) {
      toast.error("نام و متن دیدگاه (حداقل ۵ نویسه) را وارد کنید.");
      return;
    }
    setSending(true);
    try {
      const res = await fetch(`/api/reports/${slug}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: finalName, body }),
      });
      const out = await res.json();
      if (out.ok) {
        toast.success("دیدگاه شما ثبت شد؛ پس از تایید نمایش داده می‌شود.");
        setName("");
        setBody("");
        qc.invalidateQueries({ queryKey: ["report", slug] });
      } else {
        toast.error(out.error ?? "ثبت دیدگاه انجام نشد.");
      }
    } catch {
      toast.error("ارتباط با سرور برقرار نشد.");
    } finally {
      setSending(false);
    }
  };

  const lightboxPhotos: GalleryPhoto[] = r.images.map((url, i) => ({
    id: `lb-${i}`,
    url,
    title: `${r.title} — تصویر ${toFa(i + 1)}`,
    dateLabel: r.dateLabel,
    location: r.programTitle,
    peak: r.programTitle,
    photographer: r.author,
    category: "",
    tall: false,
  }));

  return (
    <div className="animate-in-fa">
      <div className="mx-auto max-w-[1200px] px-4 md:px-6 pt-5 pb-4">
        <Breadcrumb items={[{ label: "خانه", href: "/" }, { label: "گزارش‌ها", href: "/reports" }, { label: r.title }]} />
      </div>

      {/* Article header */}
      <header className="mx-auto max-w-[820px] px-4 md:px-6 pt-4 text-center">
        <h1 className="text-[28px] md:text-[40px] text-forest-ink leading-snug">{r.title}</h1>
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm text-smoke mt-4">
          {location && (
            <>
              <span>لوکیشن: <b className="text-ink">{location}</b></span>
              <span className="opacity-40">|</span>
            </>
          )}
          <span>تاریخ صعود: <b className="text-ink">{r.dateLabel}</b></span>
          <span className="opacity-40">|</span>
          <span>سرپرست: <b className="text-ink">{r.author}</b></span>
          <span className="opacity-40">|</span>
          <span>مدت: {r.durationLabel}</span>
          <span className="opacity-40">|</span>
          <DifficultyBadge difficulty={r.difficulty} />
        </div>
      </header>

      {/* Cover — وقتی کاور ندارد رندر نشود (src خالی خطای کنسول می‌سازد) */}
      {r.cover ? (
        <div className="mx-auto max-w-[1100px] px-4 md:px-6 mt-8">
          <div className="relative aspect-[16/7] rounded-2xl overflow-hidden shadow-card">
            <Image src={r.cover} alt={r.title} fill priority className="object-cover" sizes="(max-width:768px) 100vw, 1100px" />
          </div>
        </div>
      ) : null}

      {/* Body 720px centered, right-aligned text */}
      <div className="mx-auto max-w-[720px] px-4 md:px-6 mt-10">
        <div className="bg-card rounded-2xl border border-line p-5 flex items-center gap-3 mb-8">
          <InitialsAvatar name={r.author} size={52} ring />
          <div className="text-right">
            <div className="text-xs text-smoke">نوشته از:</div>
            <div className="font-bold">{r.author}</div>
            <div className="text-xs text-forest-ink">{r.authorRole}</div>
          </div>
          <button
            onClick={like}
            title={user ? "پسندیدن" : "برای پسندیدن وارد شوید"}
            className={`mr-auto inline-flex items-center gap-2 rounded-full border px-4 h-11 text-sm font-bold transition-colors ${
              liked ? "bg-bad-tint border-bad/30 text-bad" : "border-line text-smoke hover:border-bad hover:text-bad"
            }`}
            aria-pressed={liked}
          >
            <Heart className={`size-4.5 ${liked ? "fill-bad" : ""}`} />
            {toFa(r.likes)}
          </button>
        </div>

        <RichHtml
          html={r.content}
          className="text-right"
          plainClassName="space-y-5 text-[15.5px] leading-9 text-ink/90 text-right"
        />

        {/* Masonry gallery — داخل کانتینر متن اصلی (۷۲۰px) با همان padding تا لبه‌ها در همهٔ بریک‌پوینت‌ها با متن هم‌تراز بماند */}
        <h2 className="text-2xl text-forest-ink mt-12 mb-5">تصاویر این صعود</h2>
        <div className="masonry-fa">
          {r.images.map((url, i) => (
            <button
              key={i}
              onClick={() => setLightbox(i)}
              className="relative w-full rounded-xl overflow-hidden group"
              style={{ height: 200 + ((i * 67) % 140) }}
              aria-label={`بزرگ‌نمایی تصویر ${toFa(i + 1)}`}
            >
              <Image src={url} alt={`${r.title} ${toFa(i + 1)}`} fill sizes="(max-width:768px) 50vw, 260px" className="object-cover transition-transform duration-500 group-hover:scale-105" />
            </button>
          ))}
        </div>
      </div>

      {/* مسیر ثبت‌شده گزارش — Track واقعی GPX/KML مرتبط با این گزارش */}
      {r.trackSlug ? <ReportRealTrack trackSlug={r.trackSlug} /> : null}

      {/* Route stats — آمار صعود */}
      <div className="mx-auto max-w-[1200px] px-4 md:px-6 mt-12">
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {[
            { Icon: Clock, label: "زمان حرکت از مبدا", v: r.stats.startTime },
            { Icon: Mountain, label: "زمان رسیدن به قله", v: r.stats.summitTime },
            { Icon: Undo2, label: "زمان رسیدن به مبدا", v: r.stats.returnTime },
            { Icon: Footprints, label: "مجموع پیمایش رفت و برگشت", v: r.stats.distance },
            { Icon: TrendingUp, label: "ارتفاع نقطه شروع", v: r.stats.startAltitude },
            { Icon: MountainSnow, label: "ارتفاع قله", v: r.stats.altitude },
          ].map(({ Icon, label, v }) => (
            <div key={label} className="bg-card rounded-2xl border border-line shadow-card p-5 text-center">
              <Icon className="size-6 text-forest-ink mx-auto" />
              <div className="font-display text-2xl text-forest-ink mt-2 pt-1">{v || "—"}</div>
              <div className="text-sm text-smoke mt-1">{label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Comments */}
      <div className="mx-auto max-w-[820px] px-4 md:px-6 mt-12">
        <h2 className="text-2xl text-forest-ink mb-5">دیدگاه‌ها ({toFa(data.comments.length)})</h2>
        <div className="space-y-3 mb-6">
          {data.comments.length === 0 && (
            <p className="text-smoke text-sm bg-card border border-dashed border-line rounded-xl p-5 text-center">
              هنوز دیدگاهی ثبت نشده؛ نخستین نفر باشید.
            </p>
          )}
          {data.comments.map((c) => (
            <div key={c.id} className="bg-card rounded-xl border border-line p-4 flex gap-3">
              <InitialsAvatar name={c.name} size={40} />
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <b className="text-sm">{c.name}</b>
                  <span className="text-xs text-smoke">{c.dateLabel}</span>
                  <OwnCommentActions
                    comment={c}
                    className="ms-auto"
                    onEdited={(id, body, dateLabel) =>
                      qc.setQueryData<Payload>(["report", slug], (old) =>
                        old
                          ? { ...old, comments: old.comments.map((x) => (x.id === id ? { ...x, body, dateLabel } : x)) }
                          : old
                      )
                    }
                    onDeleted={(id) =>
                      qc.setQueryData<Payload>(["report", slug], (old) =>
                        old ? { ...old, comments: old.comments.filter((x) => x.id !== id) } : old
                      )
                    }
                  />
                </div>
                <p className="text-sm leading-7 mt-1 text-ink/85">{c.body}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="bg-card rounded-2xl border border-line p-5">
          <h3 className="font-bold mb-3">دیدگاه خود را بنویسید...</h3>
          {user ? (
            <div className="grid sm:grid-cols-[220px_1fr] gap-3">
              <Input value={name || user.name} onChange={(e) => setName(e.target.value)} placeholder="نام شما" className="h-11 bg-sand/60" aria-label="نام شما" aria-disabled="true" readOnly tabIndex={-1} />
              <div className="flex gap-2">
                <Textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="متن دیدگاه…" className="min-h-11 h-11 py-2.5 resize-none" aria-label="متن دیدگاه" />
                <Button onClick={(e) => submitComment(e)} disabled={sending} className="h-11 px-5 bg-forest hover:bg-forest-deep shrink-0" aria-label="ارسال دیدگاه">
                  {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                </Button>
              </div>
            </div>
          ) : (
            <button
              onClick={(e) => requireAuth(e, "ثبت دیدگاه")}
              className="w-full rounded-xl border border-dashed border-forest/35 bg-forest-tint/50 hover:bg-forest-tint transition-colors p-4 text-center text-sm font-bold text-forest-ink"
            >
              برای ثبت دیدگاه، ابتدا وارد حساب خود شوید
            </button>
          )}
        </div>
      </div>

      {/* Related */}
      <div className="mx-auto max-w-[1200px] px-4 md:px-6 mt-12">
        <h2 className="text-2xl text-forest-ink mb-5">گزارش‌های مرتبط</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {data.related.map((rel) => (
            <a key={rel.id} href={`/reports/${rel.slug}`} className="group bg-card rounded-2xl border border-line overflow-hidden shadow-card hover:shadow-card-hover transition-all hover:-translate-y-1">
              <div className="relative aspect-[16/9] overflow-hidden">
                <Image src={rel.cover} alt={rel.title} fill sizes="380px" className="object-cover transition-transform duration-500 group-hover:scale-105" />
              </div>
              <div className="p-4">
                <h3 className="font-bold text-[15px] leading-7 line-clamp-2 group-hover:text-forest-ink transition-colors">{rel.title}</h3>
                <p className="text-xs text-smoke mt-2">{rel.author} · {rel.dateLabel}</p>
              </div>
            </a>
          ))}
        </div>
      </div>

      <Lightbox photos={lightboxPhotos} index={lightbox} onClose={() => setLightbox(null)} onIndexChange={setLightbox} />
    </div>
  );
}
