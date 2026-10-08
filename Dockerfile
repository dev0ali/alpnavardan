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

# باگ شناخته‌شده npm (cli#4828): لاک‌فایلِ ساخته‌شده روی ویندوز هیچ‌کدام از
# باینری‌های نیتیو لینوکسی را ندارد (lightningcss، tailwindcss/oxide، swc، sharp و...).
# این اسکریپت همهٔ وابستگی‌های optional لینوکسیِ درخت را پیدا و نصب می‌کند.
RUN LIST=$(node -e 'const fs=require("fs");const S=["-linux-x64-gnu","-linux-x64"];const r=fs.readdirSync("node_modules").flatMap(d=>d.startsWith("@")?fs.readdirSync("node_modules/"+d).map(s=>d+"/"+s):[d]);const out={};for(const p of r){let j;try{j=JSON.parse(fs.readFileSync("node_modules/"+p+"/package.json","utf8"))}catch(e){continue}for(const[n,v]of Object.entries(j.optionalDependencies||{})){if(S.some(s=>n.endsWith(s)))out[n]=v}}console.log(Object.entries(out).map(([n,v])=>n+"@"+v).join(" "))') \
 && echo "linux natives: $LIST" \
 && npm install --no-save $LIST

# کل سورس + تاریخچه گیت (‎.git) — دیتابیس واقعی با .dockerignore بیرون می‌ماند
# و در زمان اجرا توسط docker-entrypoint.sh روی volume ساخته/همگام می‌شود.
COPY . .
RUN chmod +x docker-entrypoint.sh

# کلاینت Prisma و بیلد پروداکشن (standalone)
RUN npx prisma generate \
 && npm run build

# فقط بعد از بیلد — تا npm ci پکیج‌های dev را حذف نکند
ENV NODE_ENV=production

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

# قبل از بوت: ساخت/همگام‌سازی اسکیمای دیتابیس روی volume + seed نصب جدید
ENTRYPOINT ["/app/docker-entrypoint.sh"]
CMD ["node", ".next/standalone/server.js"]
