"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Image as ImageIcon, Images, Loader2, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AdminLoading,
  DeleteButton,
  EmptyHint,
  SelectField,
  TextField,
} from "@/components/admin/admin-ui";
import { MediaPicker } from "@/components/admin/media-picker";
import { adminApi } from "@/components/admin/api";
import { toFa } from "@/lib/fa";

const CATEGORIES = ["منظره", "صعود", "کمپ", "حیات‌وحش"] as const;

interface GalleryRow {
  id: string;
  url: string;
  title: string;
  dateLabel: string;
  location: string;
  peak: string;
  photographer: string;
  category: string;
  tall: boolean;
}

interface GalleryForm {
  id: string | null;
  url: string;
  title: string;
  dateLabel: string;
  location: string;
  peak: string;
  photographer: string;
  category: string;
  tall: boolean;
}

const emptyForm = (): GalleryForm => ({
  id: null,
  url: "",
  title: "",
  dateLabel: "",
  location: "",
  peak: "",
  photographer: "",
  category: "منظره",
  tall: false,
});

function GalleryEditor({
  form,
  onClose,
  onSaved,
}: {
  form: GalleryForm;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [f, setF] = useState<GalleryForm>(form);
  const [busy, setBusy] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  const set = <K extends keyof GalleryForm>(key: K, value: GalleryForm[K]) =>
    setF((prev) => ({ ...prev, [key]: value }));

  const save = async () => {
    if (!f.url.trim()) {
      toast.error("آدرس تصویر الزامی است.");
      return;
    }
    setBusy(true);
    const res = await adminApi("/api/admin/gallery", { method: f.id ? "PUT" : "POST", body: f });
    setBusy(false);
    if (!res) return;
    toast.success(f.id ? "تصویر به‌روزرسانی شد." : "تصویر جدید به گالری افزوده شد.");
    onSaved();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader className="text-right">
          <DialogTitle className="font-display text-xl text-forest-ink">
            {f.id ? "ویرایش تصویر" : "تصویر جدید گالری"}
          </DialogTitle>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex items-end gap-2 sm:col-span-2">
            <TextField label="آدرس تصویر" value={f.url} onChange={(v) => set("url", v)} placeholder="https://…" className="flex-1" />
            {f.url ? (
              <img src={f.url} alt="پیش‌نمایش" className="size-14 shrink-0 rounded-xl border border-line object-cover" />
            ) : null}
            <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setPickerOpen(true)}>
              <ImageIcon className="size-4" />
              انتخاب از رسانه‌ها
            </Button>
          </div>
          <TextField label="عنوان" value={f.title} onChange={(v) => set("title", v)} placeholder=" طلوع از کمپ بارگاه سوم" className="sm:col-span-2" />
          <TextField label="تاریخ" value={f.dateLabel} onChange={(v) => set("dateLabel", v)} placeholder="مهر ۱۴۰۵" />
          <TextField label="مکان" value={f.location} onChange={(v) => set("location", v)} placeholder="آلوارس، اردبیل" />
          <TextField label="قله" value={f.peak} onChange={(v) => set("peak", v)} placeholder="سبلان" />
          <TextField label="عکاس" value={f.photographer} onChange={(v) => set("photographer", v)} placeholder="نگار کریمی" />
          <SelectField label="دسته‌بندی" value={f.category} onChange={(v) => set("category", v)} options={CATEGORIES} />
          <div className="flex items-center justify-between rounded-xl border border-line bg-sand px-3.5 py-2.5">
            <div>
              <p className="text-xs font-bold text-forest-ink">تصویر کشیده (Tall)</p>
              <p className="text-[11px] text-smoke">در چیدمان کاشی‌وار بلندتر نمایش داده می‌شود.</p>
            </div>
            <Switch checked={f.tall} onCheckedChange={(v) => set("tall", v)} aria-label="تصویر کشیده" />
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

      <MediaPicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        onPick={(url) => {
          if (typeof url === "string") set("url", url);
        }}
        title="انتخاب تصویر گالری"
      />
    </Dialog>
  );
}

export function GallerySection() {
  const [editorOpen, setEditorOpen] = useState(false);
  const [form, setForm] = useState<GalleryForm>(emptyForm);

  const { data: items, isPending, refetch } = useQuery({
    queryKey: ["admin-gallery"],
    queryFn: () => adminApi<{ items: GalleryRow[] }>("/api/admin/gallery").then((d) => d?.items ?? []),
  });

  const remove = async (g: GalleryRow) => {
    const res = await adminApi(`/api/admin/gallery?id=${encodeURIComponent(g.id)}`, { method: "DELETE" });
    if (!res) return;
    toast.success(`تصویر «${g.title || "بدون عنوان"}» حذف شد.`);
    void refetch();
  };

  if (isPending || !items) return <AdminLoading />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-card px-4 py-3.5 shadow-card">
        <p className="text-sm font-extrabold text-forest-ink">{toFa(items.length)} تصویر در گالری</p>
        <Button size="sm" className="gap-1.5" onClick={() => { setForm(emptyForm()); setEditorOpen(true); }}>
          <Plus className="size-4" />
          تصویر جدید
        </Button>
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-line bg-card shadow-card">
          <EmptyHint icon={Images} title="گالری خالی است." desc="اولین تصویر کوهستان را بیفزایید." />
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
          {items.map((g) => (
            <div key={g.id} className="group overflow-hidden rounded-2xl border border-line bg-card shadow-card">
              <div className="relative">
                <img src={g.url} alt={g.title || "تصویر گالری"} className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-105" loading="lazy" />
                <span className="absolute right-2 top-2 rounded-full bg-forest px-2 py-0.5 text-[10px] font-bold text-white">
                  {g.category}
                </span>
              </div>
              <div className="space-y-1 p-3">
                <p className="truncate text-xs font-bold text-forest-ink">{g.title || "بدون عنوان"}</p>
                <p className="truncate text-[11px] text-smoke">
                  {g.peak || "—"} — {g.photographer || "—"}
                </p>
                <div className="flex items-center justify-between pt-1">
                  <Button variant="outline" size="sm" className="h-7 gap-1 px-2 text-[11px]" onClick={() => { setForm({ ...g }); setEditorOpen(true); }}>
                    <Pencil className="size-3" />
                    ویرایش
                  </Button>
                  <DeleteButton onConfirm={() => void remove(g)} message={`تصویر «${g.title || "بدون عنوان"}» حذف شود؟`} />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {editorOpen ? (
        <GalleryEditor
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
