# اجرای پروژه با داکر

ایمیج این پروژه «سورس‌دار» است: کل کد + تاریخچه گیت (`‎.git`) داخل ایمیج قرار دارد،
سایت با بیلد پروداکشن (standalone) بالا می‌آید و می‌توان از داخل کانتینر مستقیم
به گیت‌هاب کامیت زد و push کرد. هیچ توکن یا رمزی داخل خود ایمیج ذخیره نمی‌شود.

## ۱) نصب داکر (فقط یک بار)

روی این سیستم داکر نصب نیست. Docker Desktop را نصب کن — در PowerShell:

```powershell
winget install -e --id Docker.DockerDesktop
```

بعد از نصب، ویندوز یک بار ری‌استارت لازم دارد و Docker Desktop باید یک بار باز شود
تا موتورش اجرا شود. در Git Bash با `docker --version` نصب بودن را چک کن.

## ۲) ساخت و اجرا

از داخل پوشه پروژه:

```bash
docker compose up -d --build     # ساخت ایمیج + بالا آوردن سایت
docker compose logs -f web       # دیدن لاگ‌ها (Ctrl+C برای خروج از لاگ)
docker compose down              # خاموش کردن
```

سایت روی `http://localhost:3000` بالا می‌آید.
اگر سرور dev روی ویندوز روشن است و پورت 3000 اشغال شده:

```bash
WEB_PORT=3001 docker compose up -d --build   # سایت روی 3001 بالا می‌آید
```

## ۳) کار با گیت داخل کانتینر (دسترسی مستقیم به گیت‌هاب)

```bash
docker compose exec web bash     # شل داخل کانتینر — شما در /app (ریپوی کامل) هستید
```

داخل کانتینر همه‌چیز مثل یک ریپوی معمولی گیت است:

```bash
git status
git add -A && git commit -m "تغییرات از داخل کانتینر"
git push
```

- **اولین push** نام کاربری و رمز می‌پرسد: نام کاربری `zxalireza` و به‌جای رمز،
  یک **Personal Access Token** از این آدرس: https://github.com/settings/tokens
  (دکمه Generate new token → classic → تیک `repo`).
- توکن فقط همان یک بار پرسیده می‌شود؛ روی volume با نام `git-home` ذخیره می‌شود
  و بعد از ری‌استارت کانتینر هم می‌ماند.
- هویت کامیت (نام و ایمیل) از قبل داخل ایمیج تنظیم شده و نیازی به کانفیگ نیست.
- بعد از push، روی ویندوز با `git pull` تغییرات را بگیر.

**نکته مهم:** تغییراتی که داخل کانتینر می‌دهی فقط تا وقتی کانتینر زنده است آنجا
هستند؛ همیشه قبل از `docker compose down` یا حذف کانتینر، push کن. (دیتابیس جدا
روی volume می‌ماند و پاک نمی‌شود.)

## ۴) داده‌ها

- دیتابیس SQLite روی volume با نام `alpnavardan_db-data` ذخیره می‌شود؛
  حذف کانتینر یا ساخت دوباره ایمیج چیزی از آن نمی‌کند.
- برای پاک کردن کامل داده‌ها: `docker compose down -v`

## ۵) به‌روزرسانی کد داخل کانتینر از گیت‌هاب

```bash
docker compose exec web bash
git pull
npm ci            # فقط اگر package.json عوض شده باشد
npm run build
exit
docker compose restart web
```

## ۶) توسعه (dev با هات‌ریلود) داخل کانتینر — اختیاری

اگر خواستی مثل `next dev` داخل کانتینر کد بزنی:

```bash
docker compose run --rm -p 3002:3000 web bash
# داخل کانتینر:
npx next dev -p 3000
```

## نکته‌های فنی

- ایمیج پایه: `node:22-slim` + نصب `git`, `openssh-client`, `openssl` (برای Prisma).
- `core.autocrlf=true` داخل ایمیج تنظیم شده تا فایل‌های CRLF ویندوزی در
  `git status` کانتینر به‌صورت تغییر نشان داده نشوند.
- `.env` عمداً داخل ایمیج نیست (`.dockerignore`)؛ متغیرهای لازم به‌صورت
  `ENV` در Dockerfile تنظیم شده‌اند (`DATABASE_URL=file:/app/db/custom.db`).
- کانتینر هر ۳۰ ثانیه healthcheck دارد (`docker ps` ستون STATUS).
