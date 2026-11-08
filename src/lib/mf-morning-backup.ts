/**
 * پشتیبانِ پایدار «صبحِ امروز» برای باکس‌های mountain-forecast
 *
 * مسئله: منبع mountain-forecast بعد از گذشت صبح، ستون AMِ «امروز» را از جدول
 * حذف می‌کند (colspan امروز ۲ می‌شود: PM+night) و کارت‌ها فقط «ظهر/شب» دارند.
 * بازگرداندن قبلی فقط از کشِ درون‌حافظه‌ای بود (backfillTodayMorning) که با هر
 * ری‌استارت سرور خالی می‌شد — یعنی بعد از هر ری‌استارت، ردیف صبح تا کرولِ
 * صبحگاهی بعدی غایب بود (گزارش کاربر).
 *
 * راه‌حل: هر کرولی که روز اولش AM دارد (کرول‌های شبانه/صبحگاهیِ کرول خودکار)
 * بازهٔ صبح را در دیتابیس نگه می‌دارد (سطر Setting با کلید «mf_morning_backup»،
 * به تفکیک لینک منبع) و هر کرولی که AM ندارد (بعدازظهر به بعدِ همان روز) آن را
 * از پشتیبانِ همان تاریخ (dateIso) پس می‌گیرد — چیدمان سه‌ردیفی «صبح/ظهر/شب»
 * تا پایان روز برقرار می‌ماند.
 *
 * هیچ فچ اضافه‌ای به منبع نمی‌رود — فقط یک خواندن/نوشتن سطر Setting؛ کش همچنان
 * یک واحد مشترک است و دادهٔ پشتیبان همیشه دادهٔ واقعیِ همان روزِ منبع است.
 */

import { db } from "@/lib/db";
import type { MfDay, MfForecast, MfPeriod } from "@/lib/mountain-forecast-shared";

const MORNING_BACKUP_KEY = "mf_morning_backup";

export interface MfMorningBackupEntry {
  /** تاریخ روز اولِ داده («YYYY-MM-DD») — فقط با همان تاریخ تزریق می‌شود */
  dateIso: string;
  /** بازهٔ صبح همان روز (دادهٔ واقعی کرولِ صبحگاهی) */
  period: MfPeriod;
  savedAt: number;
}

type MorningBackupMap = Record<string, MfMorningBackupEntry>;

/** سقف نگه‌داری — ورودی‌های قدیمی‌تر از ۳ روز هنگام ذخیره هرس می‌شوند. */
const PRUNE_MS = 3 * 24 * 60 * 60 * 1000;

/** خواندن پشتیبان‌ها (به تفکیک لینک منبع) — خطا = نگاشت خالی، هرگز نمی‌شکند. */
export async function loadMorningBackups(): Promise<MorningBackupMap> {
  try {
    const row = await db.setting.findUnique({ where: { key: MORNING_BACKUP_KEY } });
    if (!row?.value) return {};
    const parsed: unknown = JSON.parse(row.value);
    if (!parsed || typeof parsed !== "object") return {};
    const out: MorningBackupMap = {};
    for (const [url, e] of Object.entries(parsed as Record<string, unknown>)) {
      const en = e as Partial<MfMorningBackupEntry> | null;
      if (
        en &&
        typeof en.dateIso === "string" &&
        en.period &&
        typeof en.period === "object" &&
        (en.period as MfPeriod).period === "AM"
      ) {
        out[url] = {
          dateIso: en.dateIso,
          period: en.period as MfPeriod,
          savedAt: typeof en.savedAt === "number" ? en.savedAt : 0,
        };
      }
    }
    return out;
  } catch {
    return {};
  }
}

/** ذخیره/به‌روزرسانی پشتیبانِ یک قله — اگر داده تغییر نکرده باشد نوشتن انجام نمی‌شود. */
export async function saveMorningBackup(url: string, entry: MfMorningBackupEntry): Promise<void> {
  try {
    const all = await loadMorningBackups();
    const cur = all[url];
    if (cur && cur.dateIso === entry.dateIso && JSON.stringify(cur.period) === JSON.stringify(entry.period)) return;
    all[url] = entry;
    const cutoff = Date.now() - PRUNE_MS;
    for (const k of Object.keys(all)) {
      if (!all[k].savedAt || all[k].savedAt < cutoff) delete all[k];
    }
    const value = JSON.stringify(all);
    await db.setting.upsert({
      where: { key: MORNING_BACKUP_KEY },
      update: { value },
      create: { key: MORNING_BACKUP_KEY, value },
    });
  } catch (e) {
    console.error("[mf-morning-backup] save failed", e);
  }
}

/** حذف یک کلید (تست/مدیریت) — کلید ناموجود = هیچ. */
export async function deleteMorningBackup(url: string): Promise<void> {
  try {
    const all = await loadMorningBackups();
    if (!(url in all)) return;
    delete all[url];
    const value = JSON.stringify(all);
    await db.setting.upsert({
      where: { key: MORNING_BACKUP_KEY },
      update: { value },
      create: { key: MORNING_BACKUP_KEY, value },
    });
  } catch (e) {
    console.error("[mf-morning-backup] delete failed", e);
  }
}

/**
 * حفظ ردیف «صبح» از کشِ درون‌حافظه‌ای — اگر کرولِ سابقِ «همین روز» هنوز در کش
 * هست (کرول صبحگاهی که AM را داشته)، بازه‌های غایبِ روز اولِ دادهٔ تازه از آن
 * پس گرفته می‌شود. فقط روز اول و فقط با تطبیق تاریخ (dateIso).
 */
export function backfillTodayMorning(fresh: MfForecast, prev: MfForecast | undefined): MfForecast {
  const fd = fresh.days[0];
  const pd = prev?.days[0];
  if (!fd || !pd) return fresh;
  if (!fd.dateIso || fd.dateIso !== pd.dateIso) return fresh;
  if (fd.periods.length >= pd.periods.length) return fresh;
  const have = new Set(fd.periods.map((p) => p.period));
  const missing = pd.periods.filter((p) => !have.has(p.period));
  if (missing.length === 0) return fresh;
  return {
    ...fresh,
    // بازه‌های تزریقی پرچم‌دار می‌شوند تا «ستون در جریان» کارت‌ها آن‌ها را رد کند
    days: [{ ...fd, periods: [...missing.map((p) => ({ ...p, backfilled: true })), ...fd.periods] }, ...fresh.days.slice(1)],
  };
}

/**
 * ادغام «صبحِ امروز» در دادهٔ تازهٔ کرول — دو منبع پشتیبان به‌ترتیب:
 * ۱) کشِ درون‌حافظه‌ای همین پروسه (backfillTodayMorning)؛
 * ۲) پشتیبانِ پایدار دیتابیس که از ری‌استارت سرور هم جان سالم می‌برد.
 * اگر دادهٔ تازه خودش AM دارد، همان پس‌انداز می‌شود (به‌روزرسانی پشتیبانِ همان
 * تاریخ)؛ در غیر این صورت (بعدازظهر به بعد) AM از پشتیبانِ همان تاریخ تزریق
 * می‌شود — تاریخِ متفاوت هرگز تزریق نمی‌شود.
 */
export async function mergeTodayMorning(
  fresh: MfForecast,
  url: string,
  prev: MfForecast | undefined
): Promise<MfForecast> {
  const fd = fresh.days[0];
  if (!fd?.dateIso) return backfillTodayMorning(fresh, prev);
  const am = fd.periods.find((p) => p.period === "AM");
  if (am) {
    // صبحِ امروز در دسترس است — پس‌انداز پایدار برای کل روز (کرول‌های بعدازظهر)
    await saveMorningBackup(url, { dateIso: fd.dateIso, period: am, savedAt: Date.now() });
    return backfillTodayMorning(fresh, prev);
  }
  const pd = prev?.days[0];
  const prevAm =
    pd && pd.dateIso === fd.dateIso ? pd.periods.find((p) => p.period === "AM") : undefined;
  let inject = prevAm;
  if (!inject) {
    const bak = (await loadMorningBackups())[url];
    if (bak && bak.dateIso === fd.dateIso) inject = bak.period;
  }
  if (!inject) return fresh;
  const days: MfDay[] = [
    // بازهٔ تزریقی پرچم‌دار می‌شود تا «ستون در جریان» کارت‌ها آن را رد کند
    { ...fd, periods: [{ ...inject, backfilled: true }, ...fd.periods] },
    ...fresh.days.slice(1),
  ];
  return { ...fresh, days };
}
