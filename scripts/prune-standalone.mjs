#!/usr/bin/env node
/**
 * prune-standalone.mjs — پس از `next build` اجرا می‌شود و فایل‌های بدون‌استفادهٔ
 * خروجی standalone را حذف می‌کند تا بستهٔ استقرار از سقف آپلود پلتفرم کوچک‌تر شود.
 *
 * چرا لازم است؟ outputFileTracingExcludes در Next 16 فقط روی trace های مسیرها
 * (pages/api) اعمال می‌شود؛ trace های instrumentation و middleware از آن عبور
 * می‌کنند و همان‌ها را دوباره داخل standalone کپی می‌کنند (مثل runtimeهای wasm
 * پرایزما و پوشه‌های download/ و src/ و skills/ و db-backups/).
 *
 * هیچ‌کدام از این فایل‌ها در سرور نودی خوانده نمی‌شوند:
 * - پروژه sqlite با library engine است (libquery_engine-debian-*.so.node لود می‌شود)
 * - کدهای سرور هیچ ارجاعی به download/ و skills/ و src/ و db-backups/ ندارند
 *
 * ایمنی: فقط داخل .next/standalone کار می‌کند و هرگز node_modules واقعی پروژه
 * را دست نمی‌زند. اجرای تکراری بی‌خطر است (idempotent).
 */
import { existsSync, rmSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();
const S = join(ROOT, ".next", "standalone");

if (!existsSync(join(S, "server.js"))) {
  console.error("[prune-standalone] .next/standalone/server.js پیدا نشد — prune رد شد");
  process.exit(0);
}

let freed = 0;

/**
 * حذف بازگشتی با محاسبهٔ حجم آزادشده.
 * prune فقط یک بهینهسازی اندازهٔ بستهٔ استقرار است؛ اگر محیط (مثلاً محافظ
 * حذف انبوه یک sandbox) اجازهٔ حذف ندهد، نباید کل بیلد را شکست دهد. در آن
 * صورت فقط هشدار میدهیم و ادامه میدهیم — خروجی کمی بزرگتر ولی سالم است.
 */
function rmrf(p) {
  if (!existsSync(p)) return;
  let size = 0;
  try {
    const st = statSync(p);
    size = st.isDirectory() ? dirSize(p) : st.size;
  } catch {
    /* فایل حین خواندن حذف شده — چیزی برای محاسبه نیست */
  }
  try {
    rmSync(p, { recursive: true, force: true });
    freed += size;
  } catch (err) {
    console.warn(`[prune-standalone] skip ${p}: ${err?.message ?? err}`);
  }
}

function dirSize(p) {
  let n = 0;
  for (const e of readdirSync(p)) {
    const f = join(p, e);
    const st = statSync(f);
    n += st.isDirectory() ? dirSize(f) : st.size;
  }
  return n;
}

// ── ۱) پوشه‌های traced که در اجرا لازم نیستند ────────────────────────────────
for (const d of [
  "download",
  "skills",
  "examples",
  "src",
  "source",
  "db-backups",
  "mini-services",
  "tests",
  "tool-results",
  "upload",
  "scripts",
  "dev.log",
  "bun.lock",
  "package-lock.json",
]) {
  rmrf(join(S, d));
}

// ── ۲) runtimeهای wasm/edge/react-native پرایزما — پروژه library engine است ──
const RUNTIME = join(S, "node_modules", "@prisma", "client", "runtime");
if (existsSync(RUNTIME)) {
  for (const f of readdirSync(RUNTIME)) {
    if (
      /wasm-base64\.(js|mjs)$/.test(f) || // موتورهای wasm همهٔ دیتابیس‌ها (~۴۸مگ)
      /^wasm-(engine|compiler)-edge\.(js|mjs)$/.test(f) ||
      /^react-native\.js$/.test(f) ||
      /^edge(-esm)?\.js$/.test(f) ||
      /^query_(engine|compiler)_bg\.(sqlite|postgresql|mysql|cockroachdb|sqlserver)\.(js|mjs)$/.test(f)
    ) {
      rmrf(join(RUNTIME, f));
    }
  }
}

// ── ۳) موتور wasm و لودرهای مرزی داخل کلاینت تولیدشدهٔ پرایزما ───────────────
const PRISMA_CLIENT = join(S, "node_modules", ".prisma", "client");
if (existsSync(PRISMA_CLIENT)) {
  for (const f of [
    "query_engine_bg.wasm",
    "query_engine_bg.js",
    "wasm.js",
    "wasm-edge-light-loader.mjs",
    "wasm-worker-loader.mjs",
  ]) {
    rmrf(join(PRISMA_CLIENT, f));
  }
}

// ── ۴) بسته‌های zip دانلودی در ریشهٔ public — فقط برای پیش‌نمایش سرو می‌شوند ────
const SNAP_PUBLIC = join(S, "public");
if (existsSync(SNAP_PUBLIC)) {
  for (const f of readdirSync(SNAP_PUBLIC)) {
    if (f.endsWith(".zip")) {
      rmrf(join(SNAP_PUBLIC, f));
    }
  }
}

const mb = (n) => `${(n / 1048576).toFixed(1)}MB`;
console.log(`[prune-standalone] ${mb(freed)} آزاد شد از .next/standalone`);
