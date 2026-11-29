/** Shared API payload types (RTL Persian site — labels arrive pre-formatted). */

export interface ItineraryDay {
  day: number;
  title: string;
  desc: string;
  alt: number;
}

export interface MealRow {
  day: number;
  stay: string;
  /** خدمات و برنامه‌های شب — جایگزین سوییچ‌های صبحانه/ناهار/شام */
  services: string;
  /** سازگاری با داده‌های قدیمی (فقط خواندن) */
  breakfast?: boolean;
  lunch?: boolean;
  dinner?: boolean;
}

export interface GearGroup {
  group: string;
  items: string[];
}

export interface FaqItem {
  q: string;
  a: string;
}

/** مسئول برنامه — نفر دوم به بعد («مسئولین» در کنار سرپرست) */
export interface CrewMember {
  id: string;
  name: string;
  avatar: string;
  /** برچسب پروفایل عضو — در زمان خواندن از پنل کاربران به‌روز می‌شود */
  label?: string;
}

export interface GuideInfo {
  /** شناسهٔ عضو سرپرست — برای بازیابی مستقیم انتخاب در ویرایش برنامه (داده‌های قدیمی این فیلد را ندارند) */
  id?: string;
  /** نام سرپرست برنامه */
  name: string;
  /** نقش سرپرست — از رابط کاربری حذف شده؛ فقط برای سازگاری داده‌های قدیمی */
  role?: string;
  initials: string;
  /** تصویر پروفایل سرپرست (اگر عضو گروه تصویر داشته باشد) */
  avatar?: string;
  /** مسئولین دوم تا چهارم — از لیست اعضای گروه */
  crew?: CrewMember[];
}

export interface Program {
  id: string;
  slug: string;
  title: string;
  peakName: string;
  category: string;
  province: string;
  cityRegion: string;
  difficulty: string;
  status: string;
  durationDays: number;
  nights: number;
  maxAlt: number;
  /** هزینهٔ واحد برنامه (تومان) — صفر = قیمت ثبت‌نشده */
  price: number;
  /** برنامهٔ رایگان — به‌جای مبلغ «رایگان» نمایش داده می‌شود */
  isFree: boolean;
  startDateLabel: string;
  endDateLabel: string;
  startISO: string;
  /** تاریخ بازگشت (ISO) — رنگی‌شدن بازهٔ سفر در تقویم تا روز بازگشت. */
  endISO: string;
  regDeadlineLabel: string;
  capacity: number;
  booked: number;
  image: string;
  imageFocus?: string;
  summary: string;
  description: string;
  itinerary: ItineraryDay[];
  meals: MealRow[];
  gear: GearGroup[];
  faq: FaqItem[];
  includes: string[];
  excludes: string[];
  guide: GuideInfo;
  departureTime?: string;
  trackSlug?: string;
  /** وضعیت انتشار — خاموش = پیش‌نویس */
  published?: boolean;
  /** پین‌شده — ابتدای فهرست + نشان پین روی کارت (حداکثر ۳ برنامه) */
  pinned?: boolean;
  /** لینک پیش‌بینی دقیق mountain-forecast — در API جزئیات برنامه مقدار resolve‌شده (خود لینک یا لینک قلهٔ هم‌نام) برمی‌گردد */
  forecastUrl?: string;
}

export interface ProgramListResponse {
  items: Program[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  /** اسلاگ برنامه‌های پین‌شده (به‌ترتیب نمایش) */
  pinnedSlugs?: string[];
}

export interface Waypoint {
  title: string;
  alt: number;
}

export interface PeakMarker {
  /** نام نمایشی قلهٔ دومجموعه (مثل «سرکچال ۲») — خالی = نام خود قله */
  name?: string;
  lat: number;
  lng: number;
  /** ارتفاع این قله (متر) — خالی = ارتفاع رکورد قله */
  height?: number;
}

export interface Peak {
  id: string;
  name: string;
  height: number;
  province: string;
  range: string;
  status: string;
  bestSeason: string;
  image: string;
  imageFocus?: string;
  description: string;
  mapX: number;
  mapY: number;
  /** Real WGS84 coordinates — position on Google Maps + the Iran SVG map (0/0 = unknown → legacy mapX/mapY fallback). */
  lat: number;
  lng: number;
  programsCount: number;
  route?: Waypoint[] | null;
  /** Slug of a connected GPS track (admin-managed, optional). */
  trackSlug?: string;
  /** قله سیمرغی — نشان «سیمرغی» روی صفحات عمومی (جایگزین «ویژه»). */
  simorgh?: boolean;
  /** نشانگرهای قله‌های هم‌پروفایل (سرکچال ۱/۲/۳، دوبرار ۱/۲، …) — JSON آرایه یا آرایهٔ آماده؛ هر نشانگر روی نقشه پین جدا دارد و به همین پروفایل لینک می‌شود */
  extraMarkers?: string | PeakMarker[] | null;
  /** فقط روی نقشهٔ قله‌ها استفاده می‌شود — نام نمایشی نشانگر (مثل «سرکچال ۲») روی یک رکورد قله */
  displayName?: string;
  /** لینک پیش‌بینی دقیق mountain-forecast — خالی = تب دقیق در صفحهٔ قله نمایش داده نمی‌شود */
  forecastUrl?: string;
  /** مسافت (km) ترک‌های منتشرشدهٔ این قله — مبنای مرتب‌سازی «بیشترین/کمترین پیمایش» */
  trackDistances?: number[];
}

export interface Article {
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  cover: string;
  imageFocus?: string;
  author: string;
  authorRole: string;
  /** دستهٔ مقاله — چیپ روی کاور کارت («مقاله»، «مقاله آموزشی»، …) */
  kind?: string;
  /** عکس پروفایل نویسنده — فقط وقتی نویسنده عضو ثبت‌نام‌شدهٔ سایت باشد (سمت سرور پر می‌شود) */
  authorAvatar?: string;
  /** «نقش کاربر در گروه» نویسنده — از پروفایل اعضای گروه (تازه‌تر از authorRole) */
  authorTeamRole?: string;
  readTime: number;
  publishedLabel: string;
  publishedISO: string;
  views: number;
  tags: string[];
  /** وضعیت انتشار — خاموش = پیش‌نویس */
  published?: boolean;
}

export interface ReportStats {
  /** زمان حرکت از مبدا */
  startTime: string;
  /** زمان رسیدن به قله */
  summitTime: string;
  /** زمان رسیدن به مبدا */
  returnTime: string;
  /** مجموع پیمایش رفت و برگشت */
  distance: string;
  /** ارتفاع نقطه شروع */
  startAltitude: string;
  /** ارتفاع قله */
  altitude: string;
  /** تعداد نفرات برنامه */
  people: string;
}

/** جزئیات تکمیلی برنامه برای باکس «جزئیات برنامه» صفحهٔ گزارش */
export interface ReportDetails {
  /** سرپرست برنامه */
  guideName: string;
  /** نقش سرپرست */
  guideRole: string;
  /** محل شروع حرکت */
  startLocation: string;
  /** ساعت شروع پیمایش */
  startTime: string;
  /** ساعت اتمام برنامه */
  endTime: string;
  /** چشمه در مسیر — «دارد — نام» | «ندارد» | «نامشخص» */
  spring: string;
}

export interface Report {
  id: string;
  slug: string;
  title: string;
  /** تاریخ میلادی گزارش (ISO) — برای مرتب‌سازی زمانی (در پاسخ API موجود است) */
  dateISO?: string;
  /** زیرعنوان گزارش — زیر تیتر در هیرو نمایش داده می‌شود */
  subtitle: string;
  excerpt: string;
  cover: string;
  imageFocus?: string;
  author: string;
  authorRole: string;
  /** عکس پروفایل نویسنده — از پروفایل اعضای گروه خوانده می‌شود */
  authorAvatar?: string;
  /** «نقش کاربر در گروه» نویسنده — از پروفایل اعضای گروه خوانده می‌شود */
  authorTeamRole?: string;
  dateLabel: string;
  programTitle: string;
  difficulty: string;
  durationLabel: string;
  /** مدت سفر (روز) — نمایش «X روز و Y شب» */
  durationDays: number;
  /** مدت سفر (شب) */
  nights: number;
  content: string;
  stats: ReportStats;
  images: string[];
  type?: string;
  /** لوکیشن سفر — استان و شهر/منطقه (درج در پنل الزامی است) */
  province?: string;
  cityRegion?: string;
  /** تاریخ بازگشت سفر (ISO) — از تب «زمانبندی گزارش» پنل؛ خالی = دادهٔ قدیمی */
  endISO?: string;
  /** شرایط جوی صعود — از فهرست قابل ادیت پنل */
  weather?: string;
  /** منبع آب در مسیر — دارد | ندارد | نامشخص */
  waterSource?: string;
  /** سرپرست و مسئولین سفر — فرمت همان فیلد برنامه‌ها */
  guide?: GuideInfo;
  /** روزشمار و مسیر — فرمت همان روزشمار برنامه‌ها */
  itinerary?: ItineraryDay[];
  trackSlug?: string;
  likes: number;
  /** میانگین امتیاز ۱ تا ۵ کاربران (رأی‌های ثبت‌شده در صفحهٔ گزارش) */
  rating: number;
  /** تعداد دیدگاه‌های گزارش — در API محاسبه و تزریق می‌شود */
  reviewsCount: number;
  /** وضعیت انتشار — خاموش = پیش‌نویس */
  published?: boolean;
}

export interface CommentItem {
  id: string;
  name: string;
  body: string;
  dateLabel: string;
  /** حساب نویسنده — برای ویرایش/حذف ۵ دقیقه‌ای */
  ownerId?: string | null;
  createdAt?: string | null;
  /** عکس پروفایل نویسنده — از پروفایل اعضای گروه خوانده می‌شود (خالی = آیکون کاربر) */
  avatar?: string;
}

export interface GalleryPhoto {
  id: string;
  url: string;
  title: string;
  dateLabel: string;
  location: string;
  peak: string;
  photographer: string;
  category: string;
  tall: boolean;
  /** توضیح کوتاه عکس (از کتابخانه رسانه) — زیر عکس در لایت‌باکس */
  caption?: string;
  /** توضیح بلند عکس (از کتابخانه رسانه) */
  description?: string;
}

export interface Testimonial {
  id: string;
  name: string;
  role: string;
  content: string;
  rating: number;
  programLabel: string;
  initials: string;
  /** عکس پروفایل دستی — خالی = سرواژهٔ حرف اول */
  avatar: string;
}

export interface SiteStats {
  successfulClimbs: number;
  peaksClimbed: number;
  activeMembers: number;
  yearsExperience: number;
  satisfaction: number;
  programsCount: number;
}

export interface ContentBlock {
  type: "p" | "h" | "quote" | "list";
  text?: string;
  items?: string[];
}

/** مختصات محل پارک خودرو برای ناوبری در نشان/بلد/گوگل‌مپ */
export interface ParkingLocation {
  lat: number;
  lng: number;
  name?: string;
  ele?: number;
}
