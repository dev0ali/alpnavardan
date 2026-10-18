# یادداشت جامع پروژه Alpnavardan

> تاریخ ساخت: 2026-10-15 — بررسی مستقیم فایل‌های ریپو
> مسیر: `C:\Users\ali-pc\Documents\Alpnavardan`

## ۱. معرفی کلی

پروژه **Alpnavardan (آلپ‌نوردان)** یک وب‌اپ فارسی (راست‌به‌چپ) برای **گروه کوهنوردی** است:
مدیریت برنامه‌های صعود، قله‌ها، ترک‌های GPS، گزارش‌های صعود، مقالات آموزشی، گالری، رزرو/ثبت‌نام، عضویت، نظرات و پنل مدیریت کامل (`#/cgpanel`).

معماری:
- **Next.js 16 (App Router) + React 19 + TypeScript** — خروجی `standalone` برای داکر.
- **SPA تک‌صفحه‌ای با URL تمیز:** فقط روت `/` رندر می‌شود (`src/app/page.tsx`) و مسیریابی با History API انجام می‌شود (`useHashRoute` + `rewrites fallback` در `next.config.ts`). یعنی `/programs/damavand` در واقع همان `/` است که کلاینت بر اساس `pathname` ویو عوض می‌کند.
- **دیتابیس SQLite + Prisma** — فایل `db/custom.db` (در داکر روی volume).
- **احراز هویت اختصاصی:** کوکی httpOnly به نام `cg_session` (توکن HMAC-SHA256)، هش رمز با scrypt، OTP و ریست رمز با HMAC. بدون next-auth در عمل (هرچند در dependencies هست).
- **استایل:** TailwindCSS v4 + shadcn/ui (پوشه `src/components/ui`) + فونت‌های Vazirmatn/Lalezar.
- **i18n فارسی:** اعداد/تاریخ شمسی با `date-fns` + هلپر `fa.ts`، تقویم شمسی در پنل.

## ۲. تکنولوژی‌ها (از `package.json`)

| گروه | پکیج‌ها |
|---|---|
| فریمورک | `next@16`, `react@19`, `react-dom@19`, `typescript@5` |
| دیتابیس | `@prisma/client@6`, `prisma@6` |
| فرم/اعتبار | `react-hook-form`, `zod`, `@hookform/resolvers` |
| UI پایه | کل `@radix-ui/*`، `shadcn` (`components.json`)، `tailwindcss@4`, `tailwind-merge`, `clsx`, `class-variance-authority`, `framer-motion`, `lucide-react`, `sonner`, `vaul`, `embla-carousel`, `cmdk` |
| داده کلاینت | `@tanstack/react-query`, `@tanstack/react-table`, `zustand` |
| نقشه/ترک | `gpx`, `fflate`, `fast-xml-parser`, `sharp` (فشرده‌سازی عکس)، `compressorjs`, `qrcode` |
| ایمیل/ابزار | `nodemailer`, `uuid`, `date-fns`, `react-markdown`, `recharts`, `dnd-kit` |
| اسکریپت | `dev: next dev -p 3000`, `build: next build + کپی static/public به standalone`, `start: node .next/standalone/server.js`, `db:push/generate/migrate/reset` با Prisma، `test: bun test tests/` |

## ۳. ساختار ریشه

```
Alpnavardan/
├── src/                 # کل سورس Next (app + components + lib + hooks + middleware)
├── prisma/              # schema.prisma + seed و اسکریپت‌های نگهداری داده
├── db/                  # custom.db (SQLite واقعی) + بکاپ‌ها — کامیت نمی‌شود
├── public/              # favicon.svg, logo.svg, manifest.json, og-image.png, robots.txt, uploads/, cdn/
├── scripts/             # اسکریپت‌های کمکی dev/ایمپورت (dump, import-gpx, ...)
├── tests/               # تست‌های bun (otp-bookings, security, ...)
├── examples/websocket/  # مثال وب‌سوکت جدا از اپ اصلی
├── mini-services/       # فعلاً فقط .gitkeep (خالی — محل میکروسرویس‌های آینده)
├── .zscripts/           # اسکریپت‌های محیط z-ai
├── Dockerfile, docker-compose.yml, docker-entrypoint.sh, DOCKER.md
├── next.config.ts, tailwind.config.ts, postcss.config.mjs, components.json
├── package.json, tsconfig.json, eslint.config.mjs
├── .env, .env.example   # DATABASE_URL, AUTH_SECRET, ADMIN_*, SMS_*
└── PROJECT_NOTES.md     # همین فایل
```

## ۴. لایه `src/app` — شل اپ و مسیریابی

| فایل | کار |
|---|---|
| `src/app/layout.tsx` | لایوت ریشه `<html lang="fa" dir="rtl">`، لود فونت، `generateMetadata` سئو (نام باشگاه، دامنه، توضیح از `getSettings`)، JSON-LD (Organization + WebSite)، `SiteProviders` + `Toaster` (sonner راست‌به‌چپ). |
| `src/app/page.tsx` | **تنها صفحه.** `useHashRoute()` را می‌خواند و بر اساس سگمنت اول/دوم ویو مناسب را سوئیچ می‌کند: `home`, `programs[/slug]`, `calendar`, `peaks[/slug]`, `reports[/slug]`, `articles[/slug]`, `gallery`, `membership`, `profile`, `favorites`, `about/contact/terms/privacy`, `cgpanel/admin`. هدر/فوتر/پروگرس‌بار/انیمیشن framer-motion اینجاست. |
| `src/app/globals.css` | توکن‌های Tailwind + تم cream/ink. |
| `src/middleware.ts` | فقط برای `/cgpanel/*` و `/admin/*` هدر `X-Robots-Tag: noindex, nofollow` می‌گذارد تا پنل ایندکس نشود. |
| `src/hooks/use-hash-route.ts` | روتر کلاینت: `parsePath()` از `pathname` (با مهاجرت `#/...` قدیمی)، هوک `useHashRoute` (گوش دادن به popstate + ایونت `app:navigate`)، تابع `navigate(to)` با pushState/replaceState. |
| `src/hooks/use-toast.ts`, `use-mobile.ts` | هوک‌های shadcn (توست، تشخیص موبایل). |

## ۵. لایه API — `src/app/api/**/route.ts` (~۶۵ روت)

### ۵-۱. عمومی (بدون لاگین)

| روت | متدها / کار |
|---|---|
| `/api/route.ts` | هلث‌چک / ایندکس API |
| `/api/programs`, `/api/programs/[slug]` | لیست + جزییات برنامه صعود |
| `/api/peaks`, `/api/peaks/[slug]` | لیست + جزییات قله |
| `/api/tracks`, `/api/tracks/[id]` | لیست + جزییات ترک GPS (نقاط، ارتفاع، مسافت) |
| `/api/reports`, `/api/reports/[slug]`, `/api/reports/[slug]/comments` | گزارش‌های صعود + کامنت‌ها |
| `/api/articles`, `/api/articles/[slug]`, `.../comments` | مقالات + کامنت |
| `/api/gallery` | تصاویر گالری |
| `/api/testimonials` | نظرات اعضا |
| `/api/settings`, `/api/home-config` | تنظیمات سایت و کانفیگ صفحه خانه (عمومی‌خوان) |
| `/api/stats` | آمار نمایشی (تعداد برنامه/قله/عضو) |
| `/api/search` | جستجوی سراسری |
| `/api/ratings` | ثبت/خواندن امتیاز (B6 — کاربر لاگین‌کرده) |
| `/api/booking`, `/api/booking/cancel`, `/api/bookings`, `/api/membership` | ثبت‌نام در برنامه، لغو، پیگیری با کد، درخواست عضویت |
| `/api/weather` | پروکسی هواشناسی برای `home-weather` |
| `/api/categories/[kind]` | دسته‌بندی‌های عمومی |
| `/api/contact` | فرم تماس → `ContactMessage` |
| `/api/comments/[id]` | ویرایش/حذف ۵دقیقه‌ای کامنت توسط نویسنده |
| `/api/qa-dyn/[id]` | endpoint داینامیک QA (تست/ابزار) |

### ۵-۲. احراز هویت — `/api/auth/*`

| روت | کار |
|---|---|
| `login` | ورود با رمز (scrypt) → ست کوکی `cg_session` |
| `register` | ساخت `Member` جدید |
| `me`, `profile` | خواندن/ویرایش پروفایل نشست فعلی |
| `otp` | چالش OTP (موبایل/ایمیل) — مدل `OtpChallenge`، فقط هش HMAC ذخیره می‌شود؛ در dev کد در لاگ سرور، در prod via `SMS_WEBHOOK_URL` |
| `captcha` | کپچا (`lib/captcha.ts`) |
| `password`, `password/forgot`, `password/reset` | تغییر رمز، درخواست کد ۸رقمی ایمیلی (`PasswordResetChallenge`، عمر ۱۵دقیقه)، مصرف کد |
| `docs` | مدارک کاربر (`docsJson`) |

### ۵-۳. ادمین — `/api/admin/*` (نیازمند نقش `admin`/`editor`)

`articles`, `articles/categories`, `peaks`, `programs`, `tracks`, `reports`, `gallery`, `home`, `home-gallery`, `media` (+`folders`, `categories`, `compress`, `migrate-cdn`), `bookings`, `members`, `users` (+`docs`), `comments`, `messages`, `messaging`, `testimonials`, `settings`, `categories/[kind]`, `presets` (الگوهای `ContentPreset`), `stats` (آمار پنل), `unseen` (نشان قرمز booking/message دیده‌نشده), `audit` (لاگ فعالیت).

نکته امنیتی: نقش فقط از دیتابیس خوانده می‌شود (`getSessionUser`) — هیچ هدری مثل `x-admin-key` وجود ندارد. گارد `guard()` برای admin/editor و `guardAdmin()` فقط برای admin (بخش users/settings/audit/messaging) است. کارخانه CRUD عمومی در `lib/admin-helpers.ts` است.

## ۶. دیتابیس — `prisma/schema.prisma` (SQLite، بدون Foreign Key واقعی)

| مدل | کاربرد |
|---|---|
| `Program` | برنامه صعود (slug یکتا، عنوان، قله، استان، سختی، وضعیت، تاریخ شمسی+ISO، ظرفیت/رزرو، قیمت عضو/مهمان، itinerary/meals/gear/faq/includes/excludes/guide به‌صورت JSON-string) |
| `Peak` | قله (نام، ارتفاع، استان، رشته‌کوه، سختی، فصل، مختصات mapX/Y + lat/lng، مسیر route، simorgh=سیمرغ) |
| `Track` | ترک GPS (نقاط `pointsJson`، waypoints، آمار ارتفاع/مسافت/شیب، لینک به peak/program/report، published/featured) |
| `Article` / `Report` | مقاله (slug=PK) و گزارش صعود (slug یکتا، استان/شهر، likes، trackSlug) |
| `Comment` | کامنت گزارش/مقاله (ownerId برای ویرایش ۵دقیقه‌ای) |
| `Rating` | امتیاز کاربر به برنامه/گزارش (یونیک `kind+slug+userName`) |
| `Booking` | ثبت‌نام (memberId، programSlug، همراهان `companionsJson`، hasVehicle، trackingCode، status، seenByAdmin) |
| `Member` | کاربر/عضو (firstName/lastName جدا + fullName سازگار، nationalId، phone/email، plan، role=`admin/editor/member`، passwordHash=scrypt، avatar=dataURL، label/labelColor، bio/teamRole/isActive، docsJson) |
| `OtpChallenge` / `PasswordResetChallenge` | چالش ورود/ریست — فقط `codeHash=HMAC(code, AUTH_SECRET)` |
| `ContactMessage` / `NewsletterSubscriber` | پیام تماس (seenByAdmin) و ایمیل خبرنامه |
| `GalleryImage` / `Testimonial` | عکس گالری (folder/tags/tall) و نظر اعضا |
| `Setting` (key=PK) | تنظیمات کلیدی سایت (نام باشگاه، دامنه، سئو، ...) |
| `ContentPreset` | الگوهای آماده includes/excludes/faq پنل |
| `AuditLog` | لاگ فعالیت ادمین (actor/action/entity/entityId/detail) |

`prisma/` اضافه: `seed.ts` (سید اولیه کامل فارسی)، `peak-routes.ts` (بک‌فیل مسیر ۶ قله)، `bump-program-dates.ts` (جلو بردن تاریخ‌ها +۱ سال + بازسازی لیبل جلالی)، `reseason-programs.ts` (تنوع فصلی تقویم)، `enrich-round10.ts` (غنی‌سازی)، `article-comments.ts` (بک‌فیل کامنت دمو)، `qa-near-cancel.ts` / `qa-restore-dates.ts` (سناریو QA لغو/بازگردانی).

## ۷. لایه `src/lib` (~۵۰ فایل) — قلب منطق

**احراز هویت و امنیت:**
`auth.ts` (نشست HMAC، scrypt، ensureAdminUser)، `admin-auth.ts` ( ثابت‌های ADMIN_EMAIL/PASSWORD/NAME)، `admin-auth-client.ts` (هلپر کلاینت)، `admin-helpers.ts`، `roles.ts` (نقش‌ها + `SESSION_COOKIE=cg_session`)، `otp.ts`، `password-reset.ts`، `captcha.ts`، `rate-limit.ts`، `abuse.ts` (ضداسپم)، `audit.ts` (ثبت لاگ)، `secrets.ts`، `client-ip.ts`، `sanitize.ts` (پاک‌سازی HTML).

**تنظیمات و محتوا:**
`settings.ts` (خواندن سروری `Setting`)، `site-settings.ts` (دیفالت‌ها + `staticPageSlug`)، `use-settings.ts` (هوک کلاینت)، `home-config.ts`، `home-gallery-server.ts`، `static-pages.ts`، `legacy-content.ts` (مهاجرت محتوای قدیم)، `category-registry.ts` / `category-store.ts` / `category-icons.ts` / `article-category-store.ts`.

**دامنه کوهنوردی:**
`gpx.ts` (پارس GPX)، `track-altitude.ts` (پروفیل ارتفاع)، `provinces.ts` (استان‌ها)، `fa.ts` (اعداد/تاریخ فارسی)، `slug.ts`، `guide-label.ts`، `gear.ts`، `achievements.ts` (مدال‌ها + `achievement-watcher`)، `certificate-image.ts` (سرتیفیکیت صعود)، `wishlist.ts` + `recent.ts` + `reading.ts` (علاقه‌مندی/بازدید اخیر/پیشرفت مطالعه).

**زیرساخت:**
`db.ts` (singleton Prisma)، `images.ts` (sharp/compress)، `messaging.ts` (SMS/ایمیل via nodemailer/webhook)، `user-docs.ts` (مدارک)، `sweep.ts` (پاک‌سازی)، `status.ts` (وضعیت‌ها)، `types.ts` (تایپ‌های مشترک)، `utils.ts` (cn و ...).

## ۸. کامپوننت‌ها — `src/components`

| پوشه | محتوا |
|---|---|
| `ui/` (~۴۵ فایل) | shadcn کامل: button, dialog, sheet, tabs, table, calendar, carousel, chart, form, input-otp, sonner/toast, sidebar و ... — بیس دیزاین‌سیستم. |
| `site/` (~۳۰ فایل) | اجزای سایت: `header`, `footer`, `providers` (تم/کوئری/سشن)، `login-modal`, `search-dialog`, `track-map/track-view/elevation-chart/gps-track`, `iran-map`, `gallery-lightbox/embed`, `certificate`, `captcha-box`, `countdown`, `qr-code`, `member-docs`, `account-settings`, `auth-prompt`, `cards`, `rich-html`, `home-weather`, `filter-chip-row`, `comment-actions`, `scroll-ui`, `theme-toggle`, `lightbox`, `app-link`, `ui-bits`, `achievement-watcher`. |
| `views/` (~۱۸ فایل) | ویوهای روت: `home`, `programs-list`, `program-detail`, `calendar`, `peaks`, `peak-detail`, `reports`, `report-detail`, `articles` (لیست+دیتیل)، `gallery`, `membership`, `profile`, `favorites`, `about-contact`, `terms-privacy`, `view-helpers` (NotFound و ...). |
| `views/admin/` | `index.tsx` (شل پنل) + `sections/` (۱۶ سکشن: dashboard, programs, peaks, tracks, articles, reports, gallery, bookings, members, users, comments, messages, media, testimonials, home, settings, audit). |
| `admin/` | ابزار پنل: `admin-ui`, `api.ts` (کلاینت API ادمین)، `rich-text-editor` (MDXEditor)، `tabbed-editor`, `jalali-date-field`, `media-picker`, `avatar-crop-dialog`, `categories-admin`, `messaging-settings`, `preset-library`. |

## ۹. پوشه‌های عملیاتی

- **`db/`** — `custom.db` دیتابیس واقعی SQLite + دو بکاپ `.bak-*`. در لوکال با `DATABASE_URL=file:../db/custom.db`، در داکر با `file:/app/db/custom.db` روی volume `db-data`.
- **`public/`** — استاتیک: `logo.svg`, `favicon.svg`, `og-image.png`, `manifest.json` (PWA), `robots.txt` + `uploads/tracks/*.gpx` (ترک‌های قابل دانلود/نمایش روی نقشه) + `uploads/media/migrated/` (آرشیو مهاجرت‌شده از CDN قدیم) + `uploads/media/2026-10/` (آپلودهای جدید) + `uploads/docs/` (مدارک کاربران) — `images.unoptimized=true` یعنی بدون پروکسی Next.
- **`scripts/`** — `dump.ts` (دامپ دیباگ)، `import-gpx.ts` (ایمپورت idempotent به `Track`)، `seed-peak-coords/folders.ts`، `update-team.ts`، `sync-live-data.py` (سینک از پروداکشن)، `localize-chatglm.mjs` (بومی‌سازی CDN)، `goto.sh`/`ensure-dev.sh`.
- **`tests/`** — `otp-bookings.test.ts` (فلو OTP+رزرو)، `security.test.ts` (رگرسیون امنیتی P0)، اسکریپت‌های `*-runtime-build.sh` (بیلد رانتایم).
- **`prisma/gpx-seed/*.gpx`** — ترک‌های اولیه GPS برای سید (دماوند، سبلان، توچال، الوند، علم‌کوه و ...).
- **`examples/websocket/`** — نمونه مجزا، ربطی به اپ اصلی ندارد.
- **`mini-services/`** — خالی (فقط `.gitkeep`)؛ جای آینده.
- **`.zscripts/`, `examples/`, `dev.log`, `reset-dev.bat`, `run.bat`** — ابزار dev ویندوزی/لاگ.

## ۱۰. کانفیگ و دیپلوی

| فایل | نکته |
|---|---|
| `.env / .env.example` | `DATABASE_URL`، `AUTH_SECRET` (اجباری، مستقل از پسورد ادمین — چرخش آن همه سشن‌ها را می‌پراند)، `ADMIN_EMAIL/PASSWORD` (فقط ساخت اولین ادمین)، `SMS_WEBHOOK_URL/API_KEY` (اختیاری؛ خالی = OTP در prod غیرفعال/503، در dev فقط لاگ سرور). `.env` گیت‌ایگنور و داخل ایمیج نیست. |
| `next.config.ts` | `output: standalone`، `images.unoptimized`، `allowedDevOrigins` برای LAN، `rewrites.fallback /:path* → /` (باید fallback بماند وگرنه APIهای `[slug]` سایه می‌خورند). |
| `docker-compose.yml` | سرویس `web` از `Dockerfile`، `env_file: .env` + override `DATABASE_URL`، پورت `${WEB_PORT:-3000}:3000`، ولوم‌های `db-data:/app/db` و `git-home:/root`. |
| `Dockerfile` | بیس `node:22-slim` + git/ssh/openssl، `npm ci` با فیکس باینری‌های لینوکسی لاک‌فایل ویندوزی، `prisma generate + npm run build`، entrypoint ساخت/سینک اسکیما روی volume. |
| `docker-entrypoint.sh` | بوت: `prisma db push`/seed روی volume. |
| `components.json`, `tailwind.config.ts`, `postcss.config.mjs` | shadcn + Tailwind v4. |
| `src/middleware.ts` | noindex پنل. |

## ۱۱. جریان‌های اصلی (Trace)

1. **بازدید → ثبت‌نام:** `programs-list` → `program-detail` → `booking/route.ts` (ساخت Booking + trackingCode) → پیگیری در `bookings` یا `profile` → لغو via `booking/cancel`.
2. **عضویت:** `membership` → `membership/route.ts` → ساخت Member → ورود.
3. **ورود:** `login-modal` → `auth/login` (رمز) یا `auth/otp` (کد) → کوکی `cg_session` → `store.ts` (zustand persist `hk-auth`) + `getSessionUser` در هر ریکوئست سروری.
4. **ادمین:** `#/cgpanel` → `AdminView` → سکشن‌ها → `api/admin/*` → `AuditLog` + `seenByAdmin`.
5. **ترک:** آپلود GPX در پنل → `import-gpx`/`gpx.ts` → `Track.pointsJson` → نمایش با `track-map` + `elevation-chart` در `peak-detail/program-detail/report-detail`.

## ۱۲. نکته‌ها برای توسعه‌دهنده بعدی

- همه مسیرها به‌جز `/api/*` به `/` ری‌رایت می‌شوند؛ روت API جدید حتماً زیر `src/app/api/` باشد وگرنه شل HTML برمی‌گردد.
- نقش کاربر همیشه از DB خوانده می‌شود؛ کش نکنید.
- رمز/OTP هرگز لاگ یا در پاسخ HTTP برنگردد (فقط هش HMAC).
- تصاویر لوکال‌اند؛ CDN آینده باید `unoptimized` را بازبینی کند.
- `mini-services/` و `examples/websocket` فعلاً خارج از بیلد اصلی‌اند.
