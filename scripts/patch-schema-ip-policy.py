#!/usr/bin/env python3
"""یک‌بار مصرف: به‌روزرسانی prisma/schema.prisma برای سیاست IP نسخهٔ ۴.

- حذف ستون ip از PageVisit (IP فقط در MemberIpLog برای اعضا)
- افزودن ایندکس (userId, createdAt) به PageVisit
- افزودن مدل MemberIpLog
فایل CRLF است؛ با newline='' باز/بسته می‌شود تا خطوط تغییری نکنند.
"""
import io

path = "prisma/schema.prisma"
with io.open(path, "r", encoding="utf-8", newline="") as f:
    content = f.read()

changed = []

def rep(old, new, what):
    global content
    if old in content:
        content = content.replace(old, new, 1)
        changed.append(what)
    else:
        print("!! not found:", what)

# ۱) عنوان نسخه
rep("(نسخهٔ ۲، مبتنی بر کوکی)", "(نسخهٔ ۴، مبتنی بر کوکی)", "version header")

# ۲) خطوط کامنت سیاست IP
rep(
    " *   - IP خام و User-Agent خام هرگز ذخیره نمی‌شوند؛ فقط نتایج تحلیل‌شده\r\n"
    " *     (دستگاه/مرورگر/ربات) نگه داشته می‌شود. IP فقط گذرا برای محدودساز\r\n"
    " *     نرخ استفاده می‌شود و جایی ثبت نمی‌گردد.\r\n",
    " *   - User-Agent خام هرگز ذخیره نمی‌شود؛ فقط نتایج تحلیل‌شده (دستگاه/مرورگر/ربات).\r\n"
    " *   - IP در این جدول ذخیره نمی‌شود (سیاست نسخهٔ ۴): فقط برای اعضای واردشده و\r\n"
    " *     جداگانه در MemberIpLog با نگهداری ۹۰ روزه؛ IP مهمان/ربات فقط گذرا برای\r\n"
    " *     محدودساز نرخ استفاده می‌شود و جایی ثبت نمی‌گردد.\r\n"
    " *   - مسیرهای پنل (admin/cgpanel) و صفحات مخصوص کاربر واردشده\r\n"
    " *     (notifications/profile/favorites) از آمار عمومی مستثنا هستند.\r\n",
    "IP policy comment",
)

# ۳) حذف ستون ip (دو خط)
rep(
    '  /** IP کلاینت در لحظهٔ ثبت — به درخواست صاحب سایت برای نمایش در گزارش بازدید (مانند لاگ ورود)؛ "unknown" = مشخص نیست */\r\n'
    '  ip        String   @default("")\r\n',
    "",
    "ip column removed",
)

# ۴) ایندکس (userId, createdAt) + مدل MemberIpLog بعد از بستن PageVisit
member_ip_log = (
    "/** لاگ IP اعضای واردشده — سیاست حریم خصوصی نسخهٔ ۴.\r\n"
    " *\r\n"
    " *  تصمیم صاحب سایت: IP فقط برای اعضای واردشده ذخیره می‌شود (نه مهمان و نه\r\n"
    " *  ربات) و فقط به مدیر نمایش داده می‌شود. جدول جداگانه است تا:\r\n"
    " *   - حذف دوره‌ای ۹۰ روزه (IP_RETENTION_DAYS در src/lib/member-ip.ts)\r\n"
    " *     بدون دست زدن به آمار بازدید انجام شود؛\r\n"
    " *   - رشدش خطی نباشد — کلید یکتا (userId, ip, device, browser) با upsert\r\n"
    " *     فقط «آخرین دیده‌شدن» و «تعداد دفعات» را به‌روز می‌کند؛\r\n"
    " *   - حذف حساب کاربر، ردیف‌های IP او را هم پاک کند (مسیر DELETE کاربران).\r\n"
    " *\r\n"
    " *  دسترسی: فقط APIهای زیر guardAdmin خروجی می‌دهند و هر پاسخِ حاوی IP عضو\r\n"
    " *  در AuditLog ثبت می‌شود (چه کسی، کی، کاربری/چند کاربر).\r\n"
    " */\r\n"
    "model MemberIpLog {\r\n"
    "  id          String   @id @default(cuid())\r\n"
    "  /** حساب عضو — Member.id */\r\n"
    "  userId      String\r\n"
    "  /** IP کلاینت — نرمال‌شده توسط getClientIp */\r\n"
    "  ip          String\r\n"
    "  /** دستگاه تحلیل‌شدهٔ همان بازدید — desktop | mobile | tablet | unknown */\r\n"
    "  device      String   @default(\"unknown\")\r\n"
    "  /** مرورگر تحلیل‌شدهٔ همان بازدید */\r\n"
    "  browser     String   @default(\"other\")\r\n"
    "  /** اولین باری که این ترکیب (عضو+IP+دستگاه+مرورگر) دیده شده */\r\n"
    "  firstSeenAt DateTime\r\n"
    "  /** آخرین باری که دیده شده — مبنای سیاست نگهداری ۹۰ روزه */\r\n"
    "  lastSeenAt  DateTime\r\n"
    "  /** تعداد بازدیدهای ثبت‌شده با همین ترکیب */\r\n"
    "  hits        Int      @default(1)\r\n"
    "\r\n"
    "  @@unique([userId, ip, device, browser])\r\n"
    "  @@index([userId])\r\n"
    "  @@index([lastSeenAt])\r\n"
    "}\r\n"
)

rep(
    "  @@index([isBot, createdAt])\r\n}\r\n\r\n/**\r\n * صندوق اعلانات",
    "  @@index([isBot, createdAt])\r\n  @@index([userId, createdAt])\r\n}\r\n\r\n"
    + member_ip_log
    + "\r\n/**\r\n * صندوق اعلانات",
    "index + MemberIpLog model",
)

with io.open(path, "w", encoding="utf-8", newline="") as f:
    f.write(content)

print("applied:", ", ".join(changed) if changed else "nothing (already patched?)")
