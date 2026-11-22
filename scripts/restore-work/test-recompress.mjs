import sharp from "sharp";
import { readFile } from "node:fs/promises";
const files = [
  "public/uploads/media/migrated/91efd0859baa.jpg",
  "public/uploads/media/migrated/8026d7689bc8.jpg",
  "public/uploads/media/migrated/7e153df92147.jpg",
  "public/uploads/media/migrated/8365771344ac.jpg",
  "public/uploads/media/2026-11/mountain-training-team.jpg",
  "public/uploads/media/migrated/26914ef64727.jpg",
  "public/uploads/media/2026-11/climbing-rope-gear.jpg",
  "public/uploads/media/2026-10/Factory-thumbnail.jpg",
  "public/uploads/media/2026-11/azadkuh-pyramid.jpg",
  "public/uploads/media/2026-11/zagros-dena.jpg",
];
for (const f of files) {
  const buf = await readFile(f);
  const meta = await sharp(buf).metadata();
  const out = await sharp(buf).rotate()
    .jpeg({ quality: 82, mozjpeg: true })
    .resize({ width: 2560, height: 2560, fit: "inside", withoutEnlargement: true })
    .toBuffer();
  const gain = (1 - out.length / buf.length) * 100;
  const name = f.split("/").pop();
  console.log(name.padEnd(30) + " " + meta.width + "x" + meta.height + "  " +
    (buf.length/1024).toFixed(0) + "KB -> " + (out.length/1024).toFixed(0) + "KB (gain " + gain.toFixed(0) + "%)");
}
