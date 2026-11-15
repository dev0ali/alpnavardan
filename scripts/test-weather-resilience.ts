/**
 * تست تاب‌آوری باکس هواشناسی — سناریوی واقعیِ گزارش کاربر:
 * یک قله وقتی تازه‌سازی‌اش با خطای شبکه شکست بخورد، باید از باکس حذف نشود.
 *
 * اجرا: bun scripts/_test_mf_resilience.ts
 */
import { getForecast, __mfTestHooks } from "../src/lib/mountain-forecast";

const URL_ = "https://www.mountain-forecast.com/peaks/Tochal/forecasts/latest";
let failures = 0;

function check(name: string, cond: boolean, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? " — " + extra : ""}`);
  if (!cond) failures++;
}

__mfTestHooks.reset();

// ── ۱) کرال موفق → دادهٔ سالم در کش ──
const first = await getForecast(URL_, 1, { translate: false });
check("کرال اول موفق است", first.ok && !!first.data, `ok=${first.ok}`);
check("دادهٔ اولیه کامل است", (first.data?.days.length ?? 0) >= 5, `days=${first.data?.days.length}`);
check("برچسب فارسی روز درست است", first.data?.days[0]?.label === "یکشنبه", `label=${first.data?.days[0]?.label}`);

// ── ۲) تازه‌سازیِ ناموفق (شبکه) ──
__mfTestHooks.expireCache();
__mfTestHooks.setFetchTimeoutMs(1); // تایم‌اوتِ اجباری → خطای شبکه
const broken = await getForecast(URL_, 1, { translate: false });
__mfTestHooks.setFetchTimeoutMs(15_000);
check("تازه‌سازی ناموفق تشخیص داده شد", !broken.ok, `ok=${broken.ok} err=${broken.error}`);

// ── ۳) فراخوانِ بعدی باید «آخرین دادهٔ خوب» را بدهد، نه حذفِ قله ──
const after = await getForecast(URL_, 6, { translate: false });
check("قله حذف نشد (داده موجود است)", !!after.data, `ok=${after.ok} stale=${after.stale}`);
check("پاسخ با موفقیت برگشت", after.ok === true);
check("به‌عنوان کهنه علامت خورد", after.stale === true);
check("روزها کامل‌اند", (after.data?.days.length ?? 0) >= 5, `days=${after.data?.days.length}`);
check("برچسب فارسی سالم است", after.data?.days[0]?.label === "یکشنبه", `label=${after.data?.days[0]?.label}`);
check("بازه‌های فارسی سالم‌اند", after.data?.days[0]?.periods[0]?.periodFa === "ظهر", `periodFa=${after.data?.days[0]?.periods[0]?.periodFa}`);

console.log(`\n${failures === 0 ? "ALL PASS" : failures + " FAILURES"}`);
process.exit(failures === 0 ? 0 : 1);
