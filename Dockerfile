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

ENV NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    DATABASE_URL=file:/app/db/custom.db \
    NPM_CONFIG_FETCH_RETRIES=8 \
    NPM_CONFIG_FETCH_RETRY_MINTIMEOUT=20000 \
    NPM_CONFIG_FETCH_RETRY_MAXTIMEOUT=120000 \
    NPM_CONFIG_FETCH_TIMEOUT=1200000

# اول فقط فایل‌های وابستگی — لایه npm ci تا وقتی packageها عوض نشوند کش می‌ماند
# (--include=dev: بیلد Next به پکیج‌های dev مثل tailwindcss/typescript نیاز دارد)
# باگ npm: لاک‌فایلی که روی ویندوز ساخته می‌شود باینری‌های نیتیو لینوکسی
# (lightningcss و swc) را ندارد؛ همین‌جا با نسخهٔ دقیق نصب‌شان می‌کنیم.
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --include=dev

# باگ npm: لاک‌فایلی که روی ویندوز ساخته می‌شود باینری‌های نیتیو لینوکسی
# (lightningcss و swc) را ندارد؛ همین‌جا با نسخهٔ دقیق نصب‌شان می‌کنیم.
RUN LC_V=$(node -p 'JSON.parse(require("fs").readFileSync("node_modules/lightningcss/package.json","utf8")).version') \
 && NEXT_V=$(node -p 'JSON.parse(require("fs").readFileSync("node_modules/next/package.json","utf8")).version') \
 && npm install --no-save "lightningcss-linux-x64-gnu@$LC_V" "@next/swc-linux-x64-gnu@$NEXT_V"

# کل سورس + دیتابیس SQLite + تاریخچه گیت (.git)
COPY . .

# کلاینت Prisma و بیلد پروداکشن (standalone)
RUN npx prisma generate \
 && npm run build

# فقط بعد از بیلد — تا npm ci پکیج‌های dev را حذف نکند
ENV NODE_ENV=production

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", ".next/standalone/server.js"]
