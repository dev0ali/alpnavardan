/**
 * فرادادهٔ دسته‌های موضوعی مقالات — مشترک بین کلاینت و API.
 * آیکون‌ها اینجا نیستند (فقط در کامپوننت کلاینت وصل می‌شوند) تا بتوان
 * همین تعریف را در مسیر سرور برای فیلتر/شمارش استفاده کرد.
 */
export interface ArticleTopicMeta {
  id: string;
  title: string;
  subtitle: string;
  keywords: string[];
}

export const ARTICLE_TOPIC_META: ArticleTopicMeta[] = [
  {
    id: "all",
    title: "همه موضوعات",
    subtitle: "کل آرشیو مجله",
    keywords: [],
  },
  {
    id: "safety",
    title: "ایمنی و امداد",
    subtitle: "تصمیم‌گیری و کمک‌های اولیه",
    keywords: ["ایمنی", "امداد کوهستان", "کمک‌های اولیه", "تصمیم‌گیری", "سلامت زانو", "سلامت"],
  },
  {
    id: "winter",
    title: "زمستانی و ارتفاع",
    subtitle: "هم‌هوایی، برف و یخ",
    keywords: ["صعود زمستانی", "ارتفاع", "هم‌هوایی", "کرامپون", "کلنگ", "برف و یخ", "سرما"],
  },
  {
    id: "gear",
    title: "تجهیزات و فنی",
    subtitle: "کفش، پوشاک و گره‌ها",
    keywords: [
      "تجهیزات شخصی",
      "تجهیزات",
      "کفش",
      "پوشاک",
      "لایه‌بندی",
      "خرید هوشمند",
      "چک‌لیست",
      "طناب",
      "گره",
      "صعود فنی",
    ],
  },
  {
    id: "navigation",
    title: "ناوبری و هوا",
    subtitle: "GPS و هواشناسی",
    keywords: ["ناوبری", "GPS", "هواشناسی", "برنامه‌ریزی"],
  },
  {
    id: "fitness",
    title: "تغذیه و آمادگی",
    subtitle: "تمرین و آب‌رسانی",
    keywords: ["تغذیه", "آب‌رسانی", "انرژی", "بدنسازی", "استقامت", "تمرین"],
  },
  {
    id: "nature",
    title: "طبیعت و سیمرغ",
    subtitle: "قله‌ها و محیط زیست",
    keywords: [
      "محیط زیست",
      "اخلاق کوهنوردی",
      "طرح سیمرغ",
      "قله‌های ایران",
      "کمپینگ",
      "دماوند",
      "زاگرس",
      "اشترانکوه",
      "پیمایش بهاری",
    ],
  },
];

/** آیا مقاله به موضوع داده‌شده تعلق دارد؟ dynamicTitle برای دسته‌های مدیریت‌شدهٔ پنل است. */
export function articleMatchesTopicMeta(
  article: { title: string; excerpt?: string; kind?: string; tags?: string[] },
  topicId: string,
  dynamicTitle?: string
): boolean {
  if (topicId === "all") return true;
  const kind = (article.kind ?? "").trim();
  const topic = ARTICLE_TOPIC_META.find((t) => t.id === topicId);
  const targetTitle = dynamicTitle ?? topic?.title ?? topicId;
  if (kind && kind !== "مقاله") {
    return kind === targetTitle;
  }
  if (!topic) {
    // دستهٔ پویا (خارج از موضوعات ساختاریافته): تطبیق با عنوان/برچسب‌ها
    const tags = (article.tags ?? []).map((t) => t.trim());
    return (
      tags.some((t) => t.includes(targetTitle)) ||
      article.title.includes(targetTitle) ||
      (article.excerpt ?? "").includes(targetTitle)
    );
  }
  const tags = (article.tags ?? []).map((t) => t.trim());
  const hay = `${article.title} ${article.excerpt ?? ""} ${tags.join(" ")}`;
  return topic.keywords.some((kw) => tags.includes(kw) || hay.includes(kw));
}
