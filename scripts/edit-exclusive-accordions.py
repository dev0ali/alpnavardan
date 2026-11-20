#!/usr/bin/env python3
"""آکاردئون انحصاری — باز کردن هر کشو، کشوی بازِ قبلیِ همان گروه را می‌بندد (خواستهٔ کاربر).

گروه‌ها:
- site-customize: سفارشی‌سازی سایت (هیرو صفحه اصلی، بخش‌ها، هیرو صفحات،
  شمارنده، گالری، منو، فوتر)
- settings-seo: تنظیمات ← SEO (۵ باکس کشویی)
- settings-weather: تنظیمات ← هواشناسی (۳ باکس)
- settings-messaging: تنظیمات ← ایمیل و SMS (۳ باکس)
- settings-backup: تنظیمات ← پشتیبانی و بازیابی (۳ باکس)
- notifications: بخش اعلان‌ها (۳ باکس)
"""

def rd(p):
    return open(p, encoding="utf-8").read()

def wr_crlf(p, s):
    open(p, "w", encoding="utf-8", newline="\r\n").write(s)

def conv(path, old, new, label):
    src = rd(path)
    assert src.count(old) == 1, f"{label}: pattern not unique ({src.count(old)})"
    src = src.replace(old, new)
    wr_crlf(path, src)
    print(f"{label} OK")

GROUP = "site-customize"

# ─── home.tsx — هیرو صفحه اصلی / مدیر بخش‌ها / گالری ───
P = "/home/z/my-project/src/components/views/admin/sections/home.tsx"
src = rd(P)

# import — افزودن useExclusiveOpen به ایمپورت admin-ui
old = 'import {\n  AdminLoading,\n  EmptyHint,\n  Field,\n  MiniIconBtn,\n  SectionCard,\n  SelectField,\n  TextField,\n} from "@/components/admin/admin-ui";'
new = 'import {\n  AdminLoading,\n  EmptyHint,\n  Field,\n  MiniIconBtn,\n  SectionCard,\n  SelectField,\n  TextField,\n  useExclusiveOpen,\n} from "@/components/admin/admin-ui";'
assert src.count(old) == 1, "home.tsx: admin-ui import"
src = src.replace(old, new)

# HeroEditor (خط ۱۸۴) — بعد از pickerOpen
old = '  const [pickerOpen, setPickerOpen] = useState(false);\n  const [open, setOpen] = useState(false);\n  const set = <K extends keyof HomeHeroConfig>'
new = f'  const [pickerOpen, setPickerOpen] = useState(false);\n  const [open, setOpen] = useExclusiveOpen("{GROUP}");\n  const set = <K extends keyof HomeHeroConfig>'
assert src.count(old) == 1, "home.tsx: HeroEditor open"
src = src.replace(old, new)

# SectionsManager (خط ۱۰۴۲)
old = '  const [open, setOpen] = useState(false);\n  const [editing, setEditing] = useState<HomeSectionItem | null>(null);'
new = f'  const [open, setOpen] = useExclusiveOpen("{GROUP}");\n  const [editing, setEditing] = useState<HomeSectionItem | null>(null);'
assert src.count(old) == 1, "home.tsx: SectionsManager open"
src = src.replace(old, new)

# HomeGalleryManager (خط ۱۱۳۵)
old = '  const [editItem, setEditItem] = useState<HomeGalleryAdminItem | null>(null);\n  const [open, setOpen] = useState(false);'
new = f'  const [editItem, setEditItem] = useState<HomeGalleryAdminItem | null>(null);\n  const [open, setOpen] = useExclusiveOpen("{GROUP}");'
assert src.count(old) == 1, "home.tsx: HomeGalleryManager open"
src = src.replace(old, new)

wr_crlf(P, src)
print("home.tsx OK")

# ─── page-heroes.tsx — هیرو صفحات ───
conv(
    "/home/z/my-project/src/components/views/admin/sections/page-heroes.tsx",
    'import { EmptyHint, Field, MiniIconBtn, SectionCard, TextField } from "@/components/admin/admin-ui";',
    'import { EmptyHint, Field, MiniIconBtn, SectionCard, TextField, useExclusiveOpen } from "@/components/admin/admin-ui";',
    "page-heroes.tsx: import",
)
conv(
    "/home/z/my-project/src/components/views/admin/sections/page-heroes.tsx",
    '  const [open, setOpen] = useState(false);\n  const [editing, setEditing] = useState<PageHeroDef | null>(null);',
    f'  const [open, setOpen] = useExclusiveOpen("{GROUP}");\n  const [editing, setEditing] = useState<PageHeroDef | null>(null);',
    "page-heroes.tsx: open",
)

# ─── home-stats.tsx — نوار شمارنده ───
conv(
    "/home/z/my-project/src/components/views/admin/sections/home-stats.tsx",
    'import {\n  Field,\n  NumField,\n  SectionCard,\n  TextField,\n} from "@/components/admin/admin-ui";',
    'import {\n  Field,\n  NumField,\n  SectionCard,\n  TextField,\n  useExclusiveOpen,\n} from "@/components/admin/admin-ui";',
    "home-stats.tsx: import",
)
conv(
    "/home/z/my-project/src/components/views/admin/sections/home-stats.tsx",
    '  const [open, setOpen] = useState(false);',
    f'  const [open, setOpen] = useExclusiveOpen("{GROUP}");',
    "home-stats.tsx: open",
)

# ─── site-menu.tsx — منوی سایت ───
conv(
    "/home/z/my-project/src/components/views/admin/sections/site-menu.tsx",
    'import {\n  DeleteButton,\n  EmptyHint,\n  MiniIconBtn,\n  SectionCard,\n  TextField,\n} from "@/components/admin/admin-ui";',
    'import {\n  DeleteButton,\n  EmptyHint,\n  MiniIconBtn,\n  SectionCard,\n  TextField,\n  useExclusiveOpen,\n} from "@/components/admin/admin-ui";',
    "site-menu.tsx: import",
)
conv(
    "/home/z/my-project/src/components/views/admin/sections/site-menu.tsx",
    '  const [open, setOpen] = useState(false);',
    f'  const [open, setOpen] = useExclusiveOpen("{GROUP}");',
    "site-menu.tsx: open",
)

# ─── footer-manager.tsx — فوتر ───
conv(
    "/home/z/my-project/src/components/views/admin/sections/footer-manager.tsx",
    'import {\n  DeleteButton,\n  Field,\n  MiniIconBtn,\n  SectionCard,\n  TextField,\n} from "@/components/admin/admin-ui";',
    'import {\n  DeleteButton,\n  Field,\n  MiniIconBtn,\n  SectionCard,\n  TextField,\n  useExclusiveOpen,\n} from "@/components/admin/admin-ui";',
    "footer-manager.tsx: import",
)
conv(
    "/home/z/my-project/src/components/views/admin/sections/footer-manager.tsx",
    '  const [open, setOpen] = useState(false);',
    f'  const [open, setOpen] = useExclusiveOpen("{GROUP}");',
    "footer-manager.tsx: open",
)

# ─── seo-settings-tab.tsx — ۵ باکس کشویی، گروه settings-seo ───
P = "/home/z/my-project/src/components/admin/seo-settings-tab.tsx"
src = rd(P)
old = 'import { Field, SectionCard } from "@/components/admin/admin-ui";'
assert src.count(old) == 1, "seo: import"
src = src.replace(old, old)
n = src.count("        collapsible\n")
assert n == 4, f"seo: multi-line collapsible count {n}"
src = src.replace("        collapsible\n", '        collapsible\n        exclusiveGroup="settings-seo"\n')
# تک‌خطی (خط ۱۸۸)
old = 'icon={MonitorSmartphone} collapsible>'
assert src.count(old) == 1, "seo: single-line collapsible"
src = src.replace(old, 'icon={MonitorSmartphone} collapsible exclusiveGroup="settings-seo">')
wr_crlf(P, src)
print("seo-settings-tab.tsx OK")

# ─── notifications.tsx — ۳ باکس کشویی، گروه notifications ───
P = "/home/z/my-project/src/components/views/admin/sections/notifications.tsx"
src = rd(P)
n = src.count("        collapsible\n")
assert n == 3, f"notifications: collapsible count {n}"
src = src.replace("        collapsible\n", '        collapsible\n        exclusiveGroup="notifications"\n')
wr_crlf(P, src)
print("notifications.tsx OK")

# ─── weather-tab.tsx — ۳ باکس، گروه settings-weather ───
P = "/home/z/my-project/src/components/views/admin/sections/weather-tab.tsx"
src = rd(P)
old = 'import { Field, MiniIconBtn } from "@/components/admin/admin-ui";'
assert src.count(old) == 1, "weather: import"
src = src.replace(old, 'import { Field, MiniIconBtn, useExclusiveOpen } from "@/components/admin/admin-ui";')

pairs = [
    ("weatherBoxOpen", "setWeatherBoxOpen"),
    ("wxDisplayOpen", "setWxDisplayOpen"),
    ("alertBoxOpen", "setAlertBoxOpen"),
]
for name, setter in pairs:
    old = f"  const [{name}, {setter}] = useState(false);"
    new = f'  const [{name}, {setter}] = useExclusiveOpen("settings-weather");'
    assert src.count(old) == 1, f"weather: {name}"
    src = src.replace(old, new)
wr_crlf(P, src)
print("weather-tab.tsx OK")

# ─── messaging-settings.tsx — ۳ باکس، گروه settings-messaging ───
P = "/home/z/my-project/src/components/admin/messaging-settings.tsx"
src = rd(P)
old = 'import { AdminLoading, Field, SectionCard, SelectField, TextField } from "@/components/admin/admin-ui";'
assert src.count(old) == 1, "messaging: import"
src = src.replace(old, 'import { AdminLoading, Field, SectionCard, SelectField, TextField, useExclusiveOpen } from "@/components/admin/admin-ui";')

pairs = [
    ("open", "setOpen"),          # EmailTemplateBox
    ("mailOpen", "setMailOpen"),  # SMTP
    ("smsOpen", "setSmsOpen"),    # SMS
]
for name, setter in pairs:
    old = f"  const [{name}, {setter}] = useState(false);"
    new = f'  const [{name}, {setter}] = useExclusiveOpen("settings-messaging");'
    assert src.count(old) == 1, f"messaging: {name} (count={src.count(old)})"
    src = src.replace(old, new)
wr_crlf(P, src)
print("messaging-settings.tsx OK")

# ─── backup-settings.tsx — بکاپ دستی، گروه settings-backup ───
conv(
    "/home/z/my-project/src/components/admin/backup-settings.tsx",
    'import { AdminLoading, Field, SectionCard } from "@/components/admin/admin-ui";',
    'import { AdminLoading, Field, SectionCard, useExclusiveOpen } from "@/components/admin/admin-ui";',
    "backup-settings.tsx: import",
)
conv(
    "/home/z/my-project/src/components/admin/backup-settings.tsx",
    'function ManualBackupCard() {\n  const [open, setOpen] = useState(false);',
    'function ManualBackupCard() {\n  const [open, setOpen] = useExclusiveOpen("settings-backup");',
    "backup-settings.tsx: ManualBackupCard open",
)

# ─── backup-auto.tsx — بکاپ خودکار ───
conv(
    "/home/z/my-project/src/components/admin/backup-auto.tsx",
    'import { Field, SectionCard } from "@/components/admin/admin-ui";',
    'import { Field, SectionCard, useExclusiveOpen } from "@/components/admin/admin-ui";',
    "backup-auto.tsx: import",
)
conv(
    "/home/z/my-project/src/components/admin/backup-auto.tsx",
    '  const [open, setOpen] = useState(false);',
    '  const [open, setOpen] = useExclusiveOpen("settings-backup");',
    "backup-auto.tsx: open",
)

# ─── backup-restore.tsx — بازیابی ───
conv(
    "/home/z/my-project/src/components/admin/backup-restore.tsx",
    'import { Field, SectionCard } from "@/components/admin/admin-ui";',
    'import { Field, SectionCard, useExclusiveOpen } from "@/components/admin/admin-ui";',
    "backup-restore.tsx: import",
)
conv(
    "/home/z/my-project/src/components/admin/backup-restore.tsx",
    '  const [open, setOpen] = useState(false);',
    '  const [open, setOpen] = useExclusiveOpen("settings-backup");',
    "backup-restore.tsx: open",
)

print("\nAll exclusive-accordion groups applied.")
