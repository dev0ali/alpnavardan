/** تغییر نام فایل‌های prisma/gpx-seed به فینگلیش — با همان lib مشترک سایت. */
import { readdirSync, renameSync } from "node:fs";
import { join } from "node:path";
import { finglishFileBase } from "../src/lib/filename";

const DIR = join(import.meta.dir, "..", "prisma", "gpx-seed");
const files = readdirSync(DIR);
for (const fn of files) {
  if (!fn.toLowerCase().endsWith(".gpx")) continue;
  const stem = finglishFileBase(fn, "track", 60);
  const next = `${stem}.gpx`;
  if (next === fn) {
    console.log(`SKIP (already latin): ${fn}`);
    continue;
  }
  renameSync(join(DIR, fn), join(DIR, next));
  console.log(`${fn} -> ${next}`);
}
console.log("done:", files.length, "files");
