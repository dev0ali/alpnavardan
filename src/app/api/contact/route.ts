import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { isValidEmail, normalizeDigits } from "@/lib/fa";

export const dynamic = "force-dynamic";

const SUBJECTS = ["ثبت‌نام برنامه", "پشتیبانی عضویت", "همکاری", "سایر"];

/** POST /api/contact — contact form. */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const name = String(body?.name ?? "").trim();
  const email = String(body?.email ?? "").trim();
  const phone = normalizeDigits(String(body?.phone ?? "")).trim();
  const subject = String(body?.subject ?? "").trim();
  const message = String(body?.message ?? "").trim();

  if (!name || !isValidEmail(email) || message.length < 10) {
    return NextResponse.json(
      { error: "نام، ایمیل معتبر و پیام (حداقل ۱۰ نویسه) الزامی است." },
      { status: 400 }
    );
  }
  const safeSubject = SUBJECTS.includes(subject) ? subject : SUBJECTS[0];
  const row = await db.contactMessage.create({
    data: { name, email, phone, subject: safeSubject, message },
  });
  return NextResponse.json({ ok: true, message: "پیام شما با موفقیت ارسال شد.", id: row.id });
}
