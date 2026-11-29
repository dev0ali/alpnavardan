#!/usr/bin/env bash
# بازسازی «بستهٔ کامل دیپلوی» — سورس کامل + دیتابیس + محتوای سایت
#
# خروجی: download/alpnavardan-source-YYYY-MM-DD-full.zip  و  public/alpnavardan-source-YYYY-MM-DD-full.zip
# هدف: با نصب وابستگی‌ها (npm/bun install) سایت از این بسته قابل دیپلوی باشد.
#
# ویژگی‌ها:
#  - کل سورس و کانفیگ‌ها (بدون node_modules/.next/.git — قابل تولید هستند)
#  - دیتابیس با snapshot سازگار (VACUUM INTO — حتی وقتی سرور روشن است)
#  - محتوای سایت: public کامل شامل uploads/media و uploads/tracks (GPX)
#  - .env قابل‌حمل (مسیرهای نسبی، نه مطلقِ سندباکس)
#  - بدون اسرار: db/.auth-secret و db/.admin-initial-password هرگز وارد بسته نمی‌شوند
#  - بدون فایل‌های runtime: WAL/SHM، لاگ، pid، tsbuildinfo، بکاپ‌های .bak دیتابیس
#  - zipهای قدیمی داخل public/ وارد بسته نمی‌شوند (جلوگیری از تو در تو شدن)
set -euo pipefail
cd /home/z/my-project

STAMP="$(date +%Y-%m-%d)"
NAME="alpnavardan-source-${STAMP}-full.zip"
OUT="download/$NAME"

rm -f "$OUT"

# ── ۱) snapshot سازگار و فشرده از دیتابیس ──
SNAP="/tmp/alp-custom-snapshot.db"
rm -f "$SNAP"
bun -e 'const {Database} = require("bun:sqlite"); const db = new Database("db/custom.db"); db.exec("VACUUM INTO \x27/tmp/alp-custom-snapshot.db\x27"); db.close();'
test -s "$SNAP"

# ── ۲) استیج تمیز ──
STAGE="$(mktemp -d /tmp/alpzip-XXXXXX)"
trap 'rm -rf "$STAGE"' EXIT
mkdir -p "$STAGE"

# سورس، داده و اسکریپت‌ها (node_modules/.next/.git/download/skills/upload/source/tool-results هرگز وارد نمی‌شوند)
cp -r src public prisma scripts tests docs mini-services db .zscripts "$STAGE/"
for f in package.json package-lock.json bun.lock next.config.ts next-env.d.ts tailwind.config.ts \
         postcss.config.mjs eslint.config.mjs tsconfig.json components.json metadata.json \
         Caddyfile .gitignore README.md AGENTS.md \
         win_install.bat win_start.bat win_stop.bat; do
  cp "$f" "$STAGE/" 2>/dev/null || true
done

# ── ۳) پاک‌سازی موارد غیرلازم از استیج ──
# اسرار
rm -f "$STAGE/db/.auth-secret" "$STAGE/db/.admin-initial-password"
# فایل‌های runtime دیتابیس و بکاپ‌های قدیمی (قابل تولید از تاریخچه)
rm -f "$STAGE/db/custom.db-wal" "$STAGE/db/custom.db-shm"
rm -f "$STAGE"/db/*.bak
# zipهای قدیمی داخل public/ (جلوگیری از تو در تو شدن)
find "$STAGE/public" -maxdepth 1 -name "*.zip" -type f -delete 2>/dev/null || true
# لاگ / pid / tsbuildinfo
find "$STAGE" \( -name "*.pid" -o -name "*.tsbuildinfo" -o -name "*.log" \) -type f -delete

# دیتابیس = snapshot سازگار
cp "$SNAP" "$STAGE/db/custom.db"

# .env قابل‌حمل (مسیر نسبی به prisma/schema.prisma — قرارداد Prisma)
cat > "$STAGE/.env" <<'ENVEOF'
# مسیر دیتابیس SQLite — نسبی به prisma/schema.prisma (قرارداد Prisma)
DATABASE_URL=file:../db/custom.db
# پوشهٔ دادهٔ پایدار (secret نشست، مدارک کاربران، بکاپ‌ها) — نسبی به ریشهٔ پروژه
DATA_DIR=./db
ENVEOF

# ── ۴) زیپ ──
(cd "$STAGE" && zip -r -q "/home/z/my-project/$OUT" .)

# ── ۵) خروجی دوم داخل public/ تا از خود سایت دانلود شود ──
# (کپی بعد از ساخت بسته انجام می‌شود تا خود بسته داخل خودش نیفتد)
cp "$OUT" "public/$NAME"

# ── ۶) اعتبارسنجی ──
unzip -t "$OUT" | tail -1
echo "---- حجم بسته ----"
ls -lah "$OUT" "public/$NAME"
echo "---- ریشهٔ بسته ----"
unzip -l "$OUT" | awk '{print $4}' | grep -v "^$" | cut -d/ -f1 | sort | uniq -c | sort -rn | head -15
# توجه: فهرست یک‌بار در متغیر خوانده می‌شود؛ ترکیب pipefail با «grep -q» که
# بعد از اولین تطبیق خارج می‌شود، unzip را با SIGPIPE می‌کُشد و نتیجهٔ گمراه‌کننده
# «missing» می‌دهد (و در بررسی ممنوعه‌ها عبور کاذب). با متغیر این مشکل وجود ندارد.
LISTING="$(unzip -l "$OUT")"
echo "---- موارد ممنوعه (نباید باشند) ----"
if grep -E "node_modules/|\.next/|\.auth-secret|\.admin-initial-password|custom\.db-wal|custom\.db-shm|osm_audit_cache|\.git/" <<<"$LISTING"; then
  echo "❌ فایل غیرمجاز در بسته!"; exit 1
else
  echo "✓ هیچ node_modules/.next/secret/cache در بسته نیست"
fi
echo "---- فایل‌های کلیدی ----"
for f in package.json next.config.ts prisma/schema.prisma db/custom.db .env \
         public/logo.svg src/app/layout.tsx .zscripts/build.sh \
         docs/PEAKS-UPDATE-2026-11-28.md scripts/rebuild-source-zip.sh; do
  grep -q " $f\$" <<<"$LISTING" && echo "✓ $f" || echo "❌ $f missing"
done
