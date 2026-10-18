"use client";

import {
  Award,
  Backpack,
  Camera,
  Compass,
  Flag,
  Flame,
  MapPin,
  Mountain,
  Route,
  Star,
  Tent,
  Users,
  type LucideIcon,
} from "lucide-react";

/** کلیدهای مجاز آیکون نوار شمارنده — در Setting خانه به‌صورت رشته ذخیره می‌شود. */
export const STAT_ICON_KEYS = [
  "flag",
  "mountain",
  "users",
  "award",
  "tent",
  "compass",
  "route",
  "pin",
  "camera",
  "star",
  "flame",
  "backpack",
] as const;

export type StatIconKey = (typeof STAT_ICON_KEYS)[number];

export const STAT_ICONS: { key: StatIconKey; label: string; Icon: LucideIcon }[] = [
  { key: "flag", label: "پرچم", Icon: Flag },
  { key: "mountain", label: "قله", Icon: Mountain },
  { key: "users", label: "اعضا", Icon: Users },
  { key: "award", label: "مدال", Icon: Award },
  { key: "tent", label: "چادر", Icon: Tent },
  { key: "compass", label: "قطب‌نما", Icon: Compass },
  { key: "route", label: "مسیر", Icon: Route },
  { key: "pin", label: "موقعیت", Icon: MapPin },
  { key: "camera", label: "دوربین", Icon: Camera },
  { key: "star", label: "ستاره", Icon: Star },
  { key: "flame", label: "آتش", Icon: Flame },
  { key: "backpack", label: "کوله‌پشتی", Icon: Backpack },
];

/** کامپوننت آیکون از روی کلید ذخیره‌شده — کلید نامعتبر = قله. */
export function statIcon(key: string): LucideIcon {
  return STAT_ICONS.find((s) => s.key === key)?.Icon ?? Mountain;
}
