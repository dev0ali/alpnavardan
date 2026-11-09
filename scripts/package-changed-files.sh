#!/usr/bin/env bash
# بسته‌بندی فایل‌های تغییر‌یافته نسبت به کامیت پایهٔ پروژه (800da5b — وضعیت آپلود اولیهٔ کاربر)
# خروجی: public/alpnavardan-changed-files-2026-11-09.zip (قابل‌دانلود از خود سایت)
# درخواست صریح کاربر (۱۴۰۵-۰۸-۱۸): snapshot سازگار دیتابیس هم داخل بسته قرار می‌گیرد.
#   توجه: بسته حاوی PII اعضاست — پس از دانلود از public/ حذف شود.
# مستثنی‌ها: .zscripts/* (runtime)
set -euo pipefail
cd /home/z/my-project

BASE=800da5b
OUT="public/alpnavardan-changed-files-2026-11-09.zip"

mapfile -t FILES < <(git diff --name-only "$BASE" HEAD -- ':!db/custom.db' ':!.zscripts/*')
echo "تعداد فایل‌های تغییر‌یافته (بدون مستثنی‌ها): ${#FILES[@]}"

STAGE="$(mktemp -d /tmp/alpchg-XXXXXX)"
trap 'rm -rf "$STAGE"' EXIT

for f in "${FILES[@]}"; do
  if [ ! -f "$f" ]; then echo "❌ فایل پیدا نشد: $f"; exit 1; fi
  mkdir -p "$STAGE/$(dirname "$f")"
  cp "$f" "$STAGE/$f"
done

# ── snapshot سازگار دیتابیس (سرور روشن است؛ VACUUM INTO امن است) ──
SNAP="/tmp/alp-changed-snap.db"
rm -f "$SNAP"
bun -e 'const {Database} = require("bun:sqlite"); const db = new Database("db/custom.db"); db.exec("VACUUM INTO \x27/tmp/alp-changed-snap.db\x27"); db.close();'
test -s "$SNAP"
mkdir -p "$STAGE/db"
cp "$SNAP" "$STAGE/db/custom.db"
echo "snapshot دیتابیس افزوده شد: $(stat -c %s "$SNAP") bytes"

cat > "$STAGE/CHANGED-FILES.md" <<'MDEOF'
# بستهٔ فایل‌های تغییر‌یافته — ۹ نوامبر ۲۰۲۶ (۱۸ آبان ۱۴۰۵)

این بسته شامل **۲۴ فایل تغییر‌یافته + snapshot سازگار دیتابیس (`db/custom.db`) + همین مستند** است — درخواست ۱۴۰۵-۰۸-۱۸.

**نحوهٔ اعمال:** فایل‌ها را با حفظ ساختار پوشه‌ها روی ریشهٔ پروژهٔ خود کپی کنید (رونویسی)، سپس سرور را ری‌استارت یا `next build` بگیرید. هیچ وابستگی جدیدی اضافه نشده؛ `package.json` تغییری نکرده است.

---

## ۱) کد منبع — قابلیت جدید و رفع مشکل (۹ فایل)

| فایل | شرح تغییر |
|---|---|
| `src/app/globals.css` | استایل‌های تازهٔ «صفحهٔ مقاله» (`article-story-scope`): تیترهای فشردهٔ سبز و نقل‌قول کهربایی با خط ضخیم — فقط داخل متن مقاله اعمال می‌شود (+۳۱ خط خالص) |
| `src/app/api/ratings/route.ts` | پشتیبانی از امتیازدهی به **مقاله‌ها** (`kind=article`) در کنار برنامه و گزارش‌ها؛ میانگین زنده در پاسخ برمی‌گردد |
| `src/app/api/admin/articles/route.ts` | هنگام تغییر اسلاگ مقاله در پنل، همهٔ داده‌های وابسته (رکورد سئو، دیدگاه‌ها، امتیازها، مقالهٔ پین‌شدهٔ تنظیمات) به‌صورت best-effort به نشانی جدید منتقل می‌شوند + ریدایرکت دائمی نشانی قدیمی |
| `src/components/views/articles.tsx` | بازطراحی صفحهٔ مقالات: کارت امتیازدهی ستاره‌ای به مقاله، هماهنگ با بقیهٔ صفحات؛ هیروی مقاله از `<img>` خام به `next/image` با `priority` تبدیل شد (بهبود LCP) |
| `src/components/views/admin/sections/articles.tsx` | فرم ادمین مقالات: ردگیری `origSlug` تا تغییر اسلاگ داخل فرم ویرایش، رکورد را «یافت‌نشد» نکند (هماهنگ با تغییر API بالا) |
| `src/components/admin/notify-channels.tsx` | رفع خطای ESLint (حذف `useMemo` غیرقابل‌حفظ برای کامپایلر React) — بدون تغییر رفتار |
| `src/components/site/notification-inbox.tsx` | رفع خطای ESLint در صفحه‌بندی صندوق اعلان‌ها (حذف `setState` همگام داخل افکت) |
| `src/components/site/notification-toasts.tsx` | رفع خطای ESLint در پاک‌سازی توست‌ها هنگام خروج/تعویض کاربر |
| `src/components/site/security-settings.tsx` | رفع ۴ خطای ESLint در کارت‌های نشست‌ها/TOTP/2FA — بدون تغییر رفتار |

## ۲) تست‌ها (۱ فایل)

| فایل | شرح تغییر |
|---|---|
| `tests/otp-bookings.test.ts` | هر تست IP یکتای خودش را می‌گیرد (قطعی‌شدن اجرا)، ادعاها با سیاست پیامک ۲۰۲۶-۱۱-۰۸ هم‌راستا شدند، اعلان‌های تستی در `afterAll` پاک می‌شوند (رفع نویز صندوق مدیر) |

## ۳) مستندات (۱ فایل)

| فایل | شرح |
|---|---|
| `docs/QA-REPORT-2026-11-09.md` | گزارش کامل ممیزی QA: ۵ دسته مشکل پیدا و رفع شد؛ tsc/eslint/تست ۵۲تایی/بیلد همگی سبز |

## ۴) اسکریپت‌های ابزار QA (۱۳ فایل)

| فایل | شرح |
|---|---|
| `scripts/admin-api-smoke.sh` | اسموک‌تست ~۴۰ Endpoint ادمین با نشست موقت |
| `scripts/qa-browser-routes.cjs` | گشت‌زنی مرورگری ۱۹ مسیر عمومی + جمع خطاهای کنسول |
| `scripts/qa-admin-sections2.cjs` | گشت‌زنی مرورگری ۱۶ بخش پنل مدیریت |
| `scripts/qa-page.sh`، `scripts/qa-admin.sh`، `scripts/qa-admin-ref.sh` | هلپرهای اجرای QA |
| `scripts/make-admin-test-session.ts` | ساخت نشست موقت ادمین برای تست (رمز ادمین دست نمی‌خورد) |
| `scripts/cleanup-admin-test-session.ts` | پاک‌ساز نشست موقت پس از تست |
| `scripts/test-slug-change.ts` | تست E2E تغییر اسلاگ مقاله و ریدایرکت نشانی قدیمی |
| `scripts/check_docs.py` | بررسی یکپارچگی مستندات |
| `scripts/rebuild-source-zip.sh` | +۲ خط پاک‌سازی بهتر بستهٔ سورس |
| `scripts/compare_dbs.py`، `scripts/restore_db_from_upload.py` | فقط نرمال‌سازی فایل (بدون تغییر منطقی) |

---

## ۵) دیتابیس — `db/custom.db` (snapshot سازگار، درخواست کاربر)

دیتابیس نسبت به نسخهٔ آپلودی تغییر کرده ولی **هیچ دادهٔ محتوایی واقعی تغییری نکرده است** — همهٔ جدول‌های محتوا (کاربران، برنامه‌ها، گزارش‌ها، قله‌ها، مسیرها، دیدگاه‌ها، امتیازها، ثبت‌نام‌ها، رسانه‌ها، سئو) بیت‌به‌بیت یکسان‌اند. تغییرات فقط «لاگ/نویز تست/حسابداری زمان اجرا» است:

| جدول | تغییر | ماهیت |
|---|---|---|
| `Notification` | ۸ → ۱ (−۷) | هر ۷ موردِ حذف‌شده نویز تست‌های قبلی بودند (actor=SEC TEST / تست بازیابی) — اعلان واقعی حذف نشد |
| `AuthLog` | +۹۳ | لاگ تست‌های OTP/ورود از IP لوکال‌هاست |
| `MemberSession` | ۱۴ → ۸۳ | ۱۲ نشست قدیمی خودکار پاک (purge) شد؛ ۸۱ نشست در تست‌ها ساخته شد (فقط ۱۲ فعال) — توکن‌ها در دیتابیس نیستند، فقط شناسه |
| `MessageLog` | +۱۴ | لاگ ارسال پیامکِ حالت توسعه در تست‌ها |
| `PageVisit` | +۲۶ | بازدید صفحات حین گشت‌زنی QA با مرورگر |
| `BookingOp` | +۱۱ | لاگ عملیات تست ثبت‌نام/لغو |
| `WeatherLog` | +۱۱ | کرول خودکار هواشناسی قله‌ها |
| `Article` (۱ ردیف) | views: ۱۸۹۴ → ۱۸۹۹ | شمارندهٔ بازدید مقاله «هوا و شرایط» حین QA |
| `Setting` (۳ کلید) | تغییر زمان | فقط timestamp اجرای purge خودکار و تاریخ کش هواشناسی — نه تنظیمات واقعی |
| `NotificationRead` | +۱ | رسید «خوانده‌شدن» یک اعلان |

**نحوهٔ اعمال:** این فایل را می‌توانید کلاً نادیده بگیرید (فایل‌های کد کافی‌اند) یا روی پروژه کپی کنید. اگر کپی می‌کنید و بعد از آپلود اولیه روی سرور خودتان داده‌ای تغییر داده‌اید، آن تغییرات با این نسخه رونویسی می‌شود.

## ⚠️ هشدار محرمانگی
این بسته حاوی دیتابیس با اطلاعات شخصی اعضاست (شماره موبایل، ایمیل، کد ملی، هش scrypt رمزها). توکن نشست‌ها در دیتابیس نیستند (امضای HMAC — قابل جعل نیستند) ولی باز هم این فایل را بعد از دانلود از پوشهٔ عمومی حذف کنید و لینکش را با کسی به اشتراک نگذارید.

## ❌ عمداً در این بسته نیست

| مورد | دلیل |
|---|---|
| `.zscripts/dev.pid` | فایل زمان اجرا (runtime) |
| `src/components/views/report-detail.tsx` | در میانهٔ کارها دو بار ویرایش شد ولی نتیجهٔ نهایی به حالت اولیه برگشت (تفاضل خالص صفر — در بسته نیست) |
| `db/.auth-secret` | کلید امضای نشست‌ها — هرگز توزیع نمی‌شود (در بسته هم نیست) |
MDEOF

rm -f "$OUT"
(cd "$STAGE" && zip -r -q "/home/z/my-project/$OUT" .)

echo "---- اعتبارسنجی ----"
unzip -t "$OUT" | tail -1
echo "---- اعضای بسته ----"
unzip -l "$OUT" | awk 'END{print NR-4 " سطر"}'
unzip -l "$OUT" | grep -E "^\s+[0-9]+" | wc -l | xargs echo "تعداد فایل‌ها:"
ls -lah "$OUT"
