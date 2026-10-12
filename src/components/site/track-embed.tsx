"use client";

import { useQuery } from "@tanstack/react-query";
import { TrackView, type TrackData } from "@/components/site/track-view";

/**
 * TrackEmbed — رندر ترک مسیر درون محتوای ویرایشگر (RichHtml).
 * در محتوا به‌صورت <div data-el="track" data-track="…"> نشانه‌گذاری می‌شود و
 * RichHtml آن را به این کامپوننت تبدیل می‌کند — نقشهٔ واقعی مسیر بدون نمودار
 * ارتفاع (فقط نقطه و مسیر). ترک منتشرنشده/حذف‌شده چیزی نشان داده نمی‌شود.
 */
export function TrackEmbed({ slug }: { slug: string }) {
  const { data, isError } = useQuery({
    queryKey: ["track", slug],
    queryFn: () =>
      fetch(`/api/tracks/${encodeURIComponent(slug)}`).then((r) =>
        r.ok ? (r.json() as Promise<{ track: TrackData }>) : null
      ),
  });

  if (isError || !data?.track) return null;
  return (
    <div className="my-6">
      <TrackView track={data.track} size="compact" showProfile={false} />
    </div>
  );
}
