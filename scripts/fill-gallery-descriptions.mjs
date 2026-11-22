/**
 * پرکردن خودکار توضیح تصاویر گالری (GalleryImage.description) با تحلیل بصری هوش مصنوعی.
 *
 * خواستهٔ کاربر: «خودت توضیح عکس رو تا جایی که امکان داره در تصاویر پر کن که
 * در لایت‌باکس نمایش داده بشه» — این اسکریپت برای هر تصویرِ بدونِ توضیح،
 * توصیفی فارسیِ یک‌دو جمله‌ای تولید و در ستون description ذخیره می‌کند
 * (لایت‌باکس گالری caption || description را زیر عکس نشان می‌دهد).
 *
 * اجرا:  node scripts/fill-gallery-descriptions.mjs [--dry]
 * ابزار: z-ai vision CLI (همان VLM مهارت) — ۵ تصویر به‌طور موازی.
 */
import { PrismaClient } from "@prisma/client";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const execFileP = promisify(execFile);
const db = new PrismaClient();
const ROOT = process.cwd();
const DRY = process.argv.includes("--dry");
// نرخ‌سنجی سرویس (۴۲۹) — دنباله‌ای با مکث و تلاش مجدد، نه موازی
const CONCURRENCY = 1;
const PAUSE_MS = 2500;
const RETRIES = 4;
const RETRY_BASE_MS = 15_000;

/** آیا توضیحِ فعلی همان «پشتیبان متادیتا» است؟ (برای --retry دوباره تلاش کنیم) */
function isFallbackDesc(row) {
  return row.description === fallbackDesc(row) || row.description.trim() === row.title.trim();
}

const PROMPT =
  "این عکس کوهنوردی/طبیعت‌گردی را در یک یا دو جملهٔ کوتاه فارسی توصیف کن. " +
  "فقط خودِ توصیح را بنویس — بدون پیشوند، بدون عنوان، بدون گیومه. " +
  "صحنه، مکان، هوا، افراد و جزئیات طبیعیِ قابل مشاهده را ساده و دقیق بیان کن.";

/** مسیر فایل محلی تصویر از روی URL کتابخانه رسانه */
function localPath(url) {
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) return null;
  const rel = url.replace(/^\/+/, "");
  const p = path.join(ROOT, "public", rel);
  return existsSync(p) ? p : null;
}

function describeOnce(file, out) {
  return execFileP("z-ai", ["vision", "-p", PROMPT, "-i", file, "-o", out], {
    timeout: 110_000,
    maxBuffer: 8 * 1024 * 1024,
  });
}

/** اجرای z-ai vision روی یک فایل و برگرداندن متن توصیف — با تلاش مجدد روی خطا/۴۲۹ */
async function describe(file) {
  const out = `/tmp/vlm-desc-${path.basename(file)}.json`;
  for (let attempt = 1; attempt <= RETRIES; attempt++) {
    try {
      await describeOnce(file, out);
      const j = JSON.parse(readFileSync(out, "utf8"));
      const text = String(j?.choices?.[0]?.message?.content ?? "")
        .replace(/^["«»'\s]+|["«»'\s]+$/g, "")
        .replace(/\s+/g, " ")
        .trim();
      if (text.length >= 15 && text.length <= 500) return text;
      return null; // پاسخ نامعتبر — تلاش مجدد بی‌فایده است
    } catch {
      if (attempt < RETRIES) await sleep(RETRY_BASE_MS * attempt);
    }
  }
  return null;
}

/** توصیف پشتیبان از متادیتای موجود (وقتی تحلیل بصری ممکن نشد) */
function fallbackDesc(row) {
  const bits = [];
  if (row.location?.trim() && row.location.trim() !== "—") bits.push(row.location.trim());
  if (row.peak?.trim() && row.peak.trim() !== "—") bits.push(`قلهٔ ${row.peak.trim()}`);
  const where = bits.join("، ");
  const who = row.photographer?.trim() ? ` — عکاس: ${row.photographer.trim()}` : "";
  return where ? `${row.title}؛ ${where}${who}` : `${row.title}${who}`;
}

const RETRY = process.argv.includes("--retry");
const all = await db.galleryImage.findMany({ orderBy: { id: "asc" } });
const rows = RETRY
  ? all.filter((r) => !r.description.trim() || isFallbackDesc(r))
  : all.filter((r) => !r.description.trim());
console.log(`تصاویر بدون توضیح${RETRY ? " (شامل پشتیبان‌های متادیتا)" : ""}: ${rows.length}${DRY ? " (حالت آزمایشی — ذخیره نمی‌شود)" : ""}`);

let ok = 0;
let fallback = 0;
let skip = 0;

// دسته‌های موازی
for (let i = 0; i < rows.length; i += CONCURRENCY) {
  const batch = rows.slice(i, i + CONCURRENCY);
  const results = await Promise.all(
    batch.map(async (row) => {
      const file = localPath(row.url);
      if (!file) {
        console.log(`✗ فایل محلی نیست: ${row.url}`);
        return { row, text: null, reason: "nofile" };
      }
      const text = await describe(file);
      return { row, text, reason: text ? "vlm" : "vlm-failed" };
    })
  );
  for (const { row, text, reason } of results) {
    if (reason === "nofile") {
      skip++;
      continue;
    }
    const desc = text ?? fallbackDesc(row);
    if (text) ok++;
    else fallback++;
    console.log(`${text ? "✓" : "↺"} ${row.title} → ${desc.slice(0, 90)}${desc.length > 90 ? "…" : ""}`);
    if (!DRY) {
      await db.galleryImage.update({ where: { id: row.id }, data: { description: desc } });
    }
  }
  if (PAUSE_MS > 0 && i + CONCURRENCY < rows.length) await sleep(PAUSE_MS);
}

console.log(`\nپایان: ${ok} توصیف هوشمند، ${fallback} پشتیبان متادیتا، ${skip} ردشده.`);
await db.$disconnect();
