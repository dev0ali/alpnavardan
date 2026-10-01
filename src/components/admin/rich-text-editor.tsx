"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Eraser,
  Heading2,
  Heading3,
  Quote,
  List,
  ListOrdered,
  Table,
  Link2,
  ImagePlus,
  Minus,
  AlignRight,
  AlignCenter,
  AlignLeft,
  AlignJustify,
  SeparatorVertical,
  Undo2,
  Redo2,
  Loader2,
  AlignStartVertical,
  Sparkles,
  ChevronDown,
  Type,
  Baseline,
  TriangleAlert,
  ListChecks,
  Lightbulb,
  CircleAlert,
  Footprints,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAdminAuth } from "@/lib/admin-auth-client";
import { cn } from "@/lib/utils";

/**
 * RichTextEditor — ویرایشگر متن با نوار ابزار کامل (B7 + round 7):
 * بولد/ایتالیک/آندرلاین/خط‌خورده، حذف قالب‌بندی، تیتر، نقل‌قول، لیست، جدول،
 * لینک، تصویر (آپلود به کتابخانه رسانه)، خط جداکننده، ترازبندی (راست/وسط/چپ/دوطرفه)،
 * راست‌به‌چپ/چپ‌به‌راست، رنگ متن، قلم، «المان‌ها» (جعبهٔ هشدار/بررسی/نکته/مهم،
 * گام‌ها، فهرست‌ها) و برگشت/جلو.
 * خروجی HTML است؛ در سمت نمایش با RichHtml پاک‌سازی و رندر می‌شود.
 * نکتهٔ پاک‌سازی: به‌جای ویژگی class/data از استایل inline استفاده می‌کنیم
 * (sanitizer فقط dir/style/href/src/… را نگه می‌دارد) و با styleWithCSS خروجی
 * foreColor/fontName/justify به <span style="…"> تبدیل می‌شود تا از allowlist عبور کند.
 */

interface ToolbarSpec {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  run: (ctx: EditorCtx) => void;
  activeCmd?: string;
}

interface InsertSpec {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  color?: string;
  run: (ctx: EditorCtx) => void;
}

interface EditorCtx {
  exec: (cmd: string, value?: string) => void;
  insertHtml: (html: string) => void;
}

const TABLE_HTML =
  '<table dir="rtl" style="border-collapse:collapse;min-width:60%"><tbody>' +
  Array.from({ length: 3 })
    .map(
      (_, r) =>
        "<tr>" +
        Array.from({ length: 3 })
          .map(() => `<td style="border:1px solid #c9c2b4;padding:6px 10px;">${r === 0 ? "عنوان" : "—"}</td>`)
          .join("") +
        "</tr>"
    )
    .join("") +
  "</tbody></table><p><br/></p>";

/* ── درج ویژه: جعبه‌های رنگی (استایل inline تا از sanitizer عبور کند) ── */

type CalloutKind = "warn" | "check" | "tip" | "important";

const CALLOUT_DEFS: Record<
  CalloutKind,
  { label: string; emoji: string; accent: string; bg: string; titleColor: string; border: string; sample: string }
> = {
  warn: {
    label: "هشدار",
    emoji: "⚠️",
    accent: "#d97706",
    bg: "#fdf3e3",
    titleColor: "#92400e",
    border: "#ecd9b0",
    sample: "اینجا متن هشدار را بنویسید — مثلاً شرایط جوی نامساعد یا خطر مسیر…",
  },
  check: {
    label: "بررسی/چک‌لیست",
    emoji: "✅",
    accent: "#16a34a",
    bg: "#f0fdf4",
    titleColor: "#166534",
    border: "#c8e6c9",
    sample: "",
  },
  tip: {
    label: "نکته",
    emoji: "💡",
    accent: "#0f766e",
    bg: "#effdfb",
    titleColor: "#115e59",
    border: "#bfe8e2",
    sample: "اینجا متن نکته را بنویسید — تجربه یا توصیهٔ کاربردی…",
  },
  important: {
    label: "مهم",
    emoji: "❗",
    accent: "#dc2626",
    bg: "#fef2f2",
    titleColor: "#991b1b",
    border: "#fecaca",
    sample: "اینجا متن بخش مهم را بنویسید — نکات حیاتی ایمنی…",
  },
};

function calloutHtml(kind: CalloutKind): string {
  const c = CALLOUT_DEFS[kind];
  const box =
    `<div dir="rtl" style="border:1px solid ${c.border};border-right:4px solid ${c.accent};` +
    `background:${c.bg};border-radius:12px;padding:10px 14px;margin:12px 0;">` +
    `<b style="color:${c.titleColor};">${c.emoji} ${c.label} — </b>`;
  if (kind === "check") {
    return (
      box +
      '<ul style="margin:4px 0 0;padding-inline-start:0;list-style:none;">' +
      "<li>✅ آیتم اول چک‌لیست</li>" +
      "<li>⬜ آیتم دوم چک‌لیست</li>" +
      "<li>⬜ آیتم سوم چک‌لیست</li>" +
      "</ul></div><p><br/></p>"
    );
  }
  return box + c.sample + "</div><p><br/></p>";
}

const STEPS_HTML =
  '<ol dir="rtl"><li>گام اول — مقدمات و آمادگی…</li><li>گام دوم — مسیر و حرکت…</li><li>گام سوم — بازگشت و جمع‌بندی…</li></ol><p><br/></p>';

const INSERTS: InsertSpec[] = [
  { icon: TriangleAlert, label: "هشدار", color: "#d97706", run: ({ insertHtml: i }) => i(calloutHtml("warn")) },
  { icon: ListChecks, label: "بررسی/چک‌لیست", color: "#16a34a", run: ({ insertHtml: i }) => i(calloutHtml("check")) },
  { icon: Lightbulb, label: "نکته", color: "#0f766e", run: ({ insertHtml: i }) => i(calloutHtml("tip")) },
  { icon: CircleAlert, label: "مهم", color: "#dc2626", run: ({ insertHtml: i }) => i(calloutHtml("important")) },
  { icon: Footprints, label: "گام‌ها", run: ({ insertHtml: i }) => i(STEPS_HTML) },
  { icon: List, label: "فهرست نقطه‌ای", run: ({ exec: e }) => e("insertUnorderedList") },
  { icon: ListOrdered, label: "فهرست شماره‌ای", run: ({ exec: e }) => e("insertOrderedList") },
  { icon: Table, label: "جدول", run: ({ insertHtml: i }) => i(TABLE_HTML) },
  { icon: Minus, label: "خط جداکننده", run: ({ exec: e }) => e("insertHorizontalRule") },
];

/* ── رنگ متن (پالت سایت: سرمه‌ای/جنگلی/کهربایی — بدون آبی و بنفش) ── */

const TEXT_COLORS: { label: string; hex: string }[] = [
  { label: "پیش‌فرض (مشکی)", hex: "#1a1a1a" },
  { label: "سرمه‌ای", hex: "#1e3a63" },
  { label: "سبز جنگلی", hex: "#2D5016" },
  { label: "سبز", hex: "#16a34a" },
  { label: "فیروزه‌ای", hex: "#0f766e" },
  { label: "قرمز", hex: "#dc2626" },
  { label: "نارنجی", hex: "#ea580c" },
  { label: "کهربایی", hex: "#d97706" },
  { label: "خاکستری", hex: "#6b7280" },
  { label: "سفید", hex: "#ffffff" },
];

/* ── قلم متن ── */

const FONT_FAMILIES: { label: string; value: string }[] = [
  { label: "وزیرمتن", value: "Vazirmatn" },
  { label: "تاهوما", value: "Tahoma" },
  { label: "آریال", value: "Arial" },
  { label: "تایمز", value: "'Times New Roman'" },
  { label: "هم‌عرض", value: "monospace" },
];

const TOOL_BTN =
  "size-8 grid place-items-center rounded-md text-smoke transition-colors hover:bg-forest-tint hover:text-forest-ink";

export function RichTextEditor({
  value,
  onChange,
  minHeight = 220,
  placeholder = "متن را اینجا بنویسید…",
}: {
  value: string;
  onChange: (html: string) => void;
  minHeight?: number;
  placeholder?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [busyImg, setBusyImg] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [clrOpen, setClrOpen] = useState(false);
  const [lastColor, setLastColor] = useState("#1a1a1a");
  const [fontPick, setFontPick] = useState(""); // «""» یعنی هیچ — همیشه «قلم» نشان داده می‌شود
  const token = useAdminAuth((s) => s.token);

  /* مقدار خارجی فقط وقتی داخل ادیتور تفاوت دارد تزریق می‌شود (حفظ کرسر).
     فقط هنگام mount اجرا می‌شود — تغییرهای بیرونی با key ریمونت می‌شوند.
     + Enter پاراگراف <p> بسازد (نه div) و خروجی به‌صورت استایل inline باشد
     تا bold/color/font/align از پاک‌سازی sanitizer عبور کنند. */
  useEffect(() => {
    const el = ref.current;
    if (el && value !== el.innerHTML) el.innerHTML = value || "";
    document.execCommand("defaultParagraphSeparator", false, "p");
    document.execCommand("styleWithCSS", false, "true");
  }, []);

  const emit = useCallback(() => {
    if (ref.current) onChange(ref.current.innerHTML);
  }, [onChange]);

  /**
   * اطمینان از وجود کرسر داخل ادیتور — اگر انتخابی نبود (مثلاً کاربر مستقیم از
   * منوی «المان‌ها» آمد یا فوکوس برنامه‌ای است)، کرسر را انتهای متن می‌گذاریم
   * تا insertHTML/execCommand حتماً داخل ناحیهٔ ویرایش اعمال شود.
   */
  const ensureCaret = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    const sel = window.getSelection();
    if (!sel) return;
    const hasSelInside =
      sel.rangeCount > 0 && sel.anchorNode !== null && el.contains(sel.anchorNode);
    if (!hasSelInside) {
      const range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false); // انتهای متن
      sel.removeAllRanges();
      sel.addRange(range);
    }
  }, []);

  const exec = useCallback(
    (cmd: string, v?: string) => {
      ensureCaret();
      document.execCommand(cmd, false, v);
      emit();
    },
    [emit, ensureCaret]
  );

  /**
   * درج HTML به‌صورت DOM مستقیم (نه execCommand) — کروم در بعضی حالت‌ها
   * (متن سادهٔ بدون پاراگراف) wrapper div و استایل‌های inline را هنگام
   * insertHTML حذف می‌کند؛ با Range.insertNode ساختار و استایل جعبه‌ها
   * همیشه سر جای خودش می‌ماند. بعد از محتوا یک پاراگراف خالی برای ادامهٔ
   * تایپ اضافه می‌شود و کرسر آنجا قرار می‌گیرد.
   */
  const insertHtml = useCallback(
    (html: string) => {
      const el = ref.current;
      if (!el) return;
      ensureCaret();
      const tpl = document.createRange().createContextualFragment(html);
      const sel = window.getSelection();
      const range =
        sel && sel.rangeCount > 0 && el.contains(sel.getRangeAt(0).startContainer)
          ? sel.getRangeAt(0)
          : null;

      const tail = document.createElement("p");
      tail.innerHTML = "<br>";

      if (range && sel) {
        range.deleteContents();
        const nodes = Array.from(tpl.childNodes);
        range.insertNode(tail);
        for (let i = nodes.length - 1; i >= 0; i--) range.insertNode(nodes[i]);
        range.setStartAfter(tail);
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
      } else {
        el.appendChild(tpl);
        el.appendChild(tail);
      }
      emit();
    },
    [emit, ensureCaret]
  );

  /** آپلود تصویر به کتابخانه رسانه + درج در متن */
  const uploadImage = async (file: File) => {
    if (!token) {
      toast.error("نشست مدیریت یافت نشد — دوباره وارد شوید.");
      return;
    }
    setBusyImg(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/admin/media", { method: "POST", headers: { "x-admin-key": token }, body: fd });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; url?: string; error?: string } | null;
      if (res.ok && data?.url) {
        insertHtml(
          `<img src="${data.url}" alt="تصویر درون‌متنی" style="max-width:100%;height:auto;border-radius:12px;" />`
        );
        toast.success("تصویر در متن درج شد.");
      } else {
        toast.error(data?.error ?? "آپلود تصویر انجام نشد.");
      }
    } catch {
      toast.error("ارتباط با سرور برقرار نشد.");
    } finally {
      setBusyImg(false);
    }
  };

  const applyLink = () => {
    const url = linkUrl.trim();
    if (!url) return;
    const safe = /^https?:\/\//i.test(url) ? url : `https://${url}`;
    exec("createLink", safe);
    setLinkUrl("");
    setLinkOpen(false);
  };

  const TOOLS: ToolbarSpec[] = [
    { icon: Bold, title: "بولد", run: ({ exec: e }) => e("bold"), activeCmd: "bold" },
    { icon: Italic, title: "ایتالیک", run: ({ exec: e }) => e("italic"), activeCmd: "italic" },
    { icon: Underline, title: "آندرلاین", run: ({ exec: e }) => e("underline"), activeCmd: "underline" },
    { icon: Strikethrough, title: "خط‌خورده", run: ({ exec: e }) => e("strikeThrough"), activeCmd: "strikeThrough" },
    { icon: Eraser, title: "حذف قالب‌بندی", run: ({ exec: e }) => e("removeFormat") },
    { icon: Heading2, title: "تیتر بزرگ", run: ({ exec: e }) => e("formatBlock", "<h2>") },
    { icon: Heading3, title: "تیتر کوچک", run: ({ exec: e }) => e("formatBlock", "<h3>") },
    { icon: Quote, title: "نقل‌قول", run: ({ exec: e }) => e("formatBlock", "<blockquote>") },
    { icon: List, title: "لیست نقطه‌ای", run: ({ exec: e }) => e("insertUnorderedList") },
    { icon: ListOrdered, title: "لیست شماره‌ای", run: ({ exec: e }) => e("insertOrderedList") },
    { icon: Table, title: "جدول", run: ({ insertHtml: i }) => i(TABLE_HTML) },
    { icon: Link2, title: "لینک", run: () => setLinkOpen(true) },
    { icon: Minus, title: "خط جداکننده", run: ({ exec: e }) => e("insertHorizontalRule") },
    { icon: AlignRight, title: "تراز راست", run: ({ exec: e }) => e("justifyRight") },
    { icon: AlignCenter, title: "تراز وسط", run: ({ exec: e }) => e("justifyCenter") },
    { icon: AlignLeft, title: "تراز چپ", run: ({ exec: e }) => e("justifyLeft") },
    { icon: AlignJustify, title: "تراز دوطرفه", run: ({ exec: e }) => e("justifyFull") },
    { icon: SeparatorVertical, title: "راست‌به‌چپ", run: ({ exec: e }) => e("dirRTL") },
    { icon: AlignStartVertical, title: "چپ‌به‌راست", run: ({ exec: e }) => e("dirLTR") },
  ];

  const isActive = (cmd?: string) => (cmd ? document.queryCommandState(cmd) : false);

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-card shadow-card" dir="rtl">
      {/* نوار ابزار */}
      <div className="flex flex-wrap items-center gap-0.5 border-b border-line bg-sand/70 px-2 py-1.5">
        {/* المان‌ها — جعبه‌ها، گام‌ها و فهرست‌ها */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              title="المان‌ها (جعبه‌ها، گام‌ها، فهرست‌ها…)"
              aria-label="المان‌ها"
              onMouseDown={(e) => e.preventDefault()}
              className="flex h-8 items-center gap-1 rounded-md px-2 text-xs font-bold text-smoke transition-colors hover:bg-forest-tint hover:text-forest-ink"
            >
              <Sparkles className="size-4" />
              المان‌ها
              <ChevronDown className="size-3 opacity-70" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-52">
            <DropdownMenuLabel className="text-[11px] text-smoke">درج عناصر</DropdownMenuLabel>
            {INSERTS.map(({ icon: Icon, label, color, run }) => (
              <DropdownMenuItem key={label} onSelect={() => run({ exec, insertHtml })}>
                <span className="grid size-4 place-items-center" style={color ? { color } : undefined}>
                  <Icon className="size-4" />
                </span>
                {label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />

        {TOOLS.map(({ icon: Icon, title, run, activeCmd }) => (
          <button
            key={title}
            type="button"
            title={title}
            aria-label={title}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => run({ exec, insertHtml })}
            className={cn(TOOL_BTN, isActive(activeCmd) && "bg-forest-tint text-forest-ink")}
          >
            <Icon className="size-4" />
          </button>
        ))}

        {/* رنگ متن */}
        <Popover open={clrOpen} onOpenChange={setClrOpen}>
          <PopoverTrigger asChild>
            <button type="button" title="رنگ متن" aria-label="رنگ متن" onMouseDown={(e) => e.preventDefault()} className={TOOL_BTN}>
              <span className="grid place-items-center" aria-hidden="true">
                <Baseline className="size-4" />
                <span className="-mt-0.5 h-0.5 w-3.5 rounded-full" style={{ background: lastColor }} />
              </span>
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-60 p-3" align="start">
            <p className="mb-2 text-xs font-bold text-forest-ink">رنگ متن</p>
            <div className="grid grid-cols-5 gap-1.5">
              {TEXT_COLORS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  title={c.label}
                  aria-label={c.label}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    exec("foreColor", c.hex);
                    setLastColor(c.hex);
                    setClrOpen(false);
                  }}
                  className="size-7 rounded-md border border-line transition-transform hover:scale-110"
                  style={{ background: c.hex }}
                />
              ))}
            </div>
            <label className="mt-2.5 flex cursor-pointer items-center gap-2 text-xs text-smoke">
              <input
                type="color"
                value={lastColor}
                onChange={(e) => {
                  exec("foreColor", e.target.value);
                  setLastColor(e.target.value);
                }}
                className="h-7 w-9 cursor-pointer rounded border border-line bg-transparent p-0.5"
                title="رنگ دلخواه"
                aria-label="انتخاب رنگ دلخواه"
              />
              رنگ دلخواه…
            </label>
          </PopoverContent>
        </Popover>

        {/* قلم متن */}
        <Select
          value={fontPick}
          onValueChange={(v) => {
            setFontPick("");
            exec("fontName", v);
          }}
        >
          <SelectTrigger
            size="sm"
            title="قلم متن"
            aria-label="قلم متن"
            className="w-[104px] gap-1 rounded-md border-none bg-transparent px-2 text-xs text-smoke shadow-none hover:bg-forest-tint hover:text-forest-ink data-[placeholder]:text-smoke"
          >
            <Type className="size-3.5 shrink-0" />
            <SelectValue placeholder="قلم" />
          </SelectTrigger>
          <SelectContent>
            {FONT_FAMILIES.map((f) => (
              <SelectItem key={f.value} value={f.value} className="text-xs">
                {f.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* تصویر با آپلود */}
        <label
          title="درج تصویر (آپلود به کتابخانه رسانه)"
          aria-label="درج تصویر"
          className="size-8 grid place-items-center rounded-md text-smoke transition-colors hover:bg-forest-tint hover:text-forest-ink cursor-pointer"
        >
          {busyImg ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,image/svg+xml"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void uploadImage(f);
              e.target.value = "";
            }}
          />
        </label>

        <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />
        <button
          type="button"
          title="برگشت (Undo)"
          aria-label="برگشت"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec("undo")}
          className={TOOL_BTN}
        >
          <Undo2 className="size-4" />
        </button>
        <button
          type="button"
          title="جلو (Redo)"
          aria-label="جلو"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec("redo")}
          className={TOOL_BTN}
        >
          <Redo2 className="size-4" />
        </button>
      </div>

      {/* لینک popover */}
      <div className="px-2">
        <Popover open={linkOpen} onOpenChange={setLinkOpen}>
          <PopoverTrigger asChild>
            <span className="absolute size-0" aria-hidden="true" />
          </PopoverTrigger>
          <PopoverContent className="w-72 p-3" align="start">
            <p className="mb-2 text-xs font-bold text-forest-ink">نشانی لینک را وارد کنید</p>
            <div className="flex gap-2">
              <Input
                dir="ltr"
                className="h-9 text-left"
                placeholder="https://…"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && applyLink()}
              />
              <Button type="button" size="sm" className="h-9 bg-forest hover:bg-forest-deep" onClick={applyLink}>
                درج
              </Button>
            </div>
          </PopoverContent>
        </Popover>
      </div>

      {/* سطح ویرایش */}
      <div
        ref={ref}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label="ویرایشگر متن"
        dir="rtl"
        spellCheck={false}
        onInput={emit}
        onBlur={emit}
        onPaste={(e) => {
          // چسباندن به‌صورت متن ساده برای جلوگیری از HTML آلوده
          e.preventDefault();
          const text = e.clipboardData.getData("text/plain");
          document.execCommand("insertText", false, text);
        }}
        className={cn(
          "rich-editor-content max-w-none overflow-auto px-4 py-3 text-[14px] leading-8 text-ink outline-none",
          "focus:outline-none"
        )}
        style={{ minHeight }}
        data-placeholder={placeholder}
      />
    </div>
  );
}
