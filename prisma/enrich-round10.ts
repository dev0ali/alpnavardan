/**
 * Round-10 enrichment (re-runnable):
 * 1. Program.departureTime defaults (D2 — ساعت حرکت becomes a managed field)
 * 2. Report.type assignment (B4 — گزارش سفرها: کوهنوردی / طبیعت‌گردی)
 * 3. TeamMember rows (C10 — اعضای تیم managed in admin, shown on /about)
 * 4. DB-wide rebrand: «باشگاه» → «گروه» (C11)
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

const DEPARTURE: Record<string, string> = {
  "damavand-south": "۰۵:۰۰",
  "alamkuh-hakal": "۰۵:۳۰",
  "training-camp-tehran": "۰۷:۰۰",
  "sabalan-northeast": "۰۴:۳۰",
  "tochal-night": "۲۰:۰۰",
  "zagros-spring": "۰۶:۰۰",
};

const REPORT_TYPE: Record<string, string> = {
  "varzin-camp": "طبیعت‌گردی",
  "zagros-spring": "طبیعت‌گردی",
};

const TEAM: { name: string; role: string; bio: string; sortOrder: number }[] = [
  { name: "سید آرمین دریاباری", role: "سرپرست ارشد گروه", bio: "راهنمای کوهستان درجه ۲ فدراسیون؛ ۱۸ سال سابقهٔ صعودهای فنی دماوند و علم‌کوه و مسئول هماهنگی اعزام‌ها.", sortOrder: 1 },
  { name: "مریم کوثری", role: "مربی کوهنوردی", bio: "مربی رسمی فدراسیون کوهنوردی؛ مسئول دوره‌های کارآموزی و اردوهای آموزشی مدرسهٔ کوهنوردی.", sortOrder: 2 },
  { name: "حسین امیری", role: "راهنمای طبیعت‌گردی", bio: "متخصص برنامه‌های طبیعت‌گردی و کمپ‌سازی؛ طراح سفرهای پاییزه و بهارهٔ زاگرس.", sortOrder: 3 },
  { name: "زهرا نادری", role: "پزشک گروه", bio: "پزشک عمومی و کارشناس پزشکی کوهستان؛ آموزش کمک‌های اولیه در ارتفاع برای اعضا.", sortOrder: 4 },
  { name: "رضا شریفی", role: "مسئول ایمنی و نجات", bio: "مربی نجات کوهستان؛ مسئول بازبینی تجهیزات فنی و پروتکل‌های ایمنی اعزام‌ها.", sortOrder: 5 },
];

async function main() {
  // 1) departure times
  for (const [slug, time] of Object.entries(DEPARTURE)) {
    await db.program.updateMany({ where: { slug }, data: { departureTime: time } });
  }
  // Programs without a set time get a sensible default so the field is never empty
  await db.program.updateMany({ where: { departureTime: "" }, data: { departureTime: "۰۶:۰۰" } });

  // 2) report types
  for (const [slug, type] of Object.entries(REPORT_TYPE)) {
    await db.report.updateMany({ where: { slug }, data: { type } });
  }

  // 3) team members (idempotent by name)
  for (const m of TEAM) {
    const exists = await db.teamMember.findFirst({ where: { name: m.name } });
    if (!exists) await db.teamMember.create({ data: m });
  }

  // 4) باشگاه → گروه across user-visible text columns
  const fields = ["title", "summary", "description", "status"] as const;
  const programs = await db.program.findMany();
  for (const p of programs) {
    const data: Record<string, string> = {};
    for (const f of fields) if (p[f]?.includes("باشگاه")) data[f] = p[f].replaceAll("باشگاه", "گروه");
    for (const f of ["itinerary", "meals", "gear", "faq", "includes", "excludes", "guide"] as const)
      if (p[f]?.includes("باشگاه")) data[f] = p[f].replaceAll("باشگاه", "گروه");
    if (Object.keys(data).length) await db.program.update({ where: { id: p.id }, data });
  }
  for (const a of await db.article.findMany()) {
    const data: Record<string, string> = {};
    for (const f of ["title", "excerpt", "content", "authorRole"] as const)
      if (a[f]?.includes("باشگاه")) data[f] = a[f].replaceAll("باشگاه", "گروه");
    if (Object.keys(data).length) await db.article.update({ where: { slug: a.slug }, data });
  }
  for (const r of await db.report.findMany()) {
    const data: Record<string, string> = {};
    for (const f of ["title", "excerpt", "content", "authorRole"] as const)
      if (r[f]?.includes("باشگاه")) data[f] = r[f].replaceAll("باشگاه", "گروه");
    if (Object.keys(data).length) await db.report.update({ where: { id: r.id }, data });
  }
  for (const c of await db.comment.findMany())
    if (c.body.includes("باشگاه"))
      await db.comment.update({ where: { id: c.id }, data: { body: c.body.replaceAll("باشگاه", "گروه") } });
  for (const t of await db.testimonial.findMany())
    if (t.content.includes("باشگاه") || t.role.includes("باشگاه"))
      await db.testimonial.update({
        where: { id: t.id },
        data: {
          content: t.content.replaceAll("باشگاه", "گروه"),
          role: t.role.replaceAll("باشگاه", "گروه"),
        },
      });

  console.log("✓ enrich-round10 done");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
