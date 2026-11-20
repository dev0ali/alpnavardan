#!/usr/bin/env python3
"""atlas-hero-fade: پایین آمدن لایه سایه هیرو (درخواست کاربر).

مشکل: تیرگی گرادیانت از ~۵۵٪ ارتفاع به کرم محو می‌شد؛ ردیف قرص‌های تاریخ/
مدت/سختی/شمارش معکوس که پایین‌تر می‌نشینند سایه پشت خود نداشتند و روی آسمان
روشن محو دیده می‌شدند.

راه‌حل: تیرگی تا ~۸۰٪ ارتفاع حفظ و فقط در لبهٔ پایین (زیر باکس زیر هیرو)
به کرم صفحه محو شود.
"""
PATH = "src/app/globals.css"

with open(PATH, encoding="utf-8", newline="") as f:
    content = f.read()

NL = "\r\n" if "\r\n" in content else "\n"

old = NL.join([
    "  .atlas-hero-fade {",
    "    background: linear-gradient(",
    "      180deg,",
    "      rgba(16, 26, 40, 0.35) 0%,",
    "      rgba(16, 26, 40, 0.55) 55%,",
    "      var(--cream) 100%",
    "    );",
    "  }",
])

new = NL.join([
    "  .atlas-hero-fade {",
    "    /* تیرگی تا پایین\u200cتر از ردیف قرص\u200cهای هیرو ادامه می\u200cیابد (درخواست کاربر):",
    "       تا ~۸۰٪ ارتفاع حفظ و فقط در لبهٔ پایین — زیر باکس زیر هیرو — به کرم محو می\u200cشود */",
    "    background: linear-gradient(",
    "      180deg,",
    "      rgba(16, 26, 40, 0.38) 0%,",
    "      rgba(16, 26, 40, 0.58) 50%,",
    "      rgba(16, 26, 40, 0.58) 80%,",
    "      var(--cream) 100%",
    "    );",
    "  }",
])

assert content.count(old) == 1, f"atlas-hero-fade anchor count: {content.count(old)}"
content = content.replace(old, new)

with open(PATH, "w", encoding="utf-8", newline="") as f:
    f.write(content)

print("OK — atlas-hero-fade shadow layer extended to 80% height")
