#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, lstatSync, mkdirSync, rmSync, symlinkSync } from "node:fs";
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
cpSync(
  path.join(root, "public"),
  path.join(root, ".next", "standalone", "public"),
  { recursive: true }
);

// سرور standalone در زمان اجرا process.chdir(standalone) می‌کند؛ پس آپلودهای
// جدید (رسانه/ترک/آواتار) به cwd یعنی داخل همان اسنپ‌شات build نوشته می‌شدند و
// با هر build بعدی پاک می‌رفتند. «uploads» داخل standalone را به پوشهٔ واقعیِ
// پروژه سیم‌لینک می‌کنیم تا خواندن و نوشتنِ استقرار و dev روی یک مجموعه فایل
// (public/uploads پروژه) باشد و آپلودها از build جان سالم به در ببرند.
{
  const realUploads = path.join(root, "public", "uploads");
  const snapUploads = path.join(root, ".next", "standalone", "public", "uploads");
  if (existsSync(realUploads)) {
    const isRealDir = existsSync(snapUploads) && !lstatSync(snapUploads).isSymbolicLink();
    if (isRealDir) rmSync(snapUploads, { recursive: true, force: true });
    try {
      symlinkSync(realUploads, snapUploads, "dir");
    } catch (e) {
      if (e.code !== "EEXIST") console.warn("[build] symlink uploads failed:", e.message);
    }
  }
}

if (existsSync(path.join(root, "db"))) {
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
