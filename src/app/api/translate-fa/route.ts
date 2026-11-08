import { NextResponse } from "next/server";

/**
 * رلهٔ ترجمهٔ خودکار مرورگری «خلاصه وضعیت هوا» — حالت google (بدون هیچ API/مدارک).
 *
 * مسیر اصلی ترجمه مستقیم از مرورگر کاربر زده می‌شود (weather-panel.tsx)؛
 * این رله فقط وقتی به‌کار می‌افتد که فچ مستقیم مرورگر ممکن نشود (CORS،
 * افزونهٔ مسدودکننده، شبکهٔ شرکتی…). سقف متن + محدودیت نرخ سبک در حافظه
 * تا سوءاستفادهٔ عمومی نداشته باشد. به mountain-forecast کاری ندارد و
 * هیچ درخواستی به آن منبع نمی‌زند.
 */

const MAX_CHARS = 1800;
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 30;

/** محدودیت نرخ سبک در حافظه — به تفکیک IP؛ ری‌استارت پروسه = پاک شدن (کافی است). */
const hits = new Map<string, { n: number; at: number }>();

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const h = hits.get(ip);
  if (!h || now - h.at > WINDOW_MS) {
    hits.set(ip, { n: 1, at: now });
    // خانه‌تکانی سبک — جلوگیری از رشد بی‌حد نقشه
    if (hits.size > 5000) {
      for (const [k, v] of hits) if (now - v.at > WINDOW_MS) hits.delete(k);
    }
    return false;
  }
  h.n += 1;
  return h.n > MAX_PER_WINDOW;
}

/** پاسخ gtx گوگل → متن ترجمه‌شده */
function parseGtxFa(data: unknown): string {
  const segs = Array.isArray(data) && Array.isArray(data[0]) ? (data[0] as unknown[]) : null;
  return (segs ?? [])
    .map((s) => (Array.isArray(s) ? String(s[0] ?? "") : ""))
    .join("")
    .trim();
}

export async function GET(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (rateLimited(ip)) {
    return NextResponse.json({ ok: false, error: "rate-limited" }, { status: 429 });
  }

  const q = new URL(req.url).searchParams.get("q") ?? "";
  const text = q.replace(/\s+/g, " ").trim().slice(0, MAX_CHARS);
  if (!text) {
    return NextResponse.json({ ok: false, error: "empty" }, { status: 400 });
  }

  try {
    const url =
      "https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=fa&dt=t&q=" +
      encodeURIComponent(text);
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0", Accept: "*/*" },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      return NextResponse.json({ ok: false, error: `upstream-${res.status}` }, { status: 502 });
    }
    const fa = parseGtxFa(await res.json());
    if (!fa) {
      return NextResponse.json({ ok: false, error: "empty-translation" }, { status: 502 });
    }
    return NextResponse.json({ ok: true, text: fa }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "network" },
      { status: 502 }
    );
  }
}
