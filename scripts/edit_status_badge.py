#!/usr/bin/env python3
"""StatusBadge: افزودن حالت solid (رنگ توپُر برای هیروی روی عکس) + حذف سایه متن.

- لیبل‌های وضعیت در هیرو (در حال ثبت‌نام، تکمیل ظرفیت و …) پس‌زمینهٔ tint کم‌کنتراست
  دارند و سایهٔ متنِ به‌ارث‌رسیده از .atlas-hero-text زیر متن‌شان می‌افتد.
- حالت solid: پس‌زمینهٔ توپُر + متن پرکنتراست + [text-shadow:none].
- حالت پیش‌فرض (tint) برای کارت‌های روی زمینهٔ روشن دست‌نخورده می‌ماند.
"""
PATH = "src/components/site/ui-bits.tsx"

with open(PATH, encoding="utf-8", newline="") as f:
    content = f.read()

NL = "\r\n" if "\r\n" in content else "\n"

old = NL.join([
    "export function StatusBadge({ status, className }: { status: string; className?: string }) {",
    "  return (",
    '    <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold h-6", statusColor(status), className)}>',
    "      {status}",
    "    </span>",
    "  );",
    "}",
])

new = NL.join([
    "/* رنگ‌های توپُر بج وضعیت — برای هیروی روی عکس (درخواست کاربر: متن خواناتر، بدون سایه).",
    "   نسخهٔ tint برای کارت‌های روی زمینهٔ روشن باقی می‌ماند. */",
    "const STATUS_SOLID_COLORS: Record<string, string> = {",
    '  "در حال ثبت\u200cنام": "bg-ok text-white",',
    '  "تکمیل ظرفیت": "bg-bad text-white",',
    '  "در حال اجرا": "bg-lake text-white",',
    '  "به\u200cزودی": "bg-sun text-ink-on-sun",',
    '  "پایان یافته": "bg-white/90 text-smoke border border-line",',
    '  "لغو شده": "bg-bad text-white",',
    "};",
    "",
    "export function StatusBadge({",
    "  status,",
    "  className,",
    "  solid = false,",
    "}: {",
    "  status: string;",
    "  className?: string;",
    "  /** پس\u200cزمینهٔ توپُر پرکنتراست — برای هیروی روی عکس؛ پیش\u200cفرض tint می\u200cماند */",
    "  solid?: boolean;",
    "}) {",
    "  return (",
    "    <span",
    "      className={cn(",
    '        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold h-6 [text-shadow:none]",',
    "        solid ? (STATUS_SOLID_COLORS[status] ?? \"bg-smoke text-white\") : statusColor(status),",
    "        className",
    "      )}",
    "    >",
    "      {status}",
    "    </span>",
    "  );",
    "}",
])

assert content.count(old) == 1, f"StatusBadge anchor not found uniquely: {content.count(old)}"
content = content.replace(old, new)

with open(PATH, "w", encoding="utf-8", newline="") as f:
    f.write(content)

print("OK — StatusBadge solid variant added")
