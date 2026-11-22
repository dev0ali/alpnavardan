// Decrypt an .alpbak backup (AES-256-GCM + scrypt) and unzip to a work dir.
// Usage: node scripts/restore-work/decrypt-alpbak.mjs <file.alpbak> <password> <outdir>
import { createDecipheriv, scryptSync } from "node:crypto";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { unzipSync, strFromU8 } from "fflate";

const [file, password, outdir] = process.argv.slice(2);
if (!file || !password || !outdir) {
  console.error("usage: decrypt-alpbak.mjs <file.alpbak> <password> <outdir>");
  process.exit(1);
}

const MAGIC = Buffer.from("ALPBAK02", "ascii");
const SOURCE_OFFSET = MAGIC.length; // 8
const SALT_OFFSET = SOURCE_OFFSET + 1; // 9
const IV_OFFSET = SALT_OFFSET + 16; // 25
const HEADER_LEN = IV_OFFSET + 12; // 37
const TAG_LEN = 16;
const SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

const data = new Uint8Array(await readFile(file));
const buf = Buffer.from(data);
if (!buf.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error("NOT ALPBAK");
const keySource = buf[SOURCE_OFFSET];
const salt = buf.subarray(SALT_OFFSET, IV_OFFSET);
const iv = buf.subarray(IV_OFFSET, HEADER_LEN);
const tag = buf.subarray(HEADER_LEN, HEADER_LEN + TAG_LEN);
const body = buf.subarray(HEADER_LEN + TAG_LEN);
console.log("keySource:", keySource);
const key = scryptSync(password, salt, 32, SCRYPT);
const decipher = createDecipheriv("aes-256-gcm", key, iv);
decipher.setAAD(buf.subarray(0, HEADER_LEN));
decipher.setAuthTag(tag);
const plain = Buffer.concat([decipher.update(body), decipher.final()]);
console.log("decrypted bytes:", plain.length);

const entries = unzipSync(plain);
const names = Object.keys(entries);
console.log("entries:", names.length);
await mkdir(outdir, { recursive: true });
for (const name of names) {
  const dest = path.join(outdir, name);
  await mkdir(path.dirname(dest), { recursive: true });
  await writeFile(dest, entries[name]);
}
const manifest = JSON.parse(strFromU8(entries["manifest.json"]));
console.log("\n=== manifest ===");
console.log("createdAt:", manifest.createdAt, "| createdBy:", manifest.createdBy);
console.log("sections:", manifest.sections.join(", "));
console.log("\n-- tables --");
for (const [m, info] of Object.entries(manifest.tables)) {
  console.log(`  ${m}: count=${info.count} file=${info.file}`);
}
console.log(`\n-- files: ${manifest.files.length} --`);
let totalSize = 0;
for (const f of manifest.files) totalSize += f.size;
console.log("total files size:", (totalSize / 1024 / 1024).toFixed(2), "MB");
const sorted = [...manifest.files].sort((a, b) => b.size - a.size).slice(0, 15);
for (const f of sorted) console.log(`  ${(f.size / 1024).toFixed(0)}KB  ${f.path}`);
