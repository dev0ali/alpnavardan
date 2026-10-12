"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { History, RefreshCw } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { adminApi } from "@/components/admin/api";

interface AuditRow {
  id: string;
  actor: string;
  action: string;
  entity: string;
  entityId: string;
  detail: string;
  createdAt: string;
}

const ACTION_STYLE: Record<string, { label: string; cls: string }> = {
  create: { label: "ایجاد", cls: "bg-ok-tint text-ok" },
  update: { label: "ویرایش", cls: "bg-warn-tint text-warn" },
  delete: { label: "حذف", cls: "bg-bad-tint text-bad" },
  login: { label: "ورود", cls: "bg-forest-tint text-forest-ink" },
};

const ENTITY_FILTERS = ["", "برنامه", "محتوا", "گزارش سفر", "عضو تیم", "تصویر گالری", "نظرسنجی", "تنظیمات"];

/** گزارش فعالیت‌ها — read-only audit trail of every admin mutation. */
export function AuditSection() {
  const [entity, setEntity] = useState("");
  const { data, isPending, isFetching, refetch } = useQuery({
    queryKey: ["admin-audit", entity],
    queryFn: () =>
      adminApi<{ items: AuditRow[] }>(
        `/api/admin/audit?take=300${entity ? `&entity=${encodeURIComponent(entity)}` : ""}`
      ),
    placeholderData: (prev) => prev,
  });
  const rows = Array.isArray(data?.items) ? data.items : [];
  const loading = isPending || isFetching;

  const fmt = useMemo(
    () => new Intl.DateTimeFormat("fa-IR", { dateStyle: "short", timeStyle: "short" }),
    []
  );

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="flex items-center gap-2 text-base">
          <History className="size-4.5 text-forest" />
          گزارش فعالیت‌های مدیران
        </CardTitle>
        <div className="flex items-center gap-2">
          <Select value={entity || "all"} onValueChange={(v) => setEntity(v === "all" ? "" : v)}>
            <SelectTrigger className="h-9 w-44 text-xs">
              <SelectValue placeholder="همه بخش‌ها" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">همه بخش‌ها</SelectItem>
              {ENTITY_FILTERS.filter(Boolean).map((e) => (
                <SelectItem key={e} value={e}>
                  {e}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" size="sm" onClick={() => void refetch()} className="gap-1.5">
            <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
            بروزرسانی
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <p className="py-10 text-center text-sm text-smoke">در حال بارگذاری…</p>
        ) : rows.length === 0 ? (
          <p className="py-10 text-center text-sm text-smoke">هنوز فعالیتی ثبت نشده است.</p>
        ) : (
          <div className="max-h-[560px] overflow-y-auto scrollbar-slim">
            <table className="w-full text-right text-sm">
              <thead className="sticky top-0 bg-card text-[11px] text-smoke">
                <tr className="border-b border-line">
                  <th className="px-2 py-2.5 font-bold">زمان</th>
                  <th className="px-2 py-2.5 font-bold">عملیات</th>
                  <th className="px-2 py-2.5 font-bold">بخش</th>
                  <th className="px-2 py-2.5 font-bold">شرح</th>
                  <th className="px-2 py-2.5 font-bold">کاربر</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const st = ACTION_STYLE[r.action] ?? { label: r.action, cls: "bg-forest-tint text-forest-ink" };
                  return (
                    <tr key={r.id} className="border-b border-line/60 last:border-0 hover:bg-sand/50">
                      <td className="whitespace-nowrap px-2 py-2.5 text-xs text-smoke tabular-fa" dir="ltr">
                        {fmt.format(new Date(r.createdAt))}
                      </td>
                      <td className="px-2 py-2.5">
                        <Badge className={`border-0 ${st.cls}`} variant="secondary">
                          {st.label}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5 text-xs font-bold text-forest-ink">{r.entity}</td>
                      <td className="max-w-[380px] truncate px-2 py-2.5 text-xs text-smoke" title={r.detail}>
                        {r.detail || r.entityId}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5 text-xs">{r.actor}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
