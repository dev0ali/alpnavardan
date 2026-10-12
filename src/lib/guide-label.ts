import { db } from "@/lib/db";

/**
 * غنی‌سازی سرپرست/مسئولین برنامه از پروفایل اعضای گروه (read-time):
 * - آواتار سرپرست و مسئولین همیشه از پروفایل فعلی عضو می‌آید — برنامه‌های
 *   قدیمی که فقط نام دارند هم عکس می‌گیرند و تغییر عکس در پنل کاربران بی‌درنگ
 *   در همهٔ برنامه‌ها دیده می‌شود.
 * - نقش ذخیره‌شدهٔ هر برنامه مقدم است (در پنل برنامه قابل ویرایش است)؛ اگر
 *   خالی باشد لیبل پروفایل عضو می‌نشیند و در نهایت صفحهٔ عمومی پیش‌فرض
 *   («سرپرست برنامه» / «مسئول برنامه») را نشان می‌دهد.
 * - مسئولین با شناسهٔ عضو تطبیق داده می‌شوند؛ ردیف‌های بدون تطابق دست‌نخورده می‌مانند.
 */
export async function applyGuideLabels<
  T extends {
    guide: {
      name: string;
      role?: string;
      avatar?: string;
      crew?: { id: string; name: string; avatar: string; label?: string }[];
    } | null;
  }
>(programs: T[]): Promise<T[]> {
  const names = new Set<string>();
  const crewIds = new Set<string>();
  for (const p of programs) {
    if (p.guide?.name) names.add(p.guide.name);
    for (const c of p.guide?.crew ?? []) {
      if (c.id) crewIds.add(c.id);
      else if (c.name) names.add(c.name);
    }
  }
  if (names.size === 0 && crewIds.size === 0) return programs;

  const members = await db.member.findMany({
    where: {
      OR: [
        ...(names.size ? [{ fullName: { in: [...names] } }] : []),
        ...(crewIds.size ? [{ id: { in: [...crewIds] } }] : []),
      ],
    },
    select: { id: true, fullName: true, avatar: true, label: true },
  });
  if (members.length === 0) return programs;

  const byName = new Map(members.map((m) => [m.fullName, m]));
  const byId = new Map(members.map((m) => [m.id, m]));

  return programs.map((p) => {
    if (!p.guide) return p;
    const leader = byName.get(p.guide.name);
    const savedRole = p.guide.role?.trim() ?? "";
    const guide = {
      ...p.guide,
      avatar: leader?.avatar || p.guide.avatar || "",
      role: savedRole || leader?.label || "",
    };
    const crew = (p.guide.crew ?? []).map((c) => {
      const m = c.id ? byId.get(c.id) : byName.get(c.name);
      const savedLabel = c.label?.trim() ?? "";
      return m ? { ...c, name: m.fullName || c.name, avatar: m.avatar || c.avatar, label: savedLabel || m.label || "" } : c;
    });
    return { ...p, guide: { ...guide, crew } };
  });
}
