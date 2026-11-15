#!/usr/bin/env node
/**
 * build-freshness.mjs — آیا بیلد production از سورس فعلی جدیدتر است؟
 *
 * چرا لازم است:
 *   سرور production از فایل‌های کامپایل‌شدهٔ .next اجرا می‌شود و سورس را
 *   «تماشا» نمی‌کند؛ بنابراین بعد از هر تغییر در src/public اگر دوباره build
 *   نگیرید، سایت همان نسخهٔ قدیمی را نشان می‌دهد. این اسکریپت قبل از اجرای
 *   حالت prod هشدار می‌دهد تا دیگر Changes دیده‌نشده باقی نماند.
 *
 * Exit codes:
 *   0 = بیلد تازه است
 *   1 = سورس از بیلد جدیدتر است (stale)
 *   2 = بیلد production وجود ندارد
 */
import { existsSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = process.cwd();
const BUILD_ID = join(ROOT, ".next", "BUILD_ID");
const WATCH_DIRS = ["src", "public", "prisma"];
const WATCH_FILES = ["next.config.ts", "package.json", "tsconfig.json", "postcss.config.mjs", "components.json"];

if (!existsSync(BUILD_ID)) {
  console.log("[freshness] no production build found");
  process.exit(2);
}

const builtAt = statSync(BUILD_ID).mtimeMs;
let newest = builtAt;
let newestPath = "";

function walk(dir) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    // فایل‌های مخفی (مثل .DS_Store) و پوشه‌های داخلی build را نادیده بگیر
    if (entry.name.startsWith(".")) continue;
    // public/uploads محتوای تولیدشدهٔ زمان اجراست (آپلود پنل)، نه سورس.
    // تازگی آن نباید باعث ریبیلد کامل در هر استارت شود.
    if (
      entry.isDirectory() &&
      entry.name === "uploads" &&
      relative(ROOT, dir).replaceAll("\\", "/") === "public"
    ) continue;
    const p = join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(p);
    } else if (entry.isFile()) {
      try {
        const m = statSync(p).mtimeMs;
        if (m > newest) {
          newest = m;
          newestPath = p;
        }
      } catch {
        /* فایل در حال تغییر — نادیده بگیر */
      }
    }
  }
}

for (const d of WATCH_DIRS) {
  const p = join(ROOT, d);
  if (existsSync(p)) walk(p);
}
for (const f of WATCH_FILES) {
  const p = join(ROOT, f);
  if (!existsSync(p)) continue;
  try {
    const m = statSync(p).mtimeMs;
    if (m > newest) {
      newest = m;
      newestPath = p;
    }
  } catch {
    /* ignore */
  }
}

if (newestPath) {
  console.log(`[freshness] stale: ${relative(ROOT, newestPath).replaceAll("\\", "/")} is newer than the build`);
  process.exit(1);
}

console.log("[freshness] production build is up to date");
process.exit(0);
