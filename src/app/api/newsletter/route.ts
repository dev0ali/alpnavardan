import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { isValidEmail } from "@/lib/fa";

export const dynamic = "force-dynamic";

/** POST /api/newsletter — subscribe an email. */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const email = String(body?.email ?? "").trim();
  if (!isValidEmail(email)) {
    return NextResponse.json({ error: "ایمیل معتبر وارد کنید." }, { status: 400 });
  }
  const existing = await db.newsletterSubscriber.findUnique({ where: { email } });
  if (existing) {
    return NextResponse.json({ ok: true, message: "این ایمیل پیش‌تر عضو خبرنامه شده است." });
  }
  await db.newsletterSubscriber.create({ data: { email } });
  return NextResponse.json({ ok: true, message: "عضویت شما در خبرنامه ثبت شد." });
}
