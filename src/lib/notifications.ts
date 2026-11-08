import { db } from "@/lib/db";
import { sendMail, sendSms } from "@/lib/messaging";
import { isValidEmail, isValidPhone } from "@/lib/fa";
import { getSettings } from "@/lib/settings";
import { getEmailTemplate, renderEmailHtml } from "@/lib/notify-config";

/**
 * صندوق اعلانات — هستهٔ مشترک API سایت و پنل.
 *
 * مدل داده: هر اعلان یک سطر Notification با «مخاطب» (audience) است:
 *  - "all"      → همهٔ کاربران
 *  - "members"  → (قدیمی) هم‌معنی همه — فقط برای سازگاری پیام‌های قبل
 *  - "specials" → اعضای ویژهٔ سایت (ادمین + ویرایشگر + عضو ویژه)
 *  - "admins"   → فقط نقش‌های پنلی (admin/editor) — مثل هشدار هواشناسی
 *  - "user"     → یک نفر مشخص (memberId)
 *  - "users"    → چند نفر مشخص — memberId به شکل ",id1,id2," (کاما-محصور)
 *
 * وضعیت خواندن جدا است (NotificationRead) چون broadcastها یک سطر دارند ولی
 * هر کاربر «خوانده»ی خودش را می‌خواهد.
 *
 * کانال‌ها: channels JSON ({email,sms,telegram,bale}) از الان ذخیره می‌شود
 * تا زیرساخت تلگرام/بله/پیامک بعداً بدون تغییر دیتابیس وصل شود؛ در این
 * مرحله فقط email فعال است (اگر SMTP در تنظیمات روشن باشد) و نتیجهٔ
 * ارسال در delivery ثبت می‌شود.
 *
 * ضدتکرار: dedupeKey یکتاست — خودکارها (مثل هشدار هواشناسی) با کلید
 * پایدار صدا می‌زنند و تکرار به‌صورت خودکار رد می‌شود (null برمی‌گردد).
 */

export type NotificationAudience = "all" | "members" | "specials" | "admins" | "user" | "users";
export type NotificationKind = "weather-alert" | "admin-message" | "program" | "system";
export type NotificationLevel = "info" | "warning" | "danger";

export interface NotificationChannels {
  email?: boolean;
  sms?: boolean;
  telegram?: boolean;
  bale?: boolean;
}

export interface NotificationItem {
  id: string;
  audience: NotificationAudience;
  kind: NotificationKind;
  title: string;
  body: string;
  link: string;
  icon: string;
  level: NotificationLevel;
  channels: NotificationChannels;
  delivery: Record<string, unknown>;
  actor: string;
  createdAt: string;
  read: boolean;
  /** تعداد گیرندگان اعلان شخصی (user/users) — برای broadcast صفر */
  recipients: number;
}

export interface CreateNotificationInput {
  audience: NotificationAudience;
  /** فقط برای audience="user" — شناسهٔ مقصد؛ یا برای "users" لیست جداشده با کاما */
  memberId?: string;
  kind?: NotificationKind;
  title: string;
  body?: string;
  /** لینک داخلی — مثل /programs/slug */
  link?: string;
  /** کلید آیکون lucide */
  icon?: string;
  level?: NotificationLevel;
  channels?: NotificationChannels;
  /** کلید ضدتکرار — تکرار = رد خودکار */
  dedupeKey?: string;
  actor?: string;
}

const MAX_TITLE = 160;
const MAX_BODY = 1200;
const MAX_LINK = 300;
/** حداکثر گیرندهٔ یک اعلان «users» */
const MAX_RECIPIENTS = 50;

function clean(v: string | undefined, max: number): string {
  return (v ?? "").trim().slice(0, max);
}

/** تجزیهٔ فهرست شناسه‌ها — «id1,id2» یا «,id1,id2,» → ["id1","id2"] (بدون تکرار). */
export function parseMemberIds(raw: string | undefined | null): string[] {
  return Array.from(
    new Set((raw ?? "").split(",").map((s) => s.trim()).filter(Boolean))
  ).slice(0, MAX_RECIPIENTS);
}

/** قالب ذخیرهٔ مخاطبان «users» — کاما-محصور تا تطبیقِ contains دقیق باشد. */
function packMemberIds(raw: string | undefined | null): string {
  const ids = parseMemberIds(raw);
  return ids.length > 0 ? `,${ids.join(",")},` : "";
}

/** ساخت یک اعلان — با dedupeKey تکراری، هیچ‌کار نمی‌کند و null برمی‌گرداند. */
export async function createNotification(input: CreateNotificationInput): Promise<NotificationItem | null> {
  const title = clean(input.title, MAX_TITLE);
  if (!title) throw new Error("عنوان اعلان الزامی است.");

  const audience: NotificationAudience =
    input.audience === "members" || input.audience === "specials" || input.audience === "admins" ||
    input.audience === "user" || input.audience === "users"
      ? input.audience
      : "all";
  if (audience === "user" && !(input.memberId ?? "").trim()) {
    throw new Error("برای اعلان شخصی، کاربر مقصد الزامی است.");
  }
  if (audience === "users" && parseMemberIds(input.memberId).length === 0) {
    throw new Error("برای اعلان شخصی، دست‌کم یک کاربر مقصد الزامی است.");
  }

  const data = {
    audience,
    memberId:
      audience === "user" ? clean(input.memberId, 64) :
      audience === "users" ? packMemberIds(input.memberId) :
      "",
    kind: input.kind ?? "system",
    title,
    body: clean(input.body, MAX_BODY),
    link: clean(input.link, MAX_LINK),
    icon: clean(input.icon, 40) || "bell",
    level: input.level === "warning" || input.level === "danger" ? input.level : "info",
    channels: JSON.stringify(input.channels ?? {}),
    delivery: "{}",
    dedupeKey: input.dedupeKey ? clean(input.dedupeKey, 200) : null,
    actor: clean(input.actor, 80) || "سیستم خودکار",
  };

  // ضدتکرار — سطر با همین کلید هست؟ پس این رویداد قبلاً اعلام شده
  if (data.dedupeKey) {
    const dup = await db.notification.findUnique({ where: { dedupeKey: data.dedupeKey }, select: { id: true } });
    if (dup) return null;
  }

  // create خالص — رقابت نادر روی dedupeKey با خطای یکتایی می‌نشیند و null
  // برمی‌گردد (به‌جای upsert که سطر موجود را برمی‌گرداند و «ایجاد شده» جلوه می‌کند)
  const row = await db.notification.create({ data }).catch((e: unknown) => {
    if (typeof e === "object" && e !== null && "code" in e && (e as { code?: string }).code === "P2002") return null;
    throw e;
  });
  if (!row) return null;
  return toListItem(row, false);
}

function toListItem(
  row: {
    id: string; audience: string; memberId: string; kind: string; title: string; body: string; link: string;
    icon: string; level: string; channels: string; delivery: string; actor: string; createdAt: Date;
  },
  read: boolean
): NotificationItem {
  let channels: NotificationChannels = {};
  let delivery: Record<string, unknown> = {};
  try { channels = JSON.parse(row.channels || "{}"); } catch { /* دادهٔ قدیمی */ }
  try { delivery = JSON.parse(row.delivery || "{}"); } catch { /* دادهٔ قدیمی */ }
  return {
    id: row.id,
    audience: row.audience as NotificationAudience,
    kind: row.kind as NotificationKind,
    title: row.title,
    body: row.body,
    link: row.link,
    icon: row.icon,
    level: (row.level === "warning" || row.level === "danger" ? row.level : "info") as NotificationLevel,
    channels,
    delivery,
    actor: row.actor,
    createdAt: row.createdAt.toISOString(),
    read,
    /** تعداد گیرندگان اعلان شخصی چندنفره */
    recipients: row.audience === "users" ? parseMemberIds(row.memberId).length : row.audience === "user" ? 1 : 0,
  };
}

/** مخاطب‌های قابل‌مشاهده برای یک نقش — «members» قدیمی برای همه قابل‌مشاهده می‌ماند. */
function visibleWhere(memberId: string, role: string) {
  const panelRole = role === "admin" || role === "editor";
  const audiences = panelRole
    ? ["all", "members", "specials", "admins"]
    : role === "special"
      ? ["all", "members", "specials"]
      : ["all", "members"];
  return {
    OR: [
      { audience: { in: audiences } },
      { audience: "user", memberId },
      { audience: "users", memberId: { contains: `,${memberId},` } },
    ],
  };
}

/** فهرست اعلان‌های قابل‌مشاهده برای یک کاربر + شمار نخوانده.
 *
 * اعلان‌های «حذف‌شدهٔ دستی» (hidden در NotificationRead این عضو) از فهرست،
 * شمار نخوانده و مجموع کاملاً کنار گذاشته می‌شوند — انگار وجود ندارند.
 * حذف دستی فقط «برای خود کاربر» است: اعلان پخش‌شده برای بقیه می‌ماند.
 */
export async function listNotificationsForMember(
  memberId: string,
  role: string,
  opts: { limit?: number; offset?: number } = {}
): Promise<{ items: NotificationItem[]; unread: number; total: number }> {
  const limit = Math.min(Math.max(opts.limit ?? 30, 1), 100);
  const offset = Math.max(opts.offset ?? 0, 0);

  const reads = await db.notificationRead.findMany({
    where: { memberId },
    select: { notificationId: true, hidden: true },
  });
  const readSet = new Set(reads.filter((r) => !r.hidden).map((r) => r.notificationId));
  const hiddenIds = reads.filter((r) => r.hidden).map((r) => r.notificationId);
  // اعلان‌های حذف‌شدهٔ دستی این عضو از همهٔ شمارش‌ها حذف می‌شوند
  const where = {
    AND: [
      visibleWhere(memberId, role),
      ...(hiddenIds.length > 0 ? [{ id: { notIn: hiddenIds } }] : []),
    ],
  };

  const [rows, total] = await Promise.all([
    db.notification.findMany({
      where,
      // جدیدترین‌ها اول؛ id به‌عنوان tiebreaker ترتیب را در timestampهای یکسان
      // هم پایدار می‌کند (صفحه‌بندی میان صفحه‌ها جابه‌جا نمی‌شود).
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit,
      skip: offset,
    }),
    db.notification.count({ where }),
  ]);

  const items = rows.map((r) => toListItem(r, readSet.has(r.id)));
  // نخوانده = قابل‌مشاهده ولی بدون سطر خواندن — شمارش مستقل از صفحهٔ جاری
  const unread = await db.notification.count({
    where: { ...where, id: { notIn: [...readSet] } },
  });
  return { items, unread, total };
}

/** علامت‌گذاری خوانده‌شده — با شناسه‌ها یا همه. */
export async function markNotificationsRead(memberId: string, ids?: string[]): Promise<number> {
  let rows: { id: string }[];
  if (ids && ids.length > 0) {
    rows = await db.notification.findMany({
      where: { id: { in: ids.slice(0, 200) } },
      select: { id: true },
    });
  } else {
    // همهٔ قابل‌مشاهدهٔ خودش
    const member = await db.member.findUnique({ where: { id: memberId }, select: { role: true } });
    rows = await db.notification.findMany({
      where: visibleWhere(memberId, member?.role ?? "member"),
      select: { id: true },
    });
  }
  if (rows.length === 0) return 0;

  // SQLite از skipDuplicates در createMany پشتیبانی نمی‌کند — با upsert تکی
  // داخل تراکنش هم idempotent است و هم در برابر هم‌زمانی ایمن.
  await db.$transaction(
    rows.map((r) =>
      db.notificationRead.upsert({
        where: { notificationId_memberId: { notificationId: r.id, memberId } },
        update: {},
        create: { notificationId: r.id, memberId },
      })
    )
  );
  return rows.length;
}

/** حذف دستی اعلان‌ها از صندوق — فقط برای کاربر فعلی (hidden)، نه برای بقیه.
 *
 * اعلان پخش‌شده (all/members/specials/admins) با حذف دستی یک نفر برای دیگران
 * می‌ماند؛ سطر NotificationRead این عضو با hidden=true می‌نشیند. اعلان شخصی
 * (user/users) هم به همین شکل فقط برای خود گیرنده پنهان می‌شود.
 */
export async function hideNotificationsForMember(
  memberId: string,
  role: string,
  ids?: string[]
): Promise<number> {
  let rows: { id: string }[];
  if (ids && ids.length > 0) {
    // فقط اعلان‌هایی که واقعاً برای این کاربر قابل‌مشاهده‌اند
    rows = await db.notification.findMany({
      where: { AND: [visibleWhere(memberId, role), { id: { in: ids.slice(0, 200) } }] },
      select: { id: true },
    });
  } else {
    rows = await db.notification.findMany({
      where: visibleWhere(memberId, role),
      select: { id: true },
    });
  }
  if (rows.length === 0) return 0;

  await db.$transaction(
    rows.map((r) =>
      db.notificationRead.upsert({
        where: { notificationId_memberId: { notificationId: r.id, memberId } },
        update: { hidden: true },
        create: { notificationId: r.id, memberId, hidden: true },
      })
    )
  );
  return rows.length;
}

/** پاک‌سازی کامل اعلان‌های یک برنامه — هنگام حذف برنامه از پنل.
 *
 * اعلان‌هایی که به صفحهٔ برنامه لینک دارند (اطلاع ثبت‌نام، لغو، تغییر تاریخ،
 * هشدار هواشناسی و…) با حذف برنامه «یتیم» می‌شوند و کلیک رویشان به «برنامه‌ای
 * وجود ندارد» می‌رسد — پس همراه برنامه حذف می‌شوند (به‌همراه سطرهای خوانده‌شدن).
 */
export async function purgeProgramNotifications(programSlug: string): Promise<number> {
  const slug = (programSlug ?? "").trim();
  if (!slug) return 0;
  const prefix = `/programs/${slug}`;
  const rows = await db.notification.findMany({
    where: {
      OR: [
        { link: prefix },
        { link: { startsWith: `${prefix}?` } },
        { link: { startsWith: `${prefix}#` } },
      ],
    },
    select: { id: true },
  });
  if (rows.length === 0) return 0;
  const ids = rows.map((r) => r.id);
  await db.$transaction([
    db.notificationRead.deleteMany({ where: { notificationId: { in: ids } } }),
    db.notification.deleteMany({ where: { id: { in: ids } } }),
  ]);
  return ids.length;
}

/* ── ارسال پیام مدیر به کاربران (broadcast + کانال ایمیل/پیامک اختیاری) ── */

export interface BroadcastResult {
  notification: NotificationItem;
  email: { tried: number; sent: number; failed: number; skipped: number } | null;
  sms: { tried: number; sent: number; failed: number; skipped: number } | null;
}

/** مخاطب پیام مدیر — همه / اعضای ویژه / کاربران انتخابی. */
export type BroadcastAudience = "all" | "specials" | "users";

/**
 * پیام مدیر → همهٔ کاربران، اعضای ویژهٔ سایت یا کاربران انتخابی؛ اگر email=true
 * و SMTP فعال باشد، برای گیرندگانِ دارای ایمیلِ معتبر یک ایمیل داخل قالب HTML
 * ایمیل هم می‌رود؛ اگر sendSms=true و پنل پیامک فعال باشد پیامک هم ارسال
 * می‌شود (هر دو ثبت در MessageLog).
 */
export async function createAdminBroadcast(input: {
  title: string;
  body?: string;
  link?: string;
  audience: BroadcastAudience;
  /** فقط برای audience="users" — شناسهٔ اعضای مقصد */
  memberIds?: string[];
  sendEmail?: boolean;
  sendSms?: boolean;
  /** متن پیامک — خالی = بدون ارسال پیامک */
  smsText?: string;
  actor?: string;
}): Promise<BroadcastResult> {
  const memberIds = parseMemberIds((input.memberIds ?? []).join(","));
  if (input.audience === "users" && memberIds.length === 0) {
    throw new Error("برای مخاطب شخصی، دست‌کم یک کاربر انتخاب کنید.");
  }

  const notification = await createNotification({
    audience: input.audience,
    memberId: input.audience === "users" ? memberIds.join(",") : undefined,
    kind: "admin-message",
    title: input.title,
    body: input.body,
    link: input.link,
    icon: "megaphone",
    level: "info",
    actor: input.actor,
  });
  if (!notification) throw new Error("این پیام قبلاً با همین کلید ثبت شده است.");

  const where =
    input.audience === "specials"
      ? { isActive: true, role: { in: ["admin", "editor", "special"] } }
      : input.audience === "users"
        ? { isActive: true, id: { in: memberIds } }
        : { isActive: true };

  let email: BroadcastResult["email"] = null;
  if (input.sendEmail) {
    // گیرندگان ایمیل = همان مخاطب صندوق اعلانات
    const members = await db.member.findMany({
      where: { ...where, email: { not: "" } },
      select: { email: true },
    });
    const template = await getEmailTemplate();
    const s = await getSettings().catch(() => null);
    const club = (s?.clubName || "").trim() || "گروه کوهنوردی";
    const html = renderEmailHtml(template, {
      title: input.title.trim(),
      body: (input.body ?? "").trim(),
      clubName: club,
    });
    email = { tried: 0, sent: 0, failed: 0, skipped: 0 };
    for (const m of members) {
      const to = m.email.trim();
      if (!isValidEmail(to)) {
        email.skipped += 1;
        continue;
      }
      email.tried += 1;
      const res = await sendMail({
        to,
        subject: input.title.trim(),
        text: (input.body ?? "").trim(),
        html: html || undefined,
        section: "پیام مدیر به کاربران",
        actor: input.actor,
      });
      if (res.ok) email.sent += 1;
      else email.failed += 1;
    }
  }

  let sms: BroadcastResult["sms"] = null;
  const smsBody = (input.smsText ?? "").trim();
  if (input.sendSms && smsBody) {
    const members = await db.member.findMany({
      where: { ...where, phone: { not: "" } },
      select: { phone: true },
    });
    sms = { tried: 0, sent: 0, failed: 0, skipped: 0 };
    for (const m of members) {
      const to = m.phone.trim();
      if (!isValidPhone(to)) {
        sms.skipped += 1;
        continue;
      }
      sms.tried += 1;
      const res = await sendSms({
        to,
        message: smsBody,
        section: "پیام مدیر به کاربران",
        actor: input.actor,
      });
      if (res.ok) sms.sent += 1;
      else sms.failed += 1;
    }
  }

  const channels: Record<string, boolean> = {};
  const delivery: Record<string, unknown> = {};
  if (email) {
    channels.email = true;
    delivery.email = email;
  }
  if (sms) {
    channels.sms = true;
    delivery.sms = sms;
  }
  if (email || sms) {
    await db.notification.update({
      where: { id: notification.id },
      data: { channels: JSON.stringify(channels), delivery: JSON.stringify(delivery) },
    });
  }
  return { notification, email, sms };
}
