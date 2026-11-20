#!/usr/bin/env python3
"""ویرایش prisma/schema.prisma با حفظ CRLF — دو فاز مایگریشن قیمت واحد.

فاز ۱ (این اسکریپت با آرگومان phase1):
  - افزودن price (Int @default(0)) و isFree (Boolean @default(false)) به Program
  - نگه‌داشتن priceMember/priceGuest برای کپی داده

فاز ۲ (آرگومان phase2):
  - حذف priceMember/priceGuest/rating/reviewsCount از Program
  - حذف کامل مدل Rating
  - ProgramNotifyRequest: ستون‌های kind/fullName/phone/guests/hasVehicle/note
    و کلید یکتای سه‌ستونی (programSlug, memberId, kind)
"""
import sys

PATH = "prisma/schema.prisma"

with open(PATH, encoding="utf-8", newline="") as f:
    content = f.read()

NL = "\r\n" if "\r\n" in content else "\n"

def must(old, new, desc):
    global content
    if content.count(old) != 1:
        raise SystemExit(f"FAIL {desc}: anchor count = {content.count(old)}")
    content = content.replace(old, new)
    print(f"  ok: {desc}")

phase = sys.argv[1] if len(sys.argv) > 1 else ""

if phase == "phase1":
    must(
        NL.join([
            "  maxAlt           Int",
            "  priceMember      Int",
            "  priceGuest       Int",
        ]),
        NL.join([
            "  maxAlt           Int",
            "  /** هزینهٔ واحد برنامه (تومان) — «بدون قیمت» به معنی رایگان نیست؛ رایگان‌بودن با isFree جدا اعلام می‌شود */",
            "  price            Int      @default(0)",
            "  /** برنامهٔ رایگان — روشن یعنی بدون هزینه؛ فیلد قیمت در پنل قفل می‌شود */",
            "  isFree           Boolean  @default(false)",
            "  priceMember      Int",
            "  priceGuest       Int",
        ]),
        "phase1: add price/isFree to Program",
    )

elif phase == "phase2":
    # ۱) حذف ستون‌های قدیمی قیمت + امتیاز از Program (price/isFree از فاز ۱ می‌مانند)
    must(
        NL.join([
            "  priceMember      Int",
            "  priceGuest       Int",
        ]),
        "",
        "phase2: drop priceMember/priceGuest",
    )
    must(
        NL.join([
            "  rating           Float",
            "  reviewsCount     Int",
        ]),
        "",
        "phase2: drop Program.rating/reviewsCount",
    )

    # ۲) حذف کامل مدل Rating (همهٔ ۴ ردیف kind='program' بودند)
    rating_model = NL.join([
        "/** امتیاز کاربران لاگین‌شده به برنامه‌ها و گزارش‌ها (B6). */",
        "model Rating {",
        "  id        String   @id @default(cuid())",
        "  kind      String",
        "  slug      String",
        "  userName  String",
        "  value     Int",
        "  createdAt DateTime @default(now())",
        "",
        "  @@unique([kind, slug, userName])",
        "}",
        "",
        "",
    ])
    must(rating_model, "", "phase2: drop Rating model")

    # ۳) ProgramNotifyRequest — نوع درخواست + فیلدهای لیست انتظار + کلید یکتای سه‌ستونی
    old_pnr = NL.join([
        "/** درخواست اطلاع‌رسانی شروع ثبت‌نام — کاربر در حالت «به‌زودی» انتخاب می‌کند */",
        "model ProgramNotifyRequest {",
        "  id          String    @id @default(cuid())",
        "  programSlug String",
        "  memberId    String",
        "  createdAt   DateTime  @default(now())",
        "  /** زمان ارسال اطلاع‌رسانی — null یعنی هنوز ارسال نشده (ضد تکرار) */",
        "  notifiedAt  DateTime?",
        "",
        "  @@unique([programSlug, memberId])",
        "  @@index([programSlug])",
        "  @@index([memberId])",
        "}",
    ])
    new_pnr = NL.join([
        "/** درخواست اطلاع‌رسانی کاربران برای برنامه‌ها:",
        " *  - kind=\"notify\"   → «خبرم کن» در حالت «به‌زودی» (شروع ثبت‌نام)",
        " *  - kind=\"waitlist\" → «لیست انتظار» در حالت «تکمیل ظرفیت» (بازشدن ظرفیت)",
        " * یک کاربر برای هر برنامه از هر kind حداکثر یک ردیف دارد (کلید سه‌ستونی). */",
        "model ProgramNotifyRequest {",
        "  id          String    @id @default(cuid())",
        "  programSlug String",
        "  memberId    String",
        "  /** notify | waitlist */",
        "  kind        String    @default(\"notify\")",
        "  /** نام ثبت‌شده در درخواست لیست انتظار (قابل ویرایش کاربر) */",
        "  fullName    String    @default(\"\")",
        "  /** موبایل ثبت‌شده در درخواست لیست انتظار (قابل ویرایش کاربر) */",
        "  phone       String    @default(\"\")",
        "  /** تعداد نفرات درخواستی لیست انتظار */",
        "  guests      Int       @default(1)",
        "  /** همراه داشتن وسیله نقلیه شخصی */",
        "  hasVehicle  Boolean   @default(false)",
        "  /** توضیح اختیاری کاربر */",
        "  note        String    @default(\"\")",
        "  createdAt   DateTime  @default(now())",
        "  /** زمان ارسال اطلاع‌رسانی — null یعنی هنوز ارسال نشده (ضد تکرار) */",
        "  notifiedAt  DateTime?",
        "",
        "  @@unique([programSlug, memberId, kind])",
        "  @@index([programSlug, kind, notifiedAt])",
        "  @@index([memberId])",
        "}",
    ])
    must(old_pnr, new_pnr, "phase2: ProgramNotifyRequest kind+waitlist fields")

else:
    raise SystemExit("usage: edit_schema.py phase1|phase2")

with open(PATH, "w", encoding="utf-8", newline="") as f:
    f.write(content)
print("saved.")
