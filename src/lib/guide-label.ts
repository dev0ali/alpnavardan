import { db } from "@/lib/db";

/**
 * نقش سرپرست برنامه از برچسب کنار نام همان شخص (پروفایل کاربری) می‌آید —
 * اگر سرپرست حساب کاربری با برچسب غیرخالی داشته باشد، همان برچسب نمایش داده
 * می‌شود؛ در غیر این صورت نقش ثبت‌شدهٔ خود برنامه.
 */
export async function applyGuideLabels<T extends { guide: { name: string; role: string } | null }>(
  programs: T[]
): Promise<T[]> {
  const names = [...new Set(programs.map((p) => p.guide?.name).filter((n): n is string => Boolean(n)))];
  if (names.length === 0) return programs;
  const members = await db.member.findMany({
    where: { fullName: { in: names }, label: { not: "" } },
    select: { fullName: true, label: true },
  });
  if (members.length === 0) return programs;
  const labels = new Map(members.map((m) => [m.fullName, m.label]));
  return programs.map((p) =>
    p.guide && labels.has(p.guide.name) ? { ...p, guide: { ...p.guide, role: labels.get(p.guide.name)! } } : p
  );
}
