#!/bin/sh
# docker-entrypoint.sh — آماده‌سازی دیتابیس SQLite قبل از بوت سرور
#
# دیتابیس واقعی هرگز داخل ایمیج نیست (‎.dockerignore)؛ داده‌ها روی volume
# با نام db-data می‌مانند و این اسکریپت فقط «اسکیما» را می‌سازد:
#   - نصب جدید (فایل db موجود نباشد): اسکیما ساخته و محتوای اولیه seed می‌شود.
#   - volume موجود: فقط اسکیما همگام می‌شود (idempotent) و داده‌ها دست‌نخورده می‌مانند.
set -e

DB_FILE="${DB_FILE_PATH:-/app/db/custom.db}"
FRESH=0
if [ ! -f "$DB_FILE" ]; then
  FRESH=1
  echo "[entrypoint] fresh install — no database at $DB_FILE, creating schema ..."
else
  echo "[entrypoint] existing database found on volume — syncing schema (data untouched) ..."
fi

# db push بدون ‎--accept-data-loss‎: اگر همگام‌سازی اسکیما به تغییر مخرب نیاز داشته باشد
# خطا می‌دهد و بوت متوقف می‌شود؛ یعنی هیچ‌وقت بی‌سروصدا داده‌ای حذف نمی‌شود.
npx prisma db push --skip-generate

if [ "$FRESH" = "1" ] && [ "${SEED_ON_FRESH_DB:-1}" != "0" ]; then
  echo "[entrypoint] seeding initial content ..."
  if node --experimental-strip-types prisma/seed.ts; then
    echo "[entrypoint] seed complete."
  else
    # شکست seed بوت را متوقف نمی‌کند؛ سایت با دیتابیس خالی بالا می‌آید و
    # محتوا از پنل مدیریت قابل افزودن است.
    echo "[entrypoint] WARNING: seed failed (non-fatal) — starting with an empty database."
  fi
fi

echo "[entrypoint] starting server ..."
exec "$@"
