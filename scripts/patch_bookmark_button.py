#!/usr/bin/env python3
"""Replace BookmarkButton body in cards.tsx with kind-aware version (CRLF-safe)."""

path = '/home/z/my-project/src/components/site/cards.tsx'
with open(path, 'rb') as f:
    content = f.read().decode('utf-8')

nl = '\r\n'

def L(s):
    return nl.join(s.split('\n'))

old_btn = L('''export function BookmarkButton({ slug, className }: { slug: string; className?: string }) {
  // هوک‌ها همیشه صدا زده می‌شوند (قانون هوک‌ها)؛ خروج زودهنگام بعد از آن‌هاست
  const settings = useSettings();
  const slugs = useBookmarks((s) => s.slugs);
  const pending = useBookmarks((s) => s.pending);
  const toggle = useBookmarks((s) => s.toggle);
  const user = useUi((s) => s.user);
  if (!parseMenuSideButtons(settings.menuSideButtons).favorites) return null;
  const active = !!user && slugs.includes(slug);
  const busy = pending.includes(slug);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        // مهمان — به صفحهٔ علاقه‌مندی‌ها هدایت می‌شود (آن‌جا نیاز به ورود دارد)
        if (!user) {
          navigate("/favorites");
          return;
        }
        void toggle(slug);
      }}
      aria-label={user ? (active ? "برداشتن نشان برنامه" : "نشان کردن برنامه") : "نشان کردن برنامه (نیاز به ورود)"}
      aria-pressed={active}
      title={user ? undefined : "برای نشان کردن برنامه وارد شوید"}
      disabled={busy}
      className={cn(
        "absolute bottom-0 left-2 z-10 grid size-11 translate-y-1/2 place-items-center rounded-full transition-transform duration-200 hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 icon-halo",
        active ? "text-mark" : "text-smoke opacity-50 hover:opacity-90",
        busy && "cursor-wait",
        className
      )}
    >
      <span className="relative inline-grid size-8 place-items-center">
        {/* لایهٔ پشت — خط ضخیم به رنگ پس‌زمینهٔ کارت: هالهٔ سفید دور آیکون */}
        <Bookmark className="absolute inset-0 size-full text-card" strokeWidth={4} fill="none" aria-hidden="true" />
        {/* لایهٔ روی — آیکون پر با رنگ جاری (قرمز mark در حالت فعال) */}
        <Bookmark className="relative size-full" fill="currentColor" strokeWidth={1.5} aria-hidden="true" />
      </span>
    </button>
  );
}''')

new_btn = L('''/* ── دکمهٔ نشان (بوکمارک) مشترک کارت‌های برنامه/گزارش/مقاله — عین رفرنس
      trail-degree-adventure-cards: دایرهٔ شیشه‌ای روی لبهٔ پایین عکس،
      لایهٔ پشتِ ضخیم به رنگ کارت (هاله) + آیکون پرِ رویی؛ فعال = قرمز برند. ── */
const BOOKMARK_NOUN: Record<BookmarkKind, string> = {
  program: "برنامه",
  report: "گزارش",
  article: "مقاله",
};

export function BookmarkButton({
  slug,
  kind = "program",
  className,
}: {
  slug: string;
  kind?: BookmarkKind;
  className?: string;
}) {
  // هوک‌ها همیشه صدا زده می‌شوند (قانون هوک‌ها)؛ خروج زودهنگام بعد از آن‌هاست
  const settings = useSettings();
  const slugs = useBookmarks((s) =>
    kind === "program" ? s.slugs : kind === "report" ? s.reportSlugs : s.articleSlugs,
  );
  const pending = useBookmarks((s) => s.pending);
  const toggle = useBookmarks((s) => s.toggle);
  const user = useUi((s) => s.user);
  if (!parseMenuSideButtons(settings.menuSideButtons).favorites) return null;
  const noun = BOOKMARK_NOUN[kind];
  const active = !!user && slugs.includes(slug);
  const busy = pending.includes(`${kind}:${slug}`);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        // مهمان — به صفحهٔ علاقه‌مندی‌ها هدایت می‌شود (آن‌جا نیاز به ورود دارد)
        if (!user) {
          navigate("/favorites");
          return;
        }
        void toggle(kind, slug);
      }}
      aria-label={user ? (active ? `برداشتن نشان ${noun}` : `نشان کردن ${noun}`) : `نشان کردن ${noun} (نیاز به ورود)`}
      aria-pressed={active}
      title={user ? undefined : `برای نشان کردن ${noun} وارد شوید`}
      disabled={busy}
      className={cn(
        "absolute bottom-0 left-2 z-10 grid size-11 translate-y-1/2 place-items-center rounded-full transition-transform duration-200 hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 icon-halo",
        active ? "text-mark" : "text-smoke opacity-50 hover:opacity-90",
        busy && "cursor-wait",
        className
      )}
    >
      <span className="relative inline-grid size-8 place-items-center">
        {/* لایهٔ پشت — خط ضخیم به رنگ پس‌زمینهٔ کارت: هالهٔ سفید دور آیکون */}
        <Bookmark className="absolute inset-0 size-full text-card" strokeWidth={4} fill="none" aria-hidden="true" />
        {/* لایهٔ روی — آیکون پر با رنگ جاری (قرمز mark در حالت فعال) */}
        <Bookmark className="relative size-full" fill="currentColor" strokeWidth={1.5} aria-hidden="true" />
      </span>
    </button>
  );
}''')

count = content.count(old_btn)
assert count == 1, f"button body matched {count} times"
content = content.replace(old_btn, new_btn)

with open(path, 'wb') as f:
    f.write(content.encode('utf-8'))
print('BookmarkButton updated with kind support')
