#!/usr/bin/env python3
"""اعمال همهٔ تغییرات program-detail.tsx (فایل LF) — کنترل‌شده با anchor های یکتا.

سند بندهای ۱، ۳، ۵:
- importها (Star/Checkbox حذف، Hourglass اضافه)
- NotifyWhenOpen → دکمهٔ «خبرم کن»
- WaitlistBox جدید (لیست انتظار تکمیل ظرفیت)
- حذف ProgramRating
- سایدبار: قیمت واحد + اتصال WaitlistBox
- مبلغ فرم ثبت‌نام: price × guests یا «رایگان»
"""
import sys

PATH = "src/components/views/program-detail.tsx"

with open(PATH, encoding="utf-8", newline="") as f:
    content = f.read()

def must(old, new, desc, count=1):
    global content
    n = content.count(old)
    if n != count:
        sys.exit(f"FAIL {desc}: found {n}, expected {count}")
    content = content.replace(old, new)
    print(f"  ok: {desc}")

# ── ۱) importها ──
must(
    "  TriangleAlert, BellRing, Tag,",
    "  TriangleAlert, BellRing, Tag, Hourglass,",
    "import Hourglass",
)
must(
    "import { Button } from \"@/components/ui/button\";\nimport { Checkbox } from \"@/components/ui/checkbox\";",
    "import { Button } from \"@/components/ui/button\";",
    "حذف import Checkbox",
)
must(
    "  CalendarDays, Clock3, Mountain, MapPin, Check, X, Star, History,",
    "  CalendarDays, Clock3, Mountain, MapPin, Check, X, History,",
    "حذف import Star",
)

# ── ۲) NotifyWhenOpen → دکمه‌ای + افزودن WaitlistBox ──
OLD_NOTIFY = """      <label className="mt-3 flex items-center gap-2.5 cursor-pointer select-none">
        <Checkbox
          checked={subscribed}
          disabled={loading}
          onCheckedChange={(v) => void toggle(v === true)}
          aria-label="می‌خواهم از شروع ثبت‌نام مطلع شوم"
        />
        <span className="text-[13px] font-medium text-ink/90">می‌خواهم از شروع ثبت‌نام مطلع شوم</span>
      </label>
    </div>
  );
}"""
NEW_NOTIFY = """      <Button
        type="button"
        variant={subscribed ? "outline" : "amber"}
        className={cn("mt-3 h-10 w-full gap-2 rounded-xl text-sm font-bold", subscribed && "text-bad hover:bg-bad-tint hover:text-bad")}
        disabled={loading}
        onClick={() => void toggle(!subscribed)}
      >
        {loading ? <Loader2 className="size-4 animate-spin" /> : <BellRing className="size-4" aria-hidden="true" />}
        {subscribed ? "لغو درخواست" : "خبرم کن"}
      </Button>
    </div>
  );
}"""
must(OLD_NOTIFY, NEW_NOTIFY, "NotifyWhenOpen: دکمه به‌جای چک‌باکس")

must(
    '        body: JSON.stringify({ programSlug: p.slug }),',
    '        body: JSON.stringify({ programSlug: p.slug, kind: "notify" }),',
    "NotifyWhenOpen: kind=notify در بدنه",
)

must(
    '        ثبت‌نام این برنامه هنوز شروع نشده است؛ به‌محض شروع ثبت‌نام به شما اطلاع داده خواهد شد.\n      </p>',
    '        {subscribed\n          ? "درخواست شما ثبت شد؛ به‌محض شروع ثبت‌نام به شما اطلاع داده خواهد شد."\n          : "ثبت‌نام این برنامه هنوز آغاز نشده است."}\n      </p>',
    "NotifyWhenOpen: پیام‌های حالت ثبت/عدم ثبت",
)

must(
    '        toast.success(next ? "ثبت شد؛ به‌محض شروع ثبت‌نام به شما اطلاع می‌دهیم." : "درخواست اطلاع‌رسانی لغو شد.");',
    '        toast.success(next ? "درخواست شما ثبت شد؛ به‌محض شروع ثبت‌نام اطلاع می‌دهیم." : "درخواست اطلاع‌رسانی لغو شد.");',
    "NotifyWhenOpen: پیام toast",
)

# ── ۳) افزودن WaitlistBox قبل از TrackSection ──
WAITLIST_BOX = '''/* ── ثبت در لیست انتظار (فقط وضعیت «تکمیل ظرفیت») — دکمه + پاپ‌آپ ساده ──
      نام و موبایل از پروفایل پیش‌پر می‌شوند ولی قابل ویرایش‌اند؛ نام نفرات و
      قیمت در پاپ‌آپ نیست (سند بند ۵). درخواست تکراری مجاز نیست. */
function WaitlistBox({ program: p }: { program: Program }) {
  const sessionUser = useAuth((s) => s.user);
  const { openLogin } = useUi();
  const [open, setOpen] = useState(false);
  const [waitlisted, setWaitlisted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [guests, setGuests] = useState("1");
  const [hasVehicle, setHasVehicle] = useState(false);
  const [note, setNote] = useState("");

  // وضعیت فعلی درخواست لیست انتظار کاربر — ریست با تغییر کاربر/برنامه
  const [lastKey, setLastKey] = useState<string | null>(null);
  const stateKey = `${sessionUser?.id ?? ""}|${p.slug}`;
  if (stateKey !== lastKey) {
    setLastKey(stateKey);
    if (!sessionUser) setWaitlisted(false);
  }

  useEffect(() => {
    if (!sessionUser) return;
    let alive = true;
    fetch(`/api/program-notify?slug=${encodeURIComponent(p.slug)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (alive && d?.ok) setWaitlisted(Boolean(d.waitlisted));
      })
      .catch(() => {
        /* آفلاین — مقدار پیش‌فرض */
      });
    return () => {
      alive = false;
    };
  }, [sessionUser?.id, p.slug]);

  // پیش‌پرکردن نام/موبایل از حساب واردشده هنگام باز شدن دیالوگ (الگوی رسمی React)
  const [lastPrefill, setLastPrefill] = useState<{ open: boolean; user: typeof sessionUser }>({ open: false, user: null });
  if (open !== lastPrefill.open || sessionUser !== lastPrefill.user) {
    setLastPrefill({ open, user: sessionUser });
    if (open && sessionUser) {
      setFullName((v) => v || (sessionUser.fullName || "").trim());
      setPhone((v) => v || sessionUser.phone || "");
    }
  }

  const cancel = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/program-notify", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ programSlug: p.slug, kind: "waitlist" }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (data?.ok) {
        setWaitlisted(false);
        toast.success("درخواست لیست انتظار لغو شد.");
      } else {
        toast.error(data?.error ?? "لغو درخواست انجام نشد.");
      }
    } catch {
      toast.error("ارتباط با سرور برقرار نشد.");
    } finally {
      setLoading(false);
    }
  };

  const submit = async () => {
    const name = fullName.trim();
    if (name.length < 3) {
      toast.error("نام و نام خانوادگی الزامی است.");
      return;
    }
    if (!isValidPhone(phone)) {
      toast.error("شماره موبایل معتبر (۰۹xxxxxxxxx) الزامی است.");
      return;
    }
    const n = Number(guests);
    if (!(n >= 1 && n <= 8)) {
      toast.error("تعداد نفرات باید بین ۱ تا ۸ باشد.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/program-notify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          programSlug: p.slug,
          kind: "waitlist",
          fullName: name,
          phone: normalizeDigits(phone),
          guests: n,
          hasVehicle,
          note: note.trim(),
        }),
      });
      if (res.status === 401) {
        setOpen(false);
        openLogin("login");
        return;
      }
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (data?.ok) {
        setWaitlisted(true);
        setOpen(false);
        toast.success("در لیست انتظار ثبت شدید؛ در صورت بازشدن ظرفیت اطلاع‌رسانی خواهد شد.");
      } else {
        toast.error(data?.error ?? "ثبت در لیست انتظار انجام نشد.");
      }
    } catch {
      toast.error("ارتباط با سرور برقرار نشد.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mt-4 space-y-3">
      <div className="rounded-xl bg-bad-tint py-3 text-center text-sm font-bold text-bad">
        ظرفیت این برنامه تکمیل است
      </div>
      {waitlisted ? (
        <div className="rounded-xl border border-sun/40 bg-sun-tint/60 p-3">
          <p className="text-[13px] font-bold text-ink leading-6 flex items-start gap-2">
            <CircleCheck className="size-4 text-ok mt-0.5 shrink-0" aria-hidden="true" />
            در لیست انتظار هستید؛ در صورت بازشدن ظرفیت اطلاع‌رسانی خواهد شد.
          </p>
          <Button
            type="button"
            variant="outline"
            className="mt-3 h-10 w-full gap-2 rounded-xl text-sm font-bold text-bad hover:bg-bad-tint hover:text-bad"
            disabled={loading}
            onClick={() => void cancel()}
          >
            {loading ? <Loader2 className="size-4 animate-spin" /> : null}
            لغو درخواست
          </Button>
        </div>
      ) : (
        <Button
          type="button"
          variant="amber"
          className="h-11 w-full gap-2 rounded-xl text-sm font-bold"
          onClick={() => {
            if (!sessionUser) {
              openLogin("login");
              return;
            }
            setOpen(true);
          }}
        >
          <Hourglass className="size-4" aria-hidden="true" />
          ثبت در لیست انتظار
        </Button>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent dir="rtl" className="max-h-[88vh] overflow-y-auto rounded-2xl bg-cream scrollbar-slim sm:max-w-[420px]">
          <DialogHeader className="text-right">
            <DialogTitle className="text-lg text-forest-ink">ثبت در لیست انتظار</DialogTitle>
            <DialogDescription className="text-sm leading-7">
              {p.title} — در صورت بازشدن ظرفیت به شما اطلاع داده می‌شود.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="wl-name">نام و نام خانوادگی</Label>
              <Input id="wl-name" value={fullName} onChange={(e) => setFullName(e.target.value)} className="h-11" placeholder="مثلاً سارا محمدی" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wl-phone">تلفن همراه</Label>
              <Input
                id="wl-phone"
                inputMode="numeric"
                dir="ltr"
                className="h-11 text-left"
                value={toFa(phone)}
                onChange={(e) => setPhone(e.target.value.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))))}
                placeholder="۰۹۱۲…"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wl-guests">تعداد نفرات</Label>
              <Input
                id="wl-guests"
                inputMode="numeric"
                className="h-11 tabular-fa"
                value={toFa(guests)}
                onChange={(e) =>
                  setGuests(
                    e.target.value
                      .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
                      .replace(/[^0-9]/g, "")
                      .slice(0, 1)
                  )
                }
              />
            </div>
            <div className="flex items-center justify-between gap-3 rounded-xl bg-forest-tint p-3.5">
              <span className="flex items-center gap-2 text-sm font-bold text-forest-ink">
                <Car className="size-4" aria-hidden="true" />
                آیا خودرو شخصی دارید؟
              </span>
              <span className="flex items-center gap-2">
                <span className="text-xs font-bold text-smoke">{hasVehicle ? "بله" : "خیر"}</span>
                <Switch checked={hasVehicle} onCheckedChange={setHasVehicle} aria-label="خودرو شخصی" />
              </span>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wl-note">توضیح (اختیاری)</Label>
              <Textarea id="wl-note" value={note} onChange={(e) => setNote(e.target.value)} className="h-20" placeholder="هر نکته‌ای که لازم است بدانیم…" />
            </div>
            <p className="text-center text-[11px] leading-5 text-smoke">
              اطلاع‌رسانی فقط خبری است و ظرفیتی برای شما رزرو نمی‌کند؛ ثبت‌نام به‌ترتیب درخواست انجام می‌شود.
            </p>
            <Button
              type="button"
              className="h-12 w-full bg-forest text-base hover:bg-forest-deep"
              disabled={loading}
              onClick={() => void submit()}
            >
              {loading ? <Loader2 className="size-5 animate-spin" /> : "ثبت در لیست انتظار"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* مسیر GPS و پروفایل ارتفاع — نقشه بدون قاب سفید اضافه، هم‌عرض بقیهٔ بخش‌ها (درخواست کاربر) */'''
must(
    '/* مسیر GPS و پروفایل ارتفاع — نقشه بدون قاب سفید اضافه، هم‌عرض بقیهٔ بخش‌ها (درخواست کاربر) */',
    WAITLIST_BOX,
    "افزودن WaitlistBox",
)

# ── ۴) حذف ProgramRating — از کامنت تا خط قبل از function Main ──
lines = content.split("\n")
start = next(i for i, l in enumerate(lines) if "امتیازدهی به برنامه" in l and l.strip().startswith("/*"))
end = next(i for i, l in enumerate(lines) if l.startswith("function Main("))
assert start < end, "anchor order"
removed = end - start
# خط خالی بین ProgramRating و Main را هم حذف می‌کنیم و یک خط خالی قبل Main نگه می‌داریم
del lines[start:end]
content = "\n".join(lines)
print(f"  ok: حذف ProgramRating ({removed} خط)")

# حذف استفاده در سایدبار
must(
    '      {/* امتیاز برنامه — نمایش میانگین + ستاره‌های قابل کلیک */}\n      <ProgramRating slug={p.slug} avg={p.rating} count={p.reviewsCount} />\n\n',
    '',
    "حذف استفادهٔ ProgramRating در سایدبار",
)

# ── ۵) سایدبار: قیمت واحد ──
must(
    '  const hidePrice = p.status === "لغو شده" || p.status === "به‌زودی";',
    '  // قیمت فقط در وضعیت‌های «در حال ثبت‌نام» و «تکمیل ظرفیت» نمایش داده می‌شود (سند بند ۱)\n  const showPrice = p.status === "در حال ثبت‌نام" || p.status === "تکمیل ظرفیت";',
    "سایدبار: showPrice",
)

OLD_PRICE = '''        <dl className="mt-3 divide-y divide-line text-sm">
          <div className="flex items-center justify-between gap-3 py-3">
            <dt className="text-smoke">اعضای گروه</dt>
            <dd className="font-extrabold text-forest-ink tabular-fa">
              {hidePrice ? (
                "—"
              ) : (
                <>
                  {faNumber(p.priceMember)} <span className="text-xs font-medium text-smoke">تومان</span>
                </>
              )}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3 py-3">
            <dt className="text-smoke">مهمان</dt>
            <dd className="font-extrabold text-forest-ink tabular-fa">
              {hidePrice ? (
                "—"
              ) : (
                <>
                  {faNumber(p.priceGuest)} <span className="text-xs font-medium text-smoke">تومان</span>
                </>
              )}
            </dd>
          </div>
        </dl>'''
NEW_PRICE = '''        {showPrice ? (
          <dl className="mt-3 divide-y divide-line text-sm">
            <div className="flex items-center justify-between gap-3 py-3">
              <dt className="text-smoke">هزینهٔ شرکت در برنامه</dt>
              <dd className="font-extrabold text-forest-ink tabular-fa">
                {p.isFree ? (
                  "رایگان"
                ) : (
                  <>
                    {faNumber(p.price)} <span className="text-xs font-medium text-smoke">تومان</span>
                  </>
                )}
              </dd>
            </div>
          </dl>
        ) : null}'''
must(OLD_PRICE, NEW_PRICE, "سایدبار: ردیف قیمت واحد")

# ── ۶) سایدبار: بلوک تکمیل ظرفیت → WaitlistBox ──
must(
    '''        ) : isFull ? (
          <div className="mt-4 rounded-xl bg-bad-tint py-3 text-center text-sm font-bold text-bad">
            ظرفیت این برنامه تکمیل است
          </div>
        ) : ended ? (''',
    '''        ) : isFull ? (
          <WaitlistBox program={p} />
        ) : ended ? (''',
    "سایدبار: اتصال WaitlistBox",
)

# ── ۷) مبلغ فرم ثبت‌نام ──
must(
    '<b className="text-forest-ink">{faPrice(p.priceMember * guests)}</b>',
    '<b className="text-forest-ink">{p.isFree ? "رایگان" : faPrice(p.price * guests)}</b>',
    "مبلغ قابل پرداخت (۲ جا)",
    count=2,
)

with open(PATH, "w", encoding="utf-8", newline="") as f:
    f.write(content)
print("saved.")
