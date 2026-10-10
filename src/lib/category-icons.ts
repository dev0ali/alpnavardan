/**
 * نقشهٔ نام آیکونِ ثبت‌شدهٔ پنل → کامپوننت lucide — client-safe.
 * نام‌های پشتهبانی‌شده همین‌هاست؛ نام ناشناخته = بدون آیکون.
 */
import {
  Mountain,
  Footprints,
  Leaf,
  GraduationCap,
  CalendarDays,
  BookOpen,
  Smile,
  Camera,
  Compass,
  Tent,
  Backpack,
  Flag,
  MapPin,
  Route,
  type LucideIcon,
} from "lucide-react";

export const ICON_MAP: Record<string, LucideIcon> = {
  Mountain,
  Footprints,
  Leaf,
  GraduationCap,
  CalendarDays,
  BookOpen,
  Smile,
  Camera,
  Compass,
  Tent,
  Backpack,
  Flag,
  MapPin,
  Route,
};

export function iconFor(name: string | undefined | null): LucideIcon | undefined {
  return name ? ICON_MAP[name] : undefined;
}
