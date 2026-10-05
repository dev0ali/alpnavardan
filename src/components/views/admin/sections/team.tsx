"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Droplet, Loader2, Pencil, Plus, Sun, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
  NumField,
  TextField,
} from "@/components/admin/admin-ui";
import { adminApi } from "@/components/admin/api";
import { toFa } from "@/lib/fa";

interface TeamRow {
  id: string;
  name: string;
  role: string;
  bio: string;
  image: string;
  active: boolean;
  sortOrder: number;
}

interface TeamForm {
  id: string | null;
  name: string;
  role: string;
  bio: string;
  image: string;
  sortOrder: number;
}

const emptyForm = (): TeamForm => ({ id: null, name: "", role: "", bio: "", image: "", sortOrder: 0 });

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "؟";
  return parts.slice(0, 2).map((p) => p.charAt(0)).join("·");
}

function TeamEditor({
  form,
  onClose,
  onSaved,
}: {
  form: TeamForm;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [f, setF] = useState<TeamForm>(form);
  const [busy, setBusy] = useState(false);

  const set = <K extends keyof TeamForm>(key: K, value: TeamForm[K]) =>
    setF((prev) => ({ ...prev, [key]: value }));

  const save = async () => {
    if (!f.name.trim() || !f.role.trim()) {
      toast.error("نام و نقش عضو تیم الزامی است.");
      return;
    }
    setBusy(true);
    const res = await adminApi("/api/admin/team", { method: f.id ? "PUT" : "POST", body: { ...f, active: true } });
    setBusy(false);
    if (!res) return;
    toast.success(f.id ? "اطلاعات عضو تیم به‌روزرسانی شد." : "عضو جدید به تیم افزوده شد.");
    onSaved();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader className="text-right">
          <DialogTitle className="font-display text-xl text-forest-ink">
            {f.id ? `ویرایش: ${f.name}` : "عضو جدید تیم"}
          </DialogTitle>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="نام و نام خانوادگی" value={f.name} onChange={(v) => set("name", v)} placeholder="مهدی رضایی" className="sm:col-span-2" />
          <TextField label="نقش" value={f.role} onChange={(v) => set("role", v)} placeholder="سرپرست صعودهای فنی" />
          <NumField label="ترتیب نمایش" value={f.sortOrder} onChange={(v) => set("sortOrder", v)} />
          <TextField label="آدرس تصویر (اختیاری)" value={f.image} onChange={(v) => set("image", v)} placeholder="https://…" className="sm:col-span-2" />
          <div className="sm:col-span-2">
            <p className="mb-1.5 text-xs font-bold text-forest-ink">معرفی کوتاه</p>
            <Textarea rows={3} value={f.bio} onChange={(e) => set("bio", e.target.value)} placeholder="سوابق، گواهینامه‌ها و علاقه‌مندی‌ها…" />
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

export function TeamSection() {
  const [editorOpen, setEditorOpen] = useState(false);
  const [form, setForm] = useState<TeamForm>(emptyForm);

  const { data: items, isPending, refetch } = useQuery({
    queryKey: ["admin-team"],
    queryFn: () => adminApi<{ items: TeamRow[] }>("/api/admin/team").then((d) => d?.items ?? []),
  });

  const toggleActive = async (m: TeamRow) => {
    const res = await adminApi("/api/admin/team", {
      method: "PUT",
      body: { id: m.id, name: m.name, role: m.role, bio: m.bio, image: m.image, active: !m.active, sortOrder: m.sortOrder },
    });
    if (!res) return;
    toast.success(!m.active ? `«${m.name}» فعال شد.` : `«${m.name}» غیرفعال شد.`);
    void refetch();
  };

  const remove = async (m: TeamRow) => {
    const res = await adminApi(`/api/admin/team?id=${encodeURIComponent(m.id)}`, { method: "DELETE" });
    if (!res) return;
    toast.success(`«${m.name}» از تیم حذف شد.`);
    void refetch();
  };

  if (isPending || !items) return <AdminLoading />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-card px-4 py-3.5 shadow-card">
        <p className="text-sm font-extrabold text-forest-ink">
          {toFa(items.length)} عضو — {toFa(items.filter((m) => m.active).length)} فعال
        </p>
        <Button size="sm" className="gap-1.5" onClick={() => { setForm(emptyForm()); setEditorOpen(true); }}>
          <Plus className="size-4" />
          عضو جدید
        </Button>
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-line bg-card shadow-card">
          <EmptyHint icon={Users} title="فهرست تیم خالی است." desc="سرپرستان و مربیان باشگاه را بیفزایید." />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((m) => (
            <div key={m.id} className="flex flex-col rounded-2xl border border-line bg-card p-4 shadow-card">
              <div className="flex items-center gap-3">
                {m.image ? (
                  <img src={m.image} alt={m.name} className="size-14 rounded-2xl border border-line object-cover" />
                ) : (
                  <span className="flex size-14 items-center justify-center rounded-2xl bg-forest-tint font-display text-lg text-forest-ink">
                    {initialsOf(m.name)}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="truncate font-extrabold text-forest-ink">{m.name}</p>
                  <p className="truncate text-xs text-smoke">{m.role}</p>
                  <p className="mt-0.5 text-[10px] text-smoke">ترتیب: {toFa(m.sortOrder)}</p>
                </div>
              </div>
              {m.bio ? <p className="mt-3 line-clamp-3 text-xs leading-6 text-ink">{m.bio}</p> : null}

              {/* فعال / غیرفعال — styled switch with visible state labels */}
              <div className="mt-3 flex items-center justify-between rounded-xl border border-line bg-sand px-3 py-2">
                <span className="flex items-center gap-1.5">
                  {m.active ? (
                    <Sun className="size-4 text-sun-deep" aria-hidden />
                  ) : (
                    <Droplet className="size-4 text-lake" aria-hidden />
                  )}
                  <span className={`text-xs font-bold ${m.active ? "text-forest-ink" : "text-smoke"}`}>
                    {m.active ? "فعال" : "غیرفعال"}
                  </span>
                </span>
                <Switch
                  checked={m.active}
                  onCheckedChange={() => void toggleActive(m)}
                  aria-label={`تغییر وضعیت ${m.name}`}
                />
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
                <Button variant="outline" size="sm" className="gap-1.5" onClick={() => { setForm({ id: m.id, name: m.name, role: m.role, bio: m.bio, image: m.image, sortOrder: m.sortOrder }); setEditorOpen(true); }}>
                  <Pencil className="size-3.5" />
                  ویرایش
                </Button>
                <DeleteButton onConfirm={() => void remove(m)} message={`«${m.name}» از تیم حذف شود؟`} />
              </div>
            </div>
          ))}
        </div>
      )}

      {editorOpen ? (
        <TeamEditor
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
