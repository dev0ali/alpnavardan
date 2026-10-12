/**
 * One-off backfill: demo «دیدگاه» for the two most-read articles.
 * Run: bunx tsx prisma/article-comments.ts
 * Safe to re-run — checks per (articleSlug,name) before insert.
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

const SEED = [
  {
    articleSlug: "kafsh-kuhnvardi",
    name: "سارا محمدی",
    body: "دقیقاً همون چیزی بود که قبل از خرید کفش جدید لازم داشتم. قسمت سایز و پنجهٔ گسترده عالی توضیح داده شده.",
    dateLabel: "۱۴۰۵/۰۶/۲۱",
  },
  {
    articleSlug: "kafsh-kuhnvardi",
    name: "امیر رستگار",
    body: "پیشنهاد می‌کنم حتماً بخش زیره و چسبندگی را دو بار بخوانید؛ روی سنگ خیس فرق مرگ و زندگی دارد. ممنون از تیم همراه کوه.",
    dateLabel: "۱۴۰۵/۰۶/۲۴",
  },
  {
    articleSlug: "kafsh-kuhnvardi",
    name: "نیلوفر احمدی",
    body: "من کفش نیم‌ساق انتخاب کردم و تو صعود الف خوش دست بود. الان دنبال راهنمای جوراب کوهنوردی هستم، ممنون می‌شوم بنویسید.",
    dateLabel: "۱۴۰۵/۰۶/۲۹",
  },
  {
    articleSlug: "taghzie-ab-rasani",
    name: "محمد کاظمی",
    body: "جدول زمان‌بندی مصرف کربوهیدرات قبل و حین صعود خیلی کاربردی بود. تو صعود آخر دقیقاً طبق همین عمل کردم و افت انرژی نداشتم.",
    dateLabel: "۱۴۰۵/۰۷/۰۲",
  },
  {
    articleSlug: "taghzie-ab-rasani",
    name: "مریم توکلی",
    body: "ممنون بابت نوشتار دقیق. فقط یک نکته: دربارهٔ نوشیدن آب سرد در ارتفاع هم توضیح می‌دهید؟ معمولاً شکم‌درد می‌گیرم.",
    dateLabel: "۱۴۰۵/۰۷/۰۵",
  },
];

async function main() {
  let added = 0;
  for (const c of SEED) {
    const dup = await db.comment.findFirst({
      where: { articleSlug: c.articleSlug, name: c.name },
    });
    if (dup) continue;
    await db.comment.create({ data: { ...c, reportSlug: "" } });
    added++;
  }
  const total = await db.comment.count({ where: { articleSlug: { not: null } } });
  console.log(`article comments: +${added} added, ${total} total`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
