/**
 * legacy-content.ts — تبدیل متن سادهٔ قدیمی (نشانه‌های «##»، «>»، «1.»، «-» و
 * «[TIP]/[WARN]/[CHECK]») به HTML نمایشی، تا ادیتور WYSIWYG دقیقاً همان چیزی را
 * نشان بدهد که در صفحات سایت رندر می‌شود (RichHtml در حالت legacy).
 *
 * خروجی فقط از تگ‌های مجاز sanitize (h2/blockquote/ol/ul/li/p/div/b/strong)
 * با استایل inline استفاده می‌کند تا هم در ادیتور و هم در سایت (rich-editor-content)
 * یکسان دیده شود. پس از ذخیره، محتوا HTML است و RichHtml مسیر HTML را می‌رود.
 */

import { looksLikeHtml } from "@/lib/sanitize";

type Variant = "tip" | "warn" | "check";

const CALLOUTS: Record<Variant, { title: string; accent: string; bg: string; label: string; border: string }> = {
  tip: { title: "نکته:", accent: "#0f766e", bg: "#effdfb", label: "#115e59", border: "#bfe8e2" },
  warn: { title: "هشدار:", accent: "#d97706", bg: "#fdf3e3", label: "#92400e", border: "#ecd9b0" },
  check: { title: "چک‌لیست:", accent: "#16a34a", bg: "#f0fdf4", label: "#166534", border: "#c8e6c9" },
};

const esc = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function calloutHtml(variant: Variant, text: string): string {
  const c = CALLOUTS[variant];
  const inner = esc(text).replace(/\n/g, "<br>");
  return (
    `<div dir="rtl" style="border:1px solid ${c.border};border-right:4px solid ${c.accent};` +
    `background:${c.bg};border-radius:12px;padding:10px 14px;margin:12px 0;">` +
    `<span style="color:${c.label};font-weight:700;font-size:14px;">${c.title}</span> ` +
    `<span style="color:#1a1a1a;font-size:15px;line-height:2;">${inner}</span></div>`
  );
}

/** آیا متن از نشانه‌های legacy (## ، > ، [TIP]…) استفاده می‌کند؟ */
export function looksLikeLegacy(text: string): boolean {
  if (!text || looksLikeHtml(text)) return false;
  return /^\s*(##\s|&gt;\s|>\s|\[\s*(TIP|WARN|CHECK)\s*\]|\d+\.\s|-\s)/m.test(text);
}

/** متن legacy → HTML نمایشی (WYSIWYG). متن HTML دست‌نخورده برمی‌گردد. */
export function legacyToHtml(source: string): string {
  const src = source ?? "";
  if (!src.trim()) return src;
  if (looksLikeHtml(src)) return src; // قبلاً HTML شده — دست نمی‌زنیم

  const blocks = src.split(/\n\n+/).filter((b) => b.trim().length > 0);
  const out: string[] = [];

  for (const block of blocks) {
    const b = block.trim();
    if (b.startsWith("## ")) {
      out.push(`<h2>${esc(b.replace(/^##\s+/, ""))}</h2>`);
      continue;
    }
    if (b.startsWith("### ")) {
      out.push(`<h2 style="font-size:19px;">${esc(b.replace(/^###\s+/, ""))}</h2>`);
      continue;
    }
    if (b.startsWith("> ")) {
      out.push(`<blockquote>${esc(b.replace(/^>\s?/gm, ""))}</blockquote>`);
      continue;
    }
    if (/^\[\s*(TIP|WARN|CHECK)\s*\]/.test(b)) {
      const m = b.match(/^\[\s*(TIP|WARN|CHECK)\s*\]\s*/)!;
      const variant = (m[1].toLowerCase() as Variant) === "tip" ? "tip" : (m[1].toLowerCase() as string);
      out.push(calloutHtml(variant as Variant, b.slice(m[0].length)));
      continue;
    }
    const lines = b.split("\n").map((l) => l.trim()).filter(Boolean);
    const isOl = lines.every((l) => /^\d+\.\s/.test(l));
    const isUl = lines.every((l) => /^-\s/.test(l));
    if (lines.length > 0 && (isOl || isUl)) {
      const tag = isOl ? "ol" : "ul";
      const items = lines.map((l) => `<li>${esc(l.replace(/^(?:\d+\.|-)\s+/, ""))}</li>`).join("");
      out.push(`<${tag} dir="rtl">${items}</${tag}>`);
      continue;
    }
    out.push(`<p>${esc(b).replace(/\n/g, "<br>")}</p>`);
  }

  return out.join("\n");
}
