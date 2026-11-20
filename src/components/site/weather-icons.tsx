"use client";

/**
 * آیکون‌های وضعیت هواشناسی دقیق — کاملاً داخلی (SVG از lucide-react) و بدون
 * هیچ درخواست تصویری به سرور mountain-forecast. کلیدها خروجی نرمال ماژول
 * src/lib/mountain-forecast.ts هستند؛ بازه‌های شبانه با ماه نمایش داده می‌شوند.
 */
import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudHail,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudRainWind,
  CloudSnow,
  CloudSun,
  Moon,
  Sun,
  type LucideIcon,
} from "lucide-react";

const DAY_ICONS: Record<string, LucideIcon> = {
  clear: Sun,
  "partly-cloudy": CloudSun,
  cloudy: Cloud,
  overcast: Cloud,
  fog: CloudFog,
  drizzle: CloudDrizzle,
  "rain-showers": CloudRain,
  rain: CloudRain,
  "heavy-rain": CloudRainWind,
  "sleet-showers": CloudHail,
  sleet: CloudHail,
  "snow-showers": CloudSnow,
  snow: CloudSnow,
  // «برف سنگین» هم با ابرِ برفی — آیکون برفِ تنها (❄ Snowflake) حذف شد؛
  // شبیه علامت «یخ‌زدگی» بود و کاربر آن را وضعیتی نادرست می‌دید.
  "heavy-snow": CloudSnow,
  thunder: CloudLightning,
};

const NIGHT_ICONS: Record<string, LucideIcon> = {
  clear: Moon,
  "partly-cloudy": CloudMoon,
};

/**
 * نیمه‌ابری روز — دو رنگ: خورشید زرد (text-sun)، ابر به رنگ والد.
 * خواستهٔ کاربر: «بخش خورشیدش رو زرد رنگ کن (ابرش همین رنگی بمونه)».
 * هندسه همان آیکون CloudSun لوسید است (v0.525) — فقط دو گروه رنگی شده.
 */
function CloudSunTwoTone({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {/* خورشید — پرتوها + کمان دایره، زرد برند */}
      <g className="text-sun">
        <path d="M12 2v2" />
        <path d="m4.93 4.93 1.41 1.41" />
        <path d="M20 12h2" />
        <path d="m19.07 4.93-1.41 1.41" />
        <path d="M15.947 12.65a4 4 0 0 0-5.925-4.128" />
      </g>
      {/* ابر — رنگ والد (مثل قبل) */}
      <path d="M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6Z" />
    </svg>
  );
}

/** آیکون وضعیت با پشتیبانی روز/شب — کلید ناشناخته → ابر (پیش‌فرض امن). */
export function MfWeatherIcon({
  cond,
  isNight = false,
  className,
}: {
  cond: string;
  isNight?: boolean;
  className?: string;
}) {
  if (!isNight && cond === "partly-cloudy") {
    return <CloudSunTwoTone className={className} />;
  }
  const Icon = (isNight ? NIGHT_ICONS[cond] : undefined) ?? DAY_ICONS[cond] ?? Cloud;
  return <Icon className={className} aria-hidden="true" />;
}
