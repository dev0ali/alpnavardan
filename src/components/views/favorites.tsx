"use client";

import { useQuery } from "@tanstack/react-query";
import { Heart, HeartOff } from "lucide-react";
import { ProgramCard, ProgramMiniCard } from "@/components/site/cards";
import { PageBreadcrumb, HOME_CRUMB } from "@/components/site/page-breadcrumb";
import { EmptyState, GridSkeleton } from "@/components/site/ui-bits";
import { useWishlist } from "@/lib/wishlist";
import { toFa } from "@/lib/fa";
import { navigate } from "@/hooks/use-hash-route";
import type { ProgramListResponse } from "@/lib/types";

/** علاقه‌مندی‌ها — programs the visitor hearted (persisted locally). */
export function FavoritesView() {
  const slugs = useWishlist((s) => s.slugs);
  const { data, isLoading } = useQuery({
    queryKey: ["programs", "all-for-favorites"],
    queryFn: () => fetch("/api/programs?pageSize=24").then((r) => r.json() as Promise<ProgramListResponse>),
  });

  const items = (data?.items ?? []).filter((p) => slugs.includes(p.slug));

  return (
    <div className="animate-in-fa">
      <PageBreadcrumb items={[HOME_CRUMB, { label: "علاقه‌مندی‌ها" }]} />
      <div className="mx-auto max-w-[1200px] px-4 md:px-6 pt-10">
        <div className="flex flex-wrap items-center gap-3 mb-8">
          <span className="size-12 rounded-2xl bg-bad-tint text-bad grid place-items-center">
            <Heart className="size-6 fill-bad" />
          </span>
          <div>
            <h1 className="text-[28px] md:text-[34px] text-forest-ink leading-snug">علاقه‌مندی‌های من</h1>
            <p className="text-smoke text-sm mt-0.5">
              {slugs.length === 0
                ? "با زدن نشان قلب روی برنامه‌ها، آن‌ها را برای بعد ذخیره کنید."
                : `${toFa(slugs.length)} برنامه ذخیره شده`}
            </p>
          </div>
        </div>

        {isLoading ? (
          <GridSkeleton count={3} />
        ) : items.length === 0 ? (
          <EmptyState
            title="هنوز برنامه‌ای ذخیره نکرده‌اید"
            text="در فهرست برنامه‌ها، نشان قلب روی کارت‌ها را بزنید تا اینجا جمع شوند."
            actionLabel="مشاهده برنامه‌ها"
            onAction={() => navigate("/programs")}
          />
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {items.map((p) => (
                <ProgramCard key={p.id} program={p} />
              ))}
            </div>

            {/* Remove-all shortcut strip */}
            <div className="mt-8 bg-card rounded-2xl border border-line p-5 flex flex-wrap items-center gap-4">
              <HeartOff className="size-5 text-smoke" />
              <p className="text-sm text-smoke flex-1 min-w-[200px]">
                می‌خواهید فهرست را خالی کنید؟ همه نشان‌قلب‌ها یک‌جا پاک می‌شوند.
              </p>
              <button
                onClick={() => useWishlist.getState().clear()}
                className="text-sm font-bold text-bad hover:underline underline-offset-4"
              >
                پاک کردن همه علاقه‌مندی‌ها
              </button>
            </div>

            {/* Suggestions */}
            {slugs.length < (data?.total ?? 0) && (
              <div className="mt-10">
                <h2 className="text-xl text-forest-ink mb-4">شاید این‌ها را هم بپسندید</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {(data?.items ?? [])
                    .filter((p) => !slugs.includes(p.slug))
                    .slice(0, 3)
                    .map((p) => (
                      <ProgramMiniCard key={p.id} program={p} />
                    ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
