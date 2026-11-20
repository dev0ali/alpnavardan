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
  Highlighter,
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
  Undo2,
  Redo2,
  Sparkles,
  ChevronDown,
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
  Scale,
  Omega,
  Smile,
  Images,
  Minus as MinusIcon,
  Loader2,
  X,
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
import { sanitizeRichHtml } from "@/lib/sanitize";
import { cn } from "@/lib/utils";

/**
 * RichTextEditor — ویرایشگر متن با نوار ابزار کامل:
 * - Undo/Redo با تاریخچهٔ داخلی (درج جدول/باکس/گام هم قابل برگشت است)
 * - قلم و سایز متن، پالت رنگ گسترده + رنگ دلخواه با کد HEX و ذخیره در پالت
 * - تصویر از کتابخانه رسانه (MediaPicker) — بدون آپلود مستقیم
 * - «باکس متن»: هشدار / مهم / نکته / نقل‌قول / چک‌لیست — دکمهٔ نقل‌قول متنِ
 *   انتخاب‌شده را در همان باکس می‌پیچد
 * - «المان‌ها»: گام‌ها (Enter گام بعدی را خودکار می‌سازد) / ترک مسیر / جدول به
 *   سبک جدول اقامت و وعده‌های برنامه‌ها (سطر/ستون از ۱ تا حداکثر ۵)
 * خروجی HTML است؛ در سمت نمایش با RichHtml پاک‌سازی و رندر می‌شود.
 * نکتهٔ پاک‌سازی: به‌جای ویژگی class/data از استایل inline استفاده می‌کنیم
 * (sanitizer فقط dir/style/href/src/data-el/data-track/… را نگه می‌دارد).
 */

interface EditorCtx {
  exec: (cmd: string, value?: string) => void;
  insertHtml: (html: string) => void;
  quote: () => void;
  openLink: () => void;
  openTracks: () => void;
  openGallery: () => void;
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

/* ── جدول به سبک «اقامت و وعده‌ها» در برنامه‌ها — سطر/ستون از ۱ تا ۵ ──
   همان ظاهر صفحهٔ برنامه: نوار سربرگ یکدست، خط باریک افقی بین سطرها، رنگ‌های
   توپر (بدون color-mix شفاف) تا در هر پس‌زمینه‌ای یکدست دیده شود. */

const TABLE_MAX = 5;
/* استایل‌های سلول‌ها inline است تا قواعد سراسری .rich-editor-content
   (border سلولی و margin جدول) آن‌ها را بازنویسی نکنند */
const TH_STYLE = "padding:12px 16px;font-weight:700;text-align:right;border:none;background:transparent;";
const TD_STYLE = "padding:12px 16px;text-align:right;border:none;";

function tableHtml(): string {
  return (
    `<div dir="rtl" style="border:1px solid var(--color-line,#e6e9ef);border-radius:16px;background:var(--color-card,#ffffff);overflow:hidden;overflow-x:auto;margin:12px 0;">` +
    `<table dir="rtl" style="width:100%;min-width:520px;border-collapse:collapse;margin:0;font-size:14px;">` +
    `<thead><tr style="background:var(--color-forest-tint,#e9eef6);color:var(--color-forest-ink,#1e3a63);">` +
    `<th style="${TH_STYLE}">عنوان ستون</th>` +
    `</tr></thead>` +
    `<tbody><tr style="border-top:1px solid var(--color-line,#e6e9ef);">` +
    `<td style="${TD_STYLE}">مقدار</td>` +
    `</tr></tbody></table></div><p><br/></p>`
  );
}

/* ── لیست مزایا/معایب — دو باکس کنار هم (سبک بخش هزینه‌های برنامه‌ها) ──
   هر باکس contenteditable مستقل دارد؛ اینتر = آیتم تازه، ✕ روی سربرگ = حذف
   همان باکس (در نمایش عمومی با CSS پنهان می‌شود). */

const PC_TITLE_ICON_STYLE =
  'contenteditable="false" style="flex-shrink:0;width:20px;height:20px;border:1.5px solid currentColor;' +
  'border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:11px;"';
const PC_DEL_STYLE =
  'data-el="del" contenteditable="false" title="حذف این باکس" style="margin-inline-start:auto;cursor:pointer;' +
  'font-weight:700;font-size:15px;line-height:1;color:var(--color-bad);opacity:.55;"';
const PC_LIST_STYLE = 'style="margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:8px;"';

const pcLi = (marker: string, color: string, text: string) =>
  `<li style="display:flex;align-items:flex-start;gap:8px;font-size:14px;line-height:2;color:var(--color-ink);">` +
  `<span contenteditable="false" style="flex-shrink:0;color:${color};font-weight:700;width:1.25em;text-align:center;">${marker}</span>` +
  `<span style="flex:1;min-width:0;">${esc(text)}</span></li>`;

const pcBox = (
  kind: "pros" | "cons",
  title: string,
  items: string[]
) => {
  const ok = kind === "pros";
  const color = ok ? "var(--color-ok)" : "var(--color-bad)";
  const bg = ok ? "var(--color-ok-tint)" : "var(--color-bad-tint)";
  const marker = ok ? "✓" : "−";
  return (
    `<div data-el="box" contenteditable="true" dir="rtl" style="flex:1 1 230px;min-width:210px;` +
    `border:1px solid color-mix(in srgb, ${color} 30%, transparent);background:${bg};` +
    `border-radius:12px;padding:14px 16px;font-family:inherit;">` +
    `<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;font-weight:800;color:${color};font-size:15px;">` +
    `<span ${PC_TITLE_ICON_STYLE}>${ok ? "✓" : "✕"}</span>` +
    `<span>${title}</span>` +
    `<span ${PC_DEL_STYLE}>✕</span>` +
    `</div>` +
    `<ul ${PC_LIST_STYLE}>${items.map((t) => pcLi(marker, color, t)).join("")}</ul>` +
    `</div>`
  );
};

const PROSCONS_HTML =
  `<div dir="rtl" data-el="proscons" contenteditable="false" style="display:flex;flex-wrap:wrap;` +
  `gap:14px;align-items:stretch;margin:12px 0;">` +
  pcBox("pros", "مزایا", [
    "حمل‌ونقل تهران تا محل صعود",
    "اقامت در پارگاه‌ها",
    "وعده‌های غذایی طبق جدول",
    "بیمه ورزشی",
    "تجهیزات جمعی (طناب، دولاک)",
  ]) +
  pcBox("cons", "معایب", ["تهیهٔ تجهیزات شخصی", "ناهار روز آخر", "هزینه‌های شخصی سفر"]) +
  `</div><p><br/></p>`;

/* ── گالری عکس — پیش‌نمایش ایستا در ادیتور؛ در نمایش عمومی کامپوننت
   GalleryEmbed (کاروسل با بندانگشتی) رندر می‌شود ── */

function galleryHtml(urls: string[]): string {
  // پیش‌نمایش کاشی‌شده (masonry با نسبت واقعی هر عکس) در ادیتور —
  // در نمایش عمومی GalleryEmbed (کاشی + لایت‌باکس) رندر می‌شود
  const tiles = urls
    .map(
      (u, i) =>
        `<img src="${esc(u)}" alt="تصویر گالری" data-gallery-img="${i}" style="display:block;width:100%;height:auto;margin:0 0 10px;break-inside:avoid;border-radius:12px;border:1px solid var(--color-line,#e6e9ef);" />`
    )
    .join("");
  return (
    `<div dir="rtl" data-el="gallery" contenteditable="false" style="margin:12px 0;">` +
    `<div style="column-width:12rem;column-gap:10px;">${tiles}</div>` +
    `</div><p><br/></p>`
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

const QUOTE_BOX_STYLE =
  "border:1px solid color-mix(in srgb, var(--color-sun) 40%, transparent);" +
  "border-right:4px solid var(--color-sun);background:color-mix(in srgb, var(--color-sun) 8%, transparent);" +
  "border-radius:12px;padding:12px 16px;margin:12px 0;";
/** علامت نقل‌قول — هم‌خط با متن، درشت (۲۴ پیکسل) */
const QUOTE_MARK_STYLE = "color:var(--color-sun);font-weight:700;font-size:24px;";

function calloutHtml(kind: CalloutKind): string {
  if (kind === "quote") {
    // باکس نقل‌قول — نقطه نقل‌قول (” “) ابتدا و انتهای جمله، در همان خطِ متن
    return (
      `<div dir="rtl" data-el="callout" style="${QUOTE_BOX_STYLE}">` +
      `<span style="${QUOTE_MARK_STYLE}">”</span>` +
      `<span style="font-style:italic;">متن نقل‌قول را اینجا بنویسید…</span>` +
      `<span style="${QUOTE_MARK_STYLE}">“</span>` +
      `</div><p><br/></p>`
    );
  }
  const c = CALLOUT_DEFS[kind];
  const box =
    `<div dir="rtl" data-el="callout" style="border:1px solid ${c.border};border-right:4px solid ${c.accent};` +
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

/* ── رنگ متن — پالت گسترده (۸×۵) ── */

export const TEXT_COLORS: string[] = [
  // خاکستری‌ها
  "#000000", "#1a1a1a", "#404040", "#6b7280", "#9ca3af", "#c0c6cf", "#e5e7eb", "#ffffff",
  // قرمز و نارنجی
  "#7f1d1d", "#b91c1c", "#dc2626", "#f87171", "#9a3412", "#ea580c", "#fb923c", "#fdba74",
  // زرد و کهربایی
  "#713f12", "#a16207", "#d97706", "#e8a838", "#facc15", "#fde68a", "#65a30d", "#84cc16",
  // سبزها
  "#14532d", "#166534", "#16a34a", "#4ade80", "#2d5016", "#0f766e", "#14b8a6", "#5eead4",
  // سرمه‌ای و آبی
  "#172554", "#1e3a63", "#1d4ed8", "#4a90d9", "#93c5fd", "#0e7490", "#155e75", "#67e8f9",
];

export const CUSTOM_COLORS_KEY = "rich-editor-custom-colors";

/** پنجرهٔ رنگ انتخابی سیستم باز است — بسته‌شدن پاپ‌اور تا اتمام آن مسدود شود */
const nativeColorBusy = { current: false };

/**
 * PaletteBody — بدنهٔ پالت رنگ، مشترک بین «رنگ متن» و «هایلایت»:
 * شبکهٔ ۴۰ رنگ + رنگ‌های ذخیره‌شدهٔ مشترک (localStorage) + رنگ دلخواه با HEX.
 * (اکسپورت‌شده تا فیلدهای رنگ بیرون ادیتور — مثل نوار شمارنده — هم از همین باکس استفاده کنند)
 */
export function PaletteBody({
  title,
  currentHex,
  customColors,
  onApply,
  onSaveCustom,
  onClearCustom,
}: {
  title: string;
  currentHex: string;
  customColors: string[];
  onApply: (hex: string) => void;
  onSaveCustom: (hex: string) => void;
  onClearCustom: () => void;
}) {
  const [hexInput, setHexInput] = useState(currentHex);
  // هم‌گام‌سازی ورودی HEX با رنگ فعلی — الگوی رسمی «تنظیم state هنگام رندر»
  const [syncedFrom, setSyncedFrom] = useState(currentHex);
  if (syncedFrom !== currentHex) {
    setSyncedFrom(currentHex);
    setHexInput(currentHex);
  }

  return (
    <>
      <p className="mb-2 text-xs font-bold text-forest-ink">{title}</p>
      <div className="grid grid-cols-8 gap-1">
        {TEXT_COLORS.map((hex) => (
          <button
            key={hex}
            type="button"
            title={hex}
            aria-label={`رنگ ${hex}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onApply(hex)}
            className="size-6 rounded border border-line transition-transform hover:scale-110"
            style={{ background: hex }}
          />
        ))}
      </div>

      {customColors.length > 0 ? (
        <div className="mt-2 border-t border-line pt-2">
          <div className="mb-1 flex items-center justify-between">
            <p className="text-[11px] font-bold text-forest-ink">رنگ‌های ذخیره‌شده (مشترک)</p>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={onClearCustom}
              className="flex items-center gap-0.5 text-[10px] text-smoke transition-colors hover:text-bad"
            >
              <X className="size-3" />
              پاک‌کردن
            </button>
          </div>
          <div className="flex flex-wrap gap-1">
            {customColors.map((hex) => (
              <button
                key={hex}
                type="button"
                title={hex}
                aria-label={`رنگ ذخیره‌شده ${hex}`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onApply(hex)}
                className="size-6 rounded border border-line transition-transform hover:scale-110"
                style={{ background: hex }}
              />
            ))}
          </div>
        </div>
      ) : null}

      <div className="mt-2.5 border-t border-line pt-2.5">
        <p className="mb-1.5 text-[11px] font-bold text-forest-ink">رنگ دلخواه</p>
        <div className="flex items-center gap-1.5">
          <input
            type="color"
            value={currentHex}
            onClick={() => {
              nativeColorBusy.current = true;
            }}
            onBlur={() => {
              window.setTimeout(() => {
                nativeColorBusy.current = false;
              }, 600);
            }}
            onChange={(e) => {
              nativeColorBusy.current = true;
              onApply(e.target.value);
              window.setTimeout(() => {
                nativeColorBusy.current = false;
              }, 600);
            }}
            className="h-8 w-9 shrink-0 cursor-pointer rounded border border-line bg-transparent p-0.5"
            title="انتخاب گرافیکی رنگ"
            aria-label="انتخاب گرافیکی رنگ"
          />
          <Input
            dir="ltr"
            value={hexInput}
            onChange={(e) => setHexInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                const v = hexInput.trim();
                if (/^#[0-9a-fA-F]{3,8}$/.test(v)) onApply(v);
                else toast.error("کد رنگ معتبر نیست — مثل ‎#1e3a63");
              }
            }}
            onBlur={() => {
              const v = hexInput.trim();
              if (/^#[0-9a-fA-F]{3,8}$/.test(v) && v.toLowerCase() !== currentHex.toLowerCase()) onApply(v);
            }}
            className="h-8 flex-1 text-left font-mono text-xs"
            placeholder="#1e3a63"
            aria-label="کد رنگ HEX"
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 shrink-0 border-line px-2 text-[11px] font-bold text-forest-ink"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onSaveCustom(currentHex)}
          >
            ذخیره در پالت
          </Button>
        </div>
      </div>
    </>
  );
}

/* ── سیمبل‌ها — مجموعهٔ کاربردی برای متن کوهنوردی ── */

const SYMBOL_GROUPS: { label: string; chars: string[] }[] = [
  {
    label: "پیکان‌ها",
    chars: ["←", "→", "↑", "↓", "↔", "⇐", "⇒", "➤", "▶", "◀", "▲", "▼", "⇱", "⇲"],
  },
  {
    label: "ریاضی و اندازه",
    chars: ["±", "×", "÷", "≈", "≠", "≤", "≥", "∞", "√", "∑", "π", "°", "‰", "％"],
  },
  {
    label: "علامت‌ها",
    chars: ["✓", "✔", "✗", "✘", "•", "◦", "★", "☆", "♦", "♣", "♠", "♥", "⚑", "☑", "☒", "⚠", "⛔", "❗", "❓", "❖"],
  },
  {
    label: "نقل‌قول و خط",
    chars: ["«", "»", "‹", "›", "“", "”", "–", "—", "…", "‖", "§", "†"],
  },
  {
    label: "متفرقه",
    chars: ["☀", "☂", "☃", "☎", "✉", "✎", "♻", "⚙", "⌘", "♪", "♫", "⚖", "⚙", "⚑"],
  },
];

/* ── ایموجی‌ها — دسته‌بندی استاندارد یونیکد ── */

const EMOJI_GROUPS: { label: string; icon: string; chars: string[] }[] = [
  {
    label: "چهره‌ها",
    icon: "😀",
    chars: "😀 😃 😄 😁 😆 😅 🤣 😂 🙂 🙃 😉 😊 😇 🥰 😍 🤩 😘 😋 😜 🤪 🤗 🤭 🤔 🤨 😐 😑 😒 🙄 😬 😴 😷 🤒 🤕 🤢 🥵 🥶 😵 🤯 🥳 😎 🤓 😕 😟 🙁 😮 😲 😳 😢 😭 😱 😖 😣 😞 😩 😫 😤 😡 🤬 😈 💀 🤡 👻 👽 🤖".split(" "),
  },
  {
    label: "دست‌ها",
    icon: "👍",
    chars: "👍 👎 👌 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ ✋ 🤚 🖐️ 🖖 👋 🤝 🙏 💪 ✍️ 🤲 👐 🫱 🫲".split(" "),
  },
  {
    label: "قلب‌ها",
    icon: "❤️",
    chars: "❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💯 ✨ ⭐ 🌟 💥 💫".split(" "),
  },
  {
    label: "طبیعت و هوا",
    icon: "🏔️",
    chars: "☀️ ⛅ ☁️ 🌧️ ⛈️ ❄️ ☃️ 🌈 🌪️ 🌊 💧 🔥 🌙 🌸 🌹 🌻 🌲 🌳 🌵 🍀 🍁 🏔️ ⛰️ 🗻 🐑 🐐 🦅 🐕 🐈 🐻 🦌".split(" "),
  },
  {
    label: "ورزش و کوه",
    icon: "⛺",
    chars: "⛺ 🥾 🧭 🎒 🗺️ 🧗 🚵 🚶 ⛷️ 🏂 🥇 🏆 🏅 ⚽ 🏐 🏀 🎯 🚩 ⛑️ 🪢 🧤 🔦 🩹".split(" "),
  },
  {
    label: "غذا",
    icon: "🍽️",
    chars: "🍎 🍌 🍉 🍇 🍓 🍒 🍑 🥭 🍍 🥝 🍅 🥑 🥖 🧀 🍗 🍖 🍕 🍔 🌮 🍳 🥗 🍿 ☕ 🍵 🥤 🍫 🍬 🍪".split(" "),
  },
  {
    label: "سفر",
    icon: "✈️",
    chars: "🚗 🚙 🚌 🚐 🚚 🚲 🛵 🏍️ ✈️ 🚁 ⛵ 🚢 🚉 🛤️ 🏕️ 🏨 🧳 🚏 🛣️ ⛽".split(" "),
  },
  {
    label: "اشیاء و نمادها",
    icon: "📷",
    chars: "📷 📸 📱 💻 🔋 🩹 💊 🧴 🧯 📌 📎 🔑 ⚰️ 🎪 🎤 🎧 🚨 ⚠️ ♻️ ✅ ❌ ❗ ❓ 💡 📝 📅 ⏰ ⛳ 🎁 🎉 🎊".split(" "),
  },
];

/* ── قلم و سایز متن ── */

const FONT_FAMILIES: { label: string; value: string }[] = [
  { label: "وزیرمتن", value: "Vazirmatn" },
  { label: "تاهوما", value: "Tahoma" },
  { label: "آریال", value: "Arial" },
  { label: "تایمز", value: "'Times New Roman'" },
  { label: "هم‌عرض", value: "monospace" },
];

const FONT_SIZES = [12, 14, 16, 18, 20, 24, 30, 36];

const TOOL_BTN =
  "size-8 grid place-items-center rounded-md text-smoke transition-colors hover:bg-forest-tint hover:text-forest-ink";

/* ── ساختار ثابت نوار ابزار — در سطح ماژول (بدون وابستگی به رندر) ── */

interface ToolbarSpec {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  run: (ctx: EditorCtx) => void;
  activeCmd?: string;
}

const TOOLS: ToolbarSpec[] = [
  { icon: Bold, title: "بولد", run: ({ exec: e }) => e("bold"), activeCmd: "bold" },
  { icon: Italic, title: "ایتالیک", run: ({ exec: e }) => e("italic"), activeCmd: "italic" },
  { icon: Underline, title: "آندرلاین", run: ({ exec: e }) => e("underline"), activeCmd: "underline" },
  { icon: Strikethrough, title: "خط‌خورده", run: ({ exec: e }) => e("strikeThrough"), activeCmd: "strikeThrough" },
  { icon: Eraser, title: "حذف قالب‌بندی", run: ({ exec: e }) => e("removeFormat") },
  { icon: Heading2, title: "تیتر بزرگ", run: ({ exec: e }) => e("formatBlock", "<h2>") },
  { icon: Heading3, title: "تیتر کوچک", run: ({ exec: e }) => e("formatBlock", "<h3>") },
  // نقل‌قول: متنِ انتخاب‌شده در باکس نقل‌قول می‌پیچد؛ بدون انتخاب، باکس پیش‌فرض درج می‌شود
  { icon: Quote, title: "نقل‌قول", run: ({ quote: q }) => q() },
  { icon: List, title: "لیست نقطه‌ای", run: ({ exec: e }) => e("insertUnorderedList") },
  { icon: ListOrdered, title: "لیست شماره‌ای", run: ({ exec: e }) => e("insertOrderedList") },
  { icon: Table, title: "جدول", run: ({ insertHtml: i }) => i(tableHtml()) },
  { icon: Link2, title: "لینک", run: ({ openLink: o }) => o() },
  { icon: Minus, title: "خط جداکننده", run: ({ exec: e }) => e("insertHorizontalRule") },
  { icon: AlignRight, title: "تراز راست", run: ({ exec: e }) => e("justifyRight") },
  { icon: AlignCenter, title: "تراز وسط", run: ({ exec: e }) => e("justifyCenter") },
  { icon: AlignLeft, title: "تراز چپ", run: ({ exec: e }) => e("justifyLeft") },
  { icon: AlignJustify, title: "تراز دوطرفه", run: ({ exec: e }) => e("justifyFull") },
];

const BOX_INSERTS: { icon: React.ComponentType<{ className?: string }>; label: string; color?: string; html: () => string }[] = [
  { icon: TriangleAlert, label: "باکس هشدار", color: "#d97706", html: () => calloutHtml("warn") },
  { icon: CircleAlert, label: "باکس مهم", color: "#dc2626", html: () => calloutHtml("important") },
  { icon: Lightbulb, label: "باکس نکته", color: "#0f766e", html: () => calloutHtml("tip") },
  { icon: MessageSquareQuote, label: "باکس نقل‌قول", color: "#d97706", html: () => calloutHtml("quote") },
  { icon: ListChecks, label: "باکس چک‌لیست", color: "#16a34a", html: () => calloutHtml("check") },
];

const ELEMENT_INSERTS: { icon: React.ComponentType<{ className?: string }>; label: string; run: (ctx: EditorCtx) => void }[] = [
  { icon: Images, label: "گالری عکس", run: ({ openGallery: g }) => g() },
  { icon: Footprints, label: "گام‌ها", run: ({ insertHtml: i }) => i(STEPS_HTML) },
  {
    icon: Route,
    label: "افزودن ترک مسیر",
    // منو ابتدا بسته می‌شود؛ پاپ‌اور ترک‌ها با تأخیر کوتاه باز می‌شود تا
    // بسته‌شدن منو، آن را درجا نبندد
    run: ({ openTracks: o }) => o(),
  },
  { icon: Table, label: "افزودن جدول", run: ({ insertHtml: i }) => i(tableHtml()) },
  { icon: Scale, label: "لیست مزایا/معایب", run: ({ insertHtml: i }) => i(PROSCONS_HTML) },
];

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
  /** هایلایت متن — پالت مشترک با رنگ متن */
  const [hlOpen, setHlOpen] = useState(false);
  const [lastHlColor, setLastHlColor] = useState("#fef08a");
  const [fontPick, setFontPick] = useState(""); // «""» یعنی هیچ — همیشه «قلم» نشان داده می‌شود
  const [sizePick, setSizePick] = useState("");
  const [tbl, setTbl] = useState<HTMLTableElement | null>(null);
  const [customColors, setCustomColors] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_COLORS_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  /** جستجوی ترک مسیر در پاپ‌اور «افزودن ترک مسیر» */
  const [trackQuery, setTrackQuery] = useState("");
  /** دستهٔ فعال در پاپ‌اور ایموجی‌ها */
  const [emojiCat, setEmojiCat] = useState(0);
  /** پاپ‌اور چندتک‌انتخابی گالری عکس */
  const [galleryPickerOpen, setGalleryPickerOpen] = useState(false);
  /** تصویر انتخاب‌شده در ادیتور — نوار ابزار تصویر + دستگیره‌های تغییر سایز */
  const [imgSel, setImgSel] = useState<HTMLElement | null>(null);
  const [imgW, setImgW] = useState(0);
  const [imgH, setImgH] = useState(0);
  /** موقعیت قابِ دستگیره‌ها نسبت به سطح ادیتور */
  const [imgOverlay, setImgOverlay] = useState({ left: 0, top: 0, w: 0, h: 0 });
  const editorWrapRef = useRef<HTMLDivElement | null>(null);
  /** نگهبان چسبندگی تولبارها + وضعیت شناور بودن (برای سایه) */
  const stickSentinelRef = useRef<HTMLDivElement | null>(null);
  const [barsStuck, setBarsStuck] = useState(false);

  /* سایهٔ حالت شناور — وقتی نگهبان از محدودهٔ اسکرول بیرون رفت یعنی
     تولبارها چسبیده‌اند؛ فقط در مرز تغییر می‌کند (هزینهٔ رندر ندارد) */
  useEffect(() => {
    const sentinel = stickSentinelRef.current;
    if (!sentinel) return;
    let p: HTMLElement | null = sentinel.parentElement;
    let scroller: HTMLElement | null = null;
    while (p) {
      const oy = getComputedStyle(p).overflowY;
      if ((oy === "auto" || oy === "scroll") && p.scrollHeight > p.clientHeight + 1) {
        scroller = p;
        break;
      }
      p = p.parentElement;
    }
    if (!scroller) return;
    const io = new IntersectionObserver(([entry]) => setBarsStuck(!entry.isIntersecting), {
      root: scroller,
      threshold: 0,
    });
    io.observe(sentinel);
    return () => io.disconnect();
  }, []);

  /* ── تاریخچهٔ Undo/Redo داخلی ──
     execCommand("undo") تغییرهای مستقیم DOM (درج جدول/باکس/گام با Range) را
     نمی‌شناسد و پشته را خراب می‌کند؛ پس وضعیت innerHTML را خودمان نگه می‌داریم. */
  const histRef = useRef<{ stack: string[]; idx: number }>({ stack: [], idx: -1 });
  const histTimer = useRef<number | null>(null);
  const lastPush = useRef(0);
  /** انتخاب (Range) ذخیره‌شده هنگام باز شدن پاپ‌اورها — برای لینک/رنگ/سایز */
  const savedRange = useRef<Range | null>(null);

  const pushNow = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const html = el.innerHTML;
    const h = histRef.current;
    if (h.stack[h.idx] === html) return;
    if (histTimer.current !== null) {
      window.clearTimeout(histTimer.current);
      histTimer.current = null;
    }
    h.stack = h.stack.slice(0, h.idx + 1);
    h.stack.push(html);
    if (h.stack.length > 120) h.stack.shift();
    h.idx = h.stack.length - 1;
    lastPush.current = Date.now();
  }, []);

  /** حین تایپ با فاصلهٔ زمانی ثبت می‌کنیم تا هر «موج» تایپ یک گام Undo باشد */
  const scheduleHistory = useCallback(() => {
    const now = Date.now();
    if (now - lastPush.current >= 500) {
      pushNow();
      return;
    }
    if (histTimer.current === null) {
      histTimer.current = window.setTimeout(() => {
        histTimer.current = null;
        pushNow();
      }, 500);
    }
  }, [pushNow]);

  const resetHistory = useCallback((html: string) => {
    if (histTimer.current !== null) {
      window.clearTimeout(histTimer.current);
      histTimer.current = null;
    }
    histRef.current = { stack: [html], idx: 0 };
    lastPush.current = Date.now();
  }, []);

  /* مقدار خارجی فقط وقتی داخل ادیتور تفاوت دارد تزریق می‌شود (حفظ کرسر).
     فقط هنگام mount اجرا می‌شود — تغییرهای بیرونی با key ریمونت می‌شوند.
     + Enter پاراگراف <p> بسازد (نه div) و خروجی به‌صورت استایل inline باشد
     تا bold/color/font/align از پاک‌سازی sanitizer عبور کنند.
     محتوا هنگام ورود پاک‌سازی/نرمال می‌شود (جدول‌های قدیمی هم ظاهر درست
     بگیرند) و در ذخیرهٔ بعدی نسخهٔ نرمال جایگزین می‌شود. */
  useEffect(() => {
    const el = ref.current;
    const initial = sanitizeRichHtml(value || "");
    if (el && initial !== el.innerHTML) el.innerHTML = initial;
    resetHistory(el?.innerHTML ?? initial);
    document.execCommand("defaultParagraphSeparator", false, "p");
    document.execCommand("styleWithCSS", false, "true");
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

  /* تشخیص جدول زیر کرسر — نمایش نوار «سطر/ستون»
     + ذخیرهٔ پیوستهٔ انتخاب داخل ادیتور (selectionchange) تا لینک/رنگ/سایز
       همیشه روی آخرین انتخاب کاربر اعمال شوند — حتی پس از فوکوس رفتن به
       فیلدهای پاپ‌اور. */
  useEffect(() => {
    if (mode !== "visual") return;
    const onSel = () => {
      const el = ref.current;
      const sel = window.getSelection();
      if (el && sel && sel.rangeCount > 0 && el.contains(sel.getRangeAt(0).startContainer)) {
        savedRange.current = sel.getRangeAt(0).cloneRange();
      }
      const found = closestFromSelection(sel, "table", el);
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
    if (!el) return false;
    // انتخاب را «قبل از» focus بررسی کن — focus() در کروم کرسر را به ابتدای
    // ادیتور می‌برد و اگر بعد از آن بررسی شود، همیشه «کرسر داخل» گزارش می‌شود
    const sel = window.getSelection();
    const hasSelInside =
      !!sel && sel.rangeCount > 0 && sel.anchorNode !== null && el.contains(sel.anchorNode);
    el.focus();
    if (!hasSelInside && sel) {
      const range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false); // انتهای متن
      sel.removeAllRanges();
      sel.addRange(range);
    }
    return true;
  }, []);

  /** ذخیرهٔ انتخاب جاری (فقط وقتی داخل ادیتور است) — هنگام باز شدن پاپ‌اورها */
  const captureSelection = useCallback(() => {
    const el = ref.current;
    const sel = window.getSelection();
    if (el && sel && sel.rangeCount > 0 && el.contains(sel.getRangeAt(0).startContainer)) {
      savedRange.current = sel.getRangeAt(0).cloneRange();
    } else {
      savedRange.current = null;
    }
  }, []);

  /** بازیابی انتخاب ذخیره‌شده — ترو وقتی انتخاب داخل ادیتور برقرار شد */
  const restoreSaved = useCallback(() => {
    const el = ref.current;
    const sel = window.getSelection();
    if (!el || !sel) return false;
    if (sel.rangeCount > 0 && el.contains(sel.getRangeAt(0).startContainer)) return true;
    if (savedRange.current) {
      el.focus();
      try {
        sel.removeAllRanges();
        sel.addRange(savedRange.current);
        return el.contains(sel.getRangeAt(0).startContainer);
      } catch {
        return false;
      }
    }
    return false;
  }, []);

  const exec = useCallback(
    (cmd: string, v?: string) => {
      if (!restoreSaved()) ensureCaret();
      document.execCommand(cmd, false, v);
      emit();
      pushNow();
    },
    [emit, ensureCaret, restoreSaved, pushNow]
  );

  /**
   * درج HTML به‌صورت DOM مستقیم (نه execCommand) — کروم در بعضی حالت‌ها
   * (متن سادهٔ بدون پاراگراف) wrapper div و استایل‌های inline را هنگام
   * insertHTML حذف می‌کند؛ با Range.insertNode ساختار و استایل جعبه‌ها
   * همیشه سر جای خودش می‌ماند. بعد از محتوا یک پاراگراف خالی برای ادامهٔ
   * تایپ اضافه می‌شود و کرسر آنجا قرار می‌گیرد.
   *
   * بلوک‌های زیر کرسر شکسته می‌شوند تا محتوای بلوکی (جدول/باکس/گام) هرگز
   * داخل <p> یا <li> تزریق نشود — ساختار نامعتبر، خطای Next را می‌سازد.
   */
  const insertFragment = useCallback(
    (frag: DocumentFragment) => {
      const el = ref.current;
      if (!el) return;
      if (!restoreSaved()) ensureCaret();
      const sel = window.getSelection();
      let range =
        sel && sel.rangeCount > 0 && el.contains(sel.getRangeAt(0).startContainer)
          ? sel.getRangeAt(0)
          : null;

      const children = Array.from(frag.childNodes);
      const isBlockFrag = children.some(
        (n) =>
          n.nodeType === Node.ELEMENT_NODE &&
          /^(DIV|P|OL|UL|TABLE|BLOCKQUOTE|H[1-6])$/.test((n as Element).tagName)
      );

      const tailP = document.createElement("p");
      tailP.innerHTML = "<br>";

      /* درج درون‌خطی (مثل تصویر) — بدون شکستن پاراگراف */
      if (range && !isBlockFrag) {
        range.deleteContents();
        for (let i = children.length - 1; i >= 0; i--) range.insertNode(children[i]);
        range.collapse(false);
        sel?.removeAllRanges();
        sel?.addRange(range);
        emit();
        pushNow();
        return;
      }

      /* شکستن بلوک زیر کرسر (p/h/li/blockquote) */
      let pos: { parent: Node; before: Node | null } | null = null;
      let tailNodes: Node[] = [];
      let orphanList: HTMLElement | null = null;

      if (range) {
        const sc = range.startContainer;
        const startEl =
          sc.nodeType === Node.ELEMENT_NODE ? (sc as Element) : sc.parentElement;
        const block = (startEl?.closest("p,h1,h2,h3,h4,h5,h6,li,blockquote") as HTMLElement | null) ?? null;
        if (block && el.contains(block) && block !== el) {
          // متنِ بعد از کرسر در همین بلوک — پس از درج به پاراگراف جدید می‌رود
          const tail = document.createRange();
          tail.setStart(sc, range.startOffset);
          tail.setEnd(block, block.childNodes.length);
          if (tail.toString().length > 0) {
            tailNodes = Array.from(tail.extractContents().childNodes);
          }
          if (block.tagName === "LI") {
            const list = block.parentElement as HTMLElement;
            const sibs = Array.from(list.children)
              .slice(Array.from(list.children).indexOf(block) + 1)
              .filter((n) => n.tagName === "LI");
            if (sibs.length > 0) {
              orphanList = document.createElement(list.tagName);
              sibs.forEach((s) => orphanList!.appendChild(s));
            }
            const parent = list.parentElement!;
            const before = list.nextSibling;
            // آیتم خالی لیست جای خود را می‌دهد؛ اگر لیست خالی شد کل لیست حذف می‌شود
            if ((block.textContent ?? "").trim() === "") block.remove();
            if (list.children.length === 0) list.remove();
            pos = { parent, before };
          } else {
            const parent = block.parentElement!;
            const before = block.nextSibling;
            if ((block.textContent ?? "").trim() === "") block.remove();
            pos = { parent, before };
          }
          range = null;
        }
      }

      const tailInline: Node[] = [];
      const tailBlocks: Node[] = [];
      tailNodes.forEach((n) => {
        const isBlockNode =
          n.nodeType === Node.ELEMENT_NODE &&
          /^(P|DIV|UL|OL|TABLE|BLOCKQUOTE|H[1-6]|LI)$/.test((n as Element).tagName);
        (isBlockNode ? tailBlocks : tailInline).push(n);
      });
      tailInline.forEach((n) => tailP.appendChild(n));

      const seq: Node[] = [...children, tailP, ...tailBlocks];
      if (orphanList) seq.push(orphanList);

      if (pos) {
        seq.forEach((n) => pos!.parent.insertBefore(n, pos!.before));
      } else if (range && sel) {
        range.deleteContents();
        range.insertNode(tailP);
        for (let i = children.length - 1; i >= 0; i--) range.insertNode(children[i]);
      } else {
        el.append(...seq);
      }

      // کرسر داخل پاراگراف پایانی (ادامهٔ تایپ پس از بلوک درج‌شده)
      if (sel) {
        const r2 = document.createRange();
        r2.setStart(tailP, 0);
        r2.collapse(true);
        sel.removeAllRanges();
        sel.addRange(r2);
      }
      emit();
      pushNow();
    },
    [emit, ensureCaret, restoreSaved, pushNow]
  );

  const insertHtml = useCallback(
    (html: string) => {
      insertFragment(document.createRange().createContextualFragment(html));
    },
    [insertFragment]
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
    if (li.nextSibling) ol.insertBefore(newLi, li.nextSibling);
    else ol.appendChild(newLi);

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
    pushNow();
  };

  const caretToEnd = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    const r = document.createRange();
    r.selectNodeContents(el);
    r.collapse(false);
    const s = window.getSelection();
    s?.removeAllRanges();
    s?.addRange(r);
  }, []);

  const undo = useCallback(() => {
    const el = ref.current;
    const h = histRef.current;
    if (!el) return;
    if (h.stack[h.idx] !== el.innerHTML) pushNow(); // وضعیت فعلی پیش از برگشت ثبت شود
    if (h.idx <= 0) return;
    h.idx -= 1;
    el.innerHTML = h.stack[h.idx];
    caretToEnd();
    emit();
  }, [caretToEnd, emit, pushNow]);

  const redo = useCallback(() => {
    const el = ref.current;
    const h = histRef.current;
    if (!el) return;
    if (h.idx >= h.stack.length - 1) return;
    h.idx += 1;
    el.innerHTML = h.stack[h.idx];
    caretToEnd();
    emit();
  }, [caretToEnd, emit]);

  /* Ctrl+Z / Ctrl+Y در سطح سند — بعد از بسته‌شدن منوها فوکوس ممکن است روی
     دکمه‌ها یا بدنهٔ صفحه مانده باشد؛ Undo/Redo باید همه‌جا جواب بدهد.
     تشخیص کلید با e.code (مستقل از چیدمان صفحه‌کلید — روی کیبورد فارسی
     e.key ممکن است «ظ» باشد). در فیلدهای INPUT/TEXTAREA مرورگر خودش
     مدیریت می‌کند. */
  useEffect(() => {
    if (mode !== "visual") return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const isZ = e.key.toLowerCase() === "z" || e.code === "KeyZ";
      const isY = e.key.toLowerCase() === "y" || e.code === "KeyY";
      if (!isZ && !isY) return;
      const isUndo = isZ && !e.shiftKey;
      const isRedo = isY || (isZ && e.shiftKey);
      if (!isUndo && !isRedo) return;
      const ae = document.activeElement;
      if (ae && (ae.tagName === "INPUT" || ae.tagName === "TEXTAREA")) return;
      e.preventDefault();
      if (isUndo) undo();
      else redo();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [mode, undo, redo]);

  /* undo/redo بومی مرورگر (قبل/بعد از هر مسیری که Ctrl+Z را مصرف کند) باید به
     تاریخچهٔ خودمان برسد — شنوندهٔ native beforeinput روی سطح ادیتور.
     (onBeforeInputِ React برای این رویداد polyfill قدیمی دارد و inputType
     درست نمی‌دهد) */
  useEffect(() => {
    if (mode !== "visual") return;
    const el = ref.current;
    if (!el) return;
    const onBeforeInput = (e: InputEvent) => {
      if (e.inputType === "historyUndo") {
        e.preventDefault();
        undo();
      } else if (e.inputType === "historyRedo") {
        e.preventDefault();
        redo();
      }
    };
    el.addEventListener("beforeinput", onBeforeInput);
    return () => el.removeEventListener("beforeinput", onBeforeInput);
  }, [mode, undo, redo]);

  /* ── انتخاب تصویر — نوار ابزار تصویر + دستگیره‌های گوشه ── */

  const imgSelRef = useRef<HTMLElement | null>(null);

  const selectImage = useCallback((img: HTMLElement | null) => {
    imgSelRef.current = img;
    setImgSel(img);
    if (img) {
      const r = img.getBoundingClientRect();
      setImgW(Math.round(r.width));
      setImgH(Math.round(r.height));
    }
  }, []);

  const syncImgOverlay = useCallback(() => {
    const img = imgSelRef.current;
    const wrap = editorWrapRef.current;
    if (!img || !wrap || !img.isConnected) return;
    const ir = img.getBoundingClientRect();
    const wr = wrap.getBoundingClientRect();
    setImgOverlay({
      left: Math.round(ir.left - wr.left),
      top: Math.round(ir.top - wr.top),
      w: Math.round(ir.width),
      h: Math.round(ir.height),
    });
  }, []);

  useEffect(() => {
    // از ref می‌خوانیم — دست‌کاری مستقیم مقدار state در اثر مجاز نیست
    const img = imgSelRef.current;
    if (!img) return;
    img.style.outline = "2px solid var(--color-lake)";
    img.style.outlineOffset = "2px";
    const sync = () => syncImgOverlay();
    const ed = ref.current;
    ed?.addEventListener("scroll", sync);
    window.addEventListener("resize", sync);
    sync();
    return () => {
      img.style.outline = "";
      img.style.outlineOffset = "";
      ed?.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
    };
  }, [imgSel, syncImgOverlay]);

  /** تغییر سایز با کشیدن گوشه‌ها — تصویر: نسبت حفظ می‌شود؛ گالری: فقط عرض */
  const startSelDrag = (corner: "nw" | "ne" | "sw" | "se") => (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const el = imgSelRef.current;
    if (!el) return;
    const isImg = el instanceof HTMLImageElement;
    const startX = e.clientX;
    const startW = el.getBoundingClientRect().width;
    const ratio = isImg ? el.getBoundingClientRect().height / Math.max(startW, 1) : 1;
    const move = (ev: MouseEvent) => {
      const dx = ev.clientX - startX;
      const w = Math.max(isImg ? 48 : 220, Math.round(corner === "ne" || corner === "se" ? startW + dx : startW - dx));
      if (isImg) {
        el.style.width = `${w}px`;
        el.style.height = "auto";
        setImgH(Math.round(w * ratio));
      } else {
        el.style.width = `${w}px`;
        el.style.marginInline = "auto";
      }
      setImgW(w);
      syncImgOverlay();
    };
    const up = () => {
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mouseup", up);
      if (isImg) {
        const rect = el.getBoundingClientRect();
        setImgH(Math.round(rect.height));
      }
      syncImgOverlay();
      emit();
      pushNow();
    };
    document.addEventListener("mousemove", move);
    document.addEventListener("mouseup", up);
  };

  /** تغییر سایز عنصر انتخاب‌شده — تصویر: عرض/ارتفاع پیکسلی؛ گالری: فقط عرض
     (ارتفاع از محتوا) و وسط‌چین */
  const applySelSize = (w: number, h: number) => {
    const el = imgSelRef.current;
    if (!el || !Number.isFinite(w) || w <= 0) return;
    if (el instanceof HTMLImageElement) {
      if (!Number.isFinite(h) || h <= 0) return;
      el.style.width = `${Math.round(w)}px`;
      el.style.height = `${Math.round(h)}px`;
      setImgH(Math.round(h));
    } else {
      el.style.width = `${Math.round(w)}px`;
      el.style.marginInline = "auto";
    }
    setImgW(Math.round(w));
    syncImgOverlay();
  };

  const deleteSelectedImg = () => {
    const el = imgSelRef.current;
    if (!el) return;
    el.remove();
    selectImage(null);
    emit();
    pushNow();
    toast.success(el instanceof HTMLImageElement ? "تصویر حذف شد." : "گالری حذف شد.");
  };

  /* ── مزایا/معایب: اینتر داخل آیتم → آیتم تازه با همان نشانگر ── */
  const splitProsLi = (li: HTMLLIElement) => {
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
    const newLi = li.cloneNode(true) as HTMLLIElement;
    const cloneText = Array.from(newLi.querySelectorAll("span")).find(
      (s) => s.getAttribute("contenteditable") !== "false"
    );
    if (cloneText) cloneText.textContent = after;
    if (li.nextSibling) li.parentElement!.insertBefore(newLi, li.nextSibling);
    else li.parentElement!.appendChild(newLi);
    if (sel && cloneText) {
      const r = document.createRange();
      r.selectNodeContents(cloneText);
      r.collapse(true);
      sel.removeAllRanges();
      sel.addRange(r);
    }
    emit();
    pushNow();
  };

  /* ── کلیک روی سطح ادیتور — انتخاب تصویر یا کل گالری، حذف باکس مزایا/معایب ── */
  const onEditorClick = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    // گالری عکس — کل بلوک یکجا انتخاب می‌شود (عکس‌های داخلش جداگانه انتخاب
    // نمی‌شوند و حذف/تغییرسایز روی کل گالری اعمال می‌شود)
    const gallery = target.closest?.('[data-el="gallery"]') as HTMLElement | null;
    if (gallery && ref.current?.contains(gallery)) {
      if (imgSelRef.current !== gallery) selectImage(gallery);
      return;
    }
    // انتخاب تصویر (خارج از گالری) — نوار ابزار تصویر + دستگیره‌ها
    if (target instanceof HTMLImageElement && ref.current?.contains(target)) {
      if (imgSelRef.current !== target) selectImage(target);
      return;
    }
    if (imgSelRef.current) selectImage(null);
    // حذف یک باکس مزایا/معایب با کلیک روی ✕ سربرگ آن
    const del = target.closest?.('[data-el="del"]');
    if (!del) return;
    const box = del.closest('[data-el="box"]');
    const container = box?.closest('[data-el="proscons"]');
    box?.remove();
    if (container && container.children.length === 0) container.remove();
    emit();
    pushNow();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    // حذف گالری انتخاب‌شده با Delete/Backspace (کل گالری یکجا)
    if (
      (e.key === "Delete" || e.key === "Backspace") &&
      imgSelRef.current &&
      !(imgSelRef.current instanceof HTMLImageElement)
    ) {
      e.preventDefault();
      imgSelRef.current.remove();
      selectImage(null);
      emit();
      pushNow();
      toast.success("گالری حذف شد.");
      return;
    }
    if (e.key === "Enter" && !e.shiftKey) {
      // داخل باکس‌های رنگی/نقل‌قول: اینتر = خطِ تازه در همان باکس (نه باکس جدید)
      const box = closestFromSelection(
        window.getSelection(),
        'div[data-el="callout"], div[style*="border-right:4px solid"]',
        ref.current
      );
      if (box) {
        e.preventDefault();
        document.execCommand("insertLineBreak");
        emit();
        pushNow();
        return;
      }
      // داخل مزایا/معایب: اینتر روی آیتم = آیتم تازه با همان نشانگر
      const pcLi = closestFromSelection(
        window.getSelection(),
        'div[data-el="proscons"] li',
        ref.current
      ) as HTMLLIElement | null;
      if (pcLi) {
        e.preventDefault();
        splitProsLi(pcLi);
        return;
      }
      const li = closestFromSelection(window.getSelection(), "li", ref.current) as HTMLLIElement | null;
      const ol = li?.closest('ol[data-el="steps"]') as HTMLOListElement | null;
      if (li && ol) {
        e.preventDefault();
        splitStep(li, ol);
        return;
      }
      // داخل باکس مزایا/معایب ولی روی عنوان: فقط خطِ تازه (نه خروج از باکس)
      const pcBox = closestFromSelection(
        window.getSelection(),
        'div[data-el="box"]',
        ref.current
      );
      if (pcBox) {
        e.preventDefault();
        document.execCommand("insertLineBreak");
        emit();
        pushNow();
        return;
      }
    }
    // Backspace روی سطر خالی لیست — نشانگر شماره/نقطه هم پاک شود
    if (e.key === "Backspace") {
      const li = closestFromSelection(window.getSelection(), "li", ref.current) as HTMLLIElement | null;
      const list = li?.parentElement as HTMLElement | null;
      // داخل مزایا/معایب: ساختار باکس حفظ می‌شود — تک‌آیتمِ آخر فقط خالی می‌شود
      if (
        li &&
        list &&
        (list.tagName === "UL" || list.tagName === "OL") &&
        li.closest('div[data-el="proscons"]') &&
        (li.textContent ?? "").trim() === ""
      ) {
        e.preventDefault();
        if (list.children.length <= 1) {
          const ts = Array.from(li.querySelectorAll("span")).find(
            (s) => s.getAttribute("contenteditable") !== "false"
          );
          if (ts) ts.textContent = "";
        } else {
          li.remove();
        }
        emit();
        pushNow();
        return;
      }
      if (
        li &&
        list &&
        (list.tagName === "UL" || list.tagName === "OL") &&
        !li.closest('ol[data-el="steps"]') &&
        (li.textContent ?? "").trim() === ""
      ) {
        e.preventDefault();
        if (list.children.length <= 1) {
          const p = document.createElement("p");
          p.innerHTML = "<br>";
          list.replaceWith(p);
          const sel = window.getSelection();
          if (sel) {
            const r = document.createRange();
            r.setStart(p, 0);
            r.collapse(true);
            sel.removeAllRanges();
            sel.addRange(r);
          }
        } else {
          const prev = li.previousElementSibling as HTMLElement | null;
          const next = li.nextElementSibling as HTMLElement | null;
          li.remove();
          const target = prev ?? next;
          if (target) {
            const sel = window.getSelection();
            if (sel) {
              const r = document.createRange();
              r.selectNodeContents(target);
              r.collapse(false);
              sel.removeAllRanges();
              sel.addRange(r);
            }
          } else {
            caretToEnd();
          }
        }
        emit();
        pushNow();
      }
    }
  };

  const onInput = (e?: React.FormEvent) => {
    // حالت تایپ فارسی (IME) — وسط ترکیب دست نزن
    if ((e?.nativeEvent as InputEvent | undefined)?.isComposing) {
      emit();
      scheduleHistory();
      return;
    }
    persianizeDigitsAtCaret();
    emit();
    scheduleHistory();
    // اگر کرسر داخل گام‌هاست، شماره‌ها را سرِجایش بیاور (پس از حذف/جابه‌جایی)
    const ol = closestFromSelection(
      window.getSelection(),
      'ol[data-el="steps"]',
      ref.current
    ) as HTMLOListElement | null;
    if (ol) renumberAndEmit(ol);
  };

  /* ── ارقام فارسی حین تایپ — هر رشتهٔ [0-9٠-٩] در گرهٔ متنی کرسر به
     ارقام فارسی تبدیل می‌شود، مگر اینکه متنِ اطراف لاتین باشد (HTML5 ،V8 ،
     لینک‌ها و…)؛ در آن صورت لاتین می‌ماند. جایگزینی هم‌طول است پس کرسر
     به‌هم نمی‌ریزد. حالت کد HTML عمداً مستثنی است (کد باید لاتین بماند). */
  const persianizeDigitsAtCaret = () => {
    const el = ref.current;
    const sel = window.getSelection();
    if (!el || !sel || sel.rangeCount === 0 || !sel.isCollapsed) return;
    const node = sel.anchorNode;
    if (!node || node.nodeType !== Node.TEXT_NODE || !el.contains(node)) return;
    if ((node as Text).parentElement?.closest("a")) return; // نشانی لینک — لاتین می‌ماند
    const text = node.textContent ?? "";
    if (!/[0-9٠-٩]/.test(text)) return;
    const isFa = (ch: string) => /[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(ch);
    const isLa = (ch: string) => /[A-Za-z]/.test(ch);
    const isSpace = (ch: string) => ch === " " || ch === " " || ch === "\n" || ch === "\t";
    const out = text.replace(/[0-9٠-٩]+/g, (run, offset: number, full: string) => {
      // چسبیده به حرف لاتین (HTML5 ،V8) — بخشی از توکن لاتین است، دست نزن
      const adjL = offset > 0 ? full[offset - 1] : "";
      const adjR = offset + run.length < full.length ? full[offset + run.length] : "";
      if ((adjL && isLa(adjL)) || (adjR && isLa(adjR))) return run;
      let l = "";
      for (let i = offset - 1; i >= 0; i--) {
        if (!isSpace(full[i])) { l = full[i]; break; }
      }
      let r = "";
      for (let i = offset + run.length; i < full.length; i++) {
        if (!isSpace(full[i])) { r = full[i]; break; }
      }
      const faSide = (l && isFa(l)) || (r && isFa(r));
      const laSide = (l && isLa(l)) || (r && isLa(r));
      if (laSide && !faSide) return run; // بافت لاتین — دست نزن
      return run.replace(/[0-9٠-٩]/g, (d) => {
        const n = d >= "0" && d <= "9" ? Number(d) : d.charCodeAt(0) - 0x0660;
        return String.fromCharCode(0x06f0 + n);
      });
    });
    if (out !== text) {
      // ذخیره و بازیابی صریح کرسر — تغییر data حین رویداد input ممکن است
      // کرسر را جابه‌جا کند و ارقام بعدی جای اشتباه درج شوند (به‌هم‌ریختگی
      // ترتیب). جایگزینی هم‌طول است پس آفست معتبر می‌ماند.
      const off = sel.anchorOffset;
      node.textContent = out;
      try {
        sel.setBaseAndExtent(node, off, node, off);
      } catch {
        /* نادیده — کرسر همان‌جایی می‌ماند که مرورگر گذاشته */
      }
    }
  };

  /* ── جدول: افزودن/کم‌کردن سطر و ستون (حداکثر ۵×۵) ── */

  const zebra = (tbody: HTMLTableSectionElement) => {
    Array.from(tbody.rows).forEach((tr, i) => {
      tr.style.background = i % 2 === 1 ? "var(--color-cream, #fafbfc)" : "";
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
    pushNow();
  };

  /* ── لینک — انتخاب ذخیره‌شده بازیابی می‌شود تا هایپرلینک دقیقاً روی همان
     متن انتخابی اعمال شود (فوکوس رفتن به فیلد نشانی، انتخاب را از بین می‌برد) ── */

  const applyLink = () => {
    const url = linkUrl.trim();
    if (!url) return;
    const safe = /^https?:\/\//i.test(url) ? url : `https://${url}`;
    if (!restoreSaved()) ensureCaret();
    document.execCommand("createLink", false, safe);
    savedRange.current = null;
    setLinkUrl("");
    setLinkOpen(false);
    emit();
    pushNow();
  };

  /* ── نقل‌قول — متن انتخاب‌شده داخل باکس نقل‌قول می‌پیچد؛ بدون انتخاب، باکس
     پیش‌فرض (همان «باکس نقل‌قول» منوی باکس متن) درج می‌شود. آیتم‌های لیست
     انتخاب‌شده در فهرست خودشان می‌مانند تا شماره‌ها از بین نروند. ── */

  const quoteSelection = () => {
    const el = ref.current;
    if (!el) return;
    const sel = window.getSelection();
    const range =
      sel && sel.rangeCount > 0 && el.contains(sel.getRangeAt(0).commonAncestorContainer)
        ? sel.getRangeAt(0)
        : null;
    if (!range || range.collapsed) {
      insertHtml(calloutHtml("quote"));
      return;
    }
    // اگر انتخاب داخل فهرست شماره‌دار/نقطه‌ای است، نوعش را نگه دار
    const srcList = closestFromSelection(sel, "ol,ul", el);
    const frag = range.extractContents();
    const bareLis = Array.from(frag.children).filter(
      (n) => n.nodeType === Node.ELEMENT_NODE && (n as Element).tagName === "LI"
    );
    if (bareLis.length > 0) {
      // li بیرون از فهرست، شماره را از دست می‌دهد و به لبهٔ باکس می‌چسبد
      const list = document.createElement(srcList?.tagName === "OL" ? "ol" : "ul");
      list.setAttribute("style", "margin:4px 0;padding-inline-start:22px;");
      bareLis.forEach((li) => list.appendChild(li));
      frag.appendChild(list);
    }
    const wrap = document.createElement("div");
    wrap.setAttribute("dir", "rtl");
    wrap.setAttribute("data-el", "callout");
    wrap.setAttribute("style", QUOTE_BOX_STYLE);
    const open = document.createElement("span");
    open.setAttribute("style", QUOTE_MARK_STYLE);
    open.textContent = "”";
    const close = document.createElement("span");
    close.setAttribute("style", QUOTE_MARK_STYLE);
    close.textContent = "“";
    const hasBlock = !!frag.querySelector("p, div, h2, h3, h4, ul, ol, table, blockquote");
    if (hasBlock) {
      wrap.appendChild(open);
      wrap.appendChild(frag);
      wrap.appendChild(close);
    } else {
      const inner = document.createElement("span");
      inner.setAttribute("style", "font-style:italic;");
      inner.appendChild(frag);
      wrap.append(open, inner, close);
    }
    const box = document.createDocumentFragment();
    box.appendChild(wrap);
    insertFragment(box);
  };

  /* ── سایز متن — اندازهٔ پیکسلی با ترفند fontSize=7 و بازنویسی استایل ── */

  const applyFontSize = (px: number) => {
    const el = ref.current;
    if (!el) return;
    if (!restoreSaved()) ensureCaret();
    document.execCommand("fontSize", false, "7");
    el.querySelectorAll("span, font").forEach((n) => {
      const node = n as HTMLElement;
      const isXxx = node.tagName === "SPAN" && node.style.fontSize === "xxx-large";
      const isFont7 = node.tagName === "FONT" && node.getAttribute("size") === "7";
      if (!isXxx && !isFont7) return;
      if (node.tagName === "FONT") {
        const span = document.createElement("span");
        span.style.fontSize = `${px}px`;
        while (node.firstChild) span.appendChild(node.firstChild);
        node.replaceWith(span);
      } else {
        node.style.fontSize = `${px}px`;
      }
    });
    setSizePick("");
    emit();
    pushNow();
  };

  /* ── رنگ متن و هایلایت — پالت مشترک ── */

  const applyColor = (hex: string) => {
    if (!restoreSaved()) ensureCaret();
    document.execCommand("foreColor", false, hex);
    setLastColor(hex);
    emit();
    pushNow();
  };

  const applyHlColor = (hex: string) => {
    if (!restoreSaved()) ensureCaret();
    document.execCommand("hiliteColor", false, hex);
    setLastHlColor(hex);
    emit();
    pushNow();
  };

  const saveCustomColor = (hex: string) => {
    const c = hex.toUpperCase();
    setCustomColors((prev) => {
      if (prev.includes(c)) return prev;
      const next = [...prev, c].slice(-14);
      try {
        localStorage.setItem(CUSTOM_COLORS_KEY, JSON.stringify(next));
      } catch {
        /* حافظه در دسترس نیست — بی‌خیال */
      }
      return next;
    });
    toast.success(`رنگ ${c} در پالت ذخیره شد.`);
  };

  const clearCustomColors = () => {
    setCustomColors([]);
    try {
      localStorage.removeItem(CUSTOM_COLORS_KEY);
    } catch {
      /* بی‌خیال */
    }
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

  /** بخش ثابت نوار ابزار با دسترسی به توابع همین نمونه */
  const ctx: EditorCtx = {
    exec,
    insertHtml,
    quote: quoteSelection,
    openLink: () => setLinkOpen(true),
    openTracks: () =>
      window.setTimeout(() => {
        setTrackQuery("");
        setTracksOpen(true);
      }, 80),
    openGallery: () => setGalleryPickerOpen(true),
  };

  /* با باز شدن فهرست ترک‌ها، فوکوس مستقیم به کادر جستجو */
  useEffect(() => {
    if (!tracksOpen) return;
    const t = window.setTimeout(() => {
      document.querySelector<HTMLInputElement>('input[aria-label="جستجوی ترک مسیر"]')?.focus();
    }, 300);
    return () => window.clearTimeout(t);
  }, [tracksOpen]);

  /* اسکرول فهرست ترک‌ها — دیالوگ ویرایشگر اسکرول سند را قفل می‌کند و wheel
     روی پاپ‌اورِ portal‌شده را می‌بلعد؛ اسکرول فهرست را خودمان انجام می‌دهیم.
     در مرزِ لیست، اسکرول به دیالوگ واگذار می‌شود. */
  const wheelTrackList = (e: React.WheelEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (
      (e.deltaY < 0 && el.scrollTop <= 0) ||
      (e.deltaY > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 1)
    )
      return;
    el.scrollTop += e.deltaY;
  };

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
    if (el) resetHistory(el.innerHTML);
    pendingHtml.current = null;
  }, [mode, resetHistory]);

  return (
    // overflow-clip (نه hidden) تا گوشه‌های گرد حفظ شود ولی تولبارهای
    // sticky بتوانند به اسکرولرِ بدنهٔ دیالوگ بچسبند
    <div className="overflow-clip rounded-xl border border-line bg-card shadow-card" dir="rtl">
      {/* نگهبان چسبندگی — خروجش از دید یعنی تولبارها شناور شده‌اند (سایه می‌گیرند) */}
      <div ref={stickSentinelRef} aria-hidden="true" className="h-px" />
      {/* بستهٔ چسبان تولبارها — اصلی و ثانویه‌ها (جدول/تصویر/گالری) یکجا در
          بالای محدودهٔ قابل مشاهده می‌مانند تا روی هم نیفتند و ثانویه پشت
          اصلی پنهان نشود؛ پس‌زمینهٔ مات تا متنِ زیر، غیرطبیعی دیده نشود */}
      <div
        className={cn(
          "sticky top-0 z-30 bg-card",
          barsStuck && "shadow-[0_8px_18px_-10px_rgb(0_0_0/0.35)]"
        )}
      >
      {/* نوار ابزار */}
      <div className="flex flex-wrap items-center gap-0.5 border-b border-line bg-sand/70 px-2 py-1.5">
        {/* حالت ویرایش — نمایشی / کد HTML (گوشه راست) */}
        <div
          role="tablist"
          aria-label="حالت ویرایش"
          className="flex overflow-hidden rounded-md border border-line bg-card"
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

        <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />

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
              <DropdownMenuItem key={label} onSelect={() => run(ctx)}>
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
            onClick={() => run(ctx)}
            className={cn(TOOL_BTN, isActive(activeCmd) && "bg-forest-tint text-forest-ink")}
          >
            <Icon className="size-4" />
          </button>
        ))}

        {/* رنگ متن */}
        <Popover
          open={clrOpen}
          onOpenChange={(o) => {
            if (o) captureSelection();
            setClrOpen(o);
          }}
        >
          <PopoverTrigger asChild>
            <button type="button" title="رنگ متن" aria-label="رنگ متن" onMouseDown={(e) => e.preventDefault()} className={TOOL_BTN}>
              <span className="grid place-items-center" aria-hidden="true">
                <Baseline className="size-4" />
                <span className="-mt-0.5 h-0.5 w-3.5 rounded-full" style={{ background: lastColor }} />
              </span>
            </button>
          </PopoverTrigger>
          <PopoverContent
            className="w-64 p-3"
            align="start"
            onInteractOutside={(e) => {
              if (nativeColorBusy.current) e.preventDefault();
            }}
            onPointerDownOutside={(e) => {
              if (nativeColorBusy.current) e.preventDefault();
            }}
            onFocusOutside={(e) => {
              if (nativeColorBusy.current) e.preventDefault();
            }}
          >
            <PaletteBody
              title="رنگ متن"
              currentHex={lastColor}
              customColors={customColors}
              onApply={(hex) => {
                applyColor(hex);
                setClrOpen(false);
              }}
              onSaveCustom={() => saveCustomColor(lastColor)}
              onClearCustom={clearCustomColors}
            />
          </PopoverContent>
        </Popover>

        {/* هایلایت متن — همان پالت مشترک با رنگ متن */}
        <Popover
          open={hlOpen}
          onOpenChange={(o) => {
            if (o) captureSelection();
            setHlOpen(o);
          }}
        >
          <PopoverTrigger asChild>
            <button type="button" title="هایلایت متن" aria-label="هایلایت متن" onMouseDown={(e) => e.preventDefault()} className={TOOL_BTN}>
              <span className="grid place-items-center" aria-hidden="true">
                <Highlighter className="size-4" />
                <span className="-mt-0.5 h-0.5 w-3.5 rounded-full" style={{ background: lastHlColor }} />
              </span>
            </button>
          </PopoverTrigger>
          <PopoverContent
            className="w-64 p-3"
            align="start"
            onInteractOutside={(e) => {
              if (nativeColorBusy.current) e.preventDefault();
            }}
            onPointerDownOutside={(e) => {
              if (nativeColorBusy.current) e.preventDefault();
            }}
            onFocusOutside={(e) => {
              if (nativeColorBusy.current) e.preventDefault();
            }}
          >
            <PaletteBody
              title="هایلایت متن"
              currentHex={lastHlColor}
              customColors={customColors}
              onApply={(hex) => {
                applyHlColor(hex);
                setHlOpen(false);
              }}
              onSaveCustom={() => saveCustomColor(lastHlColor)}
              onClearCustom={clearCustomColors}
            />
          </PopoverContent>
        </Popover>

        {/* سیمبل‌ها */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" title="سیمبل‌ها" aria-label="سیمبل‌ها" onMouseDown={(e) => e.preventDefault()} className={TOOL_BTN}>
              <Omega className="size-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="max-h-[70vh] w-72 overflow-y-auto p-2">
            {SYMBOL_GROUPS.map((g) => (
              <div key={g.label} className="mb-2 last:mb-0">
                <p className="mb-1 text-[10px] font-bold text-smoke">{g.label}</p>
                <div className="grid grid-cols-7 gap-1">
                  {g.chars.map((ch, i) => (
                    <button
                      key={`${ch}-${i}`}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => exec("insertText", ch)}
                      className="grid h-8 place-items-center rounded-md border border-line bg-card text-sm text-ink transition-colors hover:border-forest hover:bg-forest-tint"
                    >
                      {ch}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* ایموجی‌ها */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" title="ایموجی‌ها" aria-label="ایموجی‌ها" onMouseDown={(e) => e.preventDefault()} className={TOOL_BTN}>
              <Smile className="size-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-80 p-2">
            <div role="tablist" aria-label="دسته‌های ایموجی" className="mb-2 flex flex-wrap gap-1">
              {EMOJI_GROUPS.map((g, i) => (
                <button
                  key={g.label}
                  type="button"
                  role="tab"
                  aria-selected={emojiCat === i}
                  onClick={() => setEmojiCat(i)}
                  className={cn(
                    "rounded-full border px-2 py-1 text-[10px] font-bold transition-colors",
                    emojiCat === i ? "border-forest bg-forest text-white" : "border-line bg-sand text-smoke hover:text-forest-ink"
                  )}
                >
                  {g.icon} {g.label}
                </button>
              ))}
            </div>
            <div className="scrollbar-slim grid max-h-56 grid-cols-8 gap-0.5 overflow-y-auto">
              {(EMOJI_GROUPS[emojiCat]?.chars ?? []).map((ch, i) => (
                <button
                  key={`${ch}-${i}`}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => exec("insertText", ch)}
                  className="grid h-9 place-items-center rounded-md text-lg transition-colors hover:bg-forest-tint"
                >
                  {ch}
                </button>
              ))}
            </div>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* سایز متن */}
        <Select
          value={sizePick}
          onValueChange={(v) => {
            const px = Number(v);
            if (Number.isFinite(px)) applyFontSize(px);
          }}
        >
          <SelectTrigger
            size="sm"
            title="سایز متن"
            aria-label="سایز متن"
            className="w-[58px] gap-0 rounded-md border-none bg-transparent px-1.5 text-[11px] text-smoke shadow-none hover:bg-forest-tint hover:text-forest-ink data-[placeholder]:text-smoke"
          >
            <SelectValue placeholder="سایز" />
          </SelectTrigger>
          <SelectContent>
            {FONT_SIZES.map((px) => (
              <SelectItem key={px} value={String(px)} className="text-xs">
                {toFa(px)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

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
            className="w-[62px] gap-0 rounded-md border-none bg-transparent px-1.5 text-[11px] text-smoke shadow-none hover:bg-forest-tint hover:text-forest-ink data-[placeholder]:text-smoke"
          >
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

        {/* گالری عکس — دکمهٔ مستقل (چندتک‌انتخابی از رسانه‌ها) */}
        <button
          type="button"
          title="گالری عکس"
          aria-label="گالری عکس"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setGalleryPickerOpen(true)}
          className={TOOL_BTN}
        >
          <Images className="size-4" />
        </button>

        <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />

        {/* Undo / Redo — چپ‌ترین گوشه نوار ابزار (نمای چپ‌به‌راست: Undo سپس Redo) */}
        <button
          type="button"
          title="جلو (Redo)"
          aria-label="جلو"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => redo()}
          className={TOOL_BTN}
        >
          <Redo2 className="size-4" />
        </button>
        <button
          type="button"
          title="برگشت (Undo)"
          aria-label="برگشت"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => undo()}
          className={TOOL_BTN}
        >
          <Undo2 className="size-4" />
        </button>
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

      {/* نوار عملیات تصویر/گالری — وقتی عنصری انتخاب شده باشد */}
      {mode === "visual" && imgSel ? (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-line bg-lake-tint/60 px-3 py-1.5">
          <span className="text-[11px] font-bold text-forest-ink">
            {imgSel instanceof HTMLImageElement ? "تصویر:" : "گالری عکس:"}
          </span>
          <label className="flex items-center gap-1.5 text-[11px] font-bold text-forest-ink">
            عرض
            <input
              type="number"
              min={imgSel instanceof HTMLImageElement ? 24 : 220}
              value={imgW}
              onChange={(e) => applySelSize(Number(e.target.value), imgH)}
              className="h-8 w-20 rounded-md border border-line bg-card px-2 text-xs text-ink"
              dir="ltr"
              aria-label="عرض (پیکسل)"
            />
            پیکسل
          </label>
          {imgSel instanceof HTMLImageElement ? (
            <label className="flex items-center gap-1.5 text-[11px] font-bold text-forest-ink">
              ارتفاع
              <input
                type="number"
                min={24}
                value={imgH}
                onChange={(e) => applySelSize(imgW, Number(e.target.value))}
                className="h-8 w-20 rounded-md border border-line bg-card px-2 text-xs text-ink"
                dir="ltr"
                aria-label="ارتفاع تصویر (پیکسل)"
              />
              پیکسل
            </label>
          ) : null}
          <span className="h-4 w-px bg-line" aria-hidden="true" />
          <span className="text-[10px] text-smoke">
            برای تغییر سریع، گوشه‌های {imgSel instanceof HTMLImageElement ? "تصویر" : "گالری"} را بکشید
          </span>
          <button
            type="button"
            onClick={deleteSelectedImg}
            className="mr-auto flex items-center gap-1 rounded-md border border-line bg-card px-2 py-1 text-[11px] font-bold text-bad hover:border-bad"
          >
            <X className="size-3" /> حذف {imgSel instanceof HTMLImageElement ? "تصویر" : "گالری"}
          </button>
        </div>
      ) : null}
      </div>

      {/* لینک popover */}
      <div className="px-2">
        <Popover
          open={linkOpen}
          onOpenChange={(o) => {
            if (o) captureSelection();
            setLinkOpen(o);
          }}
        >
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

        {/* ترک مسیر popover — جستجو + انتخاب از فهرست ترک‌های منتشرشده
            (فوکوس‌های سیستمیِ هنگام بسته‌شدن منو، آن را نمی‌بندد) */}
        <Popover open={tracksOpen} onOpenChange={setTracksOpen}>
          <PopoverTrigger asChild>
            <span className="absolute size-0" aria-hidden="true" />
          </PopoverTrigger>
          <PopoverContent
            className="w-72 p-0"
            align="start"
            onOpenAutoFocus={(e) => e.preventDefault()}
            onFocusOutside={(e) => e.preventDefault()}
          >
            <div
              className="max-h-[340px] overflow-y-auto overscroll-contain"
              onWheel={wheelTrackList}
            >
              <div className="sticky top-0 z-10 border-b border-line bg-card p-2">
                <Input
                  value={trackQuery}
                  onChange={(e) => setTrackQuery(e.target.value)}
                  placeholder="جستجوی ترک مسیر…"
                  aria-label="جستجوی ترک مسیر"
                  className="h-9 bg-sand/60 text-xs"
                />
              </div>
              <div className="space-y-1 p-2">
                {tracksLoading ? (
                  <p className="flex items-center gap-2 px-2 py-4 text-xs text-smoke">
                    <Loader2 className="size-3.5 animate-spin" />
                    در حال خواندن ترک‌ها…
                  </p>
                ) : (tracksData?.items ?? []).length === 0 ? (
                  <p className="px-2 py-4 text-center text-xs text-smoke">
                    ترکی منتشر نشده است — ابتدا از بخش «مسیرها و Trackها» ترک اضافه کنید.
                  </p>
                ) : (tracksData?.items ?? []).filter((t) => t.name.includes(trackQuery.trim())).length === 0 ? (
                  <p className="px-2 py-4 text-center text-xs text-smoke">
                    ترکی با این نام پیدا نشد.
                  </p>
                ) : (
                  (tracksData?.items ?? [])
                    .filter((t) => t.name.includes(trackQuery.trim()))
                    .map((t) => (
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
            </div>
          </PopoverContent>
        </Popover>
      </div>

      {/* سطح ویرایش — نمایشی */}
      {mode === "visual" ? (
        <div ref={editorWrapRef} className="relative" style={{ minHeight }}>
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
            onClick={onEditorClick}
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
          {/* دستگیره‌های تغییر سایز — ✕ حذف فقط برای تصویر تکی (گالری با
             Delete/Backspace یا دکمهٔ نوار حذف می‌شود) */}
          {imgSel ? (
            <div
              data-img-overlay="1"
              className="pointer-events-none absolute z-20"
              style={{
                left: imgOverlay.left,
                top: imgOverlay.top,
                width: imgOverlay.w,
                height: imgOverlay.h,
                outline: "2px solid var(--color-lake)",
              }}
            >
              {(["nw", "ne", "sw", "se"] as const).map((c) => (
                <span
                  key={c}
                  onMouseDown={startSelDrag(c)}
                  className="pointer-events-auto absolute size-3 rounded-sm border border-white bg-lake shadow"
                  style={{
                    cursor: `${c}-resize`,
                    ...(c.includes("n") ? { top: -6 } : { bottom: -6 }),
                    ...(c.includes("w") ? { left: -6 } : { right: -6 }),
                  }}
                />
              ))}
              {imgSel instanceof HTMLImageElement ? (
                <button
                  type="button"
                  onClick={deleteSelectedImg}
                  title="حذف تصویر"
                  aria-label="حذف تصویر"
                  className="pointer-events-auto absolute -left-3 -top-3 grid size-6 place-items-center rounded-full border border-line bg-card text-bad shadow transition-colors hover:bg-bad-tint"
                >
                  <X className="size-3.5" />
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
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

      {/* انتخاب چند تصویر برای گالری عکس */}
      <MediaPicker
        open={galleryPickerOpen}
        onOpenChange={setGalleryPickerOpen}
        multi
        title="انتخاب تصاویر گالری"
        onPick={(urls) => {
          if (Array.isArray(urls) && urls.length > 0) {
            insertHtml(galleryHtml(urls));
            toast.success("گالری عکس در متن درج شد.");
          }
        }}
      />
    </div>
  );
}
