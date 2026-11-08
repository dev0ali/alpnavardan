"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ImagePlus, Loader2, Pencil, Plus, Star, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AdminLoading, AdminPager, DeleteButton, EmptyHint, Field, SelectField, TextField } from "@/components/admin/admin-ui";
import { adminApi } from "@/components/admin/api";
import { MediaPicker } from "@/components/admin/media-picker";
import { toFa } from "@/lib/fa";
import { previewSrc } from "@/lib/media-preview";

const RATINGS = ["۵", "۴", "۳", "۲", "۱"] as const;

interface TestimonialRow {
  id: string;
  name: string;
  role: string;
  content: string;
  rating: number;
  programLabel: string;
  initials: string;
  avatar: string;
}

interface TestimonialForm {
  id: string | null;
  name: string;
  role: string;
  content: string;
  rating: string; // Select works with string values (۵…۱)
  programLabel: string;
  avatar: string;
}

const emptyForm = (): TestimonialForm => ({
  id: null,
  name: "",
  role: "",
  content: "",
  rating: "۵",
  programLabel: "",
  avatar: "",
});

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "؟";
  return parts.slice(0, 2).map((p) => p.charAt(0)).join("·");
}

const ratingValue = (label: string) => 6 - RATINGS.indexOf(label as (typeof RATINGS)[number]);

function Stars({ n }: { n: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${toFa(n)} از ۵ ستاره`}>
      {Array.from({ length: 5 }).map((_, i) => (
        <Star key={i} className={`size-3.5 ${i < n ? "fill-sun text-sun-deep" : "text-line"}`} />
      ))}
    </span>
  );
}

function TestimonialEditor({
  form,
  onClose,
  onSaved,
}: {
  form: TestimonialForm;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [f, setF] = useState<TestimonialForm>(form);
  const [busy, setBusy] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  const set = <K extends keyof TestimonialForm>(key: K, value: TestimonialForm[K]) =>
    setF((prev) => ({ ...prev, [key]: value }));

  const save = async () => {
    if (!f.name.trim() || !f.content.trim()) {
      toast.error("نام و متن نظرسنجی الزامی است.");
      return;
    }
    setBusy(true);
    const res = await adminApi("/api/admin/testimonials", {
      method: f.id ? "PUT" : "POST",
      body: {
        id: f.id ?? undefined,
        name: f.name,
        role: f.role,
        content: f.content,
        rating: ratingValue(f.rating),
        programLabel: f.programLabel,
        initials: initialsOf(f.name),
        avatar: f.avatar.trim(),
      },
    });
    setBusy(false);
    if (!res) return;
    toast.success(f.id ? "نظرسنجی به‌روزرسانی شد." : "نظرسنجی جدید ثبت شد.");
    onSaved();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader className="text-right">
          <DialogTitle className="font-display text-xl text-forest-ink">
            {f.id ? `ویرایش نظر: ${f.name}` : "نظرسنجی جدید"}
          </DialogTitle>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="نام" value={f.name} onChange={(v) => set("name", v)} placeholder="فرزانه حیدری" />
          <TextField label="نقش / شغل" value={f.role} onChange={(v) => set("role", v)} placeholder="مهندس عمران" />
          <SelectField label="امتیاز" value={f.rating} onChange={(v) => set("rating", v)} options={RATINGS} />
          <TextField label="برنامه مرتبط" value={f.programLabel} onChange={(v) => set("programLabel", v)} placeholder="صعود قله دماوند" />
          <div className="sm:col-span-2">
            <p className="mb-1.5 text-xs font-bold text-forest-ink">متن نظر</p>
            <Textarea rows={4} value={f.content} onChange={(e) => set("content", e.target.value)} placeholder="تجربه‌اش از سفر با باشگاه…" />
          </div>
          <div className="sm:col-span-2">
            <Field
              label="عکس پروفایل (اختیاری)"
              hint="در کارت «صدای همراهان ما» صفحهٔ اصلی جای سرواژهٔ حرف اول نمایش داده می‌شود."
            >
              <div className="flex flex-wrap items-center gap-2">
                {f.avatar ? (
                  <div className="relative">
                    <img src={previewSrc(f.avatar)} alt="عکس پروفایل نظر" className="size-12 rounded-full border border-line object-cover" />
                    <button
                      type="button"
                      onClick={() => set("avatar", "")}
                      title="حذف عکس"
                      aria-label="حذف عکس پروفایل"
                      className="absolute -left-2 -top-2 grid size-6 place-items-center rounded-full bg-bad text-white shadow-card hover:bg-bad/90"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                ) : (
                  <span className="grid size-12 place-items-center rounded-full border border-dashed border-line text-[10px] text-smoke">
                    سرواژه
                  </span>
                )}
                <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setPickerOpen(true)}>
                  <ImagePlus className="size-4" />
                  انتخاب عکس
                </Button>
              </div>
            </Field>
            <MediaPicker
              open={pickerOpen}
              onOpenChange={setPickerOpen}
              onPick={(url) => {
                if (typeof url === "string") set("avatar", url);
              }}
              title="عکس پروفایل نظر"
            />
          </div>
        </div>
        <DialogFooter className="gap-2 sm:justify-start">
          <Button type="button" onClick={save} disabled={busy} className="min-w-32 gap-2">
            {busy ? <Loader2 className="size-4 animate-spin" /> : null}
            ذخیره
          </Button>
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
            انصراف
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function TestimonialsSection() {
  const [editorOpen, setEditorOpen] = useState(false);
  const [form, setForm] = useState<TestimonialForm>(emptyForm);
  const [page, setPage] = useState(0);

  const { data: items, isPending, refetch } = useQuery({
    queryKey: ["admin-testimonials"],
    queryFn: () => adminApi<{ items: TestimonialRow[] }>("/api/admin/testimonials").then((d) => d?.items ?? []),
  });

  const remove = async (t: TestimonialRow) => {
    const res = await adminApi(`/api/admin/testimonials?id=${encodeURIComponent(t.id)}`, { method: "DELETE" });
    if (!res) return;
    toast.success(`نظر «${t.name}» حذف شد.`);
    void refetch();
  };

  if (isPending || !items) return <AdminLoading />;

  const PAGE_SIZE = 15;
  const pageCount = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageRows = items.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  return (
    <div className="rounded-2xl border border-line bg-card shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5">
        <p className="text-sm font-extrabold text-forest-ink">{toFa(items.length)} نظر ثبت شده</p>
        <Button size="sm" className="gap-1.5" onClick={() => { setForm(emptyForm()); setEditorOpen(true); }}>
          <Plus className="size-4" />
          نظرسنجی جدید
        </Button>
      </div>

      {items.length === 0 ? (
        <EmptyHint icon={Star} title="هنوز نظری ثبت نشده است." />
      ) : (
        <div className="scrollbar-slim overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="border-line bg-sand/50 hover:bg-transparent">
                <TableHead className="text-right">نام</TableHead>
                <TableHead className="text-right">نقش</TableHead>
                <TableHead className="text-right">امتیاز</TableHead>
                <TableHead className="text-right">برنامه</TableHead>
                <TableHead className="text-right">متن نظر</TableHead>
                <TableHead className="text-right">عملیات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pageRows.map((t) => (
                <TableRow key={t.id} className="border-line">
                  <TableCell className="whitespace-nowrap font-bold text-forest-ink">
                    <span className="flex items-center gap-2">
                      {t.avatar ? <img src={previewSrc(t.avatar)} alt="" className="size-6 shrink-0 rounded-full border border-line object-cover" /> : null}
                      {t.name}
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-smoke">{t.role}</TableCell>
                  <TableCell>
                    <Stars n={t.rating} />
                  </TableCell>
                  <TableCell className="max-w-36 truncate text-xs text-smoke">{t.programLabel}</TableCell>
                  <TableCell className="max-w-64 truncate text-xs">{t.content}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-1.5"
                        onClick={() => {
                          setForm({
                            id: t.id,
                            name: t.name,
                            role: t.role,
                            content: t.content,
                            rating: RATINGS[Math.min(4, Math.max(0, 5 - t.rating))],
                            programLabel: t.programLabel,
                            avatar: t.avatar ?? "",
                          });
                          setEditorOpen(true);
                        }}
                      >
                        <Pencil className="size-3.5" />
                        ویرایش
                      </Button>
                      <DeleteButton onConfirm={() => void remove(t)} message={`نظر «${t.name}» حذف شود؟`} />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <AdminPager page={safePage} pageCount={pageCount} total={items.length} unit="نظر" onPage={setPage} />

      {editorOpen ? (
        <TestimonialEditor
          key={form.id ?? "new"}
          form={form}
          onClose={() => setEditorOpen(false)}
          onSaved={() => {
            setEditorOpen(false);
            void refetch();
          }}
        />
      ) : null}
    </div>
  );
}
