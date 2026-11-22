import sharp from "sharp";
import { readFile } from "node:fs/promises";
const f = "public/uploads/media/migrated/91efd0859baa.jpg";
const buf = await readFile(f);
console.log("source:", (buf.length/1024).toFixed(0) + "KB");
for (const q of [82, 78, 75, 70]) {
  const out = await sharp(buf).webp({ quality: q, effort: 6 }).toBuffer();
  console.log("webp q" + q + ":", (out.length/1024).toFixed(0) + "KB");
}
const out70 = await sharp(buf).jpeg({ quality: 70, mozjpeg: true }).toBuffer();
console.log("jpeg q70:", (out70.length/1024).toFixed(0) + "KB");
