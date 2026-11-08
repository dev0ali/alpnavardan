import { db } from "@/lib/db";
import { decryptSecret, encryptSecret } from "@/lib/secrets";

/**
 * تنظیمات ربات تلگرام و بله — فقط زیرساخت ذخیره‌سازی (خواستهٔ کاربر:
 * «فعلا ساختار آن ساخته بشه تا بعدا کاملش کنیم»).
 *
 * اتصال واقعی ربات‌ها (webhook، ارسال نوتیف به چت‌ها) در مرحلهٔ بعد به
 * همین داده وصل می‌شود؛ فیلدها از الان دقیقاً همان چیزی‌اند که API هر
 * دو پیام‌رسان لازم دارد: توکن + وضعیت فعال.
 *
 * ذخیره‌سازی: سطرهای Setting با کلیدهای "bot.telegram" و "bot.bale" —
 * JSON { enabled, token } که token با AES-256-GCM رمزنگاری‌شده است و هرگز
 * خام به مرورگر نمی‌رود (نسخهٔ ماسک‌شده فقط پرچم hasToken می‌دهد).
 */

export type BotKind = "telegram" | "bale";

export interface BotConfig {
  enabled: boolean;
  /** رمزگشایی‌شده — فقط سمت سرور */
  token: string;
}

export interface BotMasked {
  enabled: boolean;
  hasToken: boolean;
}

const BOT_KEYS: BotKind[] = ["telegram", "bale"];
const settingKey = (kind: BotKind) => `bot.${kind}`;

export const BOT_LABEL_FA: Record<BotKind, string> = {
  telegram: "ربات تلگرام",
  bale: "ربات بله",
};

/** خواندن کامل پیکربندی — برای مصرف سرور (ارسال واقعی در مرحلهٔ بعد). */
export async function getBotConfigs(): Promise<Record<BotKind, BotConfig>> {
  const rows = await db.setting.findMany({
    where: { key: { in: BOT_KEYS.map((k) => settingKey(k)) } },
  });
  const raw = new Map(rows.map((r) => [r.key, r.value]));
  const out = {} as Record<BotKind, BotConfig>;
  for (const kind of BOT_KEYS) {
    let o: Record<string, unknown> = {};
    try {
      const v = JSON.parse(raw.get(settingKey(kind)) ?? "{}");
      if (v && typeof v === "object") o = v as Record<string, unknown>;
    } catch {
      /* دادهٔ خراب → پیش‌فرض خاموش */
    }
    out[kind] = {
      enabled: o.enabled === true,
      token: decryptSecret(typeof o.token === "string" ? o.token : ""),
    };
  }
  return out;
}

/** نسخهٔ ماسک‌شده برای پنل — توکن هرگز برگردانده نمی‌شود. */
export async function getBotMasked(): Promise<Record<BotKind, BotMasked>> {
  const cfg = await getBotConfigs();
  return {
    telegram: { enabled: cfg.telegram.enabled, hasToken: cfg.telegram.token !== "" },
    bale: { enabled: cfg.bale.enabled, hasToken: cfg.bale.token !== "" },
  };
}

/** ذخیره — توکن خالی یعنی «نگه‌داشتن مقدار قبلی» (مثل رمز SMTP). */
export async function saveBotConfig(
  kind: BotKind,
  patch: { enabled?: boolean; token?: string }
): Promise<BotMasked> {
  const current = (await getBotConfigs())[kind];
  const next: BotConfig = {
    enabled: patch.enabled ?? current.enabled,
    token:
      typeof patch.token === "string" && patch.token.trim() !== ""
        ? patch.token.trim()
        : current.token,
  };
  await db.setting.upsert({
    where: { key: settingKey(kind) },
    update: {
      value: JSON.stringify({ enabled: next.enabled, token: encryptSecret(next.token) }),
      updatedAt: new Date(),
    },
    create: { key: settingKey(kind), value: JSON.stringify({ enabled: next.enabled, token: encryptSecret(next.token) }) },
  });
  return { enabled: next.enabled, hasToken: next.token !== "" };
}
