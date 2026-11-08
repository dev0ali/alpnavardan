#!/usr/bin/env python3
"""پچ CRLF: افزودن فراخوانی sendWelcomeNotification در ثبت‌نام سایت."""
import io

path = "/home/z/my-project/src/app/api/auth/register/route.ts"
with io.open(path, "r", encoding="utf-8", newline="") as f:
    src = f.read()

# ۱) ایمپورت تابع خوش‌آمدگویی
old_import = 'import { logAuthAttempt } from "@/lib/auth-log";'
new_import = (
    'import { logAuthAttempt } from "@/lib/auth-log";\r\n'
    'import { sendWelcomeNotification } from "@/lib/notifications";'
)
assert src.count(old_import) == 1, "import anchor not found"
src = src.replace(old_import, new_import)

# ۲) فراخوانی بعد از ساخت user و قبل از logAuthAttempt
anchor = "  await logAuthAttempt({\r\n    event: \"register\","
assert src.count(anchor) == 1, "call anchor not found"
call = (
    "  // \u067e\u06cc\u0627\u0645 \u062e\u0648\u0634\u200c\u0622\u0645\u062f\u06af\u0648\u06cc\u06cc \u062f\u0631 \u0635\u0646\u062f\u0648\u0642 \u0627\u0639\u0644\u0627\u0646\u0627\u062a \u062a\u0627\u0632\u0647\u200c\u0648\u0627\u0631\u062f \u2014 \u062e\u0637\u0627\u06cc \u062f\u0627\u062e\u0644\u06cc \u062e\u0648\u062f\u0634 \u0628\u0644\u0639\u06cc\u062f\u0647 \u0645\u06cc\u200c\u0634\u0648\u062f\r\n"
    "  await sendWelcomeNotification(member.id, member.fullName);\r\n"
)
src = src.replace(anchor, call + anchor)

with io.open(path, "w", encoding="utf-8", newline="") as f:
    f.write(src)
print("register/route.ts patched OK")
