/**
 * Team members update (user request 2025 round):
 * «اعضای تیم» → «اعضای گروه» — فقط سید آرمین دریاباری می‌ماند و اعضای جدید اضافه می‌شوند:
 *  - الهام الیاسی: سرپرست بخش بانوان گروه، عضو دائم گروه
 *  - شیوا خیراندیش: عضو دائم گروه، مسئول تولید محتوا
 *  - دانا فرجی: عضو دائم گروه، مسئول تدارکات و لجستیک
 *  - اروین: نماینده گروه در فدراسیون
 *  - علیرضا: عضو دائم گروه، ادمین سایت
 *
 * Idempotent — اجرای مکرر دوبله نمی‌سازد. Run: bun run scripts/update-team.ts
 */

import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

const TEAM: { name: string; role: string; bio: string; sortOrder: number }[] = [
  { name: "سید آرمین دریاباری", role: "سرپرست ارشد گروه", bio: "سرپرست و راهنمای رسمی گروه کوهنوردی آلپ نوردان تهران؛ مدرس فدراسیون با سال‌ها تجربه صعودهای بلند ایران.", sortOrder: 1 },
  { name: "الهام الیاسی", role: "سرپرست بخش بانوان گروه، عضو دائم گروه", bio: "سرپرست بخش بانوان و همراه همیشگی برنامه‌های گروه؛ مسئول هماهنگی و پشتیبانی کوهنوردان بانو.", sortOrder: 2 },
  { name: "شیوا خیراندیش", role: "عضو دائم گروه، مسئول تولید محتوا", bio: "مسئول تولید محتوای سایت و شبکه‌های گروه؛ راوی گزارش سفرها و عکاس برنامه‌ها.", sortOrder: 3 },
  { name: "دانا فرجی", role: "عضو دائم گروه، مسئول تدارکات و لجستیک", bio: "مسئول تدارکات و لجستیک سفرها؛ برنامه‌ریزی خوراک، حمل‌ونقل و اقامت برنامه‌های گروه.", sortOrder: 4 },
  { name: "اروین", role: "نماینده گروه در فدراسیون", bio: "نماینده رسمی گروه در فدراسیون کوهنوردی و ورزش‌های صعودی؛ پیگیر مجوزها و هماهنگی‌های رسمی.", sortOrder: 5 },
  { name: "علیرضا", role: "عضو دائم گروه، ادمین سایت", bio: "ادمین سایت و زیرساخت دیجیتال گروه؛ پشتیبانی فنی سامانه‌های ثبت‌نام و محتوا.", sortOrder: 6 },
];

async function main() {
  // remove every member not in the requested list
  const keep = new Set(TEAM.map((t) => t.name));
  const existing = await db.teamMember.findMany({ select: { id: true, name: true } });
  for (const m of existing) {
    if (!keep.has(m.name)) {
      await db.teamMember.delete({ where: { id: m.id } });
      console.log(`✗ removed: ${m.name}`);
    }
  }
  // upsert the requested members
  for (const t of TEAM) {
    const hit = await db.teamMember.findFirst({ where: { name: t.name } });
    if (hit) {
      await db.teamMember.update({ where: { id: hit.id }, data: { role: t.role, bio: t.bio, sortOrder: t.sortOrder, active: true } });
      console.log(`↷ updated: ${t.name}`);
    } else {
      await db.teamMember.create({ data: { name: t.name, role: t.role, bio: t.bio, sortOrder: t.sortOrder, active: true } });
      console.log(`✓ created: ${t.name}`);
    }
  }
  const all = await db.teamMember.findMany({ orderBy: { sortOrder: "asc" } });
  console.log(`\nTEAM (${all.length}):`);
  for (const m of all) console.log(`  ${m.sortOrder}. ${m.name} — ${m.role}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
