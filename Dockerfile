# syntax=docker/dockerfile:1
#
# ایمیج «سورس‌دار»: کل پروژه + تاریخچه گیت (.git) داخل ایمیج است،
# طوری که می‌شود داخل کانتینر کد زد، کامیت گرفت و مستقیم به گیت‌هاب push کرد.
# هیچ رمز/توکنی داخل ایمیج ذخیره نمی‌شود؛ اعتبارنامه موقع اولین push وارد می‌شود
# و روی volume (git-home) برای دفعات بعد نگه داشته می‌شود.

FROM node:22-slim

# git برای commit/push، openssh-client برای حالت SSH، openssl برای موتور Prisma
RUN apt-get update \
 && apt-get install -y --no-install-recommends git openssh-client openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# هویت گیت داخل کانتینر + رفتاری هم‌ارز با تنظیمات ویندوز تا git status تمیز بماند.
# credential.helper store یعنی توکنِ واردشده در اولین push ذخیره و دفعات بعد لازم نیست.
RUN git config --global user.name  "zxalireza" \
 && git config --global user.email "issvirtual@gmail.com" \
 && git config --global core.autocrlf true \
 && git config --global credential.helper store \
 && git config --global core.sshCommand "ssh -o StrictHostKeyChecking=accept-new"

# هاست‌کی گیت‌هاب از قبل داخل ایمیج هست تا اولین اتصال SSH سؤال نپرسد
RUN mkdir -p /root/.ssh \
 && ssh-keyscan -t rsa,ecdsa,ed25519 github.com > /root/.ssh/known_hosts 2>/dev/null || true

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    DATABASE_URL=file:/app/db/custom.db

# اول فقط فایل‌های وابستگی — لایه npm ci تا وقتی packageها عوض نشوند کش می‌ماند
COPY package.json package-lock.json ./
RUN npm ci

# کل سورس + دیتابیس SQLite + تاریخچه گیت (.git)
COPY . .

# کلاینت Prisma و بیلد پروداکشن (standalone)
RUN npx prisma generate \
 && npm run build

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", ".next/standalone/server.js"]
