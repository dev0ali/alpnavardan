import { db } from "@/lib/db";
import { isValidEmail, isValidPhone } from "@/lib/fa";
import { sendMail, sendSms } from "@/lib/messaging";

/**
 * اطلاع‌رسانی «شروع ثبت‌نام» به کاربرانی که در حالت «به‌زودی» درخواست داده‌اند.
 *
 * - فقط درخواست‌های ارسال‌نشدهٔ همان برنامه (notifiedAt = null) → ضد تکرار.
 * - کانال ارسال: پیامک (اگر شمارهٔ معتبر باشد) و در صورت ناموفق/نبودِ شماره، ایمیل.
 * - درخواستِ صریحِ کاربر بر ترجیحات عمومی «برنامه‌های جدید» اولویت دارد؛ فقط
 *   حساب غیرفعال نادیده گرفته می‌شود.
 *
 * best-effort است: هرگز throw نمی‌کند تا مسیر ذخیرهٔ ادمین را خراب نکند.
 */
export async function notifyProgramRegistrationOpened(slug: string): Promise<{
  checked: number;
  sent: number;
  skipped: number;
  failed: number;
}> {
  const programSlug = (slug ?? "").trim();
  if (!programSlug) return { checked: 0, sent: 0, skipped: 0, failed: 0 };

  try {
    const program = await db.program.findUnique({
      where: { slug: programSlug },
      select: { title: true, slug: true },
    });
    if (!program) return { checked: 0, sent: 0, skipped: 0, failed: 0 };

    const requests = await db.programNotifyRequest.findMany({
      where: { programSlug, notifiedAt: null },
      select: { id: true, memberId: true },
    });
    if (requests.length === 0) return { checked: 0, sent: 0, skipped: 0, failed: 0 };

    let sent = 0;
    let skipped = 0;
    let failed = 0;

    for (const req of requests) {
      const member = await db.member.findUnique({
        where: { id: req.memberId },
        select: { phone: true, email: true, isActive: true },
      });
      if (!member || member.isActive === false) {
        skipped += 1;
        continue;
      }

      const phone = (member.phone ?? "").trim();
      const email = (member.email ?? "").trim();
      const message = `آلپ نوردان: ثبت‌نام برنامهٔ «${program.title}» آغاز شد. برای ثبت‌نام به صفحهٔ برنامه مراجعه کنید.`;

      let ok = false;
      if (isValidPhone(phone)) {
        const res = await sendSms({ to: phone, message });
        ok = res.ok;
      }
      if (!ok && isValidEmail(email)) {
        const res = await sendMail({
          to: email,
          subject: `شروع ثبت‌نام برنامهٔ ${program.title}`,
          text: message,
        });
        ok = res.ok;
      }

      if (ok) {
        sent += 1;
        await db.programNotifyRequest.update({ where: { id: req.id }, data: { notifiedAt: new Date() } });
      } else {
        failed += 1;
      }
    }

    return { checked: requests.length, sent, skipped, failed };
  } catch {
    return { checked: 0, sent: 0, skipped: 0, failed: 0 };
  }
}
