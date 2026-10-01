"use client";

import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { useUi } from "@/lib/store";
import { useWishlist } from "@/lib/wishlist";
import { useCompare } from "@/lib/compare";
import { useGear } from "@/lib/gear";
import { useReading } from "@/lib/reading";
import { useUnlocked, achievementProgress, GEAR_FULL_ITEMS } from "@/lib/achievements";

/**
 * Global achievement watcher — mounted once in SiteProviders.
 * Re-computes progress whenever any tracked source changes (wishlist,
 * compare, gear, session, bookings) and fires a one-time toast per badge.
 */
export function AchievementWatcher() {
  const user = useUi((s) => s.user);
  const wishlistSlugs = useWishlist((s) => s.slugs);
  const compareSlugs = useCompare((s) => s.slugs);
  const gearDone = useGear((s) => s.done);
  const reportsRead = useReading((s) => s.reports).length;
  const articlesRead = useReading((s) => s.articles).length;

  const { data } = useQuery({
    queryKey: ["bookings", user?.phone],
    queryFn: () =>
      fetch(`/api/bookings?phone=${encodeURIComponent(user!.phone)}`).then(
        (r) => r.json() as Promise<{ items: { status?: string }[] }>
      ),
    enabled: !!user,
  });
  // Cancelled registrations don't earn badges — count confirmed only.
  const bookings = (data?.items ?? []).filter((b) => b.status !== "لغوشده").length;

  useEffect(() => {
    // read the persisted celebration record FIRST so reloads never re-toast
    void useUnlocked.persist.rehydrate().then(() => {
      const celebrated = useUnlocked.getState().unlocked;
      const fresh = achievementProgress(
        {
          userSignedIn: !!user,
          wishlistCount: wishlistSlugs.length,
          compareCount: compareSlugs.length,
          gearFull: Object.values(gearDone).some((items) => items.length >= GEAR_FULL_ITEMS),
          bookingsCount: bookings,
          reportsRead,
          articlesRead,
        },
        celebrated
      ).filter((a) => a.done && !a.celebrated);
      if (fresh.length === 0) return;
      fresh.forEach((a) => useUnlocked.getState().unlock(a.id));
      fresh.forEach((a) => toast.success(`دستاورد تازه: ${a.title}`, { description: a.description }));
    });
  }, [bookings, user, wishlistSlugs, compareSlugs, gearDone, reportsRead, articlesRead]);

  return null;
}
