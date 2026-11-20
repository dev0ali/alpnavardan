"use client";

import { useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Clock3,
  Columns3,
  Globe,
  Instagram,
  Mail,
  MapPin,
  MessageCircle,
  MessagesSquare,
  Pencil,
  Phone,
  Plus,
  Send,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DeleteButton,
  Field,
  MiniIconBtn,
  SectionCard,
  TextField,
  useExclusiveOpen,
} from "@/components/admin/admin-ui";
import {
  FOOTER_CONTACT_KEYS,
  FOOTER_SOCIAL_KEYS,
  FOOTER_TAGLINE_ICON_KEYS,
  FOOTER_TAGLINE_ICON_LABELS,
  footerTaglineIconKey,
  type FooterColumn,
  type FooterContactKey,
  type FooterLinkItem,
  type FooterSocialKey,
  type SiteSettings,
} from "@/lib/site-settings";
import { toFa } from "@/lib/fa";
import { cn } from "@/lib/utils";

/* ── متادیتا ── */

const SOCIAL_META: Record<FooterSocialKey, { label: string; Icon: typeof Instagram }> = {
  instagram: { label: "اینستاگرام", Icon: Instagram },
  telegram: { label: "تلگرام", Icon: Send },
  whatsapp: { label: "واتس‌اپ", Icon: MessageCircle },
  bale: { label: "بله", Icon: MessagesSquare },
  other: { label: "سایر شبکه‌ها", Icon: Globe },
};

const CONTACT_META: Record<FooterContactKey, { label: string; Icon: typeof Instagram }> = {
  address: { label: "لوکیشن", Icon: MapPin },
  phone: { label: "تلفن", Icon: Phone },
  email: { label: "ایمیل", Icon: Mail },
  domain: { label: "سایت", Icon: Globe },
  hours: { label: "تاریخ و زمان", Icon: Clock3 },
};

const COLUMN_NAME: Record<FooterColumn["id"], string> = {
  about: "درباره گروه",
  quick: "دسترسی سریع",
  services: "خدمات ما",
  contact: "تماس با ما",
};

/** عنوان پیش‌فرض هر ستون — برای پیش‌نمایش ردیف وقتی عنوان سفارشی خالی است */
const COLUMN_FALLBACK_TITLE: Record<FooterColumn["id"], string> = {
  about: "درباره گروه",
  quick: "دسترسی سریع",
  services: "خدمات ما",
  contact: "تماس با ما",
};

const newId = () =>
  typeof globalThis.crypto?.randomUUID === "function"
    ? globalThis.crypto.randomUUID()
    : `f-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

const blankLink = (): FooterLinkItem => ({ id: newId(), label: "", href: "" });

/** پیش‌نمایش یک‌خطی هر ستون برای ردیف فهرست */
function columnSummary(col: FooterColumn, settings: SiteSettings): string {
  switch (col.id) {
    case "about": {
      const parts: string[] = [];
      if (col.showLogo) parts.push("لوگو");
      if (col.showTitle) parts.push("عنوان");
      if (settings.footerDescription.trim()) parts.push("متن معرفی");
      if (col.socials.length > 0) parts.push(`${toFa(col.socials.length)} شبکه اجتماعی`);
      return parts.length > 0 ? parts.join("، ") : "خالی";
    }
    case "quick":
    case "services":
      return col.links.length > 0
        ? `عنوان: ${col.title} — ${toFa(col.links.length)} لینک`
        : `عنوان: ${col.title} — بدون لینک`;
    default:
      return `عنوان: ${col.title} — ${toFa(col.rows.filter((r) => r.enabled).length)} از ${toFa(col.rows.length)} سطر تماس`;
  }
}

/** پیش‌نمایش یک‌خطی بخش ۵ (کپی رایت) برای ردیف فهرست */
function copyrightSummary(copyright: string, tagline: string, iconRaw: string): string {
  const iconLabel = FOOTER_TAGLINE_ICON_LABELS[footerTaglineIconKey(iconRaw)];
  return [
    `کپی‌رایت: ${copyright.trim() || "خالی"}`,
    tagline.trim() ? `لاین پایانی: ${tagline.trim()}` : "بدون لاین پایانی",
    `آیکون: ${iconLabel}`,
  ].join(" — ");
}

/* ── دیالوگ ویرایش هر ستون ── */

function FooterColumnDialog({
  initial,
  index,
  settings,
  description,
  onDescriptionChange,
  onSave,
  onClose,
}: {
  initial: FooterColumn;
  index: number;
  settings: SiteSettings;
  /** متن معرفی فوتر — فیلد مشترک با تنظیمات سایت ← فوتر و کپی‌رایت */
  description: string;
  onDescriptionChange: (v: string) => void;
  onSave: (col: FooterColumn) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<FooterColumn>(() => JSON.parse(JSON.stringify(initial)) as FooterColumn);
  const [links, setLinks] = useState<FooterLinkItem[]>(
    draft.id === "quick" || draft.id === "services"
      ? (draft as Extract<FooterColumn, { links: FooterLinkItem[] }>).links.map((l) => ({ ...l }))
      : []
  );

  const setEnabled = (v: boolean) => setDraft((d) => ({ ...d, enabled: v }));

  const moveLink = (i: number, dir: -1 | 1) => {
    const t = i + dir;
    if (t < 0 || t >= links.length) return;
    const next = [...links];
    [next[i], next[t]] = [next[t], next[i]];
    setLinks(next);
  };

  const save = () => {
    if (draft.id === "quick" || draft.id === "services") {
      const withLinks = { ...draft, links } as FooterColumn;
      onSave(withLinks);
      return;
    }
    onSave(draft);
  };

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent
        className="max-h-[90vh] max-w-[calc(100%-2rem)] sm:max-w-lg overflow-x-hidden overflow-y-auto [&>*]:min-w-0"
        dir="rtl"
      >
        <DialogHeader className="text-right">
          <DialogTitle className="font-display text-xl text-forest-ink">
            ویرایش {toFa(index + 1)} — {COLUMN_NAME[initial.id]}
          </DialogTitle>
        </DialogHeader>
        <div className="min-w-0 space-y-3">
          {/* نمایش/عدم نمایش ستون — مثل بخش‌های اصلی صفحه */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-card px-3.5 py-2.5">
            <div>
              <p className="text-xs font-bold text-forest-ink">نمایش در فوتر</p>
              <p className="text-[11px] leading-4 text-smoke">خاموش = این ستون نمایش داده نمی‌شود و بقیهٔ ستون‌ها به ترتیب از راست جابه‌جا می‌شوند.</p>
            </div>
            <Switch checked={draft.enabled} onCheckedChange={setEnabled} aria-label="نمایش در فوتر" />
          </div>

          {draft.id === "about" ? (
            <AboutFields
              draft={draft}
              setDraft={setDraft}
              settings={settings}
              description={description}
              onDescriptionChange={onDescriptionChange}
            />
          ) : draft.id === "contact" ? (
            <ContactFields draft={draft} setDraft={setDraft} settings={settings} />
          ) : (
            <LinksFields
              title={draft.title}
              onTitleChange={(v) => setDraft((d) => ({ ...d, title: v }))}
              links={links}
              setLinks={setLinks}
            />
          )}
        </div>
        <DialogFooter className="gap-2">
          <Button type="button" onClick={save} className="min-w-28">
            ذخیره
          </Button>
          <Button type="button" variant="ghost" onClick={onClose}>
            انصراف
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ── فیلدهای ستون اول (درباره گروه) ── */

function AboutFields({
  draft,
  setDraft,
  settings,
  description,
  onDescriptionChange,
}: {
  draft: FooterColumn;
  setDraft: React.Dispatch<React.SetStateAction<FooterColumn>>;
  settings: SiteSettings;
  description: string;
  onDescriptionChange: (v: string) => void;
}) {
  const col = draft as Extract<FooterColumn, { id: "about" }>;
  const socialHref = (key: FooterSocialKey): string => {
    if (key === "instagram") return settings.instagram.trim();
    if (key === "telegram") return settings.telegram.trim();
    if (key === "whatsapp") return settings.whatsapp.trim();
    if (key === "bale") return settings.bale.trim();
    return settings.otherSocials.trim();
  };
  const toggleSocial = (key: FooterSocialKey, on: boolean) => {
    const next = on ? [...col.socials, key] : col.socials.filter((k) => k !== key);
    setDraft({ ...col, socials: next });
  };
  return (
    <>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-card px-3.5 py-2.5">
          <div className="min-w-0">
            <p className="text-xs font-bold text-forest-ink">لوگو</p>
            <p className="text-[11px] leading-4 text-smoke">تصویر لوگو از تنظیمات سایت ← هویت برند.</p>
          </div>
          <Switch
            checked={col.showLogo}
            onCheckedChange={(v) => setDraft({ ...col, showLogo: v })}
            aria-label="نمایش لوگو"
          />
        </div>
        <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-card px-3.5 py-2.5">
          <div className="min-w-0">
            <p className="text-xs font-bold text-forest-ink">عنوان</p>
            <p className="text-[11px] leading-4 text-smoke">خالی = نام گروه از تنظیمات سایت.</p>
          </div>
          <Switch
            checked={col.showTitle}
            onCheckedChange={(v) => setDraft({ ...col, showTitle: v })}
            aria-label="نمایش عنوان"
          />
        </div>
      </div>
      {col.showTitle && (
        <TextField
          label="عنوان ستون"
          value={col.title}
          onChange={(v) => setDraft({ ...col, title: v })}
          placeholder={settings.clubName}
          hint="خالی = نام گروه از تنظیمات سایت ← هویت برند."
        />
      )}
      <Field
        label="متن زیر عنوان"
        hint="همان «متن معرفی فوتر» انتهای همین باکس فوتر است."
      >
        <Textarea
          rows={3}
          value={description}
          placeholder={settings.footerDescription}
          onChange={(e) => onDescriptionChange(e.target.value)}
        />
      </Field>
      <Field
        label="شبکه‌های اجتماعی"
        hint="لینک هر شبکه از «تنظیمات سایت ← شبکه‌های اجتماعی» خوانده می‌شود — شبکه‌ای که آنجا خالی باشد نمایش داده نمی‌شود."
      >
        <div className="space-y-1.5">
          {FOOTER_SOCIAL_KEYS.map((key) => {
            const meta = SOCIAL_META[key];
            const href = socialHref(key);
            const on = col.socials.includes(key);
            return (
              <div
                key={key}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg border bg-card p-2",
                  on ? "border-forest/40 bg-forest-tint/40" : "border-line"
                )}
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-forest-tint text-forest-ink">
                  <meta.Icon className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] font-bold text-forest-ink">{meta.label}</p>
                  <p className="truncate text-[10.5px] text-smoke" dir="ltr">
                    {href || "لینک در تنظیمات سایت خالی است"}
                  </p>
                </div>
                <Switch checked={on} onCheckedChange={(v) => toggleSocial(key, v)} aria-label={`نمایش ${meta.label}`} />
              </div>
            );
          })}
        </div>
      </Field>
    </>
  );
}

/* ── فیلدهای ستون‌های لینکی (دسترسی سریع / خدمات ما) ── */

function LinksFields({
  title,
  onTitleChange,
  links,
  setLinks,
}: {
  title: string;
  onTitleChange: (v: string) => void;
  links: FooterLinkItem[];
  setLinks: React.Dispatch<React.SetStateAction<FooterLinkItem[]>>;
}) {
  const move = (i: number, dir: -1 | 1) => {
    const t = i + dir;
    if (t < 0 || t >= links.length) return;
    const next = [...links];
    [next[i], next[t]] = [next[t], next[i]];
    setLinks(next);
  };
  return (
    <>
      <TextField label="عنوان ستون" value={title} onChange={onTitleChange} placeholder="مثلاً دسترسی سریع" />
      <div className="space-y-2 rounded-xl border border-line bg-sand/60 p-3">
        <div className="flex items-center justify-between">
          <p className="text-xs font-bold text-forest-ink">لینک‌ها ({toFa(links.length)})</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1"
            onClick={() => setLinks([...links, blankLink()])}
          >
            <Plus className="size-3.5" />
            افزودن لینک
          </Button>
        </div>
        {links.length === 0 ? (
          <p className="text-[11px] text-smoke">لینکی ثبت نشده است.</p>
        ) : (
          links.map((l, i) => (
            <div key={l.id} className="space-y-2 rounded-lg border border-line bg-card p-2">
              <div className="flex items-center gap-2">
                <span className="grid size-6 shrink-0 place-items-center rounded-md bg-forest-tint text-[10px] font-extrabold text-forest-ink">
                  {i + 1}
                </span>
                <Input
                  value={l.label}
                  onChange={(e) => setLinks(links.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
                  placeholder="متن لینک"
                  aria-label={`متن لینک ${toFa(i + 1)}`}
                  className="h-9 text-[13px]"
                  maxLength={60}
                />
                <div className="flex shrink-0 items-center gap-0.5">
                  <DeleteButton
                    title="حذف لینک"
                    message={`لینک «${l.label || "بدون متن"}» حذف می‌شود. مطمئنید؟`}
                    onConfirm={() => setLinks(links.filter((_, j) => j !== i))}
                  />
                  <MiniIconBtn icon={ChevronUp} title="انتقال به بالا" disabled={i === 0} onClick={() => move(i, -1)} />
                  <MiniIconBtn icon={ChevronDown} title="انتقال به پایین" disabled={i === links.length - 1} onClick={() => move(i, 1)} />
                </div>
              </div>
              <Input
                value={l.href}
                onChange={(e) => setLinks(links.map((x, j) => (j === i ? { ...x, href: e.target.value } : x)))}
                placeholder="/programs یا https://…"
                aria-label={`لینک ${toFa(i + 1)}`}
                dir="ltr"
                className="h-8 text-left text-[12px]"
              />
            </div>
          ))
        )}
      </div>
    </>
  );
}

/* ── فیلدهای ستون چهارم (تماس با ما) ── */

function ContactFields({
  draft,
  setDraft,
  settings,
}: {
  draft: FooterColumn;
  setDraft: React.Dispatch<React.SetStateAction<FooterColumn>>;
  settings: SiteSettings;
}) {
  const col = draft as Extract<FooterColumn, { id: "contact" }>;
  const settingsValue = (key: FooterContactKey): string => {
    if (key === "address") return settings.address;
    if (key === "phone") return settings.phone;
    if (key === "email") return settings.email;
    if (key === "domain") return settings.domain;
    return settings.workingHours;
  };
  const setRow = (key: FooterContactKey, patch: { enabled?: boolean; value?: string }) => {
    setDraft({
      ...col,
      rows: col.rows.map((r) => (r.key === key ? { ...r, ...patch } : r)),
    });
  };
  return (
    <>
      <TextField label="عنوان ستون" value={col.title} onChange={(v) => setDraft({ ...col, title: v })} placeholder="تماس با ما" />
      <div className="space-y-2">
        {col.rows.map((row) => {
          const meta = CONTACT_META[row.key];
          return (
            <div key={row.key} className={cn("rounded-xl border bg-card p-2.5", row.enabled ? "border-line" : "border-dashed opacity-70")}>
              <div className="flex items-center gap-2.5">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-forest-tint text-forest-ink">
                  <meta.Icon className="size-4" />
                </span>
                <p className="min-w-0 flex-1 text-xs font-bold text-forest-ink">
                  {meta.label}
                  {!row.enabled && (
                    <span className="mr-2 rounded-full bg-sand px-2 py-0.5 text-[10px] font-bold text-smoke">مخفی</span>
                  )}
                </p>
                <Switch
                  checked={row.enabled}
                  onCheckedChange={(v) => setRow(row.key, { enabled: v })}
                  aria-label={`نمایش ${meta.label}`}
                />
              </div>
              {row.enabled && (
                <Input
                  value={row.value}
                  onChange={(e) => setRow(row.key, { value: e.target.value })}
                  placeholder={settingsValue(row.key) || `مقدار ${meta.label}`}
                  aria-label={`مقدار ${meta.label}`}
                  dir={row.key === "phone" || row.key === "email" || row.key === "domain" ? "ltr" : undefined}
                  className={cn("mt-2 h-9 text-[13px]", (row.key === "phone" || row.key === "email" || row.key === "domain") && "text-left")}
                  maxLength={200}
                />
              )}
              {row.enabled && (
                <p className="mt-1 text-[10.5px] leading-4 text-smoke">خالی = همان مقدار «تنظیمات سایت ← تماس».</p>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

/* ── مدیر فوتر — باکس «فوتر» زیر باکس «منوی سایت» ──

   کنترل‌شده (مثل SiteMenuManager): تغییرها فقط در state والد می‌نشینند و
   با دکمهٔ «ذخیره تغییرات» پایین صفحه در سایت اعمال می‌شوند.
   فهرست ۵ ردیفی: ۴ ستون فوتر + ردیف ۵ «کپی رایت» با دقیقاً همان شکل ردیف‌ها؛
   دکمه‌های بالا/پایین ردیف ۵ قفل‌اند (ترتیبش ثابت است) و ویرایشش در دیالوگ
   «ویرایش ۵ — کپی رایت» انجام می‌شود: متن کپی‌رایت، لاین پایانی فوتر و نام
   آیکون کنارش — آیکون فقط یک فیلد متنی ساده است، بدون پیکر (خواستهٔ کاربر). */

/* ── دیالوگ ویرایش بخش ۵ (کپی رایت) ── */

/** فهرست نام‌های مجاز برای فیلد متنی آیکون */
const TAGLINE_ICON_HINT = FOOTER_TAGLINE_ICON_KEYS.map(
  (k) => `${k} (${FOOTER_TAGLINE_ICON_LABELS[k]})`
).join("، ");

function CopyrightDialog({
  initialCopyright,
  initialTagline,
  initialIcon,
  onSave,
  onClose,
}: {
  initialCopyright: string;
  initialTagline: string;
  initialIcon: string;
  onSave: (next: { copyright: string; tagline: string; icon: string }) => void;
  onClose: () => void;
}) {
  const [copyright, setCopyright] = useState(initialCopyright);
  const [tagline, setTagline] = useState(initialTagline);
  const [icon, setIcon] = useState(initialIcon);
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent
        className="max-h-[90vh] max-w-[calc(100%-2rem)] sm:max-w-lg overflow-x-hidden overflow-y-auto [&>*]:min-w-0"
        dir="rtl"
      >
        <DialogHeader className="text-right">
          <DialogTitle className="font-display text-xl text-forest-ink">
            ویرایش {toFa(5)} — کپی رایت
          </DialogTitle>
        </DialogHeader>
        <div className="min-w-0 space-y-3">
          <Field
            label="متن کپی‌رایت"
            hint="خط پایین فوتر — عبارت {year} به‌صورت خودکار با سال جاری شمسی جایگزین می‌شود."
          >
            <Input
              value={copyright}
              onChange={(e) => setCopyright(e.target.value)}
              placeholder="مثلاً © {year} نام گروه — تمامی حقوق محفوظ است."
              maxLength={200}
            />
          </Field>
          <TextField
            label="لاین پایانی فوتر"
            value={tagline}
            onChange={setTagline}
            placeholder="مثلاً به بلندای آرزوها صعود کن"
            hint="جملهٔ کنار کپی‌رایت — خالی = نمایش داده نمی‌شود."
          />
          <Field
            label="آیکون کنار لاین پایانی"
            hint={`نام آیکون از فهرست: ${TAGLINE_ICON_HINT} — نام خالی یا نامعتبر = mountain (کوه).`}
          >
            <Input
              value={icon}
              onChange={(e) => setIcon(e.target.value)}
              placeholder="mountain"
              dir="ltr"
              className="text-left"
              maxLength={40}
            />
          </Field>
        </div>
        <DialogFooter className="gap-2">
          <Button
            type="button"
            className="min-w-28"
            onClick={() =>
              onSave({
                copyright: copyright.trim(),
                tagline: tagline.trim(),
                icon: footerTaglineIconKey(icon),
              })
            }
          >
            ذخیره
          </Button>
          <Button type="button" variant="ghost" onClick={onClose}>
            انصراف
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function FooterManager({
  columns,
  settings,
  description,
  onDescriptionChange,
  copyright,
  onCopyrightChange,
  tagline,
  onTaglineChange,
  taglineIcon,
  onTaglineIconChange,
  onChange,
}: {
  columns: FooterColumn[];
  /** تنظیمات سایت — برای پیش‌نمایش لینک شبکه‌ها و placeholder مقادیر تماس */
  settings: SiteSettings;
  description: string;
  onDescriptionChange: (v: string) => void;
  /** متن کپی‌رایت — با {year} خودکار سال شمسی می‌گیرد */
  copyright: string;
  onCopyrightChange: (v: string) => void;
  /** لاین پایانی فوتر — خالی = نمایش داده نمی‌شود */
  tagline: string;
  onTaglineChange: (v: string) => void;
  /** آیکون کنار لاین پایانی — کلید از FOOTER_TAGLINE_ICON_KEYS */
  taglineIcon: string;
  onTaglineIconChange: (v: string) => void;
  onChange: (columns: FooterColumn[]) => void;
}) {
  const [editing, setEditing] = useState<{ column: FooterColumn; index: number } | null>(null);
  const [open, setOpen] = useExclusiveOpen("site-customize");
  const [textsEditing, setTextsEditing] = useState(false);

  const move = (i: number, dir: -1 | 1) => {
    const t = i + dir;
    if (t < 0 || t >= columns.length) return;
    const next = [...columns];
    [next[i], next[t]] = [next[t], next[i]];
    onChange(next);
  };

  const saveEditing = (saved: FooterColumn) => {
    if (!editing) return;
    onChange(columns.map((c, i) => (i === editing.index ? saved : c)));
    setEditing(null);
  };

  return (
    <>
      <SectionCard
        title="فوتر"
        desc="۴ ستون فوتر سایت و بخش کپی رایت — ویرایش، جابه‌جایی و عدم نمایش هر ستون (ترتیب بخش ۵ ثابت است). تغییرها با «ذخیره تغییرات» پایین صفحه در سایت اعمال می‌شوند."
        icon={Columns3}
        onHeaderToggle={() => setOpen((v) => !v)}
        headerExpanded={open}
      >
        <div className={cn("grid transition-all duration-300", open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")}>
          <div className="overflow-hidden">
            <div className="space-y-2">
              {columns.map((col, i) => (
                <div
                  key={col.id}
                  className={cn("rounded-xl border bg-card p-2.5", col.enabled ? "border-line" : "border-dashed opacity-70")}
                >
                  <div className="flex items-center gap-2">
                    <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-forest-tint text-[11px] font-extrabold text-forest-ink">
                      {i + 1}
                    </span>
                    <div className="min-w-0 flex-1 overflow-hidden">
                      <p className={cn("shrink-0 text-sm font-bold", col.enabled ? "text-forest-ink" : "text-smoke line-through")}>
                        {COLUMN_NAME[col.id]}
                        {!col.enabled && (
                          <span className="mr-2 rounded-full bg-sand px-2 py-0.5 text-[10px] font-bold text-smoke no-underline">
                            عدم نمایش
                          </span>
                        )}
                      </p>
                      <p className="truncate text-[11px] text-smoke" dir="auto">
                        {columnSummary(col, settings)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <MiniIconBtn icon={Pencil} title="ویرایش ستون" onClick={() => setEditing({ column: JSON.parse(JSON.stringify(col)) as FooterColumn, index: i })} />
                      <MiniIconBtn icon={ChevronUp} title="انتقال به بالا" disabled={i === 0} onClick={() => move(i, -1)} />
                      <MiniIconBtn icon={ChevronDown} title="انتقال به پایین" disabled={i === columns.length - 1} onClick={() => move(i, 1)} />
                    </div>
                  </div>
                </div>
              ))}

              {/* بخش ۵ — کپی رایت: دقیقاً همان شکل ردیف‌های بالا؛ فقط ویرایش دارد و
                  دکمه‌های بالا/پایینش قفل‌اند چون ترتیبش ثابت است (خواستهٔ کاربر). */}
              <div className="rounded-xl border border-line bg-card p-2.5">
                <div className="flex items-center gap-2">
                  <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-forest-tint text-[11px] font-extrabold text-forest-ink">
                    {5}
                  </span>
                  <div className="min-w-0 flex-1 overflow-hidden">
                    <p className="shrink-0 text-sm font-bold text-forest-ink">کپی رایت</p>
                    <p className="truncate text-[11px] text-smoke" dir="auto">
                      {copyrightSummary(copyright, tagline, taglineIcon)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <MiniIconBtn icon={Pencil} title="ویرایش کپی رایت" onClick={() => setTextsEditing(true)} />
                    <MiniIconBtn icon={ChevronUp} title="قفل — ترتیب این بخش ثابت است" disabled onClick={() => undefined} />
                    <MiniIconBtn icon={ChevronDown} title="قفل — ترتیب این بخش ثابت است" disabled onClick={() => undefined} />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </SectionCard>

      {editing && (
        <FooterColumnDialog
          initial={editing.column}
          index={editing.index}
          settings={settings}
          description={description}
          onDescriptionChange={onDescriptionChange}
          onClose={() => setEditing(null)}
          onSave={saveEditing}
        />
      )}

      {textsEditing && (
        <CopyrightDialog
          initialCopyright={copyright}
          initialTagline={tagline}
          initialIcon={footerTaglineIconKey(taglineIcon)}
          onClose={() => setTextsEditing(false)}
          onSave={(next) => {
            onCopyrightChange(next.copyright);
            onTaglineChange(next.tagline);
            onTaglineIconChange(next.icon);
            setTextsEditing(false);
          }}
        />
      )}
    </>
  );
}
