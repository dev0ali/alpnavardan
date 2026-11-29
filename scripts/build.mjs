#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, lstatSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");

function run(cmd, args, extraEnv = {}) {
  const res = spawnSync(cmd, args, {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, ...extraEnv },
  });
  if (res.error) throw res.error;
  if (typeof res.status === "number" && res.status !== 0) {
    process.exit(res.status);
  }
  if (res.signal) {
    console.error(`[build] process terminated by signal ${res.signal}`);
    process.exit(1);
  }
}

// Force NODE_ENV=production so container shells exporting NODE_ENV=development
// do not cause Next.js 16 to fail prerendering /_global-error (useContext null).
run(process.execPath, [nextBin, "build"], { NODE_ENV: "production" });
run(process.execPath, [path.join(root, "scripts", "prune-standalone.mjs")], { NODE_ENV: "production" });

mkdirSync(path.join(root, ".next", "standalone", ".next"), { recursive: true });
cpSync(
  path.join(root, ".next", "static"),
  path.join(root, ".next", "standalone", ".next", "static"),
  { recursive: true }
);

// اگر از بیلد قبلی سیم‌لینک uploads مانده باشد، پیش از کپی حذفش می‌کنیم تا
// پوشهٔ public/uploads به‌صورت فایل‌های واقعی داخل standalone کپی شود و
// در محیط استقرار ابری (Publish / Cloud Run) لینک شکسته یا 404 رخ ندهد.
{
  const snapPublic = path.join(root, ".next", "standalone", "public");
  const snapUploads = path.join(snapPublic, "uploads");
  try {
    if (lstatSync(snapUploads).isSymbolicLink()) {
      rmSync(snapUploads, { force: true });
    }
  } catch {
    /* not present yet */
  }
}

{
  const publicDir = path.join(root, "public");
  cpSync(publicDir, path.join(root, ".next", "standalone", "public"), {
    recursive: true,
    // بسته‌های zip دانلودی در ریشهٔ public فقط برای پیش‌نمایش سرو می‌شوند؛
    // وارد بستهٔ استقرار نمی‌شوند تا حجم آپلود Publish بزرگ نشود.
    filter: (src) => !(src.endsWith(".zip") && path.dirname(src) === publicDir),
  });
}

if (existsSync(path.join(root, "db", "custom.db"))) {
  // پیش از کپی دیتابیس به بستهٔ standalone، تمام نوشته‌های WAL را در custom.db ادغام می‌کنیم
  try {
    const dbUrl = `file:${path.join(root, "db", "custom.db").replace(/\\/g, "/")}`;
    const { PrismaClient } = await import("@prisma/client");
    const prisma = new PrismaClient({
      datasources: { db: { url: dbUrl } },
    });
    await prisma.$queryRawUnsafe("PRAGMA wal_checkpoint(TRUNCATE)");
    await prisma.$disconnect();
  } catch (e) {
    console.warn("[build] wal_checkpoint skipped:", e?.message ?? e);
  }
  const destDb = path.join(root, ".next", "standalone", "db");
  rmSync(destDb, { recursive: true, force: true });
  cpSync(path.join(root, "db"), destDb, {
    recursive: true,
    filter: (src) => {
      const name = path.basename(src);
      return !name.endsWith(".bak") && name !== ".auth-secret" && name !== ".admin-initial-password";
    },
  });
}

if (existsSync(path.join(root, "prisma"))) {
  cpSync(
    path.join(root, "prisma"),
    path.join(root, ".next", "standalone", "prisma"),
    { recursive: true }
  );
}

if (existsSync(path.join(root, ".env"))) {
  cpSync(path.join(root, ".env"), path.join(root, ".next", "standalone", ".env"));
}

console.log("standalone assets copied");
