import { db } from "@/lib/db";

/**
 * سامانه مدارک کاربر — دوطرفه:
 * - «دریافتی» (receive): مدرکی که گروه از کاربر دریافت می‌کند — کاربر آپلود
 *   می‌کند و ادمین تایید/رد می‌کند (کارت ملی، گواهی سلامت، …).
 * - «ارسالی» (send): مدرکی که گروه برای کاربر می‌فرستد — ادمین آپلود می‌کند
 *   و کاربر بدون محدودیت دانلودش می‌کند (بیمه ورزشی، گواهی فدراسیون، …).
 *
 * قالب‌های سراسری (global) در جدول Setting (کلید user_doc_templates) نگهداری
 * می‌شوند و برای هر کاربر تازه (و هنگام «افزودن برای همه») در docsJson همان
 * کاربر مادیالایز می‌شوند؛ docsJson هر کاربر منبع نهایی ردیف‌های اوست.
 */

export interface DocFile {
  name: string;
  url: string;
  ext: string;
  dateLabel: string;
}

export type DocKind = "send" | "receive";
export type DocUserStatus = "none" | "pending" | "approved";

export interface UserDoc {
  /** شناسه یکتا در سطح کاربر — برای ردیف‌های سراسری همان tplId است. */
  id: string;
  /** شناسه قالب سراسری (فقط ردیف‌های global) */
  tplId?: string;
  name: string;
  kind: DocKind;
  global: boolean;
  /** فایل آپلودی کاربر (فقط برای ردیف‌های دریافتی معنا دارد) */
  userFile: DocFile | null;
  userStatus: DocUserStatus;
  /** فایل آپلودی ادمین برای کاربر */
  adminFile: DocFile | null;
}

export interface DocTemplate {
  id: string;
  name: string;
  kind: DocKind;
}

export const DOCS_SETTING_KEY = "user_doc_templates";

export const DEFAULT_TEMPLATES: DocTemplate[] = [
  { id: "tpl-national-id", name: "کارت ملی", kind: "receive" },
  { id: "tpl-insurance", name: "بیمه ورزشی", kind: "send" },
  { id: "tpl-health-cert", name: "گواهی سلامت", kind: "receive" },
];

/** قالب‌های سراسری — در نخستین خواندن سید می‌شوند. */
export async function getDocTemplates(): Promise<DocTemplate[]> {
  const setting = await db.setting.findUnique({ where: { key: DOCS_SETTING_KEY } });
  if (!setting) {
    await db.setting.create({
      data: { key: DOCS_SETTING_KEY, value: JSON.stringify(DEFAULT_TEMPLATES) },
    });
    return DEFAULT_TEMPLATES;
  }
  try {
    const parsed = JSON.parse(setting.value) as DocTemplate[];
    if (Array.isArray(parsed) && parsed.every((t) => t.id && t.name && (t.kind === "send" || t.kind === "receive"))) {
      return parsed;
    }
  } catch {
    /* خراب — بازنویسی با پیش‌فرض */
  }
  await db.setting.update({ where: { key: DOCS_SETTING_KEY }, data: { value: JSON.stringify(DEFAULT_TEMPLATES) } });
  return DEFAULT_TEMPLATES;
}

/** افزودن قالب سراسری جدید (فیلد «برای همه»). */
export async function addDocTemplate(tpl: DocTemplate): Promise<void> {
  const templates = await getDocTemplates();
  await db.setting.upsert({
    where: { key: DOCS_SETTING_KEY },
    create: { key: DOCS_SETTING_KEY, value: JSON.stringify([...DEFAULT_TEMPLATES, tpl]) },
    update: { value: JSON.stringify([...templates, tpl]) },
  });
}

/** ردیف‌های پیش‌فرض برای کاربر تازه — مادیالایز قالب‌های سراسری. */
export async function defaultDocsFor(): Promise<string> {
  const templates = await getDocTemplates();
  return JSON.stringify(templates.map(materializeTemplate));
}

export function materializeTemplate(tpl: DocTemplate): UserDoc {
  return {
    id: tpl.id,
    tplId: tpl.id,
    name: tpl.name,
    kind: tpl.kind,
    global: true,
    userFile: null,
    userStatus: "none",
    adminFile: null,
  };
}

const isDocFile = (v: unknown): v is DocFile =>
  !!v && typeof v === "object" &&
  typeof (v as DocFile).url === "string" &&
  // مسیر جدید احراز هویت‌شده + پیشوند قدیمی public برای بکاپ‌های پیشین
  ((v as DocFile).url.startsWith("/api/auth/docs/") || (v as DocFile).url.startsWith("/uploads/docs/"));

/** پاک‌سازی و اعتبارسنجی آرایه مدارک رسیده از کلاینت. */
export function normalizeDocs(raw: unknown): UserDoc[] | null {
  if (!Array.isArray(raw)) return null;
  const docs: UserDoc[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") return null;
    const d = item as Record<string, unknown>;
    const id = String(d.id ?? "").trim();
    const name = String(d.name ?? "").trim().slice(0, 60);
    const kind = d.kind === "send" ? "send" : d.kind === "receive" ? "receive" : null;
    if (!id || !name || !kind) return null;
    const userFile = isDocFile(d.userFile) ? (d.userFile as DocFile) : null;
    const adminFile = isDocFile(d.adminFile) ? (d.adminFile as DocFile) : null;
    const userStatus: DocUserStatus =
      d.userStatus === "pending" || d.userStatus === "approved" ? d.userStatus : "none";
    docs.push({
      id,
      ...(typeof d.tplId === "string" && d.tplId ? { tplId: d.tplId } : {}),
      name,
      kind,
      global: Boolean(d.global),
      userFile: userFile && userFile.name.length <= 120 ? userFile : null,
      userStatus: userFile ? userStatus : "none",
      adminFile: adminFile && adminFile.name.length <= 120 ? adminFile : null,
    });
  }
  return docs;
}
