"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import Image from "next/image";
import { Heart, Footprints, Mountain, MountainSnow, Clock, CalendarDays, MapPin, Tent, FileText, Images, Map, Share2, Send, Loader2, Star } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Breadcrumb, InitialsAvatar, DifficultyBadge } from "@/components/site/ui-bits";
import { Lightbox } from "@/components/site/lightbox";
import { RichHtml } from "@/components/site/rich-html";
import { TrackView, type TrackData } from "@/components/site/track-view";
import { faNumber, toFa } from "@/lib/fa";
import { cn } from "@/lib/utils";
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
    <section id="map" className="mx-auto mt-12 w-full max-w-[900px] scroll-mt-24" aria-labelledby="report-track">
      <h2 id="report-track" className="mb-5 text-2xl font-extrabold text-forest-ink">مسیریابی نقشه</h2>
      <TrackView track={data.track} size="compact" />
    </section>
  );
}

/* ── امتیازدهی به گزارش — همان الگوی امتیاز برنامه‌ها؛ gated با requireAuth ── */
function ReportRating({ slug, avg: avgProp }: { slug: string; avg: number }) {
  const { user, authHydrated, requireAuth } = useUi();
  const qc = useQueryClient();
  const [hover, setHover] = useState(0);
  const [pending, setPending] = useState<number | null>(null);

  const cacheKey = ["ratings", "report", slug, user?.name ?? null] as const;
  const { data } = useQuery({
    queryKey: cacheKey,
    queryFn: () =>
      fetch(`/api/ratings?kind=report&slug=${encodeURIComponent(slug)}&user=${encodeURIComponent(user?.name ?? "")}`).then(
        (r) => r.json() as Promise<{ avg: number; count: number; myRating: number }>
      ),
    enabled: authHydrated,
    staleTime: 30_000,
  });

  const avg = data?.avg ?? avgProp;
  const count = data?.count ?? 0;
  const myRating = data?.myRating ?? 0;

  const rate = (e: React.MouseEvent, value: number) => {
    if (!requireAuth(e, "امتیاز به گزارش")) return;
    const name = user?.name ?? "";
    setPending(value); // optimistic fill
    fetch("/api/ratings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "report", slug, user: name, value }),
    })
      .then((r) => r.json() as Promise<{ ok: boolean; avg: number; count: number; myRating: number; error?: string }>)
      .then((d) => {
        if (d.ok) {
          toast.success("امتیاز شما ثبت شد.");
          qc.setQueryData(cacheKey, { avg: d.avg, count: d.count, myRating: d.myRating });
          // میانگین روی کارت‌های گزارش (خانه/آرشیو/مرتبط) هم به‌روز شود
          qc.invalidateQueries({ queryKey: ["reports"] });
        } else {
          toast.error(d.error ?? "ثبت امتیاز انجام نشد.");
        }
      })
      .catch(() => toast.error("ارتباط با سرور برقرار نشد."))
      .finally(() => setPending(null));
  };

  const baseline = (pending ?? myRating) || Math.round(avg);
  const display = hover || baseline;

  return (
    <div className="bg-card rounded-2xl border border-line shadow-card p-5" aria-label="امتیاز به گزارش">
      <h3 className="font-bold text-forest-ink mb-3 flex items-center gap-2">
        <Star className="size-5" aria-hidden="true" />
        به این گزارش امتیاز بدهید
      </h3>
      <div className="flex items-center gap-0.5" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((v) => (
          <button
            key={v}
            type="button"
            onMouseEnter={() => setHover(v)}
            onFocus={() => setHover(v)}
            onBlur={() => setHover(0)}
            onClick={(e) => rate(e, v)}
            aria-label={`ثبت امتیاز ${toFa(v)} از ۵`}
            className="p-0.5 rounded transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-forest"
          >
            <Star
              aria-hidden="true"
              className={cn("size-7 transition-colors", v <= display ? "fill-sun text-sun" : "fill-line/50 text-line")}
            />
          </button>
        ))}
      </div>
      <p className="text-[13px] text-smoke mt-3 leading-6">
        میانگین امتیاز <b className="text-ink tabular-fa">{faNumber(avg)}</b> از ۵ ({toFa(count)} رأی)
        {myRating > 0 && <span className="block text-[12px] mt-0.5">امتیاز شما: {toFa(myRating)}</span>}
      </p>
    </div>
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
  // لوکیشن سرصفحه: استان، شهر/منطقه؛ گزارش‌های قدیمیِ بدون لوکیشن → نام برنامه/قلهٔ مرتبط (مثل کارت‌ها)
  const location = [r.province, r.cityRegion].filter(Boolean).join("، ") || r.programTitle;
  const isNature = (r.type ?? "").includes("طبیعت");
  // مدت سفر از فیلدهای روز/شب (مثل برنامه‌ها)؛ گزارش‌های قدیمی → برچسب قبلی
  const durationFull =
    r.durationDays > 0
      ? r.nights > 0
        ? `${toFa(r.durationDays)} روز و ${toFa(r.nights)} شب`
        : `${toFa(r.durationDays)} روز`
      : r.durationLabel || "—";
  const durationShort = r.durationDays > 0 ? `${toFa(r.durationDays)} روز` : r.durationLabel || "—";

  // اشتراک‌گذاری گزارش — Web Share، وگرنه کپی پیوند
  const share = async () => {
    const url = window.location.href;
    try {
      if (typeof navigator !== "undefined" && "share" in navigator) {
        await navigator.share({ title: r.title, text: r.subtitle || r.title, url });
        return;
      }
    } catch (e) {
      if ((e as { name?: string } | null)?.name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success("پیوند گزارش کپی شد.");
    } catch {
      toast.error("کپی پیوند انجام نشد.");
    }
  };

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
      {/* breadcrumb بالای هیرو — عین نمونه */}
      <div className="mx-auto max-w-[1200px] px-4 md:px-6 pt-5 pb-4">
        <Breadcrumb items={[{ label: "خانه", href: "/" }, { label: "گزارش‌ها", href: "/reports" }, { label: r.title }]} />
      </div>

      {/* HERO — کاور گزارش تمام‌عرض با لایهٔ تیرهٔ یکدست (نه گرادیانت) تا لوکیشن محو نشود */}
      <section className="relative min-h-[465px] md:min-h-[515px] overflow-hidden bg-forest-deep">
        {r.cover ? (
          <Image src={r.cover} alt={r.title} fill priority className="object-cover object-[center_48%]" sizes="100vw" />
        ) : null}
        <div className="absolute inset-0 bg-ink/60" aria-hidden="true" />
        <div className="relative mx-auto flex min-h-[465px] md:min-h-[515px] w-full max-w-[1200px] flex-col justify-end px-4 md:px-6 pb-10 md:pb-12 pt-16">
          {/* بج‌ها: سختی | مدت | دسته‌بندی */}
          <div className="flex flex-wrap items-center gap-2">
            <DifficultyBadge difficulty={r.difficulty} />
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-0.5 text-xs font-bold h-6 text-[#1a1a1a]">
              <Clock className="size-3.5" aria-hidden="true" />
              {durationFull}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-0.5 text-xs font-bold h-6 text-[#1a1a1a]">
              {isNature ? (
                <Tent className="size-3.5" aria-hidden="true" />
              ) : (
                <Mountain className="size-3.5" aria-hidden="true" />
              )}
              {r.type ?? "کوهنوردی"}
            </span>
          </div>
          {/* لوکیشن بالای عنوان: استان، شهر/منطقه */}
          {location && (
            <p className="mt-4 flex items-center gap-1.5 text-[13px] font-medium text-white/90">
              <MapPin className="size-4 text-sun shrink-0" aria-hidden="true" />
              {location}
            </p>
          )}
          <h1 className="mt-2 text-[30px] md:text-[46px] font-extrabold leading-[1.7] text-white drop-shadow-md">
            {r.title}
          </h1>
          {r.subtitle ? (
            <p className="mt-1 text-sm md:text-[15px] leading-8 text-white/80">{r.subtitle}</p>
          ) : null}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-white/90">
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="size-4 text-sun" aria-hidden="true" />
                {r.dateLabel}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="size-4 text-sun" aria-hidden="true" />
                {durationFull}
              </span>
              <span className="inline-flex items-center gap-2">
                <InitialsAvatar name={r.author} size={28} />
                {r.author}
              </span>
            </div>
            <button
              onClick={share}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-white/10 px-4 h-9 text-[13px] font-bold text-white hover:bg-white/20 transition-colors"
            >
              <Share2 className="size-4" aria-hidden="true" />
              اشتراک‌گذاری
            </button>
          </div>
        </div>
      </section>

      {/* نوار سفید زیر هیرو — عین نمونه؛ گالری/نقشه فقط وقتی هست که داده داشته باشند */}
      <nav aria-label="بخش‌های گزارش" className="border-b border-line bg-card">
        <div className="mx-auto flex h-[60px] md:h-[68px] max-w-[1200px] items-center gap-6 md:gap-8 overflow-x-auto px-4 md:px-6 text-xs whitespace-nowrap">
          <a href="#story" className="inline-flex items-center gap-2 text-smoke hover:text-forest-ink transition-colors">
            <FileText className="size-4" aria-hidden="true" />
            گزارش سفر
          </a>
          {r.images.length > 0 && (
            <a href="#gallery" className="inline-flex items-center gap-2 text-smoke hover:text-forest-ink transition-colors">
              <Images className="size-4" aria-hidden="true" />
              گالری تصاویر
            </a>
          )}
          {r.trackSlug ? (
            <a href="#map" className="inline-flex items-center gap-2 text-smoke hover:text-forest-ink transition-colors">
              <Map className="size-4" aria-hidden="true" />
              مسیریابی نقشه
            </a>
          ) : null}
        </div>
      </nav>

      {/* Body 720px centered, right-aligned text */}
      <div id="story" className="mx-auto max-w-[720px] px-4 md:px-6 mt-10 scroll-mt-24">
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
          className="text-right text-[13px] md:text-sm leading-[2.5] text-smoke"
          plainClassName="space-y-5 text-right text-[13px] md:text-sm leading-[2.5] text-smoke"
        />

        {/* Masonry gallery — داخل کانتینر متن اصلی (۷۲۰px) با همان padding تا لبه‌ها در همهٔ بریک‌پوینت‌ها با متن هم‌تراز بماند */}
        {/* آمار کلیدی — عین نمونه: آخر روایت، قبل گالری */}
        <div className="mt-12 grid grid-cols-2 gap-4">
          {[
            { Icon: MountainSnow, v: r.stats.altitude || "—", label: "ارتفاع قله" },
            { Icon: Footprints, v: r.stats.distance || "—", label: "مسافت پیمایش" },
            { Icon: Clock, v: durationShort, label: "مدت برنامه" },
            { Icon: Mountain, v: r.difficulty, label: "درجه سختی" },
          ].map(({ Icon, v, label }) => (
            <div key={label} className="bg-card rounded-2xl border border-line shadow-card p-5 text-center">
              <Icon className="size-6 text-forest-ink mx-auto" aria-hidden="true" />
              <div className="font-display font-extrabold text-2xl text-forest-ink mt-2 pt-1">{v}</div>
              <div className="text-sm text-smoke mt-1">{label}</div>
            </div>
          ))}
        </div>
        {r.images.length > 0 && (
          <>
            <h2 id="gallery" className="text-2xl font-extrabold text-forest-ink mt-12 mb-5 scroll-mt-24">گالری تصاویر</h2>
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
          </>
        )}
      </div>

      {/* مسیر ثبت‌شده گزارش — Track واقعی GPX/KML مرتبط با این گزارش */}
      {r.trackSlug ? <ReportRealTrack trackSlug={r.trackSlug} /> : null}

      {/* امتیاز به این گزارش — auth-gated interactive rating */}
      <div className="mx-auto max-w-[820px] px-4 md:px-6 mt-12">
        <ReportRating slug={r.slug} avg={r.rating} />
      </div>

      {/* Comments */}
      <div className="mx-auto max-w-[820px] px-4 md:px-6 mt-12">
        <h2 className="text-2xl font-extrabold text-forest-ink mb-5">دیدگاه‌ها ({toFa(data.comments.length)})</h2>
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
        <h2 className="text-2xl font-extrabold text-forest-ink mb-5">گزارش‌های مرتبط</h2>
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
