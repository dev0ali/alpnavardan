"use client";

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  CheckCircle2,
  ChevronsUpDown,
  Eye,
  FileCheck2,
  FileText,
  Loader2,
  Search,
  SendHorizonal,
  UserCog,
  UserRound,
  Users as UsersIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  AdminLoading,
  AdminPager,
  DeleteButton,
  EmptyHint,
  SectionCard,
} from "@/components/admin/admin-ui";
import { adminApi } from "@/components/admin/api";
import { toFa } from "@/lib/fa";
import { previewSrc } from "@/lib/media-preview";
import { cn } from "@/lib/utils";
import { UserEditor, displayNameOf, formOf, type UserRow, type UserDoc } from "@/components/views/admin/sections/users";

/**
 * بخش «مدارک ارسالی» — پنل مدیریت (۲۰۲۶-۱۱-۰۸):
 * ۱) فهرست همهٔ مدارکی که کاربران در پروفایل خود آپلود کرده‌اند (فایل کاربر)
 *    با تایید/رد سریع و پرش به تب «مدارک» همان کاربر؛
 * ۲) کارت «ارسال مدرک به کاربر» — جستجوی کاربر و باز شدن دیالوگ ویرایش
 *    کاربر مستقیماً روی تب «مدارک» (همان‌جا فایل برای کاربر آپلود می‌شود).
 */

/** یک مدرک ارسال‌شدهٔ کاربر + صاحبش — از docsJson کاربران مشتق می‌شود. */
interface SubmittedDoc {
  user: UserRow;
  doc: UserDoc;
}

export function UserDocsSection() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<"all" | "pending" | "approved">("all");
  const [page, setPage] = useState(0);
  /** کاربرِ انتخاب‌شده در کارت «ارسال مدرک به کاربر» */
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  /** ادیتور باز (فرم کاربر) — تب مدارک */
  const [editing, setEditing] = useState<ReturnType<typeof formOf> | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const { data: items, isPending } = useQuery({
    queryKey: ["admin-users"],
    queryFn: () => adminApi<{ items: UserRow[] }>("/api/admin/users").then((d) => d?.items ?? []),
  });

  const users = useMemo(() => items ?? [], [items]);
  const submitted: SubmittedDoc[] = useMemo(
    () =>
      users.flatMap((user) =>
        user.docs
          .filter((d) => d.userFile)
          .map((doc) => ({ user, doc }))
      ),
    [users]
  );
  const pendingCount = submitted.filter((s) => s.doc.userStatus !== "approved").length;

  const filtered = submitted.filter((s) =>
    filter === "all" ? true : filter === "pending" ? s.doc.userStatus !== "approved" : s.doc.userStatus === "approved"
  );
  const PAGE_SIZE = 8;
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageRows = filtered.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  const picked = users.find((u) => u.id === pickedId) ?? null;

  const refetchUsers = () => {
    void qc.invalidateQueries({ queryKey: ["admin-users"] });
  };

  /** تایید/رد یک مدرک — همان منطق تب «مدارک» ادیتور کاربر، این‌جا بدون باز شدن دیالوگ */
  const patchUserDocs = async (user: UserRow, docId: string, patchDoc: Partial<UserDoc>) => {
    const docs = user.docs.map((d) => (d.id === docId ? { ...d, ...patchDoc } : d));
    setBusyKey(`${user.id}:${docId}`);
    const res = await adminApi("/api/admin/users", { method: "PUT", body: { id: user.id, docs } });
    setBusyKey(null);
    if (!res) return false;
    refetchUsers();
    return true;
  };

  const approve = async (s: SubmittedDoc) => {
    if (await patchUserDocs(s.user, s.doc.id, { userStatus: "approved" })) {
      toast.success(`مدرک «${s.doc.name}» تایید شد.`);
    }
  };

  const reject = async (s: SubmittedDoc) => {
    if (await patchUserDocs(s.user, s.doc.id, { userFile: null, userStatus: "none" })) {
      toast.success(`فایل مدرک «${s.doc.name}» رد و حذف شد.`);
    }
  };

  const openEditor = (user: UserRow) => {
    setPickerOpen(false);
    setEditing(formOf(user));
  };

  if (isPending || !items) return <AdminLoading label="در حال بارگذاری مدارک…" />;

  const chips: { key: "all" | "pending" | "approved"; label: string }[] = [
    { key: "all", label: `همه (${toFa(submitted.length)})` },
    { key: "pending", label: `در انتظار تایید (${toFa(pendingCount)})` },
    { key: "approved", label: `تایید شده (${toFa(submitted.length - pendingCount)})` },
  ];

  return (
    <div className="space-y-4">
      {/* ارسال مدرک به کاربر — جستجو و پرش به تب مدارک همان کاربر */}
      <SectionCard
        title="ارسال مدرک به کاربر"
        desc="کاربر را جستجو کنید؛ دیالوگ ویرایش او مستقیماً روی تب «مدارک» باز می‌شود و می‌توانید فایل (بیمه، گواهی و…) برایش آپلود کنید."
        icon={SendHorizonal}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <Popover open={pickerOpen} onOpenChange={setPickerOpen} modal>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="outline"
                role="combobox"
                aria-expanded={pickerOpen}
                aria-label="جستجوی کاربر برای ارسال مدرک"
                className="min-w-[260px] justify-between font-normal"
              >
                <span className="min-w-0 flex-1 truncate text-right">
                  {picked ? displayNameOf(picked) : "جستجوی کاربر (نام، موبایل یا ایمیل)…"}
                </span>
                <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[min(420px,calc(100vw-2rem))] p-0" align="start" dir="rtl">
              <Command dir="rtl">
                <CommandInput placeholder="جستجوی نام، موبایل یا ایمیل…" />
                <CommandList className="max-h-64">
                  <CommandEmpty>کاربری یافت نشد.</CommandEmpty>
                  <CommandGroup>
                    {users.map((u) => (
                      <CommandItem
                        key={u.id}
                        value={`${displayNameOf(u)} ${u.phone} ${u.email}`}
                        onSelect={() => {
                          setPickedId(u.id);
                          setPickerOpen(false);
                        }}
                      >
                        <Check className={cn("size-4 shrink-0", pickedId === u.id ? "opacity-100" : "opacity-0")} />
                        <span className="min-w-0 flex-1 truncate text-right">{displayNameOf(u)}</span>
                        <span className="shrink-0 text-[11px] text-smoke" dir="ltr">{u.phone}</span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>
          <Button
            type="button"
            size="sm"
            className="gap-1.5"
            disabled={!picked}
            onClick={() => picked && openEditor(picked)}
          >
            <FileCheck2 className="size-4" />
            مدیریت مدارک و آپلود فایل
          </Button>
          {picked ? (
            <p className="text-[11px] text-smoke">
              {displayNameOf(picked)} — {toFa(picked.docs.length)} فیلد مدرک
            </p>
          ) : null}
        </div>
      </SectionCard>

      {/* فهرست مدارک ارسال‌شدهٔ کاربران */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-card px-4 py-3.5 shadow-card">
        <p className="flex items-center gap-2 text-sm font-extrabold text-forest-ink">
          <UsersIcon className="size-4 text-forest" />
          {toFa(submitted.length)} مدرک ارسالی از کاربران
          {pendingCount > 0 ? ` · ${toFa(pendingCount)} مورد در انتظار تایید` : ""}
        </p>
        <div className="flex flex-wrap gap-1.5">
          {chips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => {
                setFilter(chip.key);
                setPage(0);
              }}
              className={cn(
                "rounded-full border px-3 py-1 text-[11px] font-bold transition-colors",
                filter === chip.key
                  ? "border-forest bg-forest text-white"
                  : "border-line bg-card text-smoke hover:text-forest-ink"
              )}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      {submitted.length === 0 ? (
        <div className="rounded-2xl border border-line bg-card shadow-card">
          <EmptyHint
            icon={FileCheck2}
            title="هنوز مدرکی از کاربران دریافت نشده است."
            desc="مدارک ارسالی کاربران در پروفایل او (بخش مدارک) این‌جا فهرست می‌شوند."
          />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-line bg-card shadow-card">
          <EmptyHint icon={Search} title="مدرکی با این وضعیت نیست." desc="فیلتر دیگری را امتحان کنید." />
        </div>
      ) : (
        <>
          <div className="space-y-2.5">
            {pageRows.map(({ user, doc }) => {
              const key = `${user.id}:${doc.id}`;
              const approved = doc.userStatus === "approved";
              const busy = busyKey === key;
              return (
                <div
                  key={key}
                  className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-card p-3 shadow-card sm:flex-nowrap"
                >
                  {user.avatar ? (
                    <img src={previewSrc(user.avatar)} alt="" className="size-10 shrink-0 rounded-full border border-line object-cover" />
                  ) : (
                    /* کاربر بدون عکس پروفایل — آیکون کاربر */
                    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-forest-tint text-forest-ink">
                      <UserRound className="size-5" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 truncate text-[13px] text-forest-ink">
                      {/* پرش به تب مدارک همان کاربر */}
                      <button
                        type="button"
                        onClick={() => openEditor(user)}
                        className="font-bold underline decoration-dotted underline-offset-4 hover:text-forest"
                        title="مدیریت مدارک این کاربر"
                      >
                        {displayNameOf(user)}
                      </button>
                      <span className="inline-flex items-center gap-1 rounded-full bg-forest-tint px-2.5 py-0.5 text-[11px] font-bold text-forest-ink">
                        <FileText className="size-3" />
                        {doc.name}
                      </span>
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-bold",
                          approved ? "bg-forest text-white" : "bg-warn-tint text-warn"
                        )}
                      >
                        {approved ? "تایید شده" : "در انتظار تایید"}
                      </span>
                    </p>
                    <p className="mt-1 truncate text-[11px] text-smoke">
                      {doc.userFile?.dateLabel || "—"}
                      {doc.userFile?.ext ? ` · ${doc.userFile.ext.toUpperCase()}` : ""}
                      {user.phone ? ` · ${user.phone}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {busy ? (
                      <Loader2 className="size-4 animate-spin text-smoke" aria-label="در حال ثبت" />
                    ) : (
                      <>
                        {!approved ? (
                          <Button type="button" size="sm" className="h-8 gap-1" onClick={() => void approve({ user, doc })}>
                            <CheckCircle2 className="size-3.5" />
                            تایید
                          </Button>
                        ) : null}
                        {doc.userFile?.url ? (
                          <a
                            href={doc.userFile.url}
                            target="_blank"
                            rel="noreferrer"
                            title="مشاهدهٔ فایل کاربر"
                            aria-label="مشاهدهٔ فایل کاربر"
                            className="grid size-8 place-items-center rounded-lg border border-line text-forest-ink transition-colors hover:bg-forest-tint"
                          >
                            <Eye className="size-3.5" />
                          </a>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => openEditor(user)}
                          title="مدیریت مدارک کاربر"
                          aria-label="مدیریت مدارک کاربر"
                          className="grid size-8 place-items-center rounded-lg text-smoke transition-colors hover:bg-forest-tint hover:text-forest-ink"
                        >
                          <UserCog className="size-4" />
                        </button>
                        <DeleteButton
                          onConfirm={() => void reject({ user, doc })}
                          message={`فایل مدرک «${doc.name}» از ${displayNameOf(user)} رد و حذف شود؟`}
                        />
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="rounded-2xl border border-line bg-card shadow-card">
            <AdminPager page={safePage} pageCount={pageCount} total={filtered.length} unit="مدرک" onPage={setPage} />
          </div>
        </>
      )}

      {editing ? (
        <UserEditor
          key={editing.id}
          form={editing}
          initialTab="docs"
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            refetchUsers();
          }}
        />
      ) : null}
    </div>
  );
}
