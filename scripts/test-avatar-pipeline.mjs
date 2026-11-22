/**
 * تست خط لولهٔ جدید آواتار (/api/avatar) — همان تنظیمات دقیق مسیر:
 *   sharp(raw).rotate().resize({width:320,height:320,fit:"cover",position:"centre"}).jpeg({quality:70,mozjpeg:true})
 *
 * سنجه‌ها:
 *  1) ورودی مربع ۵۱۲×۵۱۲ (خروجی برش کلاینت)      ⇒ باید مربع ۳۲۰×۳۲۰ شود
 *  2) ورودی غیرمربع ۸۰۰×۶۰۰ (پست مستقیم به API)  ⇒ باید از مرکز، مربع ۳۲۰×۳۲۰ شود
 *  3) ورودی کوچک ۲۰۰×۱۵۰                         ⇒ باز هم مربع ۳۲۰×۳۲۰
 *  4) مقایسهٔ حجم: کیفیت ۸۲ (قدیم) در برابر ۷۰ (جدید)
 */
import sharp from "sharp";
import { mkdirSync, writeFileSync, statSync } from "node:fs";

const OUT = "/home/z/my-project/scripts/tmp-avatar-test";
mkdirSync(OUT, { recursive: true });

async function makeInput(w, h, name) {
  // تصویر تستی گرادیانی + دایره — جزئیات کافی برای سنجش فشرده‌سازی
  const svg = Buffer.from(
    `<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#2D5016"/><stop offset="50%" stop-color="#E8A838"/><stop offset="100%" stop-color="#0284c7"/>
      </linearGradient></defs>
      <rect width="${w}" height="${h}" fill="url(#g)"/>
      <circle cx="${w / 2}" cy="${h / 2}" r="${Math.min(w, h) / 3}" fill="#fff" opacity="0.85"/>
      <circle cx="${w / 2}" cy="${h / 2.6}" r="${Math.min(w, h) / 9}" fill="#23400F"/>
      <path d="M0,${h} L${w / 3},${h / 2} L${(2 * w) / 3},${h} Z" fill="#23400F" opacity="0.7"/>
    </svg>`
  );
  const file = `${OUT}/${name}`;
  await sharp(svg).jpeg({ quality: 95 }).toFile(file);
  return file;
}

async function pipeline(input, quality) {
  return sharp(input, { failOn: "none" })
    .rotate()
    .resize({ width: 320, height: 320, fit: "cover", position: "centre" })
    .jpeg({ quality, mozjpeg: true })
    .toBuffer();
}

const kb = (n) => `${(n / 1024).toFixed(1)}KB`;

const cases = [
  [512, 512, "in-square-512.jpg"],
  [800, 600, "in-wide-800x600.jpg"],
  [200, 150, "in-small-200x150.jpg"],
];

let allSquare = true;
for (const [w, h, name] of cases) {
  const input = await makeInput(w, h, name);
  const out = await pipeline(input, 70);
  const outFile = `${OUT}/out-q70-${w}x${h}.jpg`;
  writeFileSync(outFile, out);
  const meta = await sharp(out).metadata();
  const ok = meta.width === 320 && meta.height === 320 && meta.format === "jpeg";
  if (!ok) allSquare = false;
  console.log(
    `${name} (${w}×${h}) → ${meta.width}×${meta.height} ${meta.format} | ${kb(out.length)} ${ok ? "✓" : "✗ FAIL"}`
  );
}

// مقایسهٔ کیفیت قدیم/جدید روی ورودی مربع ۵۱۲
const sq = `${OUT}/in-square-512.jpg`;
const oldQ = await pipeline(sq, 82);
const newQ = await pipeline(sq, 70);
console.log(`\nمقایسهٔ فشرده‌سازی (ورودی مربع ۵۱۲): کیفیت ۸۲ = ${kb(oldQ.length)} | کیفیت ۷۰ = ${kb(newQ.length)} (${Math.round((1 - newQ.length / oldQ.length) * 100)}٪ کوچک‌تر)`);

// فایل نمونهٔ موجود کاربر
const sample = "/home/z/my-project/public/uploads/avatars/av-56b907a0a9.jpg";
const sMeta = await sharp(sample).metadata();
console.log(`نمونهٔ موجود av-56b907a0a9.jpg: ${sMeta.width}×${sMeta.height} ${sMeta.format} | ${kb(statSync(sample).size)}`);
console.log(`\nنتیجه: ${allSquare ? "همهٔ خروجی‌ها مربع ۳۲۰×۳۲۰ ✓" : "خطا — خروجی غیرمربع! ✗"}`);
process.exit(allSquare ? 0 : 1);
