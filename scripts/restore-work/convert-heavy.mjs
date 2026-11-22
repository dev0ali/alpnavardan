import sharp from "sharp";
import { readFile, writeFile } from "node:fs/promises";
const targets = [
  "public/uploads/media/migrated/91efd0859baa.jpg",
  "public/uploads/media/migrated/8026d7689bc8.jpg",
  "public/uploads/media/migrated/7e153df92147.jpg",
  "public/uploads/media/migrated/8365771344ac.jpg",
];
let saved = 0;
for (const f of targets) {
  const buf = await readFile(f);
  const out = await sharp(buf).rotate().webp({ quality: 82 }).toBuffer();
  const webp = f.replace(/\.jpe?g$/, ".webp");
  await writeFile(webp, out);
  saved += buf.length - out.length;
  console.log(f.split("/").pop(), "→", (buf.length/1024).toFixed(0) + "KB →", (out.length/1024).toFixed(0) + "KB webp");
}
console.log("TOTAL SAVED:", (saved/1024).toFixed(0) + "KB");
