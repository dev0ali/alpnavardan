"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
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
  StickyNote,
  MessageSquareQuote,
  Route,
  MapPin,
  Plus,
  Minus as MinusIcon,
  Loader2,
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
import { MediaPicker } from "@/components/admin/media-picker";
import { toFa } from "@/lib/fa";
import { cn } from "@/lib/utils";

/**
 * RichTextEditor — ویرایشگر متن با نوار ابزار کامل (B7 + round 7 + round 8):
 * - دو حالت ویرایش: «نمایشی» (WYSIWYG) و «HTML» (ویرایش مستقیم کد)
 * - تصویر از کتابخانه رسانه (MediaPicker) — بدون آپلود مستقیم
 * - «باکس متن»: هشدار / مهم / نکته / نقل‌قول / چک‌لیست
 * - «المان‌ها»: گام‌ها (Enter گام بعدی را خودکار می‌سازد) / ترک مسیر / جدول به
 *   سبک جدول اقامت و وعده‌های برنامه‌ها (سطر/ستون از ۱ تا حداکثر ۵)
 * خروجی HTML است؛ در سمت نمایش با RichHtml پاک‌سازی و رندر می‌شود.
 * نکتهٔ پاک‌سازی: به‌جای ویژگی class/data از استایل inline استفاده می‌کنیم
 * (sanitizer فقط dir/style/href/src/data-el/data-track/… را نگه می‌دارد).
 */

interface ToolbarSpec {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  run: (ctx: EditorCtx) => void;
  activeCmd?: string;
}

interface EditorCtx {
  exec: (cmd: string, value?: string) => void;
  insertHtml: (html: string) => void;
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/* ── گام‌ها — دایرهٔ پرِ سرمه‌ای (همان سبک فهرست گام‌های مقالات) ── */

const STEP_LI_STYLE = "display:flex;align-items:flex-start;gap:12px;";
const STEP_CIRCLE_STYLE =
  'contenteditable="false" style="flex-shrink:0;width:28px;height:28px;border-radius:50%;' +
  'background:var(--color-forest);color:#ffffff;display:inline-flex;align-items:center;' +
  'justify-content:center;font-size:13px;font-weight:700;"';
const STEP_TEXT_STYLE = 'style="flex:1;min-width:0;padding-top:2px;"';

const stepLi = (n: number, text: string) =>
  `<li style="${STEP_LI_STYLE}"><span ${STEP_CIRCLE_STYLE}>${toFa(n)}</span><span ${STEP_TEXT_STYLE}>${esc(text)}</span></li>`;

const STEPS_HTML =
  `<ol data-el="steps" dir="rtl" style="list-style:none;margin:12px 0;padding:0;display:flex;flex-direction:column;gap:10px;">` +
  stepLi(1, "گام اول — مقدمات و آمادگی…") +
  stepLi(2, "گام دوم — مسیر و حرکت…") +
  stepLi(3, "گام سوم — بازگشت و جمع‌بندی…") +
  `</ol><p><br/></p>`;

/** بازشماری دایره‌های گام بعد از هر جابه‌جایی/حذف/درج */
function renumberSteps(ol: HTMLOListElement) {
  Array.from(ol.children)
    .filter((n): n is HTMLLIElement => n.tagName === "LI")
    .forEach((li, i) => {
      const circle = li.querySelector('span[contenteditable="false"]');
      if (circle) circle.textContent = toFa(i + 1);
    });
}

/* ── جدول به سبک «اقامت و وعده‌ها» در برنامه‌ها — سطر/ستون از ۱ تا ۵ ── */

const TABLE_MAX = 5;
const TH_STYLE =
  "padding:12px 16px;font-weight:700;color:var(--color-forest-ink);border:none;text-align:right;";
const TD_STYLE = "padding:12px 16px;border:none;text-align:right;";

function tableHtml(): string {
  return (
    `<div dir="rtl" style="border:1px solid var(--color-line);border-radius:16px;background:var(--color-card,#ffffff);overflow:hidden;overflow-x:auto;margin:12px 0;">` +
    `<table dir="rtl" style="width:100%;min-width:520px;border-collapse:collapse;font-size:14px;">` +
    `<thead><tr style="background:color-mix(in srgb, var(--color-forest) 10%, transparent);">` +
    `<th style="${TH_STYLE}">عنوان ستون</th>` +
    `</tr></thead>` +
    `<tbody><tr style="border-top:1px solid var(--color-line);">` +
    `<td style="${TD_STYLE}">مقدار</td>` +
    `</tr></tbody></table></div><p><br/></p>`
  );
}

/* ── درج ویژه: جعبه‌های رنگی (استایل inline تا از sanitizer عبور کند) ── */

type CalloutKind = "warn" | "check" | "tip" | "important" | "quote";

const CALLOUT_DEFS: Record<
  Exclude<CalloutKind, "quote">,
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
  if (kind === "quote") {
    // باکس نقل‌قول — گیومهٔ فارسی دور متن
    return (
      `<div dir="rtl" style="border:1px solid color-mix(in srgb, var(--color-sun) 40%, transparent);` +
      `border-right:4px solid var(--color-sun);background:color-mix(in srgb, var(--color-sun) 8%, transparent);` +
      `border-radius:12px;padding:12px 16px;margin:12px 0;">` +
      `<span style="font-size:1.7em;line-height:1;color:var(--color-sun);font-weight:700;">«</span>` +
      `<span style="font-style:italic;">متن نقل‌قول را اینجا بنویسید…</span>` +
      `<span style="font-size:1.7em;line-height:1;color:var(--color-sun);font-weight:700;">»</span>` +
      `</div><p><br/></p>`
    );
  }
  const c = CALLOUT_DEFS[kind];
  const box =
    `<div dir="rtl" style="border:1px solid ${c.border};border-right:4px solid ${c.accent};` +
    `background:${c.bg};border-radius:12px;padding:10px 14px;margin:12px 0;">` +
    `<b style="color:${c.titleColor};">${c.emoji} ${c.label} — </b>`;
  if (kind === "check") {
    // چک‌لیست — چهار آیتم، همگی تیک‌خورده
    return (
      box +
      '<ul style="margin:4px 0 0;padding-inline-start:0;list-style:none;">' +
      "<li>✅ آیتم اول چک‌لیست</li>" +
      "<li>✅ آیتم دوم چک‌لیست</li>" +
      "<li>✅ آیتم سوم چک‌لیست</li>" +
      "<li>✅ آیتم چهارم چک‌لیست</li>" +
      "</ul></div><p><br/></p>"
    );
  }
  // متن بدنه همیشه عادی (نه ضخیم)
  return box + `<span style="font-weight:normal;">${c.sample}</span>` + "</div><p><br/></p>";
}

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

/** نزدیک‌ترین عنصر جدول/خانه/گام به نقطهٔ انتخاب */
function closestFromSelection(
  sel: Selection | null,
  selector: string,
  root: HTMLElement | null
): HTMLElement | null {
  if (!sel || sel.rangeCount === 0) return null;
  let node: Node | null = sel.getRangeAt(0).startContainer;
  if (!node) return null;
  const el = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
  const found = el?.closest(selector) as HTMLElement | null;
  return found && root?.contains(found) ? found : null;
}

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
  /** HTML منتظر تزریق پس از بازگشت از حالت کد (ref هنوز remount نشده) */
  const pendingHtml = useRef<string | null>(null);
  const [mode, setMode] = useState<"visual" | "html">("visual");
  const [src, setSrc] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [tracksOpen, setTracksOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [clrOpen, setClrOpen] = useState(false);
  const [lastColor, setLastColor] = useState("#1a1a1a");
  const [fontPick, setFontPick] = useState(""); // «""» یعنی هیچ — همیشه «قلم» نشان داده می‌شود
  const [tbl, setTbl] = useState<HTMLTableElement | null>(null);

  /* مقدار خارجی فقط وقتی داخل ادیتور تفاوت دارد تزریق می‌شود (حفظ کرسر).
     فقط هنگام mount اجرا می‌شود — تغییرهای بیرونی با key ریمونت می‌شوند.
     + Enter پاراگراف <p> بسازد (نه div) و خروجی به‌صورت استایل inline باشد
     تا bold/color/font/align از پاک‌سازی sanitizer عبور کنند. */
  useEffect(() => {
    const el = ref.current;
    if (el && value !== el.innerHTML) el.innerHTML = value || "";
    document.execCommand("defaultParagraphSeparator", false, "p");
    document.execCommand("styleWithCSS", false, "true");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const emit = useCallback(() => {
    if (ref.current) onChange(ref.current.innerHTML);
  }, [onChange]);

  /* فهرست ترک‌های منتشرشده — برای «افزودن ترک مسیر» */
  const { data: tracksData, isPending: tracksLoading } = useQuery({
    queryKey: ["tracks-meta"],
    queryFn: () =>
      fetch("/api/tracks?meta=1").then((r) => r.json() as Promise<{ items?: { id: string; name: string; distanceKm: number }[] }>),
    enabled: tracksOpen,
    staleTime: 30_000,
  });

  /* تشخیص جدول زیر کرسر — نمایش نوار «سطر/ستون» */
  useEffect(() => {
    if (mode !== "visual") {
      setTbl(null);
      return;
    }
    const onSel = () => {
      const found = closestFromSelection(window.getSelection(), "table", ref.current);
      setTbl((prev) => (prev === found ? prev : (found as HTMLTableElement | null)));
    };
    document.addEventListener("selectionchange", onSel);
    onSel();
    return () => document.removeEventListener("selectionchange", onSel);
  }, [mode]);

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

  /* ── گام‌ها: Enter → گام بعدی با دایرهٔ شمارهٔ بعدی ── */

  const renumberAndEmit = (ol: HTMLOListElement) => {
    renumberSteps(ol);
    emit();
  };

  const splitStep = (li: HTMLLIElement, ol: HTMLOListElement) => {
    const sel = window.getSelection();
    const range = sel && sel.rangeCount > 0 ? sel.getRangeAt(0) : null;
    const textSpan = Array.from(li.querySelectorAll("span")).find(
      (s) => s.getAttribute("contenteditable") !== "false"
    );
    if (!textSpan) return;

    let before = textSpan.textContent ?? "";
    let after = "";
    if (range && textSpan.contains(range.startContainer)) {
      const pre = document.createRange();
      pre.selectNodeContents(textSpan);
      pre.setEnd(range.startContainer, range.startOffset);
      before = pre.toString();
      after = (textSpan.textContent ?? "").slice(before.length);
    }
    textSpan.textContent = before;

    const idx = Array.from(ol.children).indexOf(li);
    const newLi = document.createElement("li");
    newLi.setAttribute("style", STEP_LI_STYLE);
    newLi.innerHTML = stepLi(idx + 2, after).replace(/^<li[^>]*>|<\/li>$/g, "");
    li.nextSibling ? ol.insertBefore(newLi, li.nextSibling) : ol.appendChild(newLi);

    // شماره‌ها را از اول مرتب کن (درج در میانه هم درست بماند)
    const items = Array.from(ol.children).filter((n): n is HTMLLIElement => n.tagName === "LI");
    items.forEach((item, i) => {
      const circle = item.querySelector('span[contenteditable="false"]');
      if (circle) circle.textContent = toFa(i + 1);
    });

    // کرسر به ابتدای متن گام جدید
    const ns = Array.from(newLi.querySelectorAll("span")).find(
      (s) => s.getAttribute("contenteditable") !== "false"
    );
    if (ns && sel) {
      const r = document.createRange();
      r.selectNodeContents(ns);
      r.collapse(true);
      sel.removeAllRanges();
      sel.addRange(r);
    }
    emit();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      const li = closestFromSelection(window.getSelection(), "li", ref.current) as HTMLLIElement | null;
      const ol = li?.closest('ol[data-el="steps"]') as HTMLOListElement | null;
      if (li && ol) {
        e.preventDefault();
        splitStep(li, ol);
      }
    }
  };

  const onInput = () => {
    emit();
    // اگر کرسر داخل گام‌هاست، شماره‌ها را سرِجایش بیاور (پس از حذف/جابه‌جایی)
    const ol = closestFromSelection(
      window.getSelection(),
      'ol[data-el="steps"]',
      ref.current
    ) as HTMLOListElement | null;
    if (ol) renumberAndEmit(ol);
  };

  /* ── جدول: افزودن/کم‌کردن سطر و ستون (حداکثر ۵×۵) ── */

  const zebra = (tbody: HTMLTableSectionElement) => {
    Array.from(tbody.rows).forEach((tr, i) => {
      tr.style.background =
        i % 2 === 1 ? "color-mix(in srgb, var(--color-cream) 60%, transparent)" : "";
    });
  };

  const tableOp = (op: "addRow" | "removeRow" | "addCol" | "removeCol") => {
    if (!tbl) return;
    const thead = tbl.tHead;
    const tbody = tbl.tBodies[0];
    if (!thead || !tbody) return;
    const cols = thead.rows[0]?.cells.length ?? 0;
    const rows = tbody.rows.length;
    const cell = closestFromSelection(window.getSelection(), "th,td", tbl) as HTMLTableCellElement | null;
    const cellIdx = cell ? (cell.cellIndex ?? 0) : Math.max(0, cols - 1);
    const rowIdx = cell && cell.parentElement && cell.parentElement.parentElement === tbody
      ? Array.from(tbody.rows).indexOf(cell.parentElement as HTMLTableRowElement)
      : rows - 1;

    if (op === "addRow" && rows < TABLE_MAX) {
      const tr = tbody.insertRow(rowIdx + 1);
      for (let c = 0; c < cols; c++) {
        const td = tr.insertCell();
        td.setAttribute("style", TD_STYLE);
        td.textContent = "—";
      }
    } else if (op === "removeRow" && rows > 1) {
      tbody.deleteRow(Math.max(0, rowIdx));
    } else if (op === "addCol" && cols < TABLE_MAX) {
      Array.from(thead.rows).forEach((tr) => {
        const th = document.createElement("th");
        th.setAttribute("style", TH_STYLE);
        th.textContent = "عنوان";
        tr.appendChild(th);
      });
      Array.from(tbody.rows).forEach((tr) => {
        const td = tr.insertCell();
        td.setAttribute("style", TD_STYLE);
        td.textContent = "—";
      });
    } else if (op === "removeCol" && cols > 1) {
      Array.from(thead.rows).forEach((tr) => tr.deleteCell(Math.min(cellIdx, cols - 1)));
      Array.from(tbody.rows).forEach((tr) => tr.deleteCell(Math.min(cellIdx, tr.cells.length - 1)));
    } else {
      return;
    }
    zebra(tbody);
    tbl.focus?.();
    emit();
  };

  const applyLink = () => {
    const url = linkUrl.trim();
    if (!url) return;
    const safe = /^https?:\/\//i.test(url) ? url : `https://${url}`;
    exec("createLink", safe);
    setLinkUrl("");
    setLinkOpen(false);
  };

  const insertTrack = (id: string, name: string) => {
    insertHtml(
      `<div data-el="track" data-track="${esc(id)}" contenteditable="false" dir="rtl" ` +
        `style="display:flex;align-items:center;gap:8px;border:1.5px dashed var(--color-lake);` +
        `background:color-mix(in srgb, var(--color-lake) 8%, transparent);border-radius:12px;` +
        `padding:10px 14px;margin:12px 0;color:var(--color-forest-ink);font-weight:700;">` +
        `🗺️ ترک مسیر: ${esc(name)}</div><p><br/></p>`
    );
    setTracksOpen(false);
    toast.success(`ترک «${name}» به متن اضافه شد.`);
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
    { icon: Table, title: "جدول", run: ({ insertHtml: i }) => i(tableHtml()) },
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

  /* حالت HTML — ورود/خروج با حفظ محتوا */
  const enterHtmlMode = () => {
    setSrc(ref.current?.innerHTML ?? value ?? "");
    setMode("html");
  };
  const exitHtmlMode = () => {
    pendingHtml.current = src;
    setMode("visual");
    onChange(src);
  };
  /* بعد از remount شدن سطح نمایشی، محتوای ذخیره‌شده از حالت کد را تزریق کن */
  useEffect(() => {
    if (mode !== "visual" || pendingHtml.current === null) return;
    const el = ref.current;
    if (el && pendingHtml.current !== el.innerHTML) el.innerHTML = pendingHtml.current;
    pendingHtml.current = null;
  }, [mode]);

  const BOX_INSERTS: { icon: React.ComponentType<{ className?: string }>; label: string; color?: string; html: () => string }[] = [
    { icon: TriangleAlert, label: "باکس هشدار", color: "#d97706", html: () => calloutHtml("warn") },
    { icon: CircleAlert, label: "باکس مهم", color: "#dc2626", html: () => calloutHtml("important") },
    { icon: Lightbulb, label: "باکس نکته", color: "#0f766e", html: () => calloutHtml("tip") },
    { icon: MessageSquareQuote, label: "باکس نقل‌قول", color: "#d97706", html: () => calloutHtml("quote") },
    { icon: ListChecks, label: "باکس چک‌لیست", color: "#16a34a", html: () => calloutHtml("check") },
  ];

  const ELEMENT_INSERTS: { icon: React.ComponentType<{ className?: string }>; label: string; run: () => void }[] = [
    { icon: Footprints, label: "گام‌ها", run: () => insertHtml(STEPS_HTML) },
    { icon: Route, label: "افزودن ترک مسیر", run: () => setTracksOpen(true) },
    { icon: Table, label: "افزودن جدول", run: () => insertHtml(tableHtml()) },
  ];

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-card shadow-card" dir="rtl">
      {/* نوار ابزار */}
      <div className="flex flex-wrap items-center gap-0.5 border-b border-line bg-sand/70 px-2 py-1.5">
        {/* باکس متن — جعبه‌های رنگی */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              title="باکس متن (هشدار، مهم، نکته، نقل‌قول، چک‌لیست)"
              aria-label="باکس متن"
              onMouseDown={(e) => e.preventDefault()}
              className="flex h-8 items-center gap-1 rounded-md px-2 text-xs font-bold text-smoke transition-colors hover:bg-forest-tint hover:text-forest-ink"
            >
              <StickyNote className="size-4" />
              باکس متن
              <ChevronDown className="size-3 opacity-70" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-52">
            <DropdownMenuLabel className="text-[11px] text-smoke">جعبه‌های متن</DropdownMenuLabel>
            {BOX_INSERTS.map(({ icon: Icon, label, color, html }) => (
              <DropdownMenuItem key={label} onSelect={() => insertHtml(html())}>
                <span className="grid size-4 place-items-center" style={color ? { color } : undefined}>
                  <Icon className="size-4" />
                </span>
                {label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* المان‌ها — گام‌ها، ترک مسیر، جدول */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              title="المان‌ها (گام‌ها، ترک مسیر، جدول)"
              aria-label="المان‌ها"
              onMouseDown={(e) => e.preventDefault()}
              className="flex h-8 items-center gap-1 rounded-md px-2 text-xs font-bold text-smoke transition-colors hover:bg-forest-tint hover:text-forest-ink"
            >
              <Sparkles className="size-4" />
              المان‌ها
              <ChevronDown className="size-3 opacity-70" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-56">
            <DropdownMenuLabel className="text-[11px] text-smoke">درج عناصر</DropdownMenuLabel>
            {ELEMENT_INSERTS.map(({ icon: Icon, label, run }) => (
              <DropdownMenuItem key={label} onSelect={run}>
                <span className="grid size-4 place-items-center">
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

        {/* تصویر — انتخاب از کتابخانه رسانه */}
        <button
          type="button"
          title="درج تصویر از رسانه‌ها"
          aria-label="درج تصویر از رسانه‌ها"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setPickerOpen(true)}
          className={TOOL_BTN}
        >
          <ImagePlus className="size-4" />
        </button>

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

        <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />

        {/* حالت ویرایش — نمایشی / کد HTML */}
        <div
          role="tablist"
          aria-label="حالت ویرایش"
          className="ml-auto flex overflow-hidden rounded-md border border-line bg-card"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "visual"}
            title="حالت نمایشی"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => mode === "html" && exitHtmlMode()}
            className={cn(
              "px-2.5 py-1 text-[11px] font-bold transition-colors",
              mode === "visual" ? "bg-forest text-white" : "text-smoke hover:text-forest-ink"
            )}
          >
            نمایشی
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "html"}
            title="ویرایش کد HTML"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => mode === "visual" && enterHtmlMode()}
            className={cn(
              "px-2.5 py-1 text-[11px] font-bold transition-colors",
              mode === "html" ? "bg-forest text-white" : "text-smoke hover:text-forest-ink"
            )}
          >
            HTML
          </button>
        </div>
      </div>

      {/* نوار عملیات جدول — وقتی کرسر داخل جدول است */}
      {mode === "visual" && tbl ? (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-line bg-lake-tint/60 px-3 py-1.5">
          <span className="text-[11px] font-bold text-forest-ink">جدول:</span>
          <button type="button" onClick={() => tableOp("addRow")} className="flex items-center gap-1 rounded-md border border-line bg-card px-2 py-1 text-[11px] font-bold text-forest-ink hover:border-forest">
            <Plus className="size-3" /> سطر
          </button>
          <button type="button" onClick={() => tableOp("removeRow")} className="flex items-center gap-1 rounded-md border border-line bg-card px-2 py-1 text-[11px] font-bold text-bad hover:border-bad">
            <MinusIcon className="size-3" /> سطر
          </button>
          <span className="h-4 w-px bg-line" aria-hidden="true" />
          <button type="button" onClick={() => tableOp("addCol")} className="flex items-center gap-1 rounded-md border border-line bg-card px-2 py-1 text-[11px] font-bold text-forest-ink hover:border-forest">
            <Plus className="size-3" /> ستون
          </button>
          <button type="button" onClick={() => tableOp("removeCol")} className="flex items-center gap-1 rounded-md border border-line bg-card px-2 py-1 text-[11px] font-bold text-bad hover:border-bad">
            <MinusIcon className="size-3" /> ستون
          </button>
          <span className="text-[10px] text-smoke">حداکثر {toFa(TABLE_MAX)} سطر و {toFa(TABLE_MAX)} ستون</span>
        </div>
      ) : null}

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

        {/* ترک مسیر popover — انتخاب از فهرست ترک‌های منتشرشده */}
        <Popover open={tracksOpen} onOpenChange={setTracksOpen}>
          <PopoverTrigger asChild>
            <span className="absolute size-0" aria-hidden="true" />
          </PopoverTrigger>
          <PopoverContent className="w-72 p-2" align="start">
            <p className="mb-2 px-1 text-xs font-bold text-forest-ink">ترک مسیر موردنظر را انتخاب کنید</p>
            <div className="scrollbar-slim max-h-64 space-y-1 overflow-y-auto">
              {tracksLoading ? (
                <p className="flex items-center gap-2 px-2 py-4 text-xs text-smoke">
                  <Loader2 className="size-3.5 animate-spin" />
                  در حال خواندن ترک‌ها…
                </p>
              ) : (tracksData?.items ?? []).length === 0 ? (
                <p className="px-2 py-4 text-center text-xs text-smoke">
                  ترکی منتشر نشده است — ابتدا از بخش «مسیرها و Trackها» ترک اضافه کنید.
                </p>
              ) : (
                (tracksData?.items ?? []).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => insertTrack(t.id, t.name)}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-right transition-colors hover:bg-forest-tint"
                  >
                    <MapPin className="size-4 shrink-0 text-forest" />
                    <span className="min-w-0 flex-1 truncate text-xs font-bold text-forest-ink">{t.name}</span>
                    <span className="shrink-0 text-[10px] text-smoke">{toFa(t.distanceKm.toFixed(1))} کیلومتر</span>
                  </button>
                ))
              )}
            </div>
          </PopoverContent>
        </Popover>
      </div>

      {/* سطح ویرایش — نمایشی */}
      {mode === "visual" ? (
        <div
          ref={ref}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label="ویرایشگر متن"
          dir="rtl"
          spellCheck={false}
          onInput={onInput}
          onBlur={emit}
          onKeyDown={onKeyDown}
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
      ) : (
        /* سطح ویرایش — کد HTML */
        <textarea
          dir="ltr"
          value={src}
          spellCheck={false}
          aria-label="کد HTML محتوا"
          onChange={(e) => {
            setSrc(e.target.value);
            onChange(e.target.value);
          }}
          className="w-full resize-y px-4 py-3 font-mono text-[12.5px] leading-6 text-ink outline-none"
          style={{ minHeight, backgroundColor: "var(--color-cream)" }}
        />
      )}

      {/* انتخاب تصویر از کتابخانه رسانه */}
      <MediaPicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        onPick={(url) => {
          if (typeof url === "string") {
            insertHtml(`<img src="${esc(url)}" alt="تصویر درون‌متنی" style="max-width:100%;height:auto;border-radius:12px;" />`);
            toast.success("تصویر در متن درج شد.");
          }
        }}
        title="درج تصویر از رسانه‌ها"
      />
    </div>
  );
}
