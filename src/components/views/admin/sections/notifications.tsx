"use client";

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Eye,
  EyeOff,
  Inbox,
  Loader2,
  Megaphone,
  Send,
  SlidersHorizontal,
  UserRound,
  UsersRound,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AdminLoading, AdminPager, EmptyHint, Field, SectionCard } from "@/components/admin/admin-ui";
import { adminApi } from "@/components/admin/api";
import { NotifyChannelsBox } from "@/components/admin/notify-channels";
import { cn } from "@/lib/utils";
import { toFa } from "@/lib/fa";
import { smsCharCount, smsParts } from "@/lib/notify-shared";
import { previewSrc } from "@/lib/media-preview";

/**
 * بخش «اعلان‌ها» پنل — ارسال پیام مدیر به کاربران + باکس «پیام‌های ارسالی».
 *
 * مخاطب‌ها (خواستهٔ کاربر — دیگر «همهٔ اعضا/همهٔ کاربران» تکراری نیست):
 *  ۱) همهٔ کاربران
 *  ۲) اعضای ویژهٔ سایت (ادمین + ویرایشگر + عضو ویژه)
 *  ۳) انتخاب مخاطب — انتخاب یک یا چند کاربر از لیست (مثل مسئول گروه در
 *     ایجاد برنامه)؛ پیام فقط برای همان افراد می‌نشیند.
 *
 * باکس «پیام‌های ارسالی» (خواستهٔ کاربر):
 *  - دو باکس این بخش کشویی‌اند و پیش‌فرض بسته‌اند.
 *  - هر پیام فقط «یک خط» از متن را نشان می‌دهد؛ با علامت چشم، متن کامل باز می‌شود.
 *  - مخاطب هر پیام مشخص است (همه / اعضای ویژه / نام مخاطبان شخصی).
 *  - پیام خوش‌آمدگوییِ خودکار تازه‌وردها هم همین‌جا فهرست می‌شود.
 *  - ادمین می‌تواند پیام‌های ارسال‌شده را پاک کند (از صندوق همهٔ مخاطبان).
 *  - ۶ پیام در هر صفحه؛ شمارهٔ صفحه همیشه دیده می‌شود (حتی وقتی کمتر از ۶ تا است).
 */

/** «۵ دقیقه پیش» — زمان نسبی فارسی. */
function timeAgoFa(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return "";
  const min = Math.floor(ms / 60_000);
  if (min < 1) return "همین حالا";
  if (min < 60) return `${toFa(min)} دقیقه پیش`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${toFa(h)} ساعت پیش`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${toFa(d)} روز پیش`;
  return new Date(iso).toLocaleDateString("fa-IR");
}

type Audience = "all" | "specials" | "users";

interface BroadcastRow {
  id: string;
  audience: string;
  memberId: string;
  title: string;
  body: string;
  link: string;
  delivery: string;
  actor: string;
  createdAt: string;
  /** نام مخاطبان پیام شخصی (user/users) — برای broadcast خالی است */
  recipients: string[];
}

/** هر صفحه ۶ پیام — پیام هفتم به صفحهٔ بعد می‌رود (خواستهٔ کاربر). */
const SENT_PAGE_SIZE = 6;

/** پیش‌فرض کانال‌های باکس ارسال — از نوع «پیام دستی مدیر» در باکس «نوع ارسال پیام‌ها». */
function useBroadcastDefaults() {
  const { data } = useQuery({
    queryKey: ["notify-channels"],
    queryFn: () =>
      adminApi<{
        ok: boolean;
        types: { key: string; channels: { email: boolean; sms: boolean } }[];
      }>("/api/admin/notify-channels"),
    retry: false,
    select: (d) => (d && Array.isArray(d.types) ? d : undefined),
  });
  const t = data?.types.find((x) => x.key === "admin-broadcast");
  return { email: t?.channels?.email ?? false, sms: t?.channels?.sms ?? false };
}

/** برچسب مخاطب در فهرست پیام‌های ارسالی. */
function audienceBadge(b: BroadcastRow): string {
  if (b.audience === "specials") return "اعضای ویژه";
  if (b.audience === "users") return `شخصی (${toFa(b.recipients.length || b.memberId.split(",").filter(Boolean).length)})`;
  if (b.audience === "user") return "شخصی";
  return "همهٔ کاربران";
}

interface MemberOption {
  id: string;
  name: string;
  avatar: string;
}

export function NotificationsSection() {
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [link, setLink] = useState("");
  const [audience, setAudience] = useState<Audience>("all");
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const defaults = useBroadcastDefaults();
  const [sendEmail, setSendEmail] = useState<boolean | null>(null); // null = پیش‌فرض تنظیمات
  const [sendSms, setSendSms] = useState<boolean | null>(null);
  const [smsText, setSmsText] = useState("");
  const [sending, setSending] = useState(false);

  const emailOn = sendEmail ?? defaults.email;
  const smsOn = sendSms ?? defaults.sms;

  /* باکس پیام‌های ارسالی — صفحه‌بندی سمت سرور + باز/بستهٔ متن هر پیام با چشم */
  const [sentPage, setSentPage] = useState(0);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const { data: sent, isPending: sentPending } = useQuery({
    queryKey: ["admin-notifications-broadcasts", sentPage, SENT_PAGE_SIZE],
    queryFn: () =>
      adminApi<{ ok: boolean; items: BroadcastRow[]; total: number }>(
        `/api/admin/notifications?broadcasts=1&limit=${SENT_PAGE_SIZE}&offset=${sentPage * SENT_PAGE_SIZE}`
      ),
    placeholderData: (prev) => prev,
  });

  const sentItems = sent?.items ?? [];
  const sentTotal = sent?.total ?? 0;
  const sentPageCount = Math.max(1, Math.ceil(sentTotal / SENT_PAGE_SIZE));
  const safePage = Math.min(sentPage, sentPageCount - 1);

  /* اعضای گروه — مخاطبان شخصی از همین لیست انتخاب می‌شوند (مثل مسئول گروه در ایجاد برنامه) */
  const { data: membersData } = useQuery({
    queryKey: ["admin-members", "notify-recipients"],
    queryFn: () => adminApi<{ items: { id: string; fullName: string; avatar: string }[] }>("/api/admin/users"),
  });
  const memberOptions: MemberOption[] = useMemo(
    () =>
      (membersData?.items ?? [])
        .filter((m) => m.fullName?.trim())
        .map((m) => ({ id: m.id, name: m.fullName, avatar: m.avatar ?? "" })),
    [membersData]
  );
  const memberById = useMemo(() => new Map(memberOptions.map((m) => [m.id, m])), [memberOptions]);
  const selectedMembers = memberIds.map((id) => memberById.get(id)).filter((m): m is MemberOption => !!m);
  const pickableMembers = memberOptions.filter((m) => !memberIds.includes(m.id));

  const pickAudience = (v: string) => {
    setAudience(v === "specials" ? "specials" : v === "users" ? "users" : "all");
    if (v !== "users") setMemberIds([]);
  };

  const send = async () => {
    if (!title.trim() || !body.trim()) {
      toast.error("عنوان و متن پیام الزامی است.");
      return;
    }
    if (audience === "users" && memberIds.length === 0) {
      toast.error("برای مخاطب شخصی، دست‌کم یک کاربر انتخاب کنید.");
      return;
    }
    if (smsOn && !smsText.trim()) {
      toast.error("متن پیامک را بنویسید یا گزینهٔ پیامک را خاموش کنید.");
      return;
    }
    if (sending) return;
    setSending(true);
    const res = await adminApi<{
      ok: boolean;
      email?: { tried: number; sent: number; failed: number; skipped: number } | null;
      sms?: { tried: number; sent: number; failed: number; skipped: number } | null;
    }>("/api/admin/notifications", {
      method: "POST",
      body: { title, body, link, audience, memberIds, sendEmail: emailOn, sendSms: smsOn, smsText },
    });
    setSending(false);
    if (res?.ok) {
      const parts: string[] = [];
      if (res.email) parts.push(`ایمیل: ${toFa(res.email.sent)} از ${toFa(res.email.tried)}`);
      if (res.sms) parts.push(`پیامک: ${toFa(res.sms.sent)} از ${toFa(res.sms.tried)}`);
      toast.success("پیام ارسال شد.", {
        description: parts.length > 0
          ? parts.join(" — ")
          : audience === "users"
            ? `در صندوق اعلانات ${toFa(memberIds.length)} مخاطب انتخابی نشسته شد.`
            : "در صندوق اعلانات کاربران نشسته شد.",
      });
      setTitle("");
      setBody("");
      setLink("");
      setMemberIds([]);
      setSmsText("");
      setSendEmail(null);
      setSendSms(null);
      setSentPage(0);
      void qc.invalidateQueries({ queryKey: ["admin-notifications-broadcasts"] });
      void qc.invalidateQueries({ queryKey: ["notifications"] });
    }
  };

  /** حذف پیام ارسالی — از صندوق اعلانات همهٔ مخاطبانش پاک می‌شود. */
  const removeBroadcast = async (id: string) => {
    const ok = window.confirm("این پیام از صندوق اعلانات همهٔ مخاطبانش پاک می‌شود. مطمئن هستید؟");
    if (!ok || deletingId) return;
    setDeletingId(id);
    const res = await adminApi<{ ok: boolean; deleted?: number }>("/api/admin/notifications", {
      method: "DELETE",
      body: { id },
    });
    setDeletingId(null);
    if (res?.ok) {
      toast.success("پیام حذف شد.", { description: "پیام از صندوق اعلانات مخاطبان هم پاک شد." });
      if (expandedId === id) setExpandedId(null);
      // اگر آخرین ردیفِ این صفحه (غیر از صفحهٔ ۱) حذف شد، یک صفحه عقب برو
      if (sentItems.length === 1 && sentPage > 0) setSentPage(sentPage - 1);
      void qc.invalidateQueries({ queryKey: ["admin-notifications-broadcasts"] });
      void qc.invalidateQueries({ queryKey: ["notifications"] });
    }
  };

  const emailHint =
    audience === "specials"
      ? "ایمیل فقط برای اعضای ویژهٔ دارای ایمیل ارسال می‌شود (اگر SMTP فعال باشد)."
      : audience === "users"
        ? "ایمیل فقط برای مخاطبان انتخاب‌شده ارسال می‌شود (اگر SMTP فعال باشد)."
        : "فقط اگر SMTP در «ایمیل و SMS» فعال باشد ارسال می‌شود.";
  const smsHint =
    audience === "users"
      ? "پیامک فقط برای مخاطبان انتخاب‌شدهٔ دارای موبایل ارسال می‌شود (اگر پنل پیامک فعال باشد)."
      : "فقط اگر پنل پیامک در «ایمیل و SMS» فعال باشد ارسال می‌شود.";

  return (
    <div className="ap-customize space-y-4">
      {/* کارت سفید بیرونی + هدر — همان چیدمان «سفارشی‌سازی سایت» (خواستهٔ کاربر) */}
      <div className="rounded-2xl border border-line bg-card shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-5">
          <div>
            <p className="text-sm font-extrabold text-forest-ink">اعلان‌ها و اطلاع‌رسانی سایت</p>
            <p className="mt-0.5 text-[11px] text-smoke">
              پیام به کاربران، نوع ارسال اعلان‌ها و پیام‌های ارسال‌شده — هر باکس را باز کنید تا تنظیماتش را ببینید.
            </p>
          </div>
        </div>
        <div className="space-y-3 p-4 sm:p-5">
      <SectionCard
        title="ارسال پیام به کاربران"
        desc="پیام در صندوق اعلانات (زنگولهٔ هدر) کاربران می‌نشیند؛ مخاطب می‌تواند همه، اعضای ویژهٔ سایت یا کاربران مشخصی باشد که انتخاب می‌کنید."
        icon={Megaphone}
        collapsible
        exclusiveGroup="notifications"
      >
        <div className="space-y-3">
          <Field label="عنوان">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="مثلاً: تغییر ساعت جلسهٔ هفتگی" maxLength={160} />
          </Field>
          <Field label="متن پیام">
            <Textarea rows={4} value={body} onChange={(e) => setBody(e.target.value)} placeholder="متن پیام به کاربران…" />
          </Field>
          <Field label="لینک (اختیاری)" hint="مسیر داخلی سایت — مثل /programs/damavand-south؛ با کلیک روی اعلان باز می‌شود.">
            <Input dir="ltr" className="text-left" value={link} onChange={(e) => setLink(e.target.value)} placeholder="/programs/…" />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="مخاطب" hint="اعضای ویژهٔ سایت = مدیران، ویرایشگرها و اعضای ویژه.">
              <Select dir="rtl" value={audience} onValueChange={pickAudience}>
                <SelectTrigger className="h-10 bg-card">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">همهٔ کاربران</SelectItem>
                  <SelectItem value="specials">اعضای ویژهٔ سایت</SelectItem>
                  <SelectItem value="users">انتخاب مخاطب…</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-card px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="text-[12.5px] font-bold text-forest-ink">همراه با ایمیل</p>
                <p className="mt-0.5 text-[10.5px] leading-4 text-smoke">{emailHint}</p>
              </div>
              <Switch checked={emailOn} onCheckedChange={(v) => setSendEmail(v)} dir="ltr" />
            </div>
            <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-card px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="text-[12.5px] font-bold text-forest-ink">همراه با پیامک</p>
                <p className="mt-0.5 text-[10.5px] leading-4 text-smoke">{smsHint}</p>
              </div>
              <Switch checked={smsOn} onCheckedChange={(v) => setSendSms(v)} dir="ltr" />
            </div>
          </div>

          {smsOn ? (
            <Field
              label="متن پیامک"
              hint={`بر اساس شمارش ${toFa(smsCharCount(smsText))} نویسه ← ${toFa(smsParts(smsText) || 0)} پیامک (هر پیامک فارسی تا ۷۰ نویسه؛ بیشتر = هر بخش ۶۷ نویسه).`}
            >
              <Textarea rows={2} value={smsText} onChange={(e) => setSmsText(e.target.value)} placeholder="متن کوتاه پیامک به موبایل مخاطبان…" />
            </Field>
          ) : null}

          {audience === "users" && (
            <Field
              label="انتخاب مخاطب"
              hint={`مثل انتخاب مسئول گروه در ایجاد برنامه — پیام فقط برای همین افراد ارسال می‌شود${selectedMembers.length > 0 ? ` (${toFa(selectedMembers.length)} نفر انتخاب شده)` : ""}.`}
            >
              <div className="space-y-2.5 rounded-xl border border-line bg-card p-3">
                <Select dir="rtl" value="__pick__" onValueChange={(v) => { if (v !== "__pick__") setMemberIds((prev) => [...prev, v]); }}>
                  <SelectTrigger className="h-10 bg-card">
                    <SelectValue placeholder={pickableMembers.length > 0 ? "افزودن مخاطب از لیست کاربران…" : "همهٔ کاربران انتخاب شده‌اند"} />
                  </SelectTrigger>
                  <SelectContent className="max-h-64">
                    {pickableMembers.length === 0 ? (
                      <div className="px-3 py-2 text-center text-[11px] text-smoke">کاربر دیگری برای انتخاب نیست.</div>
                    ) : (
                      pickableMembers.map((m) => (
                        <SelectItem key={m.id} value={m.id}>
                          <span className="flex items-center gap-2">
                            {m.avatar ? (
                              <img src={previewSrc(m.avatar)} alt="" className="size-6 rounded-full border border-line object-cover" />
                            ) : (
                              /* کاربر بدون عکس پروفایل — آیکون کاربر */
                              <span className="grid size-6 place-items-center rounded-full bg-forest text-white">
                                <UserRound className="size-3.5" />
                              </span>
                            )}
                            {m.name}
                          </span>
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
                {selectedMembers.length > 0 ? (
                  <ul className="flex flex-wrap gap-2">
                    {selectedMembers.map((m) => (
                      <li
                        key={m.id}
                        className="flex items-center gap-1.5 rounded-full border border-line bg-sand/60 py-1 ps-1 pe-2"
                      >
                        {m.avatar ? (
                          <img src={previewSrc(m.avatar)} alt="" className="size-6 rounded-full border border-line object-cover" />
                        ) : (
                          /* کاربر بدون عکس پروفایل — آیکون کاربر */
                          <span className="grid size-6 place-items-center rounded-full bg-forest text-white">
                            <UserRound className="size-3.5" />
                          </span>
                        )}
                        <span className="max-w-40 truncate text-[11.5px] font-bold text-forest-ink">{m.name}</span>
                        <button
                          type="button"
                          aria-label={`حذف ${m.name} از مخاطبان`}
                          title="حذف از مخاطبان"
                          className="grid size-5 place-items-center rounded-full text-smoke transition-colors hover:bg-bad/10 hover:text-bad"
                          onClick={() => setMemberIds((prev) => prev.filter((id) => id !== m.id))}
                        >
                          <X className="size-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="flex items-center gap-1.5 rounded-lg bg-sand/60 px-3 py-2 text-[11px] leading-5 text-smoke">
                    <UsersRound className="size-4 shrink-0" />
                    هنوز مخاطبی انتخاب نشده — از فهرست بالا کاربران را اضافه کنید.
                  </p>
                )}
              </div>
            </Field>
          )}

          <div className="flex justify-end">
            <Button className="gap-1.5" disabled={sending} onClick={() => void send()}>
              {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              {sending ? "در حال ارسال…" : "ارسال پیام"}
            </Button>
          </div>
        </div>
      </SectionCard>

      {/* نوع ارسال پیام‌ها — کنترل کانال و قالب همهٔ اعلان‌ها (خواستهٔ کاربر) */}
      <SectionCard
        title="نوع ارسال پیام‌ها"
        desc="رفتار همهٔ اعلان‌های سایت — مشخص کنید هر اعلان فقط در صندوق بنشیند یا همراه پیامک/ایمیل/ربات هم ارسال شود؛ قالب متنی هر کدام هم قابل ویرایش است."
        icon={SlidersHorizontal}
        collapsible
        exclusiveGroup="notifications"
      >
        <NotifyChannelsBox />
      </SectionCard>

      <SectionCard
        title="پیام‌های ارسالی"
        desc="آخرین پیام‌های مدیران به کاربران + پیام خوش‌آمدگویی خودکار تازه‌وردها — یک خط از هر پیام؛ با علامت چشم متن کامل باز می‌شود."
        icon={Inbox}
        collapsible
        exclusiveGroup="notifications"
      >
        <div className="space-y-3">
          {sentPending ? (
            <AdminLoading label="در حال بارگذاری پیام‌های ارسالی…" />
          ) : sentItems.length === 0 ? (
            <EmptyHint
              icon={Inbox}
              title="هنوز پیامی ارسال نشده است."
              desc="پیام‌هایی که از باکس بالا بفرستید و پیام خوش‌آمدگویی کاربران تازه‌وارد همین‌جا فهرست می‌شوند."
            />
          ) : (
            <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-card">
              {sentItems.map((b) => {
                let emailInfo = "";
                try {
                  const d = JSON.parse(b.delivery || "{}") as { email?: { sent: number; tried: number; failed: number } };
                  if (d.email) emailInfo = `ایمیل: ${toFa(d.email.sent)}/${toFa(d.email.tried)}`;
                } catch { /* دادهٔ قدیمی */ }
                const isExpanded = expandedId === b.id;
                const isDeleting = deletingId === b.id;
                return (
                  <li key={b.id} className={cn("px-3.5 py-3 transition-colors", isDeleting && "opacity-50")}>
                    <div className="flex items-center gap-2">
                      <p className="min-w-0 flex-1 truncate text-[12.5px] font-bold text-forest-ink">{b.title}</p>
                      <span className={cn(
                        "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold",
                        b.audience === "specials" ? "bg-sun-tint text-sun-deep" :
                        b.audience === "users" || b.audience === "user" ? "bg-lake-tint text-lake" :
                        "bg-sand text-smoke"
                      )}>
                        {audienceBadge(b)}
                      </span>
                      {/* باز/بستهٔ متن کامل پیام — علامت چشم (خواستهٔ کاربر) */}
                      {b.body ? (
                        <button
                          type="button"
                          title={isExpanded ? "بستن متن کامل" : "نمایش متن کامل پیام"}
                          aria-label={isExpanded ? "بستن متن کامل پیام" : "نمایش متن کامل پیام"}
                          aria-expanded={isExpanded}
                          onClick={() => setExpandedId((v) => (v === b.id ? null : b.id))}
                          className="grid size-8 shrink-0 place-items-center rounded-lg text-smoke/70 transition-colors hover:bg-forest-tint hover:text-forest-ink"
                        >
                          {isExpanded ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                        </button>
                      ) : null}
                      {/* حذف پیام ارسالی — از صندوق همهٔ مخاطبان (خواستهٔ کاربر) */}
                      <button
                        type="button"
                        title="حذف این پیام ارسالی"
                        aria-label="حذف این پیام ارسالی"
                        disabled={isDeleting}
                        onClick={() => void removeBroadcast(b.id)}
                        className="grid size-8 shrink-0 place-items-center rounded-lg text-smoke/60 transition-colors hover:bg-bad-tint hover:text-bad disabled:opacity-40"
                      >
                        {isDeleting ? <Loader2 className="size-4 animate-spin" /> : <X className="size-4" />}
                      </button>
                    </div>
                    {b.body && (
                      <p
                        className={cn(
                          "mt-1 whitespace-pre-line text-[11.5px] leading-5 text-smoke",
                          !isExpanded && "line-clamp-1"
                        )}
                      >
                        {b.body}
                      </p>
                    )}
                    {/* مخاطب اعلان مشخص شود — نام گیرندگان پیام‌های شخصی (خواستهٔ کاربر) */}
                    {b.recipients.length > 0 && (
                      <p className="mt-1.5 flex items-start gap-1 text-[10px] leading-4 text-smoke/80">
                        <UsersRound className="mt-0.5 size-3 shrink-0" />
                        <span className="line-clamp-2">{b.recipients.join("، ")}</span>
                      </p>
                    )}
                    <p className="mt-1 flex items-center gap-1 text-[10px] text-smoke/70">
                      <UserRound className="size-3" />
                      {timeAgoFa(b.createdAt)} — {b.actor}
                      {emailInfo ? ` — ${emailInfo}` : ""}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}

          {/* صفحه‌بندی — ۶ پیام در هر صفحه؛ شمارهٔ صفحه همیشه دیده می‌شود،
              حتی وقتی همهٔ پیام‌ها در یک صفحه جا می‌شوند (خواستهٔ کاربر) */}
          {sentTotal > 0 && (
            <AdminPager
              page={safePage}
              pageCount={sentPageCount}
              total={sentTotal}
              unit="پیام"
              onPage={setSentPage}
            />
          )}
        </div>
      </SectionCard>
        </div>
      </div>
    </div>
  );
}
