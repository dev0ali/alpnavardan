/**
 * نقشهٔ نام آیکونِ ثبت‌شدهٔ پنل → کامپوننت lucide — client-safe.
 * نام‌های پشتیبانی‌شده همین‌هاست؛ نام ناشناخته = بدون آیکون.
 */
import {
  Activity,
  Backpack,
  BookOpen,
  CalendarDays,
  Camera,
  Compass,
  Flag,
  Footprints,
  GraduationCap,
  Image as ImageIcon,
  Leaf,
  MapPin,
  Mountain,
  Route,
  ShieldCheck,
  Smile,
  Snowflake,
  Sparkles,
  Sun,
  Sunrise,
  Tent,
  Trees,
  type LucideIcon,
} from "lucide-react";

export const ICON_MAP: Record<string, LucideIcon> = {
  Activity,
  Backpack,
  BookOpen,
  CalendarDays,
  Camera,
  Compass,
  Flag,
  Footprints,
  GraduationCap,
  Image: ImageIcon,
  Leaf,
  MapPin,
  Mountain,
  Route,
  ShieldCheck,
  Smile,
  Snowflake,
  Sparkles,
  Sun,
  Sunrise,
  Tent,
  Trees,
};

export function iconFor(name: string | undefined | null): LucideIcon | undefined {
  return name ? ICON_MAP[name] : undefined;
}
