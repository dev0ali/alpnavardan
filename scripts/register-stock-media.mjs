/**
 * ثبت تصاویر استوک سایت (پوشهٔ 2026-11) در کتابخانهٔ رسانه — رفع باگ گزارش‌شده:
 * «عکس mountain-training-team.jpg خودش موجوده ولی در رسانه‌ها نیست» — این فایل‌ها
 * پیش‌تر فقط روی دیسک بودند (از بکاپ کاربر استخراج شده) و رکورد GalleryImage
 * نداشتند؛ در نتیجه در انتخابگر رسانه (MediaPicker) دیده نمی‌شدند.
 *
 * برای هر فایلِ ثبت‌نشده: عنوان/آلت/توضیح فارسی با تحلیل بصری (z-ai vision)،
 * سپس درج رکورد با folder=2026-11 (هماهنگ با ۳ تصویر ثبت‌شدهٔ قبلی).
 *
 * اجرا:  node scripts/register-stock-media.mjs [--dry]
 */
import { PrismaClient } from "@prisma/client";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const execFileP = promisify(execFile);
const db = new PrismaClient();
const ROOT = process.cwd();
const DRY = process.argv.includes("--dry");
const DIR = path.join(ROOT, "public", "uploads", "media", "2026-11");
const FOLDER = "2026-11";
const DATE_LABEL = "آبان ۱۴۰۵";

/** قله/مکان قابل‌استنتاج از نام فایل — بدون حدس از روی تصویر */
const META_BY_FILE = {
  "alamkuh-wall.jpg": { peak: "علم‌کوه", location: "البرز مرکزی، مازندران", category: "قله" },
  "alpine-camp-tents.jpg": { peak: "", location: "", category: "اردوگاه" },
  "alvand-binaloud.jpg": { peak: "الوند و بینالود", location: "همدان", category: "قله" },
  "climbing-rope-gear.jpg": { peak: "", location: "", category: "تجهیزات" },
  "damavand-sunrise.jpg": { peak: "دماوند", location: "مازندران", category: "قله" },
  "hiking-boots-trail.jpg": { peak: "", location: "", category: "تجهیزات" },
  // نام آشنای مدیر برای همین عکس — عنوان ثابت به‌جای تحلیل بصری
  "mountain-training-team.jpg": { peak: "", location: "", category: "آموزشی", titleOverride: "تیم آموزش کوهنوردی در مسیر صعود" },
  "sabalan-crater.jpg": { peak: "سبلان", location: "اردبیل", category: "قله" },
  "tochal-ridge.jpg": { peak: "توچال", location: "تهران", category: "قله" },
  "winter-ascent-team.jpg": { peak: "", location: "", category: "صعود" },
  "zagros-dena.jpg": { peak: "دنا", location: "کهگیلویه و بویراحمد", category: "قله" },
};

const PROMPT =
  "این عکس کوهستان/کوهنوردی را تحلیل کن و پاسخ را فقط به‌صورت یک JSON معتبر بده " +
  "با این کلیدها: title (عنوان کوتاه فارسی، حداکثر ۶ کلمه)، alt (متن جایگزین کوتاه فارسی) و " +
  "description (توصیف دقیق یک تا دو جملهٔ فارسی از صحنه، هوا، افراد و جزئیات قابل مشاهده). " +
  "فقط JSON خام — بدون پیشوند، بدون گیومه، بدون markdown.";

async function analyze(file) {
  const out = `/tmp/vlm-reg-${path.basename(file)}.json`;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      await execFileP("z-ai", ["vision", "-p", PROMPT, "-i", file, "-o", out], {
        timeout: 110_000,
        maxBuffer: 8 * 1024 * 1024,
      });
      const j = JSON.parse(readFileSync(out, "utf8"));
      let text = String(j?.choices?.[0]?.message?.content ?? "").trim();
      // حذف fenced code block اگر مدل گذاشت
      text = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
      const first = text.indexOf("{");
      const last = text.lastIndexOf("}");
      if (first >= 0 && last > first) text = text.slice(first, last + 1);
      const parsed = JSON.parse(text);
      const title = String(parsed.title ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
      const alt = String(parsed.alt ?? "").replace(/\s+/g, " ").trim().slice(0, 160);
      const description = String(parsed.description ?? "").replace(/\s+/g, " ").trim().slice(0, 400);
      if (title.length >= 3 && description.length >= 15) return { title, alt: alt || title, description };
      return null;
    } catch {
      if (attempt < 3) await sleep(8000 * attempt);
    }
  }
  return null;
}

/** عنوان پشتیبان از نام فایل — اگر تحلیل بصری ممکن نشد */
function fallbackTitle(name) {
  return META_BY_FILE[name]?.peak ? `منظره از ${META_BY_FILE[name].peak}` : name.replace(/[-_]/g, " ").replace(/\.jpe?g$/i, "");
}

const db2 = new PrismaClient();
const rows = await db2.galleryImage.findMany({ select: { url: true } });
const known = new Set(rows.map((r) => r.url));
const files = readdirSync(DIR).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort();
const todo = files.filter((f) => !known.has(`/uploads/media/${FOLDER}/${f}`));

console.log(`files on disk: ${files.length} | already registered: ${files.length - todo.length} | to register: ${todo.length}`);

let ok = 0;
for (const f of todo) {
  const file = path.join(DIR, f);
  const meta = META_BY_FILE[f] ?? { peak: "", location: "", category: "سایر" };
  const ai = await analyze(file);
  const title = meta.titleOverride || ai?.title || fallbackTitle(f);
  const alt = ai?.alt ?? title;
  const description = ai?.description ?? "";
  console.log(`- ${f}: «${title}»${ai ? " (AI)" : " (fallback)"}`);
  if (!DRY) {
    await db.galleryImage.create({
      data: {
        url: `/uploads/media/${FOLDER}/${f}`,
        title,
        dateLabel: DATE_LABEL,
        location: meta.location,
        peak: meta.peak,
        photographer: "",
        category: meta.category,
        tall: false,
        alt,
        caption: "",
        description,
        folder: FOLDER,
        tags: "[]",
      },
    });
  }
  ok += 1;
  await sleep(2000);
}

console.log(DRY ? `dry-run: would register ${ok}` : `registered ${ok} images`);
await db.$disconnect();
await db2.$disconnect();
