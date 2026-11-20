#!/usr/bin/env python3
"""معکوس‌سازی specهای کامیت قبلی — بازیابی کد امتیاز گزارش/مقالال (اصلاحیه بند ۲).

چهار spec کامیت 1c9553c که شاخهٔ Rating گزارش/مقالال را حذف کرده بودند،
برعکس می‌شوند: old ↔ new. برای بخش polls توضیح دقیق‌تر جایگزین می‌شود.
"""
import json
import os

EDITS = "scripts/edits"

REVERSE = [
    # (spec قبلی, spec جدید, overrideهای فیلد جدید)
    ("reports-route.json", "amend2-reports-route.json", {}),
    ("reports-slug-route.json", "amend2-reports-slug.json", {}),
    ("admin-articles-route.json", "amend2-admin-articles.json", {}),
    (
        "backup-sections.json",
        "amend2-backup-sections.json",
        {
            # توضیح بخش polls حالا دقیق‌تر: امتیاز گزارش/مقالال (شاخهٔ program حذف است)
            "new": (
                "  {\n"
                '    key: "polls",\n'
                '    label: "نظرسنجی‌ها",\n'
                '    description: "امتیازهای ثبت‌شده کاربران به گزارش‌ها و مقالات",\n'
                '    models: ["rating"],\n'
                "    dirs: [],\n"
                "    dataDirs: [],\n"
                "  },\n"
            )
        },
    ),
]

for old_name, new_name, overrides in REVERSE:
    with open(os.path.join(EDITS, old_name), encoding="utf-8") as f:
        spec = json.load(f)
    for e in spec["edits"]:
        e["old"], e["new"] = e["new"], e["old"]
        e["desc"] = "بازیابی: " + e["desc"]
    for k, v in overrides.items():
        for e in spec["edits"]:
            if k in e:
                e[k] = v
    # ترتیب ویرایش‌ها در فایل معکوس مهم نیست چون لنگرها مستقل‌اند
    out = os.path.join(EDITS, new_name)
    with open(out, "w", encoding="utf-8") as f:
        json.dump(spec, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print(f"ok: {out} ({len(spec['edits'])} edits)")
