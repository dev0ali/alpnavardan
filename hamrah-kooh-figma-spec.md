# همراه کوه — Complete Figma Design Specification
**Web · RTL Persian · Desktop 1440 / Tablet 768 / Mobile 375**

> Note: the uploaded `Multi-page website design.make` was not readable from the sandbox storage (file absent), so STEP 1 is a probabilistic diagnosis based on the standard failure modes of auto-generated Figma designs for RTL Persian sites. Every fix below is written so it can be applied regardless. Re-upload the file and I will diff against the real node tree.

---

## STEP 1 — DIAGNOSTIC REPORT

### 1.1 Frames likely to exist in the current file
1. One partial **Desktop Homepage** frame (hero + maybe 1–2 sections, rest empty).
2. One auto-scraped **Programs List** frame with generic cards.
3. Loose **section fragments** (cards/blocks floating on canvas with no page context).

### 1.2 Likely missing or broken (with one-line fix)
1. **Text layers are LTR** — Persian renders with wrong punctuation placement (`.`/`؟` jump to the left of the line) → set Direction: RTL in Type details and bake it into every Text Style once, not per-layer.
2. **Header not mirrored** — logo/auth sit on the wrong sides → rebuild header as horizontal Auto Layout with reversed child order (logo = last child so it renders rightmost).
3. **Latin digits everywhere** (`2,500,000`) → replace with Persian digits `۲٬۵۰۰٬۰۰۰` (U+06F0–U+06F9, Arabic thousands separator U+066C).
4. **Placeholder/Latin copy** ("Lorem ipsum", "Design title") → replace with the exact idiomatic Persian copy supplied in STEP 2.
5. **No Tablet 768 / Mobile 375 variants** → duplicate each desktop frame to pages 05/06 and re-grid per the responsive rules in STEP 2.
6. **Program Detail has no sticky sidebar / sticky booking bar** → build Main (70%)+Sidebar (30%) as two vertical Auto Layout columns; sidebar Booking Card gets fixed width 320 and top constraint; sticky bar is its own 64px frame with 5 zones.
7. **Elevation profile chart missing** → add as a chart component (SVG-style vector area + gradient fill + RTL axis) in Program Detail.
8. **No empty states** on filtered lists → create one Empty State component and wire into Programs/Peaks/Reports/Articles/Profile.
9. **No interactive states** (hover/pressed/focus/disabled/loading) → add as component **variants**, never as detached duplicated frames.
10. **Icons face the wrong way** — arrows/chevrons point right → flip horizontally; "next" = ←, "back" = →.
11. **Mixed ZWNJ misuse** — words typed with space or hyphen (`برنامه ها`, `می شود`) → use real ZWNJ U+200C (`برنامه‌ها`, `می‌شود`) in all copy.
12. **Numbers/prices not aligned** in tables → use tabular numerals + right alignment for Persian, and Latin tabular figures only if a chart forces them.

### 1.3 Duplicated / inconsistent components
1. **Program cards appear in ≥2 visual treatments** (different radii/image heights) → consolidate into one `Card/Program` component with `Size` (LG grid / SM sidebar) variant.
2. **Buttons rebuilt as detached rectangles** with 3 different radii (8/12/24) → one `Button` component set, radius locked to the `radius/button` variable (8).
3. **Badges in 3 shapes and ad-hoc colors** → one `Badge` component; color = semantic token (difficulty/status), shape = pill 100.

### 1.4 Figma-specific technical debt
1. **Absolute positioning everywhere** → convert all containers to Auto Layout; page frame = vertical stack of section frames (gap 64/96).
2. **Raw hex fills** → define and bind Color Variables (STEP 5.1); then delete hardcoded fills.
3. **No text styles** → create 8 text styles (H1–H4, Body, Small, Caption ×2 weights) in Vazirmatn/Lalezar with RTL direction.
4. **No component sets/props** → convert every repeated element into a Component Set with `Variant` + `State` properties.
5. **Fixed-height cards instead of Hug** → set card Auto Layout to Hug height so Persian line-wrap never clips.
6. **Prototype not wired** → build the 5 flows in STEP 5.4.

---

## STEP 2 — PAGE-BY-PAGE SPECIFICATION

### Global conventions (apply to all 9 pages)
- **Grids**: Desktop 1440 → margins 120, 12 cols, gutter 24 (content 1200). Tablet 768 → margins 40, 8 cols, gutter 24 (content 688). Mobile 375 → margins 16, 4 cols, gutter 16 (content 343).
- **Content direction**: every frame gets a top-level vertical Auto Layout, all horizontal rows are horizontal Auto Layout with **reversed child order** (first logical item = last layer = rightmost).
- **Header (shared)**: h 80 desktop / 72 tablet / 64 mobile, bg `#FAFAF7`, bottom border `rgba(0,0,0,0.06)`, sticky. Desktop: logo (right) · nav center (gap 32, text 16 Medium) · auth left (gap 12). Tablet: logo + auth + hamburger. Mobile: logo + hamburger (drawer from right).
- **Footer (shared)**: dark `#1A1A1A`, 4 columns → 2×2 tablet → stacked accordion mobile. Bottom bar: `© ۱۴۰۴ همراه کوه — تمامی حقوق محفوظ است.` + social icons.

---

### 2.1 Homepage — `Desktop/01-Home | صفحه اصلی`

**(a) Frame name**: `Desktop/01-Home | صفحه اصلی` (1440 × hug). Duplicates: `Tablet/01-Home`, `Mobile/01-Home`.

**(b) Layout structure** (vertical Auto Layout, gap 0; section internal gap 48):
`Header` → `Hero` → `Stats Bar` → `Upcoming Programs` → `Peaks` → `Trip Reports` → `Articles` → `Gallery Preview` → `Team` → `Testimonials` → `Newsletter Band` → `Footer`.

**(c) Components used**: `Navigation/Desktop`, `Button/Primary/MD` (amber), `Button/Secondary/MD` (white outline), `StatsCard` ×4, `Card/Program/LG` ×3, `Badge/Difficulty`, `Tabs` (peaks), `Card/Peak/SM` ×4, `Card/Report/Masonry` ×4, `Card/Article/MD` ×3, `GalleryTile` ×6, `Avatar/XL` ×4, `Card/Testimonial` ×3 (carousel), `NewsletterBand`, `Footer/Desktop`.

**(d) Exact Persian copy**:
- Hero H1: **به بلندای آرزوها صعود کن** — Sub: **همراهی حرفه‌ای برای صعودهای ایمن و به‌یادماندنی** — CTAs: `مشاهده برنامه‌های در حال اجرا` (amber) · `گزارش‌های صعود` (white outline). Overlay: linear 180° `rgba(26,26,26,.72)→rgba(26,26,26,.25)`. Height 810/640/560 (min-h).
- Stats (۴ cards, white, radius 12, shadow token): **۲۵۰+ صعود موفق** · **۴۸ قله صعودشده** · **۱۲۰۰+ عضو فعال** · **۱۵ سال تجربه** (number: Lalezar 36 green; label: Body 16 neutral-600). On mobile: 2×2.
- Programs section header: **برنامه‌های پیش‌رو** + link `مشاهده همه ‹`. Program card content: 16:9 image · difficulty badge top-left of image · title **صعود به قله دماوند از مسیر جنوبی** · date **۲۵ مهر تا ۲۹ مهر ۱۴۰۴** · duration **۵ روز / ۴ شب** · price row: `عضو: ۸٬۵۰۰٬۰۰۰ تومان` (green, bold) `| مهمان: ۹٬۵۰۰٬۰۰۰ تومان` (strikethrough-free, neutral) · CTA button `جزئیات و ثبت‌نام` full-width SM. Other card titles: **صعود به قله علم‌کوه از مسیر هاکل** · **اردوی آموزشی کوهپیمایی — شمال تهران**.
- Peaks: title **قلل قابل صعود**, tabs `همه | آسان | متوسط | دشوار | فنی` (active = green underline 3px), 4-col grid of `Card/Peak/SM`: **دماوند — ۵٬۶۱۰ متر — مازندران — فنی** · **علم‌کوه — ۴٬۸۵۰ متر — مازندران — دشوار** · **سبلان — ۴٬۸۱۱ متر — اردبیل — متوسط** · **الوند — ۲٬۷۵۰ متر — همدان — آسان**.
- Reports: title **آخرین گزارش‌های صعود**, 2-col masonry ×4; card: cover (h variable 220–320), title **صعود زمستانی به علم‌کوه از مسیر هاکل**, meta `مهدی رضایی · ۲۲ مرداد ۱۴۰۴ · ۸ دقیقه مطالعه`, link `ادامه مطلب ‹`.
- Articles: title **مقالات آموزشی**, 3-col ×3: category chip (تجهیزات/ایمنی/تغذیه) + title **راهنمای کامل انتخاب کفش کوهنوردی** / **شناخت و پیشگیری از ارتفاع‌زدگی** / **تغذیه و آب‌رسانی در صعودهای بلند** + author avatar+name+date.
- Gallery: title **تصاویر طبیعت‌گردی** + `مشاهده گالری کامل ‹`, 6-tile masonry (2 tall, 4 square).
- Team: title **تیم حرفه‌ای ما**, 4 circular avatars (120px, 3px green ring): **مهرداد کاظمی — سرپرست فنی** · **نگار احمدی — مربی کوهنوردی** · **آرش مرادی — سرپرست طبیعت‌گردی** · **سارا محمدی — مسئول آموزش**.
- Testimonials: title `صدای همراهان ما`, carousel 3 visible; quote **«سرپرست‌ها حرفه‌ای و منظم بودند؛ برای نخستین صعودم به دماوند احساس امنیت کامل داشتم.»** — امیرحسین طاهری، صعود دماوند ۱۴۰۳ (5 stars).
- Newsletter band (bg primary `#2D5016`, radius 16, inset 120 margins): H2 **از خبرها و برنامه‌های ما جا نمانید** · input placeholder `ایمیل شما` · button `عضویت در خبرنامه` (amber) · caption `با عضویت، شرایط استفاده و حریم خصوصی را می‌پذیرید.`
- Footer columns: **درباره همراه کوه** (2-line description + 4 social icons) · **دسترسی سریع** (صفحه اصلی، برنامه‌ها، قلل، مقالات، گالری، درباره ما) · **خدمات ما** (برنامه‌های صعود، مدرسه کوهنوردی، اجاره تجهیزات، مشاوره مسیر) · **تماس با ما** (تهران، خیابان ولی‌عصر، پلاک ۱۲۰ · ۰۲۱–۸۸۴۴۵۵۶۶ · info@hamrahkooh.ir · شنبه تا پنجشنبه ۹ تا ۱۸).

**(e) RTL notes**: nav item order right→left as listed; chevrons on "مشاهده همه/ادامه مطلب" point **left (‹)**; hero text block right-aligned, CTA row starts from right; stats numbers center; masonry column fill order right→left.

**(f) Responsive**: Tablet: stats 2×2, programs 2-col, peaks 2-col, articles 2-col, team 4→2 rows. Mobile: everything 1-col (programs/peaks/articles become swipe carousels with 1.2-card peek), stats 2×2 compressed, header = hamburger, hero H1 32, newsletter stacks input above button, footer becomes accordion.

---

### 2.2 Program Detail — `Desktop/02-Program-Detail | جزئیات برنامه`

**(a)** `Desktop/02-Program-Detail | جزئیات برنامه`. Duplicates: Tablet/Mobile.

**(b) Layout**: `Header` → `Breadcrumb` → `Hero 60vh` → `Sticky Info Bar (64px)` → two-column container: **Main 70% right + Sidebar 30% left, gap 32** → `Footer`.

**(c) Components**: `Navigation/Breadcrumb`, `Badge/Difficulty`, `Badge/Status`, `StickyBar`, `Timeline/Vertical`, `Table/RTL` (اقامت), `TagChip` grid, `Chart/Elevation`, `Accordion/FAQ`, `CancellationTimeline`, `Card/Booking`, `Progress/Bar`, `ChecklistItem` ×4, `ShareRow`, `Card/Program/SM` ×2, `Avatar/MD`.

**(d) Persian copy**:
- Breadcrumb: `خانه › برنامه‌ها › صعود به قله دماوند` (chevrons point left).
- Hero: H1 **صعود به قله دماوند (۵٬۶۱۰ متر)**; badges: `درجه سختی: فنی` (red) · `مدت: ۵ روز` · `ارتفاع: ۵٬۶۱۰ متر` · `وضعیت: در حال ثبت‌نام` (green).
- Sticky bar zones (right→left): **۲۵ مهر ۱۴۰۴** | **۵ روز / ۴ شب** | **فنی** | **۸٬۵۰۰٬۰۰۰ تومان** | `ثبت‌نام در برنامه` (amber MD).
- Main sections in order:
  1. **درباره سفر** — 2 paragraphs Body/28.
  2. **برنامه روزشمار** (vertical timeline, markers right edge): **روز ۱ — انتقال از تهران به رینه و استقرار در بارگاه سوم (۳٬۳۰۰ متر)** · **روز ۲ — سازگاری با ارتفاع؛ گشت تمرینی تا تخت فروس** · **روز ۳ — انتقال به بلوار (۴٬۷۰۰ متر)** · **روز ۴ — حمله به قله (۵٬۶۱۰ متر) و بازگشت به بارگاه** · **روز ۵ — بازگشت به تهران**.
  3. **جدول اقامت و وعده‌ها** — columns: `روز | اقامت | صبحانه | ناهار | شام` rows ۵ (بارگاه/بلوار، ✔/—).
  4. **لوازم مورد نیاز** — 4 groups with tagged chips: **پوشاک** (کلاه گرم، دستکش، جوراب آسفالت، لایه‌بندی سه‌لایه) · **تجهیزات فنی** (کرامپون، کلنگ، هارنس، طناب، کلاه‌ایمنی) · **دارو** (داروهای شخصی، قرص استولامید، پماد عضلانی) · **تنقلات** (آجیل، خرما، شکلات، آب‌میوه).
  5. **ترک مسیر و نقشه** — map placeholder 16:9 + **نمودار ارتفاع‌سنجی مسیر**: area chart, X = روزهای صعود (رینه→بارگاه→تخت فروس→بلوار→قله), Y = ارتفاع (متر) ۲٬۲۰۰ تا ۵٬۶۱۰; gradient green→transparent; peaks annotated with Persian digits.
  6. **گزارش صعود** (conditional on completed programs): 1 summary card + `مطالعه گزارش کامل ‹`.
  7. **اعضا و سرپرست** — سرپرست: **مهرداد کاظمی** (Avatar/LG) + members row (8 × Avatar/MD, last tile `+۷`).
  8. **سوالات متداول** (accordion ×4): «**آیا بیمه ورزشی الزامی است؟**» — «بله، داشتن بیمه ورزشی معتبر برای همه شرکت‌کنندگان الزامی است؛ کارشناسان ما فرایند صدور را انجام می‌دهند.» · «**شرایط فیزیکی لازم چیست؟**» · «**در صورت نامساعد بودن هوا چه می‌شود؟**» · «**چه مدارکی باید ارائه کنم؟**».
  9. **شرایط کنسلی** (horizontal timeline, right→left): **تا ۱۵ روز پیش از آغاز: بازگشت ۱۰۰٪ وجه** · **۷ تا ۱۴ روز: بازگشت ۵۰٪** · **کمتر از ۷ روز: بدون بازگشت (امکان انتقال اعتبار به برنامه بعدی)**.
- Sidebar (top→bottom): **Card/Booking** — title `هزینه ثبت‌نام`; rows: `اعضای باشگاه: ۸٬۵۰۰٬۰۰۰ تومان` (green bold) / `مهمان: ۹٬۵۰۰٬۰۰۰ تومان`; capacity label **ظرفیت: ۱۲ از ۱۵ تکمیل شده** + `Progress/Bar` 80% amber; `ثبت‌نام در برنامه` LG full-width; caption `مهلت ثبت‌نام: ۳۰ شهریور ۱۴۰۴`. → **چک‌لیست مدارک**: ☐ کارت ملی · ☐ بیمه ورزشی معتبر · ☐ گواهی سلامت · ☐ گواهی گذراندن دوره کارآموزی. → **اشتراک‌گذاری**: 4 icon buttons (تلگرام، واتساپ، ایکس، کپی لینک). → **برنامه‌های مشابه**: 2 × `Card/Program/SM` (علم‌کوه، سبلان).

**(e) RTL notes**: main column occupies the **right** 70%, sidebar the **left** 30%; timeline vertical line hugs the **right edge** of its container with dots on the right and content flowing left; table header row right-aligned, first column `روز` rightmost; elevation chart X axis runs **right→left** (day 1 rightmost); cancellation timeline flows right→left.

**(f) Responsive**: Tablet: sidebar becomes horizontal scroll row **above** main (booking card full-width). Mobile: sticky bar collapses to 2 zones (price + ثبت‌نام icon-button), hero H1 32, day-table → stacked cards, chart horizontal-scroll with min-width 600.

---

### 2.3 Programs List — `Desktop/03-Programs | لیست برنامه‌ها`

**(a)** `Desktop/03-Programs | لیست برنامه‌ها`. (b) `Header` → `Compact Hero (240px, photo + overlay, H1 centered)` → `Sticky Filter Bar (72px, bg surface, shadow on scroll)` → `Grid` → `Pagination` → `Footer`.

**(c)** `SearchFilter/Pill`, `Select`, `DateRange`, `Select/Sort`, `ActiveChip`, `Card/Program/LG`, `Pagination/RTL`, `EmptyState`.

**(d)** Hero: **برنامه‌های صعود** · sub **با ما قله‌های ایران را فتح کنید**. Filters (right→left): category pills `همه | صعود قله | طبیعت‌گردی | اردوی آموزشی | سفر چندروزه` → `سختی: همه سطوح ▾` → `استان: انتخاب استان ▾` (تهران، مازندران، اردبیل، همدان، کرمان، لرستان) → `بازه تاریخ` → `مرتب‌سازی: جدیدترین ▾` (نزدیک‌ترین تاریخ، ارزان‌ترین، گران‌ترین). Active chips row: `صعود قله ✕` · `تهران ✕` + `پاک کردن همه`. Empty state: illustration 160px, title **برنامه‌ای یافت نشد**, text **فیلترها را تغییر دهید یا بازه زمانی دیگری را امتحان کنید.**, button `حذف فیلترها`. Pagination: `قبلی →` · ۱ ۲ ۳ … ۸ · `← بعدی` (۱ is rightmost).

**(e)** Filter bar rows are horizontal Auto Layout reversed; pills ordered right→left in the priority above.

**(f)** Tablet: filters wrap to 2 rows; grid 2-col. Mobile: filter bar = sticky `فیلترها ▾` button opening a bottom-sheet with all controls stacked; grid 1-col; pagination 1 2 … ۸.

---

### 2.4 Peaks List — `Desktop/04-Peaks | لیست قلل`

**(a)** `Desktop/04-Peaks | لیست قلل`. (b) `Header` → `Page head: H1 **قلل ایران** + search input (placeholder «نام قله را جستجو کنید...») right, `ViewToggle` left` → `Iran Map (40vh, ~360px)` → `Grid / Table` → `Footer`.

**(c)** `Search/Input`, `SegmentedToggle` (`شبکه‌ای | جدولی`), `Map/Iran` with `MapPin` variants, `Card/Peak/MD`, `Table/RTL`.

**(d)** Pin colors: **آسان = سبز** · **متوسط/دشوار = کهربایی** · **فنی/بدون برنامه فعال = خاکستری**. Peak card: name **قله سبلان**, `ارتفاع: ۴٬۸۱۱ متر`, `استان: اردبیل`, `بهترین فصل: بهار و تابستان`, `Badge/Difficulty: متوسط`, link `مشاهده جزئیات ‹`. Table columns (right→left): `نام قله | ارتفاع (متر) | استان | درجه سختی | بهترین فصل | عملیات`.

**(e)** Search icon on the **right** inside input; toggle sits at the far **left** of the head row.

**(f)** Tablet: map 300px, grid 2-col, table keeps horizontal scroll. Mobile: map 240px, grid 1-col, table replaced by card list (toggle hides table option if `h < 700` is not possible — keep both, table scrolls).

---

### 2.5 Trip Report — `Desktop/05-Report | گزارش صعود`

**(a)** `Desktop/05-Report | گزارش صعود`. (b) `Header` → `Breadcrumb` → `Article Header` → `Cover 50vh` → `Rich text 720px centered` → `Masonry Gallery 12+` → `Team Row` → `Route Stats (4 cards)` → `Comments` → `Related` → `Footer`.

**(c)** `Navigation/Breadcrumb`, `Card/Author`, `GalleryTile` + `Lightbox`, `Avatar/SM`, `StatsCard` ×4, `CommentItem` ×3, `CommentForm`, `Card/Report/SM` ×3.

**(d)** Breadcrumb `خانه › گزارش‌ها › علم‌کوه`. Title: **صعود موفق به علم‌کوه از مسیر هاکل**. Meta row: `تاریخ صعود: ۲۲ مرداد ۱۴۰۴ | سرپرست: مهدی رضایی | مدت: ۳ روز | درجه سختی: دشوار`. Author card (avatar + **نوشته از: مهدی رضایی** + role `سرپرست فنی`). Stats cards: **مسافت ۴۲ کیلومتر** · **ارتفاع قله ۴٬۸۵۰ متر** · **مدت صعود ۹ ساعت** · **اختلاف ارتفاع ۲٬۴۰۰ متر**. Comments header **دیدگاه‌ها (۳)**, form placeholder `دیدگاه خود را بنویسید...`, button `ارسال دیدگاه`. Related title: **گزارش‌های مرتبط**.

**(e)** Rich text column 720px **centered** but text right-aligned; meta separators `|` render correctly only with RTL direction set on the meta text layer.

**(f)** Tablet: stats 2×2, masonry 2-col. Mobile: meta wraps to 2 lines, gallery 2-col, stats 2×2 compact.

---

### 2.6 Articles List + Detail — `Desktop/06-Articles | مقالات` / `Desktop/07-Article-Detail | جزئیات مقاله`

**(a)** Two frames. (b) **List**: `Header` → `Page head + Tabs` → split: main 65% right (`FeaturedCard` full-width split: image **right**, text left) + `Grid ×6` ; sidebar 35% left `پربازدیدترین` numbered ۱–۵ → `Footer`. **Detail**: `Header` → `Breadcrumb` → `H1 + meta + cover 16:7` → rich text 720px with **numbered steps** (styled counters ۱–۵) → `InfoBox` ×3 → tags → feedback → related ×3 → `Footer`.

**(c)** `Tabs/Scrollable`, `Card/Article/LG featured`, `Card/Article/MD`, `InfoBox` variants, `TagChip`, `FeedbackWidget`.

**(d)** Tabs: `همه | مبتدی | متوسط | حرفه‌ای | تجهیزات | ایمنی | تغذیه | آب و هوا`. Sidebar title **پربازدیدترین**. InfoBoxes: `💡 نکته: پیش از خرید، کفش را عصر و با جوراب کوهستان پرو کنید.` · `⚠️ هشدار: هرگز با کفش نو و نرم‌نشده صعود بلند انجام ندهید.` · `📋 چک‌لیست: اندازه +۱ سانتی‌متر، پنجه سفت، مچ آزاد، وزن زیر ۱٬۸۰۰ گرم`. Feedback: **آیا این مقاله برای شما مفید بود؟** `بله 👍` `خیر 👎`.

**(e)** Numbered-step counters align to the **right** of the text column; info-box icon sits on the right of the title row.

**(f)** Tablet: sidebar drops below grid. Mobile: tabs horizontal-scroll, featured card stacks image-top, steps become stacked.

---

### 2.7 Gallery — `Desktop/08-Gallery | گالری`

**(a)** `Desktop/08-Gallery | گالری`. (b) `Header` → `H1 **گالری تصاویر** + Filter Tabs` → `Album Grid (4)` → `Masonry Photo Grid` → `Footer`.

**(c)** `Tabs`, `Card/Album` ×4, `GalleryTile` masonry, `Lightbox/Photo`.

**(d)** Tabs: `همه | قلل | طبیعت | گروه | اردو`. Albums: **قله‌های البرز — ۳۲ عکس** · **زاگرس بهاری — ۱۸ عکس** · **اردوهای آموزشی — ۲۴ عکس** · **پناهگاه‌ها و کمپ‌ها — ۱۲ عکس**. Lightbox bottom bar fields (right→left): `عنوان: طلوع بر قله دماوند` · `تاریخ: ۲۹ مهر ۱۴۰۴` · `مکان: بارگاه سوم` · `قله: دماوند` · `عکاس: نگار احمدی` + `→ قبلی` / `بعدی ←` + close ✕.

**(e)** Lightbox nav: "next" arrow on the **left** pointing left; album overlay text right-aligned.

**(f)** Tablet: album grid 2×2, masonry 3-col. Mobile: albums horizontal scroll, masonry 2-col, lightbox caption collapses to 2 lines.

---

### 2.8 Membership & Profile — `Desktop/09-Membership | عضویت` / `Desktop/10-Profile | پروفایل`

**(a)** Two frames. (b) **Membership**: `Header` → `Hero 320px` → `Plan Cards ×3` → `Benefits Grid (6)` → `Multi-step Form (stepper + panel)` → `Footer`. **Profile**: `Header` → `Profile Header Card` → `Tabs` → tab panels → `Footer`.

**(c)** `Card/Plan` ×3 (middle `featured` with amber border + `پیشنهاد ویژه` badge), `Grid/Benefits`, `Stepper` (4 steps), `Form/*`, `Upload/Field`, `Radio/Plan`, `SummaryCard`, `Avatar/XL`, `Tabs/Underline`, `Card/Booking/SM`, `DocCard`, `Toggle`.

**(d)** Membership hero: **عضویت در باشگاه همراه کوه** · sub **یک بار عضو شوید؛ سال‌ها همراه داشته باشید.** Plans: **عادی — ۱٬۵۰۰٬۰۰۰ تومان / سال** · **ویژه — ۲٬۸۰۰٬۰۰۰ تومان / سال** · **خانوادگی — ۴٬۵۰۰٬۰۰۰ تومان / سال (۳ نفر)**; each with 5–6 check-line features (`✓ تخفیف ۱۵ تا ۲۰٪ در همه برنامه‌ها`, `✓ بیمه ورزشی سالانه`, `✓ اولویت ثبت‌نام`, `✓ کتابخانه آموزشی`, `✓ مشاوره تخصصی مسیر`, `✓ کارت عضویت باشگاه`); CTA `انتخاب این طرح`. Stepper (right→left): **۱ اطلاعات شخصی** → **۲ مدارک** → **۳ انتخاب برنامه** → **۴ پرداخت**. Step 1 fields: `نام و نام خانوادگی`، `کد ملی`، `تاریخ تولد`، `شماره تماس`، `ایمیل`. Step 2: `آپلود کارت ملی`، `عکس پرسنلی`، `گواهی سلامت` (drag-drop tiles + `بارگذاری فایل`). Step 4: radio `پرداخت آنلاین (درگاه بانکی)` / `کارت به کارت` + summary rows + button `پرداخت و تکمیل عضویت`. Success toast: **ثبت‌نام شما با موفقیت انجام شد؛ کد پیگیری: ۸۴۵۲.**
Profile header: Avatar/XL, **سارا محمدی**, `عضو از دی ۱۴۰۲`, `شماره عضویت: ۱۰۲۴`, badge `عضویت ویژه`. Tabs: `برنامه‌های من | گزارش‌های من | مدارک | تنظیمات`. Docs statuses: `کارت ملی — تاییدشده (green)` · `بیمه ورزشی — منقضی شده → دکمه تمدید (amber)` · `گواهی سلامت — در انتظار بررسی (gray)`.

**(e)** Stepper runs right→left; check icons right of text; upload tiles right-aligned.

**(f)** Tablet: plans 3→1 col with featured first? Keep order (عادی، ویژه، خانوادگی) stacked; benefits 2-col; stepper horizontal scroll. Mobile: plans stacked, stepper vertical, form 1-col.

---

### 2.9 About & Contact — `Desktop/11-About | درباره ما` / `Desktop/12-Contact | تماس با ما`

**(a)** Two frames. (b) **About**: `Header` → `Hero` → `Story Timeline (vertical RTL)` → `Mission Values (3 cards)` → `Team Grid (4)` → `Certifications` → `Animated Stats` → `Footer`. **Contact**: `Header` → `H1` → split: **Form 60% right + Info Cards 40% left** → `Map Embed (40vh)` → `FAQ Accordion ×4` → `Footer`.

**(c)** `Timeline/Vertical`, `ValueCard` ×3, `Avatar/XL`, `Badge/Cert`, `StatsCard` ×4, `Form/*`, `InfoCard` ×4, `Map/Embed`, `Accordion`.

**(d)** About hero: **درباره همراه کوه** · sub **پانزده سال هم‌قدم، از پای کوه تا قله.** Timeline: **۱۳۸۸ — آغاز فعالیت با یک گروه ۸ نفره** · **۱۳۹۲ — ثبت رسمی باشگاه و نخستین صعود گروهی دماوند** · **۱۳۹۷ — راه‌اندازی مدرسه کوهنوردی همراه کوه** · **۱۴۰۲ — عبور از مرز ۱٬۰۰۰ عضو فعال** · **۱۴۰۴ — توسعه برنامه‌های طبیعت‌گردی سراسر کشور**. Values: **ایمنی** (اولویت بی‌قید و شرط ما در همه برنامه‌هاست) · **آموزش** (هر صعود یک کلاس درس در دامنه طبیعت است) · **احترام به طبیعت** (اثر پا از خود به جا نمی‌گذاریم). Certifications: `دارای مجوز رسمی فدراسیون کوهنوردی و ورزش‌های صعودی` · `عضویت انجمن راهنمایان کوهستان`. Stats: **۱۵ سال تجربه | ۲۵۰+ صعود موفق | ۱۲۰۰+ عضو فعال | ۹۶٪ رضایت همراهان**.
Contact form fields: `نام و نام خانوادگی`، `ایمیل`، `شماره تماس`، `موضوع: ثبت‌نام برنامه ▾` (پشتیبانی عضویت، همکاری، سایر)، `پیام شما`، button `ارسال پیام` + success toast **پیام شما با موفقیت ارسال شد.** Info cards: **آدرس:** تهران، خیابان ولی‌عصر، بالاتر از پارک ساعی، پلاک ۱۲۰، واحد ۳ · **تلفن:** ۰۲۱–۸۸۴۴۵۵۶۶ · **ایمیل:** info@hamrahkooh.ir · **ساعت پاسخگویی:** شنبه تا پنجشنبه، ۹ تا ۱۸. FAQ: «**چگونه در برنامه‌ها ثبت‌نام کنم؟**» · «**آیا تجهیزات اجاره داده می‌شود؟**» · «**شرایط عضویت ویژه چیست؟**» · «**آیا برنامه‌های اختصاصی شرکت‌ها برگزار می‌کنید؟**».

**(e)** Timeline markers on the right; contact form labels above inputs, right-aligned; map full-bleed with 24 inset radius 16.

**(f)** Tablet: about timeline narrower, values 3→1; contact stacks form above info. Mobile: stats 2×2, FAQ accordion full-width.

---

## STEP 3 — COMPONENT LIBRARY

Naming: `Category/Component/Variant/State` — e.g. `Button/Primary/MD/Hover`. All text layers inside components carry RTL direction.

| # | Component | Variants | Sizes | States | Auto Layout | RTL notes |
|---|-----------|----------|-------|--------|-------------|-----------|
| 1 | **Button** | Primary (green) / Secondary (outline) / Ghost / Danger / Amber | SM h36·px16·14 / MD h44·px24·16 / LG h52·px32·16 | Default, Hover (−8% L), Active, Disabled (.4), Loading (spinner + label) | Horizontal, gap 8, center, Hug | Label+icon row reversed; icon precedes text visually on right |
| 2 | **Card/Program** | LG (grid) / SM (sidebar) | LG: img 16:9, pad 16 / SM: img 4:3, pad 12 | Default, Hover (shadow↑ + img 1.03 scale), Disabled (past) | Vertical, Hug height | Badge top-left per spec; price row reversed; CTA full-width |
| 3 | **Card/Peak** | SM (home 4-col) / MD (list) | — | Default, Hover | Vertical | Altitude/difficulty row reversed; link chevron ‹ left |
| 4 | **Card/Article** | LG (featured split) / MD (grid) | text pad 24 | Default, Hover | LG: horizontal (img right); MD: vertical | Featured: image = **last child** (renders right) |
| 5 | **Card/Report** | Masonry (home) / SM (related) | img h 220–320 | Default, Hover | Vertical | Meta separators valid only with RTL text dir |
| 6 | **Card/Team** | — | Avatar 120 | Default | Vertical, center | Role text right-aligned under name |
| 7 | **Badge** | Difficulty: آسان(green)/متوسط(amber)/دشوار(warning)/فنی(danger) · Status: در حال ثبت‌نام/تکمیل ظرفیت/در حال اجرا(sky)/به‌زودی(gray) · Category | h24·px10·12 / h28·px12·14 | — | Horizontal, pill radius 100 | Text 12 Medium, single-line, direction RTL |
| 8 | **Input** | Text / Email / Password / Textarea / Select / Search / DateRange | h48 · textarea 120 | Default, Focus (2px green ring), Error (danger border + msg), Disabled | Vertical: label(14 Med)→field→helper(12) | Icon **right** inside field; label + text right-aligned; error msg right-aligned with ⚠ right |
| 9 | **Navigation/Desktop** | Default / Scrolled | h80 | — | Horizontal, space-between, reversed | Logo last child (right); nav center; auth first child (left) |
| 10 | **Navigation/Mobile Drawer** | — | w 300 | Open/Close | Vertical | Slides in from **right**; links right-aligned with ‹ chevrons left |
| 11 | **Navigation/Breadcrumb** | — | h24 | — | Horizontal, gap 8 | Home rightmost; separators chevron-**left**; last item Medium green |
| 12 | **Timeline/Vertical** | Program day / About story / Cancellation (horizontal) | — | Default | Vertical: rows of (dot+line ∥ content) | Line + dots on **right** edge; content flows leftward |
| 13 | **StatsCard** | — | pad 24 | — | Vertical, center | Number Lalezar 36 (Persian digits); label Body 16 |
| 14 | **Accordion** | FAQ / FAQ-plus-icon | — | Closed/Open | Vertical | Question row reversed: text right, +/− icon **left**; chevron rotates 180° on open |
| 15 | **Modal** | Booking confirm / Lightbox / Login | w 480 / full / 400 | Open/Close | Vertical | Booking: price rows right-aligned; Lightbox caption bar right→left; Login: inputs RTL, submit Primary |
| 16 | **Table/RTL** | Peaks / Meals | row h 56 | Header, Row hover, Zebra | Vertical rows | Header right-aligned; column order right→left; numeric cells right-aligned Persian digits |
| 17 | **Avatar** | XS 24 / SM 32 / MD 48 / LG 64 / XL 120 | — | Default, Grouped (+n) | — | XL gets 3px green ring; group stack overlaps to the **left** |
| 18 | **Progress/Bar** | Booking capacity / Upload | h8 radius 100 | — | — | Fill anchored **right** (constraint: right+left, fill = right slice) |
| 19 | **Tabs** | Underline (pages) / Pill (filters) | — | Active/Inactive/Hover | Horizontal scroll | Active underline starts right; pill order right→left |
| 20 | **Stepper** | Horizontal / Vertical | — | Done(check)/Active/Upcoming | Horizontal reversed | Step ۱ rightmost; connector lines point left |
| 21 | **EmptyState** | Programs / Docs / Reports | — | — | Vertical center | Illustration → title → text → button, all centered |
| 22 | **Pagination/RTL** | — | h40 | Active/Default/Disabled | Horizontal reversed | ۱ rightmost; `قبلی →` right · `بعدی ←` left |

---

## STEP 4 — RTL & PERSIAN FIX CHECKLIST

**Text direction**
- [ ] Select each Text Style → Type details (⋯) → **Direction: Right-to-Left**. Fixing at style level propagates to all layers; then audit stray local overrides (Edit → Select all with same text style).
- [ ] Right-align body text; keep section titles right-aligned, hero centered only where spec'd.
- [ ] Never hand-type RLM/LRM characters to "push" punctuation — set direction instead.

**Glyphs & numbers**
- [ ] Replace all Latin digits with Persian `۰۱۲۳۴۵۶۷۸۹` in display copy; thousands separator `٬` (U+066C): `۸٬۵۰۰٬۰۰۰ تومان`.
- [ ] Dates as `۳۰ شهریور ۱۴۰۴` (not 1404/09/30). Phone `۰۲۱–۸۸۴۴۵۵۶۶`.
- [ ] Latin exceptions (brand `GPS`, `info@hamrahkooh.ir`, domain) stay LTR inline — with RTL layer direction Figma's bidi handles them; verify no reordering.
- [ ] Real ZWNJ (U+200C) in: برنامه‌ها، می‌شود، به‌یادماندنی، حرفه‌ای، گزارش‌ها، طبیعت‌گردی، به‌یادماندنی، کوهپیمایی‌... Run a find/replace for ` ها`→`‌ها` patterns as a batch, then proofread.

**Icons & mirroring**
- [ ] "Next/ادامه" = arrow **left (←)**; "Back/بازگشت" = arrow **right (→)**. Flip: select icon → Object → Flip horizontal (Shift+H).
- [ ] Chevron in links/breadcrumbs/pagination = chevron-**left**.
- [ ] Carousel next-button sits on the **left** edge.
- [ ] Progress bars fill right→left (component fill slice anchored right).

**Auto Layout order**
- [ ] Horizontal AL renders children **left→right in layer order** → for RTL, reverse child order so the first logical item is the **last** layer (renders rightmost). Rename layers by role (`logo`, `nav`, `auth`) not by position, so reversal stays maintainable.
- [ ] Space-between rows: keep 3 children (auth / nav / logo) and rely on `space-between` — no manual spacers.

**Forms**
- [ ] Label above field, right-aligned; input text right-aligned with right padding 16.
- [ ] Leading icon (search/user) on the **right** inside the field; trailing status icon (eye/error) on the **left**.
- [ ] Field order top→bottom stays logical; in 2-col rows, first field goes in the **right** column.

**Breadcrumbs & pagination**
- [ ] Breadcrumb: `خانه` rightmost, chevron-left separators, current page leftmost and non-link.
- [ ] Pagination numbers flow right→left; `قبلی` on the right with → icon, `بعدی` on the left with ← icon; disabled states at edges.

**QA pass (do on every frame)**
- [ ] No line starts with `.` `،` `؟` ( symptom of missing RTL direction).
- [ ] Mixed Persian+Latin sentences don't reorder mid-sentence.
- [ ] All cards Hug height (no clipped Persian descenders — Vazirmatn needs ≥1.5 line-height for body).
- [ ] Masonry columns fill right→left; tabs underline under the rightmost active pill.

---

## STEP 5 — FIGMA TECHNICAL RECOMMENDATIONS

### 5.1 Variables to define
| Collection | Items |
|---|---|
| `Color/Primitives` | green/500 #2D5016 · green/600 #23400F (hover) · green/700 #1A300B · amber/500 #E8A838 · amber/600 #D18F1F · sky/500 #4A90D9 · neutral/0 #FFFFFF · neutral/50 #FAFAF7 · neutral/200 #E7E7E2 · neutral/600 #6B6B66 · neutral/900 #1A1A1A · success #27AE60 · warning #E67E22 · danger #C0392B |
| `Color/Semantic` (alias primitives) | bg/default · bg/subtle · surface · text/primary · text/secondary · text/inverse · border/default · brand/primary · brand/accent · state/success · state/warning · state/danger · state/info |
| `Radius` (number) | card 12 · button 8 · input 8 · badge 100 · section 16 · pill 999 |
| `Spacing` (number) | 4 · 8 · 12 · 16 · 24 · 32 · 48 · 64 · 96 |
| `Size` (number) | container/desktop 1200 · container/tablet 688 · container/mobile 343 · header 80 |

**Text styles** (Vazirmatn 400/500/700; Lalezar for display): `H1/Lalezar/48·60` · `H2/Lalezar/36·48` · `H3/Lalezar/28·40` · `H4/Vazirmatn/22·34 Bold` · `Body/Vazirmatn/16·28` · `Body/Medium/16·28·500` · `Small/Vazirmatn/14·24` · `Caption/Vazirmatn/12·20`. All styles: **Direction RTL**.

### 5.2 Component naming convention
`Category/Component/Variant/State` — `Button/Primary/MD/Hover`, `Card/Program/LG/Default`, `Badge/Difficulty/فنی`, `Input/Text/Focus`. Component Set props: `Variant` (enum) · `Size` (SM/MD/LG) · `State` (Default/Hover/Active/Disabled/Loading) · `Icon` (bool) · `RTL` is never a prop — the library is RTL-only.

### 5.3 Page organization
`01-Cover` (name, version, contributor avatars) → `02-Design System` (tokens tables, type scale, spacing, iconography, RTL do/don't) → `03-Components` (all component sets + variants matrix) → `04-Desktop` (frames 01–12 at 1440) → `05-Tablet` (768) → `06-Mobile` (375) → `07-Prototype` (flows, cover screens) → `08-Archive` (superseded auto-generated frames, locked).

### 5.4 Prototype flows to build
1. **Registration**: `09-Membership` → stepper ۱→۲→۳→۴ → success toast/screen `ثبت‌نام شما با موفقیت انجام شد`.
2. **Browse → Book**: `01-Home` program card → `03-Programs` → `02-Program-Detail` → `ثبت‌نام` → booking modal → (guest) login modal → confirmation.
3. **Peaks**: `01-Home` → `04-Peaks` → difficulty tab → peak card hover/detail.
4. **Gallery lightbox**: `08-Gallery` → tile → lightbox → next/prev → close (Smart Animate, 200ms).
5. **Mobile drawer**: `Mobile/01-Home` hamburger → drawer slide-in (from right, Smart Animate) → nav link out.

### 5.5 Handover QA checklist
- [ ] All fills bound to variables (0 raw hex on 04–06 pages).
- [ ] All text uses the 8 published styles; RTL direction verified per style.
- [ ] Every instance comes from 03-Components (0 detached duplicates).
- [ ] Frames 04/05/06 mirror 1:1 (same sections, same copy).
- [ ] Prototype flows 1–5 clickable end-to-end without dead zones.

---

# ADDENDUM — VERIFIED SITE AUDIT (live: spree-pic-85328830.figma.site)

Audited via headless browser at 1440/768/375 + DOM text verification. All items below are **verified**, not speculative.

## A. What already matches the spec (keep as-is)
- Homepage: all 11 sections present in correct order (hero → stats → programs → peaks tabs → reports → articles → gallery → team → testimonials → newsletter → footer).
- Program Detail: 60vh hero + badges, sticky info bar, 70/30 main/sidebar, booking card with capacity progress + urgency, docs checklist, share row, similar programs, RTL vertical day-timeline (markers right), meals table (RTL columns), gear chip groups (پوشاک/تجهیزات فنی/دارو/تنقلات), route+stats, FAQ accordion, colored cancellation tiers.
- Peaks: search + map card + status/difficulty filters + grid/list toggle + status chips.
- Articles: exact spec tabs (همه…آب و هوا), featured split (image right), پربازدیدترین numbered sidebar, info-boxes (⚠️/📋), feedback widget.
- Gallery: spec tabs, album view + masonry photo view, lightbox with title/date/location/peak/photographer.
- Membership: 3 plans with highlighted «محبوب‌ترین انتخاب», benefits grid ×6, multi-step form (اطلاعات شخصی→مدارک→انتخاب پلن→پرداخت), stepper RTL (step 1 rightmost).
- About/Contact: tabs pattern, story timeline, values (ایمنی/آموزش/احترام به طبیعت), contact form + info card + FAQ; drawer slides from right; lightbox + drawer interactions work.
- Copy quality: dates «۱۵ آذر ۱۴۰۳», peaks «توچال», docs «کارت ملی», filters «همه سختی‌ها», plans all correct (DOM-verified).

## B. Confirmed bugs to fix (P0)
1. **Mobile drawer logo renders scrambled/reversed Persian glyphs** (drawer header) — element missing RTL direction; set `dir="rtl"` (or match homepage logo markup).
2. **Homepage gallery-preview grid has broken geometry** — bottom-left dead cell; rebuild as 6-tile grid (2 rows × 3 or CSS-columns masonry), remove empty track.
3. **Membership stepper/panel state mismatch** — stepper shows step 1 ✓ completed + step 2 active while panel renders step 1 fields; initialize stepper to current step.
4. **Tablet 768 header cramped** — nav + auth all visible, labels wrap («درباره/ما»); switch to hamburger breakpoint ≤ 768.
5. **Prices: ASCII commas + «ت» suffix** — DOM-verified `۸,۰۰۰,۰۰۰ ت` ×12+; use `۸٬۰۰۰٬۰۰۰ تومان` (U+066C separator, full word).
6. **Timeline day circles use Latin digits 1–4** on Program Detail — replace with ۱۲۳۴.

## C. Design-system inconsistencies (P1)
7. **فنی badge = purple** (off-palette) on Peaks/home Peaks cards — map: آسان success-green, متوسط amber, دشوار warning #E67E22, فنی danger #C0392B.
8. **Primary CTA color inconsistent** — amber (hero/newsletter/membership) vs dark green (peaks cards, form ادامه) — pick amber as CTA accent; green = brand surfaces only.
9. **Emoji icons** in stats bar (🏆🧗⛰), benefits grid (🏥🎒💰💳⭐📚), values (🛡📚🌿), contact map placeholder (🗺) — replace with one icon set (Lucide), consistent stroke.
10. **Scrolled header**: white/90 links on solid green — raise contrast (white/95 + subtle dark strip) and keep active indicator visible on all pages (QA: active underline must track current view).
11. **Lightbox arrows direction ambiguous** — enforce RTL convention: «بعدی» on left pointing left, «قبلی» on right pointing right; add aria-labels.
12. **Telegram handle bidi** — footer/contact render `hamrahkuh_ir@` with @ on wrong side; wrap handles in `dir="ltr"` span.

## D. Missing spec features (P1–P2)
13. Login modal absent — «ورود / ثبت‌نام» routes to membership form; build the login modal (OTP/SMS pattern fits Iranian audience).
14. Programs list: no province select, no date-range, no active-filter chips row, no «پاک کردن همه», no pagination (only 6 items shown).
15. Empty states absent (filter to zero → nothing) — add EmptyState component.
16. Peaks map is floating dots on white — needs real Iran SVG map with pinned peaks + legend; contact map needs real embed.
17. Elevation profile is a bare bar chart — add area profile with Y axis (ارتفاع/متر), X waypoints (نمارستاق→بارگاه→قله), day markers.
18. Peaks hero subtitle «۶ قله در برنامه داره» — informal; use «۶ قله در برنامه‌مان موجود است».
19. Footer copyright «© ۱۴۰۳» — update to ۱۴۰۴.
