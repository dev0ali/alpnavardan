import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { toFa, faTodayShort } from "@/lib/fa";
import { decodePathSegment } from "@/lib/slug";
import { rateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";

export const dynamic = "force-dynamic";

/** POST /api/reports/[slug]/comments — add a comment to a trip report.
 *
 * ضداسپم (پچ ۲۰۲۶-۱۱-۰۸ — ۲-۲ گزارش بررسی):
 * - سقف طول: نام ≤ ۶۰، متن ۵ تا ۸۰۰ نویسه (هم‌سان با دیدگاه مقالات).
 * - محدودیت نرخ: ۶ دیدگاه در ۱۰ دقیقه برای هر IP و ۶ دیدگاه در ۱۰ دقیقه
 *   برای هر حسابِ واردشده (خانواده‌هایی که IP مشترک دارند روی سهم حساب می‌مانند).
 * - میدان تله (honeypot) «website»: فرم واقعی هرگز پرش نمی‌کند؛ ربات‌های
 *   کندوِ فرم‌های رایج پرش می‌کنند → پاسخ موفق ظاهری بدون ذخیره‌سازی.
 */

const MAX_NAME = 60;
const MAX_BODY = 800;
const COMMENT_RATE = 6;
const COMMENT_WINDOW_MS = 10 * 60_000;

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug: slugRaw } = await params;
  // مسیر فارسی Percent-Encoded می‌رسد — دقیقاً یک‌بار decode (ضد Double Encoding)
  const slug = decodePathSegment(slugRaw);

  // بدنهٔ بسیار بزرگ را قبل از parse رد کن (فشار بر حافظه/دیتابیس)
  const declaredLen = Number(req.headers.get("content-length") ?? "0");
  if (declaredLen > 32 * 1024) {
    return NextResponse.json({ error: "حجم درخواست بیش از حد مجاز است." }, { status: 413 });
  }

  const body = await req.json().catch(() => null);
  const name = String(body?.name ?? "").trim();
  const text = String(body?.body ?? "").trim();

  // میدان تله — ربات پرش کرده؟ بدون خطا رد می‌شود (لو نرفتن مکانیزم)
  if (String(body?.website ?? "").trim() !== "") {
    return NextResponse.json({ ok: true, comment: { name, body: text.slice(0, 80), dateLabel: faTodayShort() } });
  }

  if (!name || text.length < 5) {
    return NextResponse.json({ error: "نام و متن دیدگاه (حداقل ۵ نویسه) الزامی است." }, { status: 400 });
  }
  if (text.length > MAX_BODY || name.length > MAX_NAME) {
    return NextResponse.json({ error: "متن دیدگاه بیش از حد بلند است." }, { status: 400 });
  }
  const report = await db.report.findUnique({ where: { slug } });
  if (!report) {
    return NextResponse.json({ error: "گزارش یافت نشد" }, { status: 404 });
  }

  const session = await getSessionUser(req);
  // محدودیت نرخ — IP و (در صورت ورود) حساب؛ پیام فارسی با زمان انتظار
  const ip = getClientIp(req);
  const byIp = rateLimit(`comment:${ip}`, COMMENT_RATE, COMMENT_WINDOW_MS);
  if (!byIp.ok) {
    return NextResponse.json(
      { error: `برای ارسال دیدگاه بعدی ${toFa(byIp.retryAfterSec)} ثانیه صبر کنید.` },
      { status: 429 }
    );
  }
  if (session) {
    const byUser = rateLimit(`comment:u:${session.id}`, COMMENT_RATE, COMMENT_WINDOW_MS);
    if (!byUser.ok) {
      return NextResponse.json(
        { error: `برای ارسال دیدگاه بعدی ${toFa(byUser.retryAfterSec)} ثانیه صبر کنید.` },
        { status: 429 }
      );
    }
  }

  // تایید خودکار فقط برای مدیر/ویرایشگر — کاربران عادی: دیدگاه در صف تایید مدیر می‌ماند
  const selfApproved = session?.role === "admin" || session?.role === "editor";
  const comment = await db.comment.create({
    data: {
      reportSlug: slug,
      name,
      body: text,
      dateLabel: faTodayShort(),
      ownerId: session?.id ?? "",
      approved: selfApproved,
      approvedAt: selfApproved ? new Date() : null,
    },
  });
  if (!selfApproved) {
    await db.auditLog.create({
      data: { actor: name, action: "create", entity: "دیدگاه (در انتظار تایید)", entityId: comment.id, detail: `دیدگاه جدید روی گزارش «${slug}» — در انتظار تایید` },
    });
  }
  return NextResponse.json({
    comment: { id: comment.id, name: comment.name, body: comment.body, dateLabel: toFa(comment.dateLabel), ownerId: comment.ownerId, createdAt: comment.createdAt, approved: selfApproved },
    ok: true,
  });
}
