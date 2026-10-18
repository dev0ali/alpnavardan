
---
Task ID: design-refresh-1
Agent: Z.ai Code (main)
Task: بهبود دیزاین صفحه اصلی آلپ‌نوردان طبق سلیقه کاربر (تم آبی + رفرنس stitch/lovable) بدون شکستن عملکرد

Work Log:
- تحلیل رفرنس‌ها: stitch zip (code.html + DESIGN.md) و sky-blue-glow-up.lovable.app
- بکاپ دیتابیس: db/custom.db.bak-before-redesign
- جایگزینی ۱۹ فایل تصویر با همان نام‌فایل‌ها (۱۰ تصویر از رفرنس stitch + ۶ تصویر AI) — دیتابیس دست‌نخورده
- پالت «آسمان آلپ»: primary #0284c7، forest→#0c4a6e، lake→#0ea5e9، پس‌زمینه #f8fafc + تم تیره هماهنگ (globals.css)
- هیرو: گرادیان چندلایه، کیکر خطی، دکمه آبی + شیشه‌ای، خط «هر قدم…»، عکس دماوند AI (1344x768)
- باند آمار یکپارچه سرمه‌ای→آبی با آیکن، جداکننده و اعداد سفید (گزینه الف)
- کیکر سکشن‌ها (فرصت‌های صعود/بلندی‌های ایران/سفرنامه‌ها/دانش کوه/خاطرات مشترک/حرف دل) در SectionHeader
- پس‌زمینه متناوب سکشن‌ها (cream/sand) + کامپوننت Reveal (اسکرول انیمیشن کارت‌ها)
- کارت برنامه: CTA آبی، آیکن‌های lake؛ تصویر fallback تنوع‌دار با هش اسلاگ (programFallbackImage) در cards/profile/calendar/program-detail
- سکشن تیم غیرفعال شد (Setting homeSections، فقط enabled:false — از پنل ادمین قابل بازگشت)
- «چرا ما» → باند مانیفست «کوه برای ما مقصد نیست؛ راه است.» با سیلوئت کوه و لینک درباره ما (کلید newsletter حفظ شد)
- تست مرورگر: لایت/تیره/موبایل، لایت‌باکس، کاروسل، ناوبری، APIها — بدون خطای جدید؛ lint بدون خطای جدید (همان ۶ مورد قبلی کد اصلی)

Stage Summary:
- فایل‌های تغییریافته: globals.css، home.tsx، ui-bits.tsx، cards.tsx، profile/program-detail/calendar.tsx، ۱۹ فایل jpg در public/uploads
- تنظیم DB: فقط homeSections.team.enabled=false (بکاپ موجود)
- همه قابلیت‌ها سالم: سبد علاقه‌مندی، ثبت‌نام، جستجو، پنل ادمین، weather band

---
Task ID: update-main-1
Agent: Z.ai Code (main)
Task: اعمال آپدیت سورس جدید کاربر (commit «15 oct» beb0b49 + زیپ branch main) روی پروژه دیپلوی‌شده، با حفظ دیزاین آبی مرحله قبل و بدون شکستن عملکرد

Work Log:
- مقایسه سه‌طرفه: زیپ 15oct (قدیم)، زیپ جدید Alpnavardan.zip (سورس جدید کاربر)، و وضعیت دیپلوی فعلی
- کشف مهم: زیپ جدید خیلی بیشتر از ۲۷ فایل diff.md تفاوت دارد (مدل‌های جدید VerifyChallenge/ProgramNotifyRequest، published، returnTime، pinned-slugs، cron/reminders، auth email/phone verify، send-gate، weather band برنامه) → کل سورس جدید اعمال شد نه فقط لیست
- بکاپ: /tmp/merge-backup (globals.css, home.tsx, ui-bits.tsx, cards/calendar/program-detail/profile, custom.db, .env, media)
- rsync کل src/ + prisma/schema.prisma + next.config.ts + public/icons (۳ آیکن ناوبری نشان/بلد/گوگل‌مپ) + run-network.bat + سند جدید docs
- حذف public/uploads/tracks/2026-10 (طبق diff.md کاربر) و افزودن CRON_SECRET به .env
- باگ خطای rsync exclude (الگوی نسبی match نشد → ۳ فایل دیزاین بازنویسی شد) → از بکاپ restore شدند
- ادغام ۴ فایل تداخلی روی کد جدید کاربر: cards.tsx (پول تصاویر fallback + فیکس سینتکس قبلی + آیکن‌های lake + CTA آبی)، calendar/program-detail/profile (import و استفاده از programFallbackImage)؛ CRLF→LF نرمال شد
- دیتابیس: مقایسه کامل ۲۰ جدول → دو DB صددرصد یکسان به‌جز homeSections.team.enabled (تنظیم دیزاین من = false حفظ شد) → DB دست نخورد؛ prisma generate + db:push → «already in sync»
- تست مرورگری: صفحه اصلی (دیزاین آبی برگشت)، programs (وضعیت جدید «در حال اجرا»، قیمت «—» برای به‌زودی/لغو شده)، calendar (شمارش معکوس زمان‌محور departureMs)، program-detail (اطلاع‌رسانی شروع ثبت‌نام + آب‌وهوای ۵روزه + دکمه ناوبری پارکینگ با آیکن‌های جدید)، peak/track (نقشه+نمودار ارتفاع از pointsJson)، login/OTP dev-code، verify ایمیل/موبایل، toggle notify، search، wishlist، admin-404، دارک‌مود، موبایل ۳۹۰px — همه سالم
- پاکسازی اثر تست DB: revert فلگ‌های member تست + حذف OtpChallenge/VerifyChallenge ساخته‌شده توسط تست

Stage Summary:
- سورس پروژه اکنون = کد جدید کاربر + ادغام دیزاین آبی مرحله قبل (globals.css/home.tsx/ui-bits.tsx دست‌نخورده)
- DB تغییری نکرد (از قبل همگام با اسکیمای جدید بود)؛ فایل‌های تصویر جایگزین‌شده قبلی حفظ شدند
- lint: ۱۰ error/۸ warning همه react-hooks/set-state-in-effect از کد جدید خود کاربر (runtime سالم) — قبلاً ۶ بود
- تداخل گزارشی برای کاربر: مسیر تستی «قله زرین کوه از روستای جابان» (برنامه test-kooh) published است ولی فایل gpx آن طبق لیست خودش حذف شده → فقط دکمه «دانلود فایل GPS» آن مسیر ۴۰۴ می‌دهد (نقشه از pointsJson رندر می‌شود)؛ یا فایل باید برگردد یا مسیر از پنل ادمین غیرمنتشر/حذف شود
---
Task ID: hero-reference-2
Agent: Z.ai Code (main)
Task: بازسازی هیرو صفحه اصلی بر اساس رفرنس alpnavardan.ai.studio (بدون باکس سرچ) + هدر شفاف→کدر + پاک‌سازی کامل lint طبق درخواست کاربر

Work Log:
- استخراج کامل طرح از سایت رفرنس خود کاربر: ساختار DOM هیرو، گرادیان‌ها، کلاس دکمه‌ها، آیکن‌ها، متن ۳ بولت، رفتار هدر در اسکرول و روی صفحه‌های بدون هیرو (رفرنس روی detail-page هدر کدر می‌ماند — همان منطق پیاده شد)
- دانلود عکس هیرو همان سایت (hero-damavand.jpg ‏1376×768) به public/images — کاربر گفت «همین عکس را استفاده کن، برات می‌فرستم»؛ همان فایل مستقیم از سایتش گرفتم
- globals.css: hero-overlay جدید (گرادیان مشکی رفرنس from-black/90 via-black/55 to-black/35) + hero-vignette شعاعی؛ حذف override تیره قدیمی (گرادیان خنثی در هر دو پوسته)
- home.tsx: هیرو جدید = min-h-[640/720] + ken-burns + دو لایه تیره‌کننده + بِج کیکر با آیکن Mountain + تیتر با دو واژهٔ آخر text-sun + دکمه طلایی bg-sun با ArrowLeft + دکمه شیشه‌ای + نوار ۳ بولت (مجوز رسمی فدراسیون / مربیان رسمی درجه ۲ و ۳ / ترک‌های معتبر GPS)؛ باکس سرچ رفرنس عمداً حذف شد؛ خط تزیینی و scroll-cue مرحله قبل هم حذف شدند (جزو رفرنس نیستند)
- header.tsx: تابع pathHasHero (صفحه اصلی + programs/reports/articles/gallery/peaks/calendar/membership/about/contact + peaks/*) — روی این‌ها هدر در صفرِ اسکرول شفاف (گرادیان مشکی + text-white + زیرخط طلایی + دکمه‌های شیشه‌ای) و بعد اسکرول کدر (bg-card/95 + shadow-card مثل رفرنس)؛ روی بقیه صفحات همیشه کدر؛ همه عناصر داخلی (لوگو، لینک‌ها، جستجو، علاقه‌مندی، ThemeToggle با prop جدید onHero، ورود، چیپ کاربر، همبرگر) دو حالته شدند
- DB: بکاپ db/custom.db.bak-before-hero-HHMM؛ فیلدهای homeHero به‌روز شد: description=«گروه کوهنوردی و طبیعت‌گردی آلپ نوردان تهران» (خواسته صریح کاربر)، image=/images/hero-damavand.jpg؛ بقیه مقادیر دست نخورد؛ DEFAULT_HOME_HERO هم هماهنگ شد
- lint کامل شد (10 خطا + 8 هشدار → 0/0):
  • track-map.tsx: افکت pinch-zoom بعد از تعریف zoomAt منتقل شد (TDZ)
  • bookings.tsx: مقداردهی فرم دیالوگ با الگوی «setState حین رندر» جایگزین افکت (نکته: نمایش Bash کاراکترهای [x را می‌خورد و فایل به‌اشتباه خراب پنداشته شد — فایل سالم بود، فقط با bun/charCode بررسی دقیق شد)
  • tabbed-editor، captcha-box، programs (legacy guide)، profile (فلگ‌های notify)، program-detail (notify + prefill): همه setState-in-effect با الگوی رسمی render-adjust (یا useSyncExternalStore برای ساعت تقویم) رفع شد
  • avatar-crop-dialog: تصویر فعال مشتق در رندر (img = file ? loadedImg : null)
  • هشدارها: ۵ eslint-disable بلااستفاده حذف، دو ternary-expression در rich-text-editor به if/else، فونت layout با disable مستندشده
- برنامه‌ای روی فایل GPX مسیر تستی نشد (کاربر: دست نزن)؛ DB غیر از دو فیلد بالا تغییر نکرد
- تایید مرورگری: هیرو لایت/تیره/موبایل ۳۹۰، اسکرول→هدر کدر، صفحه‌های بدون هیرو (favorites/program-detail) کدر از ابتدا، SPA-navigate، درایور موبایل، مودال ورود، Ctrl+K، تقویم با شمارش معکوس زنده (ساعت refactor شده)، فوتر — همه سالم؛ dev.log بدون خطا؛ tsc روی فایل‌های تغییریافته پاک (خطاهای tsc قدیمیِ پروژه در scripts/examples دست نخورده)

Stage Summary:
- فایل‌های تغییریافته: globals.css، home.tsx، header.tsx، theme-toggle.tsx، home-config.ts، layout.tsx، track-map.tsx، track‌ها/bookings/programs (admin)، captcha-box، avatar-crop-dialog، tabbed-editor، rich-text-editor، messaging-settings، calendar.tsx، profile.tsx، program-detail.tsx + public/images/hero-damavand.jpg (جدید)
- lint پروژه: صفر خطا / صفر هشدار (قبلاً 10/8)
- DB: فقط homeHero.description و homeHero.image تغییر کرد (بکاپ موجود)
- درخواست کاربر بعدی: دیزاین پالت/بقیه رفرنس‌ها (پالت آبی مرحله قبل سر جایش است)

---
Task ID: 8
Agent: main (Z.ai Code)
Task: اصلاحات جدید صفحه اصلی طبق درخواست کاربر — حذف خط سیاه زیر منوی شفاف، متن‌های هیرو، رنگ نوار شمارنده، بازطراحی کارت‌ها مثل ai.studio، متن‌های «مشاهده همه»، جایگزینی بخش فلسفه با باکس CTA، حذف کامل صفحه membership

Work Log:
- header.tsx: حالت شفاف هدر از گرادیان از-black/80 به bg-transparent تغییر کرد (لایه‌های تیرهٔ هیرو+وینیت روی هم، نوار سیاه زیر منو می‌ساختند)؛ drop-shadow به لوگو/لینک‌ها در حالت شفاف اضافه شد برای خوانایی؛ active nav در حالت شفاف font-bold شد؛ "membership" از pathHasHero حذف شد
- home.tsx: HERO_FACTS → «اعلام برگزاری برنامه هفتگی / صعود به قلل مرتفع ایران / ترک‌های معتبر GPS» (املای درست برگزاری بجای «برگذاری» کاربر)؛ نوار شمارنده: آیکن‌ها text-sky-300→text-sun و برچسب‌ها text-sky-100/75→text-sun (اعداد سفید ماندند)؛ SectionHeader لینک‌ها: programs→«تمام برنامه‌ها»، peaks→«مشاهده همه قله‌ها و مسیرها»، reports→«مشاهده آرشیو کامل گزارش‌ها»
- رندرر newsletter در home.tsx: بخش «کوه برای ما مقصد نیست» حذف و باکس CTA رفرنس (ai.studio #why-us) جایگزین شد — rounded-3xl + گرادیان forest→slate-900 + عکس کم‌رنگ opacity-15 + کیکر «عضویت در خانواده بزرگ آلپ نوردان» + تیتر «آماده‌اید برای صعود به قله بعدی زندگی‌تان؟» + دکمهٔ «ثبت‌نام در گروه» (openLogin("register") → مودال روی تب ثبت‌نام) + دکمهٔ «مشاهده تقویم سفرها»
- cards.tsx: ProgramCard مطابق باندل رفرنس بازطراحی شد — ردیف مکان با MapPin size-3 lake، تیتر 17px با min-h و line-clamp-2، گرید ۲×۲ مشخصات با border-y (تاریخ/مدت/ارتفاع/فصل — آیکن‌های size-3.5 lake)، قیمت با لیبل «هزینه برای اعضای گروه»، دکمه rounded-xl با رنگ فعلی هاست (bg-primary) طبق خواستهٔ کاربر؛ چیپ رنگی فصل حذف شد (SEASON_FA پاک شد)؛ PeakCard رفرنس شد — aspect-[1.4]، بج ارتفاع روی عکس (bg-black/65 + Mountain text-sun)، چیپ رشته‌کوهستان lake-tint، ردیف استان، دکمهٔ دایره‌ای جزئیات با hover پرشدن forest
- ui-bits.tsx: لینک SectionHeader از text-forest-ink به text-lake (hover: forest-ink) — همان آبی روشن کیکر «فرصت‌های صعود»
- حذف کامل membership: views/membership.tsx و app/api/membership/ پاک شدند؛ page.tsx (ایمپورت+case)، header (دکمهٔ دسکتاپ xl + آیتم درایور موبایل)، peak-detail (لینک سایدبار) پاک شدند؛ RESERVED_TOP_SLUGS و تصویر membershipHero (images.ts + view-helpers) پاک شدند؛ برچسب ادمین HOME_SECTION_LABELS.newsletter → «دعوت به عضویت»
- images.ts: CTA_BOX_IMG اضافه شد؛ اول M(2) بود که واترمارک Alamy داشت — بعد از بازبینی بصری به M(0) (کمپ غروب تمیز) تغییر کرد
- تایید مرورگری: هیرو بدون خط سیاه (لایت/تاریک)، فکت‌های جدید هیرو، شمارندهٔ کهربایی/اعداد سفید، کارت‌های برنامه و قله (دسکتاپ+موبایل ۳۹۰)، لینک‌های lake، باکس CTA با عکس تمیز، کلیک دکمه → مودال «ثبت‌نام در آلپ نوردان تهران» (تب ثبت‌نام)، #/membership → ۴۰۴، درایور موبایل بدون دکمه عضویت، دیتایل برنامه سالم؛ lint صفر/صفر؛ کنسول مرورگر بدون خطا (خطای CTA_BOX_IMG فقط سابقهٔ HMR بین دو ادیت بود)

Stage Summary:
- فایل‌های تغییریافته: header.tsx، home.tsx، cards.tsx، ui-bits.tsx، page.tsx، peak-detail.tsx، images.ts، view-helpers.tsx، site-settings.ts، home-config.ts | حذف‌شده: views/membership.tsx، app/api/membership/route.ts
- DB: هیچ تغییری نکرد (GPX هم دست نخورده طبق خواستهٔ قبلی)
- طرح کارت‌ها حالا در صفحهٔ برنامه‌ها/قله‌ها هم اعمال شده (کامپوننت مشترک) — رنگ دکمهٔ «جزئیات و ثبت‌نام» طبق خواسته همان رنگ قبلی ماند
- نکته برای کاربر: املای «برگزاری» اصلاح شد؛ اگر متن دقیق «برگذاری» خواست بگوید

---
Task ID: 9
Agent: main (Z.ai Code)
Task: اصلاحات ظریف کارت‌ها و صفحهٔ گزارش طبق درخواست کاربر — clamp خلاصه‌ها، متن‌های بخش مقالات، نوار شمارندهٔ سفید، بازطراحی کارت گزارش سفر (لوکیشن/متا یک‌لاین/ستاره‌ودیدگاه/فلش)، پین آبی قله‌ها، و افزودن قابلیت امتیازدهی به گزارش‌ها

Work Log:
- پرisma schema: فیلد rating (Float @default(0)) به مدل Report اضافه شد (CRLF بودن فایل باعث خطای اولین ویرایش شد؛ درج با perl + رفع خورده‌شدن @default توسط interpolation پرل)؛ db:push موفق + بکاپ db/custom.db.bak-before-report-rating-HHMM
- types.ts (نرمال CRLF→LF): Report حالا rating و reviewsCount دارد (reviewsCount = تعداد دیدگاه‌ها، در API تزریق می‌شود)
- /api/reports و /api/reports/[slug]: شمارش دیدگاه هر گزارش با comment.groupBy (reportSlug ≠ "") و تزریق reviewsCount در آیتم‌های لیست/جزئیات/مرتبط
- /api/ratings POST برای kind=report: میانگین جدید روی report.rating ذخیره می‌شود (مثل برنامه‌ها) تا کارت‌ها به‌روز بمانند
- restart سرور لازم بود (Prisma Client قدیمی در حافظه فیلد جدید را نمی‌شناخت → rating=null در API)
- cards.tsx — ReportCard بازطراحی شد: لوکیشن با پین آبی (text-lake) بالای عنوان برای همهٔ کارت‌ها (گزارش‌های قدیمیِ بدون استان/منطقه → fallback به programTitle)، عنوان با min-h دو خطی، نوار مشخصات «یک لاین» با border-y مثل کارت برنامه‌ها (تاریخ سفر + مدت + ارتفاعِ stats فقط برای دستهٔ کوهنوردی)، ردیف ستاره+«امتیاز (تعداد دیدگاه)» مثل برنامه‌ها (دیدگاه = دیدگاه‌های واقعی گزارش)، حذف نام نویسنده/تاریخ/مدت قدیمی و حذف «ادامه مطلب»، فلش دایره‌ای جزئیات مثل کارت قله‌ها در گوشهٔ چپ
- cards.tsx: PeakCard پین لوکیشن text-smoke→text-lake (آبی مثل برنامه‌ها)؛ ArticleCard featured خلاصه line-clamp-3→line-clamp-2 (غیر featured از قبل ۲ خط بود؛ ProgramCard هم از قبل line-clamp-2 داشت و بصری تایید شد)
- home.tsx: نوار شمارنده زیر هیرو — آیکن‌ها و برچسب‌ها text-sun→text-white (اعداد سفید ماندند)؛ بخش مقالات: kicker «دانش کوه»→«دانشنامه کوهنوردی» + لینک «تمام مقالات»
- report-detail.tsx: کامپوننت ReportRating (کپی الگوی ProgramRating با kind=report، «به این گزارش امتیاز بدهید»، gated با requireAuth) بین «آمار صعود» و «دیدگاه‌ها» در ستون ۸۲۰px قرار گرفت؛ سرصفحهٔ گزارش هم fallback لوکیشن به programTitle گرفت (مثل کارت‌ها)
- تست: POST امتیاز با curl → avg=4 روی رکورد ذخیره شد و در API لیست برگشت؛ تست پاک شد و rating ریست شد
- تایید مرورگری: کارت گزارش (لایت/تاریک/موبایل ۳۹۰/آرشیو /reports) — لوکیشن آبی، متا یک‌لاین (طبیعت‌گردی بدون ارتفاع ✓)، ستاره‌ها و فلش؛ کارت قله با پین آبی؛ نوار شمارندهٔ تمام‌سفید (دسکتاپ+موبایل)؛ مقالات با کیکر/لینک جدید و خلاصهٔ ۲خطی (خانه+featured)؛ باکس امتیاز در صفحهٔ گزارش + گیت ورود با کلیک روی ستاره؛ کنسول و dev.log بدون خطا؛ lint صفر/صفر

Stage Summary:
- فایل‌های تغییریافته: prisma/schema.prisma، src/lib/types.ts، api/reports/route.ts، api/reports/[slug]/route.ts، api/ratings/route.ts، site/cards.tsx، views/home.tsx، views/report-detail.tsx
- DB: فقط ستون rating به Report اضافه شد (پیش‌فرض ۰؛ بکاپ موجود)؛ فیلدهای ادمین گزارش دست نخورد (SPEC ادمین این فیلدها را بازنویسی نمی‌کند)
- معناشمارنده‌ها: ستارهٔ کارت گزارش = میانگین رأی‌های صفحهٔ گزارش؛ عدد داخل پرانتز = تعداد دیدگاه‌های واقعی همان گزارش
- گزارش‌های قدیمی بدون استان/منطقه (دماوند/توچال/وارزی) روی کارت «دماوند/توچال/وارزی — کردستان» نشان می‌دهند تا ادمین بعداً در پنل تکمیل کند

---
Task ID: 1
Agent: Z.ai Code (main)
Task: اصلاحات کارت گزارش سفر و کارت برنامه‌ها — فشرده‌سازی فاصلهٔ آیتم‌های متا (طبق رفرنس تصویری کاربر) + نمایش دسته‌بندی (برگ سبز برای طبیعت‌گردی / آیکون+نام دسته برای بقیه) جای ارتفاع قله

Work Log:
- src/lib/use-trip-categories.ts (جدید): هوک کلاینت useTripCategories با react-query (کش ۵ دقیقه‌ای، کلید tripCategories/registry از /api/categories/programs) + tripCategoryIconName (رجیستری → پیش‌فرض‌ها) + isNatureCategory (نام شامل «طبیعت» یا آیکون Leaf)
- cards.tsx: CategoryMetaCell جدید (prop-based برای رعایت react-hooks/static-components کامپایلر) + tripCategoryMeta در سطح ماژول؛ منطق: طبیعت‌گردی → Leaf سبز (text-green-600 dark:text-green-400) + نام دسته؛ کوهنوردی با ارتفاع → Mountain آبی + ارتفاع (مثل رفرنس)؛ سایر دسته‌ها → آیکون رجیستری + نام دسته
- ProgramCard: سلّول ارتفاع گرید ۲×۲ با CategoryMetaCell جایگزین شد (کوهنوردی = ارتفاع مثل قبل، طبیعت‌گردی = برگ سبز + نام)
- ReportCard: چیدمان طبق رفرنس تصویری — ستاره/دیدگاه زیر عنوان، ردیف پایانی با border-t: متای فشرده (تاریخ | مدت | دسته/ارتفاع) با جداکنندهٔ عمودی w-px و gap-x-2.5 (حذف flex-1 پخش‌کننده) + فلش دایره‌ای جزئیات سمت چپ
- lint: ابتدا ۲ خطای react-hooks/static-components و preserve-manual-memoization (الگوی iconFor در رندر) → رفع با الگوی prop-based مثل FilterChipRow؛ lint نهایی صفر/صفر
- تایید مرورگری (agent-browser): /reports (لایت+تاریک، دسکتاپ+موبایل ۳۹۰) — دماوند/علم‌کوه/توچال = قله+ارتفاع، وارزی = برگ سبز+«طبیعت‌گردی»؛ /programs — «تست کوه» (طبیعت‌گردی) = برگ سبز جای ارتفاع، بقیه = ارتفاع؛ صفحهٔ اصلی هم درست؛ errors: [] و dev.log بدون خطا

Stage Summary:
- فایل‌های تغییریافته: src/lib/use-trip-categories.ts (جدید)، src/components/site/cards.tsx
- فاصلهٔ سه آیتم کارت گزارش دقیقاً مثل رفرنس: فشرده با جداکنندهٔ عمودی، ستاره‌ها زیر عنوان، فلش پایین-چپ
- دسته‌بندی روی هر دو کارت: طبیعت‌گردی = برگ سبز + نام؛ کوهنوردی = ارتفاع قله (طبق رفرنس)؛ دسته‌های آینده = آیکون رجیستری + نام
- دادهٔ فعلی DB: برنامه‌ها ۱۱ کوهنوردی/۲ طبیعت‌گردی، گزارش‌ها ۳ کوهنوردی/۱ طبیعت‌گردی — هر دو مسیر بصری تأیید شد
