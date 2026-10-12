"use client";

import QRCode from "qrcode";
import { faNumber, faToday, toFa } from "./fa";

/**
 * گواهی به‌صورت تصویر PNG — client-side canvas renderer.
 *
 * Why canvas (and not server-side Satori/`next/og`): Satori's bidi engine
 * misorders multi-word Persian runs and mishandles ZWNJ (U+200C), while the
 * browser text engine (canvas fillText) shapes Arabic/Persian perfectly and
 * has the site's Vazirmatn/Lalezar fonts already loaded. Everything is drawn
 * at 2× logical pixels for a crisp, shareable 1500×1000 card.
 */

export interface CertImageData {
  fullName: string;
  guests: number;
  trackingCode: string;
  createdAt: string;
  program: {
    title: string;
    peakName: string;
    startDateLabel: string;
    endDateLabel: string;
    durationDays: number;
    maxAlt: number;
  } | null;
}

const INK = "#1a1a1a";
const FOREST = "#2D5016";
const FOREST_DARK = "#1e3610";
const SUN = "#E8A838";
const SMOKE = "#8a8a80";
const CREAM = "#FAF6EC";

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Corner flourish — L-shaped double curl, matches the printed certificate. */
function corner(ctx: CanvasRenderingContext2D, x: number, y: number, sx: number, sy: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sx, sy);
  ctx.strokeStyle = "#C79032";
  ctx.lineCap = "round";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 62);
  ctx.lineTo(0, 16);
  ctx.quadraticCurveTo(0, 0, 16, 0);
  ctx.lineTo(62, 0);
  ctx.stroke();
  ctx.lineWidth = 1.8;
  ctx.globalAlpha = 0.65;
  ctx.beginPath();
  ctx.moveTo(10, 62);
  ctx.lineTo(10, 22);
  ctx.quadraticCurveTo(10, 10, 22, 10);
  ctx.lineTo(62, 10);
  ctx.stroke();
  ctx.globalAlpha = 0.8;
  ctx.fillStyle = "#C79032";
  ctx.beginPath();
  ctx.arc(10, 10, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Twin-peak logo mark with amber sun (vector re-draw of public/logo.svg). */
function logoMark(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  ctx.save();
  ctx.translate(cx, cy);
  // sun
  ctx.fillStyle = SUN;
  ctx.beginPath();
  ctx.arc(s * 0.23, -s * 0.2, s * 0.15, 0, Math.PI * 2);
  ctx.fill();
  // back peak
  ctx.fillStyle = FOREST;
  ctx.beginPath();
  ctx.moveTo(-s * 0.42, s * 0.34);
  ctx.lineTo(-s * 0.08, -s * 0.3);
  ctx.lineTo(s * 0.12, 0.06 * s);
  ctx.lineTo(s * 0.26, -s * 0.12);
  ctx.lineTo(s * 0.46, s * 0.34);
  ctx.closePath();
  ctx.fill();
  // snow caps
  ctx.fillStyle = "rgba(255,255,255,0.88)";
  ctx.beginPath();
  ctx.moveTo(-s * 0.08, -s * 0.3);
  ctx.lineTo(s * 0.02, -s * 0.12);
  ctx.lineTo(-s * 0.05, -s * 0.1);
  ctx.lineTo(0.02 * s, -0.02 * s);
  ctx.lineTo(-s * 0.14, -s * 0.02);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(s * 0.26, -s * 0.12);
  ctx.lineTo(s * 0.34, 0);
  ctx.lineTo(s * 0.29, 0.02 * s);
  ctx.lineTo(s * 0.37, 0.1 * s);
  ctx.lineTo(s * 0.2, 0.1 * s);
  ctx.lineTo(s * 0.25, 0.02 * s);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Zigzag ornament divider (amber). */
function zigzag(ctx: CanvasRenderingContext2D, cx: number, y: number, w: number) {
  ctx.save();
  ctx.strokeStyle = SUN;
  ctx.lineWidth = 3.5;
  ctx.lineJoin = "round";
  const n = 9;
  const step = w / n;
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, y + 7);
  for (let i = 0; i < n; i++) {
    ctx.lineTo(cx - w / 2 + step * (i + 0.5), y + (i % 2 === 0 ? -2 : 7));
  }
  ctx.lineTo(cx + w / 2, y + 2.5);
  ctx.stroke();
  ctx.restore();
}

function text(
  ctx: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  opts: { font: string; color: string; align?: CanvasTextAlign; direction?: CanvasDirection }
) {
  ctx.save();
  ctx.font = opts.font;
  ctx.fillStyle = opts.color;
  ctx.textAlign = opts.align ?? "center";
  ctx.direction = opts.direction ?? "rtl";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(s, x, y);
  ctx.restore();
}

async function loadQr(value: string): Promise<HTMLImageElement> {
  const url = await QRCode.toDataURL(value, {
    margin: 1,
    width: 320,
    errorCorrectionLevel: "M",
    color: { dark: "#1e4d10", light: "#ffffff" },
  });
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("qr_failed"));
    img.src = url;
  });
}

/** Render the certificate to a crisp PNG blob (1500×1000). */
export async function renderCertificateBlob(b: CertImageData): Promise<Blob> {
  if (!b.program) throw new Error("no_program");
  const p = b.program;
  const W = 1500;
  const H = 1000;

  // Ensure the web fonts are ready before painting.
  try {
    await Promise.all([
      document.fonts.load("64px Lalezar"),
      document.fonts.load("700 22px Vazirmatn"),
      document.fonts.load("20px Vazirmatn"),
    ]);
    await document.fonts.ready;
  } catch {
    /* fonts already available or load API unavailable — canvas falls back */
  }

  const qr = await loadQr(b.trackingCode);

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no_ctx");

  /* ── frame ── */
  ctx.fillStyle = CREAM;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = FOREST;
  ctx.lineWidth = 7;
  roundRect(ctx, 28, 28, W - 56, H - 56, 24);
  ctx.stroke();
  ctx.strokeStyle = SUN;
  ctx.lineWidth = 2.5;
  roundRect(ctx, 46, 46, W - 92, H - 92, 16);
  ctx.stroke();
  corner(ctx, 60, 60, 1, 1);
  corner(ctx, W - 60, 60, -1, 1);
  corner(ctx, 60, H - 60, 1, -1);
  corner(ctx, W - 60, H - 60, -1, -1);

  /* ── letterhead ── */
  logoMark(ctx, W - 108, 112, 92);
  text(ctx, "گروه کوهنوردی آلپ نوردان تهران", W - 172, 112, {
    font: "38px Lalezar", color: FOREST, align: "right",
  });
  text(ctx, "مجری تخصصی برنامه‌های صعود قله‌های ایران", W - 172, 150, {
    font: "17px Vazirmatn", color: SMOKE, align: "right",
  });
  text(ctx, "hamrahkooh.ir", 64, 104, { font: "700 17px Vazirmatn", color: SMOKE, align: "left", direction: "ltr" });
  text(ctx, "گواهی رسمی ثبت‌نام", 64, 134, { font: "15px Vazirmatn", color: SMOKE, align: "left" });

  /* ── headline ── */
  zigzag(ctx, W / 2, 226, 220);
  text(ctx, "گواهی ثبت‌نام صعود", W / 2, 320, { font: "64px Lalezar", color: FOREST });
  text(ctx, "بدین‌وسیله گواهی می‌شود هم‌راه گرامی", W / 2, 364, { font: "20px Vazirmatn", color: SMOKE });
  text(ctx, b.fullName, W / 2, 438, { font: "56px Lalezar", color: FOREST_DARK });
  text(ctx, `ثبت‌نام خود را در برنامهٔ «${p.title}» انجام داده است`, W / 2, 492, {
    font: "22px Vazirmatn", color: "#565650",
  });

  /* ── fact tiles (RTL: first fact is the rightmost tile) ── */
  const facts: [string, string][] = [
    ["قله مقصد", p.peakName],
    ["تاریخ صعود", `${p.startDateLabel} تا ${p.endDateLabel}`],
    ["مدت برنامه", `${toFa(p.durationDays)} روز`],
    ["ارتفاع قله", `${faNumber(p.maxAlt)} متر`],
  ];
  const tw = 300;
  const gap = 22;
  const rowW = facts.length * tw + (facts.length - 1) * gap;
  let tx = (W + rowW) / 2 - tw; // rightmost tile x
  const ty = 540;
  for (const [k, v] of facts) {
    ctx.fillStyle = "rgba(30,58,99,0.07)";
    roundRect(ctx, tx, ty, tw, 104, 14);
    ctx.fill();
    ctx.fillStyle = SUN;
    roundRect(ctx, tx, ty, tw, 6, 3);
    ctx.fill();
    text(ctx, k, tx + tw / 2, ty + 40, { font: "15px Vazirmatn", color: SMOKE });
    text(ctx, v, tx + tw / 2, ty + 80, { font: "700 21px Vazirmatn", color: FOREST_DARK });
    tx -= tw + gap;
  }

  /* ── bottom row: QR (right) · seal (center) · signature (left) ── */
  const qrSize = 132;
  const qrX = W - 84 - qrSize;
  const qrY = 716;
  ctx.fillStyle = "#ffffff";
  roundRect(ctx, qrX - 10, qrY - 10, qrSize + 20, qrSize + 20, 12);
  ctx.fill();
  ctx.strokeStyle = "rgba(30,58,99,0.25)";
  ctx.lineWidth = 1.5;
  roundRect(ctx, qrX - 10, qrY - 10, qrSize + 20, qrSize + 20, 12);
  ctx.stroke();
  ctx.drawImage(qr, qrX, qrY, qrSize, qrSize);
  text(ctx, "کد پیگیری — در ورودی گروه اسکن شود", qrX + qrSize / 2, qrY + qrSize + 38, {
    font: "14px Vazirmatn", color: SMOKE,
  });

  // seal — rotated stamp
  ctx.save();
  ctx.translate(W / 2, 806);
  ctx.rotate((-12 * Math.PI) / 180);
  ctx.strokeStyle = "rgba(30,58,99,0.55)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 66, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.arc(0, 0, 54, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  text(ctx, "تایید شد", 0, -8, { font: "700 18px Vazirmatn", color: "rgba(30,58,99,0.8)" });
  text(ctx, "گروه کوهنوردی آلپ نوردان تهران", 0, 16, { font: "12px Vazirmatn", color: "rgba(30,58,99,0.65)" });
  text(ctx, `سال ${faToday().split(" ")[2]}`, 0, 38, { font: "12px Vazirmatn", color: "rgba(30,58,99,0.65)" });
  ctx.restore();

  text(ctx, "مدیر گروه", 84, 742, { font: "16px Vazirmatn", color: SMOKE, align: "left" });
  text(ctx, "م. کوه‌آور", 84, 786, { font: "30px Lalezar", color: FOREST, align: "left" });
  text(ctx, `صادره در ${faToday(new Date(b.createdAt))}`, 84, 822, {
    font: "14px Vazirmatn", color: SMOKE, align: "left",
  });

  /* ── footer line ── */
  text(
    ctx,
    `اعتبار این گواهی با کد پیگیری ${toFa(b.trackingCode)} در hamrahkooh.ir قابل استعلام است`,
    W / 2,
    H - 74,
    { font: "15px Vazirmatn", color: SMOKE }
  );

  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("toBlob_failed"))), "image/png")
  );
}

/** Trigger a browser download of the rendered certificate PNG. */
export async function downloadCertificateImage(b: CertImageData): Promise<void> {
  const blob = await renderCertificateBlob(b);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `گواهی ثبت‌نام ${toFa(b.trackingCode)}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
