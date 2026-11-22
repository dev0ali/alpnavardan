"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  BarChart3,
  CloudSun,
  Eye,
  History,
  LogIn,
  Mail,
  MessageSquare,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { adminApi } from "@/components/admin/api";
import {
  AuthLogTab,
  EmailLogTab,
  SmsLogTab,
  WeatherLogTab,
} from "@/components/views/admin/sections/logs";
import { VisitsTab } from "@/components/views/admin/sections/visits-tab";

/**
 * گزارش فعالیت‌ها — تاریخچه فعالیت‌ها و بازدیدهای سایت در ۶ تب:
 * فعالیت‌های مدیران، پیامک‌ها، ایمیل‌ها، هواشناسی کوهستان،
 * ورود/ثبت‌نام و بازدیدهای سایت.
 */

type AuditTab = "visits" | "activity" | "sms" | "email" | "weather" | "auth";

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
  export: { label: "خروجی", cls: "bg-lake-tint text-lake" },
};

const ENTITY_FILTERS = ["", "برنامه", "محتوا", "گزارش سفر", "عضو تیم", "تصویر گالری", "نظرسنجی", "تنظیمات", "سفارشی‌سازی سایت"];

const TABS: { key: AuditTab; label: string; icon: typeof History }[] = [
  { key: "visits", label: "بازدیدهای سایت", icon: BarChart3 },
  { key: "activity", label: "فعالیت‌های مدیران", icon: History },
  { key: "sms", label: "پیامک‌ها", icon: MessageSquare },
  { key: "email", label: "ایمیل‌ها", icon: Mail },
  { key: "weather", label: "هواشناسی کوهستان", icon: CloudSun },
  { key: "auth", label: "ورود و ثبت‌نام", icon: LogIn },
];

/** تب فعالیت‌ها — همان جدول همیشگی عملیات مدیران */
function ActivityTab() {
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
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12px] text-smoke">تاریخچه عملیات مدیران در بخش‌های مختلف پنل.</p>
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
            <History className={`size-4 ${loading ? "animate-spin" : ""}`} />
            بروزرسانی
          </Button>
        </div>
      </div>
      {loading && rows.length === 0 ? (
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
    </div>
  );
}

/** گزارش فعالیت‌ها — تاریخچه فعالیت‌ها و بازدیدهای سایت (۶ تب؛ بازدیدها اول — خواستهٔ کاربر). */
export function AuditSection() {
  const [tab, setTab] = useState<AuditTab>("visits");
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="flex items-center gap-2 text-base">
          <Activity className="size-4.5 text-forest" />
          گزارش فعالیت‌ها
        </CardTitle>
        <span className="hidden items-center gap-1.5 text-[11px] text-smoke sm:flex">
          <Eye className="size-3.5" />
          تاریخچه فعالیت‌ها و بازدیدهای سایت
        </span>
      </CardHeader>
      <CardContent>
        <Tabs value={tab} onValueChange={(v) => setTab(v as AuditTab)} dir="rtl" className="gap-4">
          <div className="no-scrollbar overflow-x-auto pb-0.5">
            <TabsList className="h-auto w-max max-w-none gap-1 bg-sand/70 p-1">
              {TABS.map(({ key, label, icon: Icon }) => (
                <TabsTrigger
                  key={key}
                  value={key}
                  className="gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-bold data-[state=active]:bg-card data-[state=active]:text-forest-ink data-[state=active]:shadow-sm"
                >
                  <Icon className="size-3.5" />
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
          <TabsContent value="visits" className="mt-0">
            <div className="ap-visits-preserve">
              <VisitsTab />
            </div>
          </TabsContent>
          <TabsContent value="activity" className="mt-0">
            <ActivityTab />
          </TabsContent>
          <TabsContent value="sms" className="mt-0">
            <SmsLogTab />
          </TabsContent>
          <TabsContent value="email" className="mt-0">
            <EmailLogTab />
          </TabsContent>
          <TabsContent value="weather" className="mt-0">
            <WeatherLogTab />
          </TabsContent>
          <TabsContent value="auth" className="mt-0">
            <AuthLogTab />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
