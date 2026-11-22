#!/usr/bin/env node
/**
 * مهاجرت آواتارهای base64 (data:image/...) به فایل — یک‌بار اجرا، قابل تکرار (idempotent).
 *
 * منابع اسکن‌شده:
 *   - Member.avatar
 *   - Program.guide (JSON: avatar + crew[].avatar)
 *   - Report.guide  (JSON: avatar + crew[].avatar)
 *   - Testimonial.avatar
 *
 * خروجی: فایل‌های JPEG فشرده (سقف ۳۲۰px، کیفیت ۸۲ mozjpeg) در
 *   public/uploads/avatars/av-<sha1-8>.jpg  (منبع git — مانا در دیپلوی)
 * و کپی همان در .next/standalone/public/uploads/avatars/ (سرور جاری).
 *
 * نام فایل از هش محتاست → اجرای دوباره فایل تکراری نمی‌سازد.
 */
import { createHash } from "node:crypto";
import { mkdir, writeFile, access } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const ROOT = "/home/z/my-project";
const AVATAR_DIRS = [
  path.join(ROOT, "public", "uploads", "avatars"),
  path.join(ROOT, ".next", "standalone", "public", "uploads", "avatars"),
];
const URL_PREFIX = "/uploads/avatars/";
const MAX_DIM = 320;

const isDataUrl = (v) => typeof v === "string" && v.startsWith("data:image/");

function decodeDataUrl(dataUrl) {
  const m = /^data:image\/[a-zA-Z+.-]+;base64,(.*)$/s.exec(dataUrl);
  if (!m) return null;
  try {
    return Buffer.from(m[1], "base64");
  } catch {
    return null;
  }
}

async function fileExists(p) {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

/** تبدیل بایت‌های آواتار به JPEG فشردهٔ مربع‌نما (بدون برش — نسبت حفظ). */
async function processAvatar(bytes) {
  return sharp(bytes, { failOn: "none" })
    .rotate()
    .resize({ width: MAX_DIM, height: MAX_DIM, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
}

/** ذخیرهٔ بافر در هر دو مسیر (منبع + سرور جاری) و برگرداندن URL. */
async function saveAvatarFile(jpegBuf) {
  const hash = createHash("sha1").update(jpegBuf).digest("hex").slice(0, 10);
  const name = `av-${hash}.jpg`;
  for (const dir of AVATAR_DIRS) {
    await mkdir(dir, { recursive: true });
    const full = path.join(dir, name);
    if (!(await fileExists(full))) await writeFile(full, jpegBuf);
  }
  return { url: `${URL_PREFIX}${name}`, name };
}

/** پردازش یک data-URL + کش هش برای جلوگیری از کار تکراری. */
async function makeProcessor() {
  const cache = new Map(); // dataUrl → url
  const stats = { files: 0 };
  return {
    stats,
    async toFileUrl(dataUrl) {
      if (cache.has(dataUrl)) return cache.get(dataUrl);
      const bytes = decodeDataUrl(dataUrl);
      if (!bytes) return null;
      const jpeg = await processAvatar(bytes);
      const { url } = await saveAvatarFile(jpeg);
      cache.set(dataUrl, url);
      stats.files += 1;
      return url;
    },
  };
}

/** جایگزینی آواتارهای base64 داخل ساختار guide (شامل crew). */
async function migrateGuideJson(guideRaw, proc) {
  if (!guideRaw) return { changed: false, value: guideRaw };
  let guide;
  try {
    guide = JSON.parse(String(guideRaw));
  } catch {
    return { changed: false, value: guideRaw };
  }
  if (!guide || typeof guide !== "object") return { changed: false, value: guideRaw };
  let changed = false;
  const next = { ...guide };
  if (isDataUrl(next.avatar)) {
    const url = await proc.toFileUrl(next.avatar);
    if (url) {
      next.avatar = url;
      changed = true;
    }
  }
  if (Array.isArray(next.crew)) {
    next.crew = await Promise.all(
      next.crew.map(async (c) => {
        if (!c || typeof c !== "object" || !isDataUrl(c.avatar)) return c;
        const url = await proc.toFileUrl(c.avatar);
        return url ? { ...c, avatar: url } : c;
      }),
    );
    if (next.crew.some((c, i) => c !== guide.crew[i])) changed = true;
  }
  return { changed, value: changed ? JSON.stringify(next) : guideRaw };
}

async function main() {
  const proc = await makeProcessor();
  const report = { member: 0, program: 0, report: 0, testimonial: 0, files: 0 };

  // Member.avatar
  const members = await prisma.member.findMany({ select: { id: true, avatar: true } });
  for (const m of members) {
    if (!isDataUrl(m.avatar)) continue;
    const url = await proc.toFileUrl(m.avatar);
    if (!url) continue;
    await prisma.member.update({ where: { id: m.id }, data: { avatar: url } });
    report.member += 1;
  }

  // Program.guide
  const programs = await prisma.program.findMany({ select: { slug: true, guide: true } });
  for (const p of programs) {
    const { changed, value } = await migrateGuideJson(p.guide, proc);
    if (!changed) continue;
    await prisma.program.update({ where: { slug: p.slug }, data: { guide: value } });
    report.program += 1;
  }

  // Report.guide
  const reports = await prisma.report.findMany({ select: { slug: true, guide: true } });
  for (const r of reports) {
    const { changed, value } = await migrateGuideJson(r.guide, proc);
    if (!changed) continue;
    await prisma.report.update({ where: { slug: r.slug }, data: { guide: value } });
    report.report += 1;
  }

  // Testimonial.avatar
  const testimonials = await prisma.testimonial.findMany();
  for (const t of testimonials) {
    if (!isDataUrl(t.avatar)) continue;
    const url = await proc.toFileUrl(t.avatar);
    if (!url) continue;
    await prisma.testimonial.update({ where: { id: t.id }, data: { avatar: url } });
    report.testimonial += 1;
  }

  report.files = proc.stats.files;
  console.log("OK مهاجرت آواتارها:", JSON.stringify(report));
}

main()
  .catch((e) => {
    console.error("FAIL:", e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
