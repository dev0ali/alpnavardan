"use client";

import { useQuery } from "@tanstack/react-query";
import {
  PROGRAM_CATEGORY_DEFAULTS,
  SHARED_CATEGORY_DEFAULTS,
  type ManagedCategory,
} from "@/lib/category-registry";

/** آیکون‌های پیش‌فرض برای دسته‌های بیرون از رجیستری ذخیره‌شده (رجیستری خالی اولیه). */
const FALLBACK_CATEGORIES: ManagedCategory[] = [
  ...SHARED_CATEGORY_DEFAULTS,
  ...PROGRAM_CATEGORY_DEFAULTS,
];

/**
 * رجیستری مشترک دسته‌بندی برنامه‌ها و گزارش‌ها برای کارت‌ها —
 * برنامه‌ها و گزارش‌ها دقیقاً یک فهرست مشترک دارند (کلید tripCategories)؛
 * یک کوئری سبک با کش ۵ دقیقه‌ای که همهٔ کارت‌ها از آن می‌خوانند.
 */
export function useTripCategories(): ManagedCategory[] {
  const { data } = useQuery({
    queryKey: ["tripCategories", "registry"],
    queryFn: () =>
      fetch("/api/categories/programs").then(
        (r) => r.json() as Promise<{ categories: ManagedCategory[] }>
      ),
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
  });
  return data?.categories ?? [];
}

/** نام آیکون lucide ثبت‌شده برای دسته — خالی = بدون آیکون. */
export function tripCategoryIconName(
  name: string | undefined | null,
  registry: ManagedCategory[]
): string {
  const n = (name ?? "").trim();
  if (!n) return "";
  return (
    registry.find((c) => c.name === n)?.icon ??
    FALLBACK_CATEGORIES.find((c) => c.name === n)?.icon ??
    ""
  );
}

/** دستهٔ طبیعت‌گردی — سلّول متای کارت به‌جای ارتفاع قله، برگ سبز می‌گیرد. */
export function isNatureCategory(name: string | undefined | null, iconName?: string): boolean {
  if ((name ?? "").includes("طبیعت")) return true;
  return iconName === "Leaf";
}
