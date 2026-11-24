"use client";

import { useMemo } from "react";
import { toFa } from "@/lib/fa";
import { cn } from "@/lib/utils";
import { sanitizeRichHtml, looksLikeHtml } from "@/lib/sanitize";
import { previewSrc } from "@/lib/media-preview";
import { TrackEmbed } from "@/components/site/track-embed";
import { GalleryEmbed, type GalleryItem } from "@/components/site/gallery-embed";

function rewriteUploadImgSrcs(html: string): string {
  return html.replace(/(<img\b[^>]*\bsrc=")(\/uploads\/[^"?]+)(")/gi, (_, prefix, url, suffix) => {
    return `${prefix}${previewSrc(url)}${suffix}`;
  });
}

/**
 * RichHtml — رندر امن محتوای ویرایشگر متن (B10 / 5-d).
 * - HTML را با allowlist پاک‌سازی و سپس تزریق می‌کند؛
 * - بلوک‌های «ترک مسیر» (div[data-el="track"]) از HTML جدا و به‌صورت
 *   کامپوننت TrackEmbed (نقشهٔ واقعی + پروفایل ارتفاع) رندر می‌شوند؛
 * - اگر محتوا متن سادهٔ قدیمی باشد (پاراگراف با خط خالی + نشانه‌های «##»، «>»،
 *   «1.» و «[TIP]/[WARN]/[CHECK]») همان نمایش قبلی صفحات را دارد تا داده‌های
 *   پیش از ویرایشگر بدون تغییر بمانند.
 */
export function RichHtml({
  html,
  className = "",
  plainClassName = "space-y-4 text-[15.5px] leading-8 text-ink/90",
}: {
  html: string;
  className?: string;
  /** کلاس حالت متن ساده (سازگار با نمایش پارگرافی قبلی) */
  plainClassName?: string;
}) {
  const clean = useMemo(
    () =>
      // در نمایش عمومی هیچ بخشی از محتوا قابل ویرایش نیست (باکس‌های مزایا/معایب
      // در ادیتور contenteditable=true دارند) — دکمه‌های ✕ هم با CSS پنهان‌اند
      rewriteUploadImgSrcs(sanitizeRichHtml(html ?? "").replace(/contenteditable="true"/gi, 'contenteditable="false"')),
    [html]
  );
  const isHtml = looksLikeHtml(html ?? "");
  const parts = useMemo(() => (isHtml ? splitSpecialBlocks(clean) : []), [isHtml, clean]);

  if (isHtml) {
    return (
      /* max-w-none پیش‌فرض است؛ className با twMerge ادغام می‌شود تا
         max-w-[720px] صفحهٔ مقاله بتواند آن را بازنویسی کند (عرض محتوا).
         کلاس rich-html برای قواعد «نمایش عمومی» (مثل پنهان‌کردن دکمه‌های
         ویرایشی داخل محتوا) */
      <div className={cn("rich-editor-content rich-html max-w-none", className)}>
        {parts.map((p, i) =>
          p.type === "track" ? (
            <TrackEmbed key={`t-${i}-${p.slug}`} slug={p.slug} />
          ) : p.type === "gallery" ? (
            <GalleryEmbed key={`g-${i}`} photos={p.photos} />
          ) : (
            <div key={`h-${i}`} style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: p.html }} />
          )
        )}
      </div>
    );
  }

  // متن سادهٔ قدیمی — پاراگراف‌بندی با خط خالی + نشانه‌های سبک قبلی صفحات
  const blocks = parseLegacyBlocks(html ?? "");
  if (blocks.length === 0) return null;
  return <div className={plainClassName}>{blocks.map(renderLegacyBlock)}</div>;
}

/* ── بلوک‌های ویژه ویرایشگر — ترک مسیر و گالری عکس از HTML جدا و به‌صورت
   کامپوننت رندر می‌شوند (گالری به‌دلیل divهای تودرتو با شمارش عمق پیدا می‌شود) ── */

type ContentPart =
  | { type: "html"; html: string }
  | { type: "track"; slug: string }
  | { type: "gallery"; photos: GalleryItem[] };

const SPECIAL_BLOCK_RE = /<div[^>]*data-el="(track|gallery)"[^>]*>/gi;

function splitSpecialBlocks(html: string): ContentPart[] {
  const parts: ContentPart[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  SPECIAL_BLOCK_RE.lastIndex = 0;
  while ((m = SPECIAL_BLOCK_RE.exec(html))) {
    if (m.index > last) parts.push({ type: "html", html: html.slice(last, m.index) });
    const kind = m[1];
    // تگ بستهٔ متناظر با شمارش عمق div (گالری div داخلی دارد)
    let depth = 1;
    let cursor = m.index + m[0].length;
    const tagRe = /<\/?div\b[^>]*>/gi;
    tagRe.lastIndex = cursor;
    let t: RegExpExecArray | null;
    while (depth > 0 && (t = tagRe.exec(html))) {
      depth += t[0].startsWith("</") ? -1 : 1;
      cursor = t.index + t[0].length;
    }
    const block = html.slice(m.index, cursor);
    if (kind === "track") {
      parts.push({ type: "track", slug: block.match(/data-track="([^"]*)"/)?.[1] ?? "" });
    } else {
      // ترتیب تصاویر: imgهای اصلی (data-gallery-img) سپس بندانگشتی‌ها — حذف تکراری
      const mainUrls = Array.from(block.matchAll(/<img[^>]*data-gallery-img="(\d+)"[^>]*src="([^"]*)"/gi))
        .sort((a, b) => Number(a[1]) - Number(b[1]))
        .map((x) => x[2]);
      const urls = mainUrls.length > 0 ? mainUrls : [...new Set(Array.from(block.matchAll(/<img[^>]*src="([^"]*)"/gi)).map((x) => x[1]))];
      // عنوان هر عکس از alt تصویر (اگر مدیر عوضش کرده باشد) — خالی = بدون عنوان
      const altBySrc = new Map(
        Array.from(block.matchAll(/<img[^>]*src="([^"]*)"[^>]*alt="([^"]*)"/gi)).map((x) => [x[1], x[2]])
      );
      parts.push({
        type: "gallery",
        photos: urls.map((u) => ({
          url: u,
          title: (altBySrc.get(u) || "").trim() && altBySrc.get(u) !== "تصویر گالری" ? altBySrc.get(u) : undefined,
        })),
      });
    }
    last = cursor;
  }
  if (last < html.length) parts.push({ type: "html", html: html.slice(last) });
  return parts.length > 0 ? parts : [{ type: "html", html }];
}

/* ── Legacy plain-text blocks (نشانه‌های پیش از ادیتور) ── */

type LegacyBlock =
  | { kind: "p"; text: string }
  | { kind: "h2"; text: string }
  | { kind: "quote"; text: string }
  | { kind: "list"; items: string[] }
  | { kind: "callout"; variant: "tip" | "warn" | "check"; text: string };

function parseLegacyBlocks(source: string): LegacyBlock[] {
  return source
    .split("\n\n")
    .filter(Boolean)
    .map<LegacyBlock>((b) => {
      if (b.startsWith("## ")) return { kind: "h2", text: b.replace(/^##\s+/, "") };
      if (b.startsWith("> ")) return { kind: "quote", text: b.replace(/^>\s+/, "") };
      if (b.startsWith("1. ") || b.startsWith("- "))
        return { kind: "list", items: b.split("\n").filter(Boolean) };
      if (b.startsWith("[TIP] ") || b.startsWith("[WARN] ") || b.startsWith("[CHECK] ")) {
        const variant = b.startsWith("[TIP]") ? "tip" : b.startsWith("[WARN]") ? "warn" : "check";
        return { kind: "callout", variant, text: b.replace(/^\[(TIP|WARN|CHECK)\] /, "") };
      }
      return { kind: "p", text: b };
    });
}

const CALLOUT_STYLE = {
  tip: { box: "bg-lake-tint border-lake/30", label: "text-lake", title: "نکته:" },
  warn: { box: "bg-warn-tint border-warn/40", label: "text-warn", title: "هشدار:" },
  check: { box: "bg-ok-tint border-ok/30", label: "text-ok", title: "چک‌لیست:" },
} as const;

function renderLegacyBlock(block: LegacyBlock, i: number) {
  switch (block.kind) {
    case "h2":
      return (
        <h2 key={i} className="text-[22px] text-forest-ink pt-3">
          {block.text}
        </h2>
      );
    case "quote":
      return (
        <blockquote key={i} className="border-r-4 border-sun bg-sun-tint rounded-l-xl rounded-r-sm p-4 text-ink/85 italic">
          {block.text}
        </blockquote>
      );
    case "list":
      return (
        <ol key={i} className="space-y-3">
          {block.items.map((s, j) => {
            const clean = s.replace(/^(\d+\.|-) /, "");
            return (
              <li key={j} className="flex items-start gap-3">
                <span className="shrink-0 size-7 rounded-full bg-forest text-white grid place-items-center text-[13px] font-bold mt-1.5">
                  {toFa(j + 1)}
                </span>
                <span>{clean}</span>
              </li>
            );
          })}
        </ol>
      );
    case "callout": {
      const st = CALLOUT_STYLE[block.variant];
      return (
        <div key={i} className={`rounded-xl border p-4 flex gap-3 ${st.box}`}>
          <span className={`font-bold text-sm shrink-0 mt-0.5 ${st.label}`}>{st.title}</span>
          <div className="text-[15px] leading-8">{block.text}</div>
        </div>
      );
    }
    /* p */
    default:
      return <p key={i}>{block.text}</p>;
  }
}
