"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Ticket, Plus, Trash2, Car, Clock3, BadgeCheck, Search, Users, Check, X, Pencil } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AdminLoading, AdminPager, DeleteButton, EmptyHint, MiniIconBtn } from "@/components/admin/admin-ui";
import { adminApi } from "@/components/admin/api";
import { computeBookingStats, filterBookings, type BookingFilterStatus } from "@/lib/admin-ui-helpers";
import { faDateParts, toFa } from "@/lib/fa";
import { cn } from "@/lib/utils";

interface Companion {
  firstName: string;
  lastName: string;
}

interface BookingRow {
  id: string;
  programSlug: string;
  programTitle: string;
  fullName: string;
  phone: string;
  email: string;
  guests: number;
  companionsJson: string;
  hasVehicle: boolean;
  note: string;
  trackingCode: string;
  status: string;
  createdAt: string;
  seenByAdmin: boolean;
}

const PENDING = "در حال بررسی";
const CONFIRMED = "تاییدشده";
const CANCELLED = "لغوشده";
const STATUS_OPTIONS = [PENDING, CONFIRMED, CANCELLED] as const;
const MAX_PEOPLE = 8;

function parseCompanions(json: string): Companion[] {
  try {
    const raw = JSON.parse(json || "[]");
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((c): c is Record<string, unknown> => !!c && typeof c === "object")
      .map((c) => ({ firstName: String(c.firstName ?? "").trim(), lastName: String(c.lastName ?? "").trim() }))
      .filter((c) => c.firstName || c.lastName);
  } catch {
    return [];
  }
}

function splitName(fullName: string): { first: string; last: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  return { first: parts[0] ?? "", last: parts.slice(1).join(" ") };
}

function statusMeta(status: string) {
  if (status === CANCELLED) {
    return { cls: "bg-bad-tint text-bad border border-bad/15", Icon: X, label: CANCELLED };
  }
  if (status === CONFIRMED) {
    return { cls: "bg-ok-tint text-ok border border-ok/20", Icon: Check, label: CONFIRMED };
  }
  return { cls: "bg-sun-tint text-[#8a5f0a] border border-[#8a5f0a]/15", Icon: Clock3, label: status || PENDING };
}

function StatusBadge({ status }: { status: string }) {
  const { cls, Icon, label } = statusMeta(status);
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold whitespace-nowrap", cls)}>
      <Icon className="size-3 shrink-0" />
      {label}
    </span>
  );
}

function StatusSelect({ booking, onDone }: { booking: BookingRow; onDone: () => void }) {
  const change = async (status: string) => {
    if (status === booking.status) return;
    const res = await adminApi("/api/admin/bookings", { method: "PUT", body: { id: booking.id, status } });
    if (!res) return;
    toast.success(
      status === CANCELLED
        ? `رزرو ${toFa(booking.trackingCode)} لغو و ظرفیت آزاد شد.`
        : `وضعیت رزرو ${toFa(booking.trackingCode)} به «${status}» تغییر کرد.`
    );
    onDone();
  };

  const current = booking.status || PENDING;
  const { cls, Icon } = statusMeta(current);

  return (
    <Select value={current} onValueChange={(v) => void change(v)} dir="rtl">
      <SelectTrigger
        size="sm"
        aria-label={`وضعیت رزرو ${toFa(booking.trackingCode)}`}
        className={cn(
          "h-7 w-auto min-w-[7.25rem] gap-1.5 rounded-full px-2.5 py-0 text-[11px] font-bold shadow-none transition-opacity hover:opacity-90",
          cls
        )}
      >
        <span className="inline-flex items-center gap-1 whitespace-nowrap">
          <Icon className="size-3 shrink-0" aria-hidden />
          <SelectValue />
        </span>
      </SelectTrigger>
      <SelectContent>
        {STATUS_OPTIONS.map((s) => {
          const itemMeta = statusMeta(s);
          const ItemIcon = itemMeta.Icon;
          return (
            <SelectItem key={s} value={s}>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                <ItemIcon className="size-3.5 shrink-0" aria-hidden />
                {s}
              </span>
            </SelectItem>
          );
        })}
      </SelectContent>
    </Select>
  );
}

/* ── دیالوگ جزئیات ثبت‌نام — مشاهده + ویرایش همراهان، خودرو و توضیحات ── */
function BookingDetailsDialog({
  booking,
  open,
  onOpenChange,
  onSaved,
}: {
  booking: BookingRow | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onSaved: () => void;
}) {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [companions, setCompanions] = useState<Companion[]>([]);
  const [hasVehicle, setHasVehicle] = useState(false);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  // مقداردهی فرم از ردیف انتخاب‌شده هنگام باز شدن دیالوگ —
  // تنظیم state حین رندر (الگوی رسمی React برای sync از props) به‌جای افکت
  const [lastOpenBooking, setLastOpenBooking] = useState<{ open: boolean; booking: BookingRow | null }>({
    open: false,
    booking: null,
  });
  if (open !== lastOpenBooking.open || (open && booking !== lastOpenBooking.booking)) {
    setLastOpenBooking({ open, booking });
    if (open && booking) {
      const { first, last } = splitName(booking.fullName);
      setFirstName(first);
      setLastName(last);
      setPhone(booking.phone);
      setEmail(booking.email);
      setCompanions(parseCompanions(booking.companionsJson));
      setHasVehicle(booking.hasVehicle);
      setNote(booking.note);
      setSaving(false);
    }
  }

  if (!booking) return null;
  const people = 1 + companions.length;
  const atCap = people >= MAX_PEOPLE;

  const addCompanion = () =>
    setCompanions((list) => (1 + list.length >= MAX_PEOPLE ? list : [...list, { firstName: "", lastName: "" }]));
  const setCompanion = (i: number, patch: Partial<Companion>) =>
    setCompanions((list) => list.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const removeCompanion = (i: number) => setCompanions((list) => list.filter((_, j) => j !== i));

  const save = async () => {
    if (firstName.trim().length < 2 || lastName.trim().length < 2) {
      toast.error("نام و نام خانوادگی ثبت‌نام‌کننده الزامی است.");
      return;
    }
    setSaving(true);
    const res = await adminApi<{ ok: boolean }>("/api/admin/bookings", {
      method: "PUT",
      body: {
        id: booking.id,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: phone.trim(),
        email: email.trim(),
        companions: companions.map((c) => ({ firstName: c.firstName.trim(), lastName: c.lastName.trim() })),
        hasVehicle,
        note: note.trim(),
      },
    });
    setSaving(false);
    if (!res) return;
    toast.success(`جزئیات رزرو ${toFa(booking.trackingCode)} ذخیره شد.`);
    onSaved();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" className="sm:max-w-[520px] max-h-[88vh] overflow-y-auto scrollbar-slim bg-cream rounded-2xl">
        <DialogHeader className="text-right">
          <DialogTitle className="text-forest-ink">جزئیات ثبت‌نام</DialogTitle>
          <DialogDescription className="text-sm leading-7">
            {booking.programTitle} — کد پیگیری {toFa(booking.trackingCode)} · ثبت{" "}
            {faDateParts(String(booking.createdAt).slice(0, 10))?.yearLabel ?? "—"}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={booking.status} />
          <span className="text-[11px] font-bold text-smoke tabular-fa">
            {toFa(people)} نفر از {toFa(MAX_PEOPLE)}
          </span>
        </div>

        <div className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="bd-first">نام ثبت‌نام‌کننده</Label>
              <Input id="bd-first" value={firstName} onChange={(e) => setFirstName(e.target.value)} className="h-10 bg-card" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bd-last">نام خانوادگی</Label>
              <Input id="bd-last" value={lastName} onChange={(e) => setLastName(e.target.value)} className="h-10 bg-card" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="bd-phone">شماره موبایل</Label>
              <Input id="bd-phone" dir="ltr" className="text-left h-10 bg-card" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bd-email">ایمیل</Label>
              <Input id="bd-email" type="email" dir="ltr" className="text-left h-10 bg-card" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
          </div>

          <div className="space-y-2">
            <Label>اعضای همراه ({toFa(companions.length)} نفر)</Label>
            {companions.map((c, i) => (
              <div key={i} className="flex items-center gap-2 rounded-xl border border-line bg-card px-2.5 py-2">
                <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-forest-tint text-[11px] font-bold text-forest-ink tabular-fa">
                  {toFa(i + 2)}
                </span>
                <Input
                  value={c.firstName}
                  onChange={(e) => setCompanion(i, { firstName: e.target.value })}
                  placeholder="نام"
                  aria-label={`نام همراه ${toFa(i + 2)}`}
                  className="h-9 flex-1 min-w-0"
                />
                <Input
                  value={c.lastName}
                  onChange={(e) => setCompanion(i, { lastName: e.target.value })}
                  placeholder="نام خانوادگی"
                  aria-label={`نام خانوادگی همراه ${toFa(i + 2)}`}
                  className="h-9 flex-1 min-w-0"
                />
                <button
                  type="button"
                  onClick={() => removeCompanion(i)}
                  aria-label={`حذف همراه ${toFa(i + 2)}`}
                  className="grid size-8 shrink-0 place-items-center rounded-lg text-bad/80 transition-colors hover:bg-bad-tint hover:text-bad"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            ))}
            {companions.length === 0 ? (
              <p className="text-[11px] text-smoke">همراهی ثبت نشده است.</p>
            ) : null}
            <Button type="button" variant="outline" className="w-full h-10 border-dashed gap-2" onClick={addCompanion} disabled={atCap}>
              <Plus className="size-4" />
              افزودن همراه
            </Button>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl bg-forest-tint p-3.5">
            <span className="flex items-center gap-2 text-sm font-bold text-forest-ink">
              <Car className="size-4" />
              وسیله نقلیه به همراه دارد
            </span>
            <Switch checked={hasVehicle} onCheckedChange={setHasVehicle} aria-label="وسیله نقلیه" />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="bd-note">توضیحات</Label>
            <Textarea id="bd-note" value={note} onChange={(e) => setNote(e.target.value)} className="min-h-20 bg-card" placeholder="—" />
          </div>

          <Button className="w-full h-11 bg-forest hover:bg-forest-deep" onClick={() => void save()} disabled={saving}>
            {saving ? "در حال ذخیره…" : "ذخیره تغییرات"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function BookingsSection() {
  const qc = useQueryClient();
  const [page, setPage] = useState(0);
  const [statusFilter, setStatusFilter] = useState<BookingFilterStatus>("all");
  const [query, setQuery] = useState("");
  const { data: items, isPending, refetch } = useQuery({
    queryKey: ["admin-bookings"],
    queryFn: () => adminApi<{ items: BookingRow[] }>("/api/admin/bookings").then((d) => d?.items ?? []),
  });
  const [detailsFor, setDetailsFor] = useState<BookingRow | null>(null);

  // با باز شدن بخش، نشان قرمز ثبت‌نام‌های تازه پاک می‌شود
  useEffect(() => {
    let alive = true;
    adminApi<{ ok: boolean }>("/api/admin/bookings", { method: "POST" }).then((r) => {
      if (alive && r) void qc.invalidateQueries({ queryKey: ["admin-unseen"] });
    });
    return () => {
      alive = false;
    };
  }, [qc]);

  const remove = async (b: BookingRow) => {
    const res = await adminApi(`/api/admin/bookings?id=${encodeURIComponent(b.id)}`, { method: "DELETE" });
    if (!res) return;
    toast.success(`رزرو ${toFa(b.trackingCode)} حذف شد.`);
    void refetch();
    // شمار «در انتظار بررسی» در داشبورد از admin-stats می‌آید — باید تازه شود
    void qc.invalidateQueries({ queryKey: ["admin-stats"] });
  };

  const stats = useMemo(() => computeBookingStats(items ?? []), [items]);
  const filtered = useMemo(
    () => filterBookings(items ?? [], statusFilter, query),
    [items, statusFilter, query]
  );

  if (isPending || !items) return <AdminLoading />;

  const PAGE_SIZE = 15;
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageRows = filtered.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  const filterTabs: { key: BookingFilterStatus; label: string; count: number }[] = [
    { key: "all", label: "همه", count: stats.total },
    { key: PENDING, label: "در حال بررسی", count: stats.pending },
    { key: CONFIRMED, label: "تاییدشده", count: stats.confirmed },
    { key: CANCELLED, label: "لغوشده", count: stats.cancelled },
  ];

  return (
    <div className="space-y-4">
      {/* نوار خلاصه آماری ثبت‌نام‌ها */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-line bg-card p-3.5 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-smoke">کل ثبت‌نام‌ها</span>
            <span className="grid size-8 place-items-center rounded-xl bg-forest-tint text-forest">
              <Ticket className="size-4" aria-hidden />
            </span>
          </div>
          <p className="mt-2 font-display text-2xl font-extrabold text-forest-ink tabular-fa">{toFa(stats.total)}</p>
        </div>
        <div className="rounded-2xl border border-line bg-card p-3.5 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-smoke">در انتظار بررسی</span>
            <span className="grid size-8 place-items-center rounded-xl bg-sun-tint text-[#8a5f0a]">
              <Clock3 className="size-4" aria-hidden />
            </span>
          </div>
          <p className="mt-2 font-display text-2xl font-extrabold text-forest-ink tabular-fa">{toFa(stats.pending)}</p>
        </div>
        <div className="rounded-2xl border border-line bg-card p-3.5 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-smoke">تاییدشده</span>
            <span className="grid size-8 place-items-center rounded-xl bg-ok-tint text-ok">
              <BadgeCheck className="size-4" aria-hidden />
            </span>
          </div>
          <p className="mt-2 font-display text-2xl font-extrabold text-forest-ink tabular-fa">{toFa(stats.confirmed)}</p>
        </div>
        <div className="rounded-2xl border border-line bg-card p-3.5 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-smoke">نفرات فعال / خودرو</span>
            <span className="grid size-8 place-items-center rounded-xl bg-lake-tint text-lake">
              <Users className="size-4" aria-hidden />
            </span>
          </div>
          <p className="mt-2 font-display text-2xl font-extrabold text-forest-ink tabular-fa">
            {toFa(stats.activeGuests)}
            <span className="mr-1.5 text-xs font-semibold text-smoke">({toFa(stats.withVehicle)} خودرو)</span>
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-line bg-card shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5">
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="فیلتر وضعیت ثبت‌نام‌ها">
            {filterTabs.map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={statusFilter === t.key}
                onClick={() => {
                  setStatusFilter(t.key);
                  setPage(0);
                }}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-colors",
                  statusFilter === t.key
                    ? "bg-forest-tint text-forest"
                    : "text-smoke hover:bg-sand hover:text-forest-ink"
                )}
              >
                <span>{t.label}</span>
                <span className="rounded-full bg-card px-1.5 py-0.5 text-[10px] font-extrabold tabular-fa shadow-2xs">
                  {toFa(t.count)}
                </span>
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-smoke" aria-hidden />
            <Input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
              placeholder="جستجوی نام، برنامه یا کد پیگیری…"
              aria-label="جستجوی ثبت‌نام‌ها"
              className="h-9 w-60 pr-9 text-xs"
            />
          </div>
        </div>

        {items.length === 0 ? (
          <EmptyHint icon={Ticket} title="هنوز رزروی ثبت نشده است." />
        ) : filtered.length === 0 ? (
          <EmptyHint icon={Ticket} title="ثبت‌نامی با این فیلتر یافت نشد." desc="عبارت جستجو یا وضعیت فیلتر را تغییر دهید." />
        ) : (
          <div className="scrollbar-slim overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-line bg-lake-tint/70 hover:bg-transparent">
                  <TableHead className="text-right text-[11px] font-extrabold text-forest-ink">برنامه</TableHead>
                  <TableHead className="text-right text-[11px] font-extrabold text-forest-ink">نام کاربر</TableHead>
                  <TableHead className="text-right text-[11px] font-extrabold text-forest-ink">نفرات</TableHead>
                  <TableHead className="text-right text-[11px] font-extrabold text-forest-ink">وضعیت</TableHead>
                  <TableHead className="text-right text-[11px] font-extrabold text-forest-ink">تاریخ ثبت</TableHead>
                  <TableHead className="w-16 px-4 text-center" title="وسیله نقلیه">
                    <Car className="mx-auto size-4 text-smoke" aria-label="وسیله نقلیه" />
                  </TableHead>
                  <TableHead className="text-center text-[11px] font-extrabold text-forest-ink">عملیات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pageRows.map((b) => {
                  const companions = parseCompanions(b.companionsJson);
                  return (
                    <TableRow key={b.id} className="border-line">
                      <TableCell>
                        <p className="text-[13px] font-normal leading-6 text-forest-ink">
                          <a
                            href={`/programs/${b.programSlug}`}
                            title="مشاهدهٔ برنامه"
                            className="transition-colors hover:text-forest hover:underline underline-offset-4"
                          >
                            {b.programTitle}
                          </a>
                        </p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] leading-5 text-smoke">
                          <a
                            href={`/programs/${b.programSlug}`}
                            title="مشاهدهٔ برنامه"
                            className="transition-colors hover:text-forest-ink hover:underline underline-offset-4"
                            dir="auto"
                          >
                            /{b.programSlug}
                          </a>
                          <span className="tabular-fa">· کد {toFa(b.trackingCode)}</span>
                        </p>
                      </TableCell>
                      <TableCell>
                        <p className="whitespace-nowrap text-[13px] font-normal text-forest-ink">{b.fullName}</p>
                        <p className="text-[11px] text-smoke tabular-fa" dir="ltr">
                          {toFa(b.phone)}
                        </p>
                      </TableCell>
                      <TableCell>
                        <span className="tabular-fa text-[13px] font-normal text-forest-ink">{toFa(b.guests)} نفر</span>
                        {companions.length > 0 ? (
                          <p className="text-[10.5px] text-smoke tabular-fa">+{toFa(companions.length)} همراه</p>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <StatusSelect
                          booking={b}
                          onDone={() => {
                            void refetch();
                            // شمار «در انتظار بررسی» در داشبورد با تغییر وضعیت تغییر می‌کند
                            void qc.invalidateQueries({ queryKey: ["admin-stats"] });
                          }}
                        />
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-smoke">
                        {faDateParts(String(b.createdAt).slice(0, 10))?.yearLabel ?? "—"}
                      </TableCell>
                      <TableCell className="px-4 text-center">
                        <span
                          className={cn(
                            "mx-auto grid size-6 place-items-center rounded-full",
                            b.hasVehicle ? "bg-ok-tint text-ok" : "bg-bad-tint text-bad"
                          )}
                          aria-label={b.hasVehicle ? "وسیله نقلیه به همراه دارد" : "بدون وسیله نقلیه"}
                        >
                          {b.hasVehicle ? <Check className="size-3.5" /> : <X className="size-3.5" />}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-center gap-0.5">
                          <MiniIconBtn
                            icon={Pencil}
                            title="مشاهده و ویرایش جزئیات"
                            onClick={() => setDetailsFor(b)}
                          />
                          <DeleteButton
                            onConfirm={() => void remove(b)}
                            message={`رزرو ${toFa(b.trackingCode)} (${b.fullName}) حذف شود؟ ظرفیت بازگردانده نمی‌شود.`}
                          />
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
        <AdminPager page={safePage} pageCount={pageCount} total={filtered.length} unit="رزرو" onPage={setPage} />

        <BookingDetailsDialog
          booking={detailsFor}
          open={detailsFor !== null}
          onOpenChange={(v) => { if (!v) setDetailsFor(null); }}
          onSaved={() => {
            void refetch();
            void qc.invalidateQueries({ queryKey: ["admin-stats"] });
          }}
        />
      </div>
    </div>
  );
}
