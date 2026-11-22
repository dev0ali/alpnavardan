/**
 * Backup / restore / schedule tests — همه‌چیز روی سندباکس انجام می‌شود.
 *
 * هیچ‌وقت به db/custom.db اصلی، public/uploads اصلی، .env اصلی یا db/maintenance.json
 * نوشته نمی‌شود: کپی‌ها در پوشهٔ موقت ساخته می‌شوند و هش فایل اصلی قبل/بعد مقایسه می‌شود.
 *
 * Run: node --import tsx --test tests/backup.test.ts
 */
import { describe, test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { copyFile, cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { PrismaClient, Prisma } from "@prisma/client";
import { strToU8, zipSync } from "fflate";
import { buildBackup, collectFiles, sha256 } from "../src/lib/backup/build";
import { backupKeySource, encryptBackup } from "../src/lib/backup/crypto";
import { openBackup, resolveBackupSecret } from "../src/lib/backup/read";
import { restoreBackup } from "../src/lib/backup/restore";
import { BACKUP_SECTIONS, BACKUP_SECTION_KEYS } from "../src/lib/backup/sections";
import { hashBackupKey, verifyBackupKey, writeBackupKeyHash, currentBackupKeyHash } from "../src/lib/backup/key";
import {
  AUTO_PREFIX,
  DEFAULT_SCHEDULE,
  isDue,
  nextRunAt,
  parseSchedule,
  pruneBackups,
  readSchedule,
  runAutoBackup,
  validateScheduleInput,
  writeSchedule,
} from "../src/lib/backup/schedule";
import { isMaintenance, readMaintenance, setMaintenance } from "../src/lib/maintenance";
import { isBackupableSettingKey } from "../src/lib/backup/setting-keys";

const PROJECT = process.cwd();
const SOURCE_DB = path.join(PROJECT, "db", "custom.db");
const SOURCE_UPLOADS = path.join(PROJECT, "public", "uploads");
const SANDBOX = path.join(process.env.BACKUP_SANDBOX ?? path.join(os.tmpdir(), "opencode"), `backup-test-${Date.now()}`);
const SANDBOX_DB = path.join(SANDBOX, "custom.db");
const SANDBOX_PUBLIC = path.join(SANDBOX, "public");
const SANDBOX_DATA = path.join(SANDBOX, "data");
const PASSWORD = "sandbox-test-pass-123";
const TEMP_MODELS = ["OtpChallenge", "VerifyChallenge", "PasswordResetChallenge"];

const fileHash = async (p: string) => createHash("sha256").update(await readFile(p)).digest("hex");
const camel = (m: string) => m.charAt(0).toLowerCase() + m.slice(1);

let sourceHashBefore = "";
let client: PrismaClient;
let serverKey = "";

async function listRel(dir: string, rel = ""): Promise<string[]> {
  const out: string[] = [];
  for (const e of await readdir(path.join(dir, rel), { withFileTypes: true })) {
    const child = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...(await listRel(dir, child)));
    else out.push(child);
  }
  return out;
}

/** تصویر کامل جداول دیتابیس به‌صورت JSON (ردیف‌ها مرتب‌شده تا ترتیب ناپایدار مقایسه را خراب نکند). */
async function dbSnapshot(models: string[]) {
  const out: Record<string, unknown[]> = {};
  for (const m of models) {
    const rows = JSON.parse(JSON.stringify(await (client as unknown as Record<string, { findMany(): Promise<unknown[]> }>)[m].findMany())) as unknown[];
    out[m] = (m === "setting" ? filterSettingRows(rows) : rows).map((r) => JSON.stringify(r)).sort().map((s) => JSON.parse(s));
  }
  return out;
}

/** تصویر فایل‌های یک پوشه: مسیر نسبی → hash */
async function fileSnapshot(dirs: string[]) {
  const out: Record<string, string> = {};
  for (const rel of await collectFiles(SANDBOX_PUBLIC, dirs)) {
    out[rel] = sha256(await readFile(path.join(SANDBOX_PUBLIC, rel)));
  }
  for (const rel of await collectFiles(SANDBOX_DATA, ALL_DATA_DIRS)) {
    out[rel] = sha256(await readFile(path.join(SANDBOX_DATA, rel)));
  }
  return out;
}

const ALL_MODELS = [...new Set(BACKUP_SECTIONS.flatMap((s) => [...s.models]))];

/** همان whitelist ساخت بکاپ — رجیستری مرکزی «setting-keys.ts»: تنظیمات هویت +
 * زمان‌بندی + notifyConfig/emailTemplate + smtp/sms + دسته‌بندی‌ها + home* +
 * media* + قالب مدارک + OWM؛ کلیدهای runtime/قدیمی فیلتر می‌شوند. */
const filterSettingRows = (rows: unknown[]) =>
  rows.filter((r) => typeof (r as { key?: unknown }).key === "string" && isBackupableSettingKey((r as { key: string }).key));
const ALL_DIRS = [...new Set(BACKUP_SECTIONS.flatMap((s) => [...s.dirs]))];
const ALL_DATA_DIRS = [...new Set(BACKUP_SECTIONS.flatMap((s) => [...s.dataDirs]))];

before(async () => {
  sourceHashBefore = await fileHash(SOURCE_DB);
  await mkdir(SANDBOX, { recursive: true });
  await copyFile(SOURCE_DB, SANDBOX_DB);
  await cp(SOURCE_UPLOADS, path.join(SANDBOX_PUBLIC, "uploads"), { recursive: true });
  await mkdir(path.join(SANDBOX_DATA, "uploads", "docs"), { recursive: true });
  await writeFile(path.join(SANDBOX_DATA, "uploads", "docs", "sandbox-doc.pdf"), "sandbox-doc-bytes");
  client = new PrismaClient({ datasources: { db: { url: `file:${SANDBOX_DB.replace(/\\/g, "/")}` } } });
  serverKey = hashBackupKey("sandbox-server-key-1");
});

after(async () => {
  await client?.$disconnect();
  await rm(SANDBOX, { recursive: true, force: true });
  const hashAfter = await fileHash(SOURCE_DB);
  assert.equal(hashAfter, sourceHashBefore, "فایل دیتابیس اصلی نباید تغییر کرده باشد");
});

describe("بکاپ دستی — ساخت و خواندن", () => {
  let full: Awaited<ReturnType<typeof buildBackup>>;
  let opened: ReturnType<typeof openBackup>;
  const now = new Date("2026-10-27T10:20:30Z");

  before(async () => {
    full = await buildBackup({
      client,
      publicDir: SANDBOX_PUBLIC,
      dataDir: SANDBOX_DATA,
      sectionKeys: [...BACKUP_SECTION_KEYS],
      secret: PASSWORD,
      keySource: 0,
      createdBy: "تست",
      now,
    });
    opened = openBackup(full.file, PASSWORD);
  });

  test("قالب ALPBAK02، منبع کلید=0 و بدون zip خام", () => {
    assert.equal(full.file.subarray(0, 8).toString("ascii"), "ALPBAK02");
    assert.equal(backupKeySource(full.file), 0);
    assert.equal(full.stamp, "20261027-102030");
    assert.equal(full.scope, "full");
    assert.ok(!full.file.includes(Buffer.from("PK\x03\x04", "binary")));
  });

  test("manifest همهٔ جداول دیتابیس را دارد و جداول موقت را ندارد", () => {
    assert.equal(opened.manifest.sections.length, BACKUP_SECTIONS.length);
    const expected = Prisma.dmmf.datamodel.models.map((m) => m.name).filter((m) => !TEMP_MODELS.includes(m));
    assert.deepEqual(Object.keys(opened.manifest.tables).map((k) => k[0].toUpperCase() + k.slice(1)).sort(), [...expected].sort());
  });

  test("هر جدول در بکاپ دقیقاً با دیتابیس برابر است", async () => {
    for (const [model, info] of Object.entries(opened.manifest.tables)) {
      const live = await (client as unknown as Record<string, { findMany(): Promise<unknown[]> }>)[camel(info.model)].findMany();
      const liveRows = info.model === "Setting" ? filterSettingRows(live) : live;
      assert.deepEqual(opened.tables[model], JSON.parse(JSON.stringify(liveRows)), `جدول ${model}`);
      assert.equal(info.count, (info.model === "Setting" ? filterSettingRows(live) : live).length);
    }
  });

  test("نوع فیلدها در manifest ثبت شده", () => {
    assert.equal(opened.manifest.tables.member.fields.passwordHash, "String");
    assert.equal(opened.manifest.tables.member.fields.createdAt, "DateTime");
  });

  test("همهٔ فایل‌های آپلودی بایت‌به‌بایت برابرند", async () => {
    const isDataFile = (rel) => ALL_DATA_DIRS.some((d) => rel.startsWith(d + "/"));
    // کش‌های بندانگشتی (.thumbs*) دادهٔ مشتق‌اند و عمداً بکاپ نمی‌شوند — از
    // فهرست «همهٔ فایل‌های آپلودی» بیرون گذاشته می‌شوند تا ادعای تست همان
    // رفتار واقعی باشد (با بارگذاری بعدی دوباره ساخته می‌شوند).
    const isRealUpload = (f) => !f.split("/").some((s) => s.startsWith("."));
    const onDisk = [
      ...(await collectFiles(SANDBOX_PUBLIC, ALL_DIRS)),
      ...(await collectFiles(SANDBOX_DATA, ALL_DATA_DIRS)),
    ].sort();
    const all = [
      ...(await listRel(path.join(SANDBOX_PUBLIC, "uploads"))).map((f) => `uploads/${f}`),
      ...(await listRel(path.join(SANDBOX_DATA, "uploads"))).map((f) => `uploads/${f}`),
    ]
      .filter(isRealUpload)
      .sort();
    assert.deepEqual(onDisk, all);
    assert.equal(opened.manifest.files.length, onDisk.length);
    const readFrom = (rel) => readFile(path.join(isDataFile(rel) ? SANDBOX_DATA : SANDBOX_PUBLIC, rel));
    for (const rel of onDisk) {
      const bytes = opened.entries[`files/${rel}`];
      assert.ok(bytes, rel);
      assert.equal(sha256(bytes), sha256(await readFrom(rel)), rel);
    }
  });

  test("رمز اشتباه و دستکاری تشخیص داده می‌شوند", () => {
    assert.throws(() => openBackup(full.file, "wrong-password-xx"), /رمز بکاپ اشتباه/);
    const tampered = Buffer.from(full.file);
    tampered[tampered.length - 5] ^= 0xff;
    assert.throws(() => openBackup(tampered, PASSWORD));
  });

  test("بکاپ انتخابی فقط بخش‌های انتخابی را دارد", async () => {
    const partial = await buildBackup({
      client,
      publicDir: SANDBOX_PUBLIC,
      dataDir: SANDBOX_DATA,
      sectionKeys: ["settings", "tracks"],
      secret: PASSWORD,
      createdBy: "تست",
    });
    const o = openBackup(partial.file, PASSWORD);
    assert.deepEqual(Object.keys(o.tables).sort(), ["seoMeta", "setting", "slugRedirect", "track"]);
    assert.equal(partial.scope, "partial");
    assert.ok(o.manifest.files.every((f) => f.path.startsWith("files/uploads/tracks/")));
  });

  test("بخش بدون کلید معتبر خطا می‌دهد", async () => {
    await assert.rejects(
      buildBackup({ client, publicDir: SANDBOX_PUBLIC,
      dataDir: SANDBOX_DATA, sectionKeys: [], secret: PASSWORD, createdBy: "تست" }),
      /هیچ بخشی/
    );
  });
});

describe("بکاپ خودکار — کلید سرور", () => {
  test("keySource=1 با هش BACKUP_KEY رمزگشایی می‌شود و رمز اشتباه رد می‌شود", async () => {
    const built = await buildBackup({
      client,
      publicDir: SANDBOX_PUBLIC,
      dataDir: SANDBOX_DATA,
      sectionKeys: ["settings"],
      secret: serverKey,
      keySource: 1,
      createdBy: "تست",
    });
    assert.equal(backupKeySource(built.file), 1);
    assert.equal(resolveBackupSecret(built.file, "sandbox-server-key-1", serverKey), serverKey);
    assert.throws(() => resolveBackupSecret(built.file, "wrong-key-pass", serverKey), /رمز بکاپ خودکار اشتباه/);
    assert.ok(openBackup(built.file, serverKey).tables.setting);
  });

  test("resolveBackupSecret برای بکاپ دستی همان رمز ورودی را برمی‌گرداند", async () => {
    const manual = await buildBackup({ client, publicDir: SANDBOX_PUBLIC,
      dataDir: SANDBOX_DATA, sectionKeys: ["audit"], secret: PASSWORD, createdBy: "تست" });
    assert.equal(resolveBackupSecret(manual.file, PASSWORD, serverKey), PASSWORD);
  });
});

describe("کلید بکاپ خودکار در .env", () => {
  test("هش با رمز درست تأیید و با رمز اشتباه رد می‌شود", () => {
    const h = hashBackupKey("correct-pass-123");
    assert.ok(h.startsWith("scrypt:"));
    assert.ok(!h.includes("$"));
    assert.equal(verifyBackupKey("correct-pass-123", h), true);
    assert.equal(verifyBackupKey("correct-pass-124", h), false);
  });

  test("writeBackupKeyHash خطوط دیگر .env را دست نمی‌زند و جایگزین می‌کند", async () => {
    const envFile = path.join(SANDBOX, "test.env");
    await writeFile(envFile, "DATABASE_URL=file:./x.db\r\nAUTH_SECRET=abc\r\n", "utf8");
    const h1 = hashBackupKey("first-pass-1234");
    writeBackupKeyHash(h1, envFile);
    let content = await readFile(envFile, "utf8");
    assert.match(content, /^DATABASE_URL=file:\.\/x\.db\r\nAUTH_SECRET=abc\r\nBACKUP_KEY=scrypt:/);
    const h2 = hashBackupKey("second-pass-1234");
    writeBackupKeyHash(h2, envFile);
    content = await readFile(envFile, "utf8");
    assert.equal(content.split("BACKUP_KEY=").length - 1, 1, "فقط یک خط BACKUP_KEY");
    assert.ok(content.includes(h2) && !content.includes(h1));
    assert.ok(content.includes("DATABASE_URL=file:./x.db"));
    delete process.env.BACKUP_KEY;
    assert.equal(currentBackupKeyHash(envFile), h2);
  });
});

describe("زمان‌بندی و نگهداری نسخه‌ها", () => {
  test("validateScheduleInput مرزها را کنترل می‌کند", () => {
    const ok = validateScheduleInput({ enabled: true, everyDays: 3, time: "04:30", retention: 5 });
    assert.equal(ok.ok, true);
    assert.equal(validateScheduleInput({ everyDays: 0, time: "03:00", retention: 1 }).ok, false);
    assert.equal(validateScheduleInput({ everyDays: 31, time: "03:00", retention: 1 }).ok, false);
    assert.equal(validateScheduleInput({ everyDays: 1, time: "03:00", retention: 6 }).ok, false);
    assert.equal(validateScheduleInput({ everyDays: 1, time: "25:00", retention: 1 }).ok, false);
  });

  test("parseSchedule مقادیر نامعتبر را به پیش‌فرض برمی‌گرداند", () => {
    const s = parseSchedule({ everyDays: 99, retention: -2, time: "xx" });
    assert.equal(s.everyDays, 30);
    assert.equal(s.retention, 1);
    assert.equal(s.time, "03:00");
    assert.equal(s.enabled, false);
  });

  test("nextRunAt: غیرفعال → null؛ بدون اجرای قبلی → همان روز یا فردا؛ با اجرای قبلی → +N روز", () => {
    assert.equal(nextRunAt({ ...DEFAULT_SCHEDULE }), null);
    const now = new Date(2026, 9, 27, 10, 0, 0);
    const first = nextRunAt({ ...DEFAULT_SCHEDULE, enabled: true, time: "03:00" }, now)!;
    assert.equal(first.getDate(), 28);
    assert.equal(first.getHours(), 3);
    const today = nextRunAt({ ...DEFAULT_SCHEDULE, enabled: true, time: "23:00" }, now)!;
    assert.equal(today.getDate(), 27);
    const last = new Date(2026, 9, 25, 3, 0, 0).toISOString();
    const after = nextRunAt({ ...DEFAULT_SCHEDULE, enabled: true, everyDays: 3, time: "03:00", lastRunAt: last }, now)!;
    assert.equal(after.getDate(), 28);
    assert.equal(after.getMonth(), 9);
    assert.equal(isDue({ ...DEFAULT_SCHEDULE, enabled: true, everyDays: 3, time: "03:00", lastRunAt: last }, now), false);
    assert.equal(
      isDue({ ...DEFAULT_SCHEDULE, enabled: true, everyDays: 3, time: "03:00", lastRunAt: last }, new Date(2026, 9, 28, 4, 0, 0)),
      true
    );
  });

  test("pruneBackups فقط جدیدترین N نسخه را نگه می‌دارد", async () => {
    const dir = path.join(SANDBOX, "prune-test");
    await mkdir(dir, { recursive: true });
    for (let i = 1; i <= 7; i++) {
      await writeFile(path.join(dir, `${AUTO_PREFIX}20261027-0300${String(i).padStart(2, "0")}.alpbak`), "x");
    }
    await writeFile(path.join(dir, "unrelated.txt"), "keep");
    const removed = await pruneBackups(dir, AUTO_PREFIX, 5);
    assert.equal(removed.length, 2);
    const left = (await readdir(dir)).filter((n) => n.endsWith(".alpbak")).sort();
    assert.equal(left.length, 5);
    assert.ok(left.includes(`${AUTO_PREFIX}20261027-030007.alpbak`));
    assert.ok(!left.includes(`${AUTO_PREFIX}20261027-030001.alpbak`));
    assert.ok((await readdir(dir)).includes("unrelated.txt"));
  });

  test("runAutoBackup فایل رمزگذاری‌شده می‌سازد، نسخه‌های قدیمی را پاک و وضعیت را ثبت می‌کند", async () => {
    const backupDir = path.join(SANDBOX, "auto-test");
    await mkdir(backupDir, { recursive: true });
    for (let i = 1; i <= 3; i++) await writeFile(path.join(backupDir, `${AUTO_PREFIX}20250101-00000${i}.alpbak`), "old");
    await writeSchedule(client, { ...DEFAULT_SCHEDULE, enabled: true, retention: 2 });
    const name = await runAutoBackup({
      client,
      publicDir: SANDBOX_PUBLIC,
      dataDir: SANDBOX_DATA,
      backupDir,
      serverKeyHash: serverKey,
      retention: 2,
      now: new Date("2026-10-27T03:00:00Z"),
    });
    assert.equal(name, `${AUTO_PREFIX}20261027-030000.alpbak`);
    const files = (await readdir(backupDir)).filter((n) => n.startsWith(AUTO_PREFIX)).sort();
    assert.equal(files.length, 2);
    assert.ok(files.includes(name));
    const bytes = new Uint8Array(await readFile(path.join(backupDir, name)));
    const o = openBackup(bytes, serverKey);
    assert.equal(o.manifest.sections.length, BACKUP_SECTIONS.length);
    const cfg = await readSchedule(client);
    assert.equal(cfg.lastStatus, "موفق");
    assert.equal(cfg.lastFile, name);
    assert.equal(cfg.retention, 2);
  });
});

describe("حالت تعمیر", () => {
  test("فعال و غیرفعال کردن حالت تعمیر", () => {
    const file = path.join(SANDBOX, "maintenance.json");
    assert.equal(readMaintenance(file).enabled, false);
    setMaintenance(true, "تست", file);
    assert.equal(readMaintenance(file).enabled, true);
    assert.equal(readMaintenance(file).reason, "تست");
    setMaintenance(false, "", file);
    assert.equal(readMaintenance(file).enabled, false);
    assert.equal(typeof isMaintenance(), "boolean");
  });
});

describe("ریستور — روی سندباکس", () => {
  let original: Record<string, unknown[]>;
  let originalFiles: Record<string, string>;
  let fullFile: Buffer;
  let safetyFile: Buffer;

  before(async () => {
    original = await dbSnapshot(ALL_MODELS);
    originalFiles = await fileSnapshot(ALL_DIRS);
    fullFile = (await buildBackup({ client, publicDir: SANDBOX_PUBLIC,
      dataDir: SANDBOX_DATA, sectionKeys: [...BACKUP_SECTION_KEYS], secret: PASSWORD, createdBy: "تست" })).file;
  });

  /** بکاپ ایمنی از وضعیت لحظهٔ فراخوانی (مانند مسیر واقعی ریستور در API) */
  const freshSafety = async () =>
    (await buildBackup({ client, publicDir: SANDBOX_PUBLIC,
      dataDir: SANDBOX_DATA, sectionKeys: [...BACKUP_SECTION_KEYS], secret: serverKey, keySource: 1, createdBy: "ایمنی" })).file;

  /** خرابی عمدی در دیتابیس و فایل‌های sandbox */
  async function damage() {
    await client.comment.deleteMany({});
    await client.setting.updateMany({ where: { key: { not: "backup.schedule" } }, data: { value: "DAMAGED" } });
    await client.track.deleteMany({});
    await rm(path.join(SANDBOX_PUBLIC, "uploads", "tracks"), { recursive: true, force: true });
    await mkdir(path.join(SANDBOX_PUBLIC, "uploads", "media"), { recursive: true });
    await writeFile(path.join(SANDBOX_PUBLIC, "uploads", "media", "junk.jpg"), "junk");
    await rm(path.join(SANDBOX_DATA, "uploads", "docs"), { recursive: true, force: true });
  }

  test("ریستور کامل: همهٔ جداول و فایل‌ها به حالت بکاپ برمی‌گردند", async () => {
    await damage();
    safetyFile = await freshSafety();
    const result = await restoreBackup({
      client,
      publicDir: SANDBOX_PUBLIC,
      dataDir: SANDBOX_DATA,
      file: fullFile,
      secret: PASSWORD,
      sectionKeys: [],
      safety: { file: safetyFile, secret: serverKey },
    });
    assert.equal(result.sections.length, BACKUP_SECTIONS.length);
    assert.deepEqual(await dbSnapshot(ALL_MODELS), original);
    assert.deepEqual(await fileSnapshot(ALL_DIRS), originalFiles);
    assert.equal(result.files, Object.keys(originalFiles).length);
  });

  test("ریستور انتخابی: فقط بخش انتخاب‌شده برمی‌گردد و بقیه دست‌نخورده می‌مانند", async () => {
    await damage();
    const result = await restoreBackup({
      client,
      publicDir: SANDBOX_PUBLIC,
      dataDir: SANDBOX_DATA,
      file: fullFile,
      secret: PASSWORD,
      sectionKeys: ["comments"],
      safety: { file: safetyFile, secret: serverKey },
    });
    assert.deepEqual(result.sections, ["comments"]);
    const snap = await dbSnapshot(["comment", "testimonial", "track"]);
    assert.deepEqual(snap.comment, original.comment);
    assert.deepEqual(snap.testimonial, original.testimonial);
    assert.equal((snap.track as unknown[]).length, 0, "track نباید تغییر کند");
    assert.ok(await readFile(path.join(SANDBOX_PUBLIC, "uploads", "media", "junk.jpg"), "utf8").then(() => true, () => false));
    assert.equal(await listRel(SANDBOX_DATA).then((f) => f.length), 0, "مدارک خصوصی در ریستور انتخابی «کاربران» نباید بازگردد");
  });

  test("ریستور بکاپ ناسالم، وضعیت قبلی را بدون از دست رفتن داده بازمی‌گرداند (rollback)", async () => {
    await damage();
    const beforeFail = await dbSnapshot(ALL_MODELS);
    const beforeFailFiles = await fileSnapshot(ALL_DIRS);
    const localSafety = await freshSafety();

    const { entries } = openBackup(fullFile, PASSWORD);
    const broken = JSON.parse(new TextDecoder().decode(entries["db/track.json"])) as Record<string, unknown>[];
    broken[0] = { ...broken[0], distanceKm: "not-a-number" };
    entries["db/track.json"] = strToU8(JSON.stringify(broken));
    const brokenFile = encryptBackup(zipSync(entries, { level: 6 }), PASSWORD, 0);

    await assert.rejects(
      restoreBackup({
        client,
        publicDir: SANDBOX_PUBLIC,
      dataDir: SANDBOX_DATA,
        file: brokenFile,
        secret: PASSWORD,
        sectionKeys: [],
        safety: { file: localSafety, secret: serverKey },
      }),
      /ریستور ناموفق بود/
    );
    assert.deepEqual(await dbSnapshot(ALL_MODELS), beforeFail, "داده‌ها پس از خطا باید همان وضعیت قبل باشند");
    assert.deepEqual(await fileSnapshot(ALL_DIRS), beforeFailFiles);
  });

  test("بکاپ با نام فیلد ناشناخته (اسکیمای تغییرکرده) بدون خطا ریستور می‌شود", async () => {
    await damage();
    const { entries } = openBackup(fullFile, PASSWORD);
    const comments = JSON.parse(new TextDecoder().decode(entries["db/comment.json"])) as Record<string, unknown>[];
    entries["db/comment.json"] = strToU8(JSON.stringify(comments.map((c) => ({ ...c, futureField: "x" }))));
    const withExtra = encryptBackup(zipSync(entries, { level: 6 }), PASSWORD, 0);
    await restoreBackup({
      client,
      publicDir: SANDBOX_PUBLIC,
      dataDir: SANDBOX_DATA,
      file: withExtra,
      secret: PASSWORD,
      sectionKeys: ["comments"],
      safety: { file: safetyFile, secret: serverKey },
    });
    assert.deepEqual(await dbSnapshot(["comment"]), { comment: original.comment });
  });

  test("ریستور با رمز اشتباه قبل از هر تغییری رد می‌شود", async () => {
    await damage();
    const before = await dbSnapshot(["comment"]);
    assert.throws(() =>
      openBackup(fullFile, "wrong-password-xx")
    );
    assert.deepEqual(await dbSnapshot(["comment"]), before);
  });

  after(async () => {
    await restoreBackup({
      client,
      publicDir: SANDBOX_PUBLIC,
      dataDir: SANDBOX_DATA,
      file: fullFile,
      secret: PASSWORD,
      sectionKeys: [],
      safety: { file: safetyFile, secret: serverKey },
    }).catch(() => undefined);
  });
});
