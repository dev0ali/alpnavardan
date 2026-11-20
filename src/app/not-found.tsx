import Link from "next/link";

/**
 * صفحهٔ ۴۰۴ واقعی سایت — کد وضعیت 404 از سرور (notFound()) و ظاهر هماهنگ با
 * سایت؛ دکمهٔ بازگشت به خانه. درون RootLayout رندر می‌شود (فونت/تم سایت فعال).
 */
export default function NotFound() {
  return (
    <main className="flex flex-1 items-center justify-center px-6 py-24">
      <div className="w-full max-w-lg rounded-3xl border border-line bg-card p-10 text-center shadow-card">
        <p className="font-display text-6xl font-extrabold text-forest" dir="ltr">
          404
        </p>
        <h1 className="mt-4 font-display text-2xl font-extrabold text-forest-ink">صفحه پیدا نشد</h1>
        <p className="mt-3 text-sm leading-7 text-smoke">
          نشانی‌ای که دنبال آن هستید وجود ندارد، منتشر نشده یا جابه‌جا شده است.
          می‌توانید از فهرست برنامه‌ها و مقالات مسیر تازه‌ای پیدا کنید.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          <Link
            href="/"
            className="rounded-xl bg-forest px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-forest-deep"
          >
            بازگشت به صفحه اصلی
          </Link>
          <Link
            href="/programs"
            className="rounded-xl border border-line bg-card px-5 py-2.5 text-sm font-bold text-forest-ink transition-colors hover:bg-forest-tint"
          >
            برنامه‌های سفر
          </Link>
          <Link
            href="/articles"
            className="rounded-xl border border-line bg-card px-5 py-2.5 text-sm font-bold text-forest-ink transition-colors hover:bg-forest-tint"
          >
            مقالات
          </Link>
        </div>
      </div>
    </main>
  );
}
