"use client";

import { useState } from "react";
import { Gauge } from "lucide-react";
import {
  Field,
  NumField,
  SectionCard,
  TextField,
  useExclusiveOpen,
} from "@/components/admin/admin-ui";
import { ColorField } from "@/components/admin/color-field";
import { toFa } from "@/lib/fa";
import type { HomeStatsConfig } from "@/lib/home-config";
import { STAT_ICONS, statIcon } from "@/lib/stats-icons";
import { cn } from "@/lib/utils";

/* ── ویرایشگر نوار شمارنده — ۴ آیتم ثابت (متن + شماره + آیکون) + رنگ متن و پس‌زمینه.
      کنترل‌شده (مثل SectionsManager): تغییرها فقط در state والد می‌نشینند و
      با دکمهٔ «ذخیره تغییرات» پایین صفحه در سایت اعمال می‌شوند. ── */

export function StatsManager({
  value,
  onChange,
}: {
  value: HomeStatsConfig;
  onChange: (s: HomeStatsConfig) => void;
}) {
  const [iconOpen, setIconOpen] = useState<number | null>(null);
  const [open, setOpen] = useExclusiveOpen("site-customize");

  const setItem = (i: number, patch: Partial<HomeStatsConfig["items"][number]>) =>
    onChange({ ...value, items: value.items.map((it, j) => (j === i ? { ...it, ...patch } : it)) });

  return (
    <SectionCard
      title="ویرایش نوار شمارنده"
      desc="متن، شماره و آیکون هر ۴ آیتم شمارنده + رنگ متن و پس‌زمینه — تغییرها با «ذخیره تغییرات» پایین صفحه در سایت اعمال می‌شوند."
      icon={Gauge}
      onHeaderToggle={() => setOpen((v) => !v)}
      headerExpanded={open}
    >
      <div className={cn("grid transition-all duration-300", open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")}>
        <div className="overflow-hidden">
          <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
            {value.items.map((it, i) => {
              const Icon = statIcon(it.icon);
              return (
                <div key={i} className="rounded-xl border border-line bg-card p-2">
                  <div className="mb-1.5 flex items-center justify-between gap-1.5">
                    <span className="grid size-6 shrink-0 place-items-center rounded-lg bg-forest-tint text-[11px] font-extrabold text-forest-ink">
                      {toFa(i + 1)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setIconOpen(iconOpen === i ? null : i)}
                      aria-expanded={iconOpen === i}
                      aria-label={`آیکون آیتم ${toFa(i + 1)}`}
                      title="انتخاب آیکون"
                      className={cn(
                        "grid size-8 shrink-0 place-items-center rounded-lg border transition-colors",
                        iconOpen === i ? "border-forest bg-forest-tint/50" : "border-line bg-card hover:border-forest/40"
                      )}
                    >
                      <Icon className="size-4 text-forest-ink" />
                    </button>
                  </div>
                  <TextField label="متن" value={it.label} onChange={(v) => setItem(i, { label: v })} placeholder="مثلاً صعود موفق" />
                  <div className="mt-1.5">
                    <NumField label="شماره" value={it.value} onChange={(v) => setItem(i, { value: v })} />
                  </div>
                  {iconOpen === i && (
                    <div className="mt-1.5 grid grid-cols-4 gap-1 rounded-lg border border-line bg-sand/60 p-1.5">
                      {STAT_ICONS.map(({ key, label, Icon: Opt }) => {
                        const on = it.icon === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => {
                              setItem(i, { icon: key });
                              setIconOpen(null);
                            }}
                            aria-pressed={on}
                            title={label}
                            className={cn(
                              "grid place-items-center rounded-md border p-1.5 transition-colors",
                              on ? "border-forest bg-forest text-white" : "border-line bg-card text-smoke hover:border-forest/40"
                            )}
                          >
                            <Opt className="size-4" />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <ColorField label="رنگ متن" value={value.textColor} onChange={(v) => onChange({ ...value, textColor: v })} fallback="#ffffff" hint="خالی = سفید پیش‌فرض." />
            <ColorField label="رنگ پس‌زمینه" value={value.background} onChange={(v) => onChange({ ...value, background: v })} fallback="#2d5016" hint="خالی = گرادیان سبز پیش‌فرض." />
          </div>

          {/* پیش‌نمایش زنده */}
          <div
            className={cn(
              "mt-2 grid grid-cols-2 gap-2 rounded-2xl p-4 lg:grid-cols-4",
              !value.background && "bg-gradient-to-l from-forest-dark via-forest-deep to-forest"
            )}
            style={value.background ? { background: value.background } : undefined}
          >
              {value.items.map((it, i) => {
                const Icon = statIcon(it.icon);
                return (
                  <div key={i} className="flex items-center justify-center gap-2.5 rounded-xl px-2 py-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-white/10">
                      <Icon className="size-4.5" style={{ color: value.textColor || "#ffffff" }} />
                    </span>
                    <span className="flex flex-col">
                      <span className="text-xl font-extrabold leading-none tabular-fa" style={{ color: value.textColor || "#ffffff" }}>
                        {toFa(it.value)}+
                      </span>
                      <span className="mt-1.5 text-[11px]" style={{ color: value.textColor || "#ffffff" }}>
                        {it.label || "—"}
                      </span>
                    </span>
                  </div>
                );
              })}
          </div>
        </div>
      </div>
    </SectionCard>
  );
}
