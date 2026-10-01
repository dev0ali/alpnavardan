// لوکال‌سازی تصاویر CDN چت‌جی‌ال‌ام (chatglm.cn) — سه حالت: scan / download / rewrite
// scan:     شمارش لینک‌های chatglm داخل دیتابیس
// download: دانلود همه تصاویر به public/cdn/...
// rewrite:  بازنویسی آدرس‌ها در دیتابیس به /cdn/... (قبلش بکاپ می‌گیرد)
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, copyFileSync, existsSync, createWriteStream } from 'node:fs';
import { dirname, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';

const MODE = process.argv[2] || 'scan';
const DB = process.env.DB_PATH || 'db/custom.db';
const PUBLIC_DIR = process.env.PUBLIC_DIR || 'public';
const URL_RE = /https?:\/\/[a-zA-Z0-9.-]*chatglm\.cn[^\s"'()<>\\]*/g;
const IMG_RE = /\.(jpe?g|png|webp|gif|svg|avif)(\?.*)?$/i;

function tableCols(db) {
  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma%'")
    .all();
  return tables.map(({ name }) => ({
    table: name,
    cols: db.prepare(`PRAGMA table_info("${name}")`).all().filter(c => (c.type || '').toUpperCase().includes('TEXT') || c.type === ''),
  }));
}

function collect() {
  const db = new DatabaseSync(DB, { readOnly: true });
  const urls = new Set();
  for (const { table, cols } of tableCols(db)) {
    for (const c of cols) {
      const rows = db.prepare(`SELECT "${c.name}" v FROM "${table}" WHERE "${c.name}" LIKE '%chatglm%'`).all();
      for (const { v } of rows) for (const m of String(v).matchAll(URL_RE)) urls.add(m[0].replace(/[.,;]+$/, ''));
    }
  }
  db.close();
  return [...urls].sort();
}

function localRel(u) {
  let p;
  try { p = new URL(u).pathname; } catch { return null; }
  if (!IMG_RE.test(p)) return null;
  return join('cdn', p.replace(/^\/+/, ''));
}

if (MODE === 'scan') {
  const urls = collect();
  const nonImg = urls.filter(u => !localRel(u));
  console.log(`urls=${urls.length} non_image=${nonImg.length}`);
  for (const u of nonImg) console.log('NON-IMAGE:', u);
} else if (MODE === 'download') {
  const urls = collect();
  let ok = 0;
  const fail = [];
  for (const u of urls) {
    const rel = localRel(u);
    if (!rel) { fail.push(['non-image', u]); continue; }
    const dest = join(PUBLIC_DIR, rel);
    if (existsSync(dest)) { ok++; continue; }
    mkdirSync(dirname(dest), { recursive: true });
    try {
      const res = await fetch(u);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      await pipeline(Readable.fromWeb(res.body), createWriteStream(dest));
      ok++;
    } catch (e) { fail.push([String(e.message || e), u]); }
  }
  console.log(`downloaded(or existing)=${ok}/${urls.length}`);
  for (const f of fail) console.log('FAIL:', f[0], f[1]);
  if (fail.length) process.exitCode = 1;
} else if (MODE === 'rewrite') {
  const subs = [
    ['https://z-cdn.chatglm.cn', '/cdn'],
    ['http://z-cdn.chatglm.cn', '/cdn'],
    ['https://sfile.chatglm.cn', '/cdn'],
    ['http://sfile.chatglm.cn', '/cdn'],
  ];
  copyFileSync(DB, DB + '.bak-chatglm');
  const db = new DatabaseSync(DB);
  let total = 0;
  for (const { table, cols } of tableCols(db)) {
    for (const c of cols) {
      for (const [from, to] of subs) {
        const r = db.prepare(`UPDATE "${table}" SET "${c.name}" = REPLACE("${c.name}", ?, ?) WHERE "${c.name}" LIKE ?`).run(from, to, '%' + from + '%');
        total += r.changes;
      }
    }
  }
  db.close();
  console.log('updated_rows=' + total);
}
