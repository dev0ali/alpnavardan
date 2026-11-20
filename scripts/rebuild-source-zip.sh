#!/usr/bin/env bash
# بازسازی بستهٔ سورس نهایی در download/ — جهت کامیت/استقرار
#
# ویژگی‌ها:
#  - snapshot سازگار از دیتابیس (VACUUM INTO — حتی وقتی سرور روشن است)
#  - .env قابل‌حمل (مسیرهای نسبی، نه مطلقِ سندباکس)
#  - بدون اسرار: db/.auth-secret و db/.admin-initial-password هرگز وارد بسته نمی‌شوند
#  - بدون فایل‌های runtime: WAL/SHM، لاگ، pid، tsbuildinfo
set -euo pipefail
cd /home/z/my-project

STAMP="$(date +%Y-%m-%d)"
OUT="download/alpnavardan-source-${STAMP}-final.zip"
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

# سورس و داده و اسکریپت‌ها (node_modules/.next/.git/download/skills/upload هرگز وارد نمی‌شوند)
cp -r src public prisma scripts tests docs mini-services db .zscripts "$STAGE/"
for f in package.json bun.lock next.config.ts next-env.d.ts tailwind.config.ts \
         postcss.config.mjs eslint.config.mjs tsconfig.json components.json \
         Caddyfile .gitignore; do
  cp "$f" "$STAGE/" 2>/dev/null || true
done

# پاک‌سازی runtime از استیج
rm -f "$STAGE/db/.auth-secret" "$STAGE/db/.admin-initial-password"
rm -f "$STAGE/db/custom.db-wal" "$STAGE/db/custom.db-shm"
# بسته‌های zip قدیمی داخل public/ هرگز وارد بستهٔ جدید نمی‌شوند (جلوگیری از تو در تو شدن)
find "$STAGE/public" -maxdepth 1 -name "*.zip" -type f -delete 2>/dev/null || true
find "$STAGE" \( -name "*.pid" -o -name "*.tsbuildinfo" -o -name "*.log" \) -type f -delete

# دیتابیس = snapshot سازگار
cp "$SNAP" "$STAGE/db/custom.db"

# .env قابل‌حمل
cat > "$STAGE/.env" <<'ENVEOF'
# مسیر دیتابیس SQLite — نسبی به prisma/schema.prisma (قرارداد Prisma)
DATABASE_URL=file:../db/custom.db
# پوشهٔ دادهٔ پایدار (secret نشست، مدارک کاربران، بکاپ‌ها) — نسبی به ریشهٔ پروژه
DATA_DIR=./db
ENVEOF

# ── ۳) زیپ ──
(cd "$STAGE" && zip -r -q "/home/z/my-project/$OUT" .)

# ── ۴) اعتبارسنجی ──
unzip -t "$OUT" | tail -1
echo "---- محتوا (خلاصه) ----"
unzip -l "$OUT" | grep -cE "^\s+[0-9]+\s+[0-9-]+ [0-9:]+\s+" || true
echo "---- اسرار نباید باشند ----"
if unzip -l "$OUT" | grep -E "\.auth-secret|\.admin-initial-password|custom\.db-wal|custom\.db-shm"; then
  echo "❌ فایل محرمانه در بسته!"; exit 1
else
  echo "✓ هیچ secret/WAL در بسته نیست"
fi
ls -lah "$OUT"
