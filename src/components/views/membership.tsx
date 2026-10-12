"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import Image from "next/image";
import { Check, ShieldPlus, Backpack, BadgePercent, BookOpen, MessagesSquare, IdCard, Upload, CloudUpload, Loader2, BadgeCheck, PartyPopper, CreditCard, Landmark, HelpCircle } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Progress } from "@/components/ui/progress";
import { InitialsAvatar } from "@/components/site/ui-bits";
import { TrackingQr } from "@/components/site/qr-code";
import { cn } from "@/lib/utils";
import { faPrice, toFa, isValidNationalId, isValidPhone, isValidEmail, normalizeDigits } from "@/lib/fa";
import { IMAGES } from "@/lib/images";
import { useSettings } from "@/lib/use-settings";

const PLANS = [
  {
    id: "عادی",
    price: 1500000,
    featured: false,
    features: ["تخفیف ۱۵٪ در همه برنامه‌ها", "بیمه ورزشی سالانه", "اولویت ثبت‌نام", "کتابخانه آموزشی", "کارت عضویت گروه"],
  },
  {
    id: "ویژه",
    price: 2800000,
    featured: true,
    features: ["تخفیف ۲۰٪ در همه برنامه‌ها", "بیمه ورزشی سالانه", "اولویت ثبت‌نام", "کتابخانه آموزشی", "مشاوره تخصصی مسیر", "کارت عضویت گروه"],
  },
  {
    id: "خانوادگی",
    price: 4500000,
    featured: false,
    features: ["۳ نفر عضو خانواده", "تخفیف ۱۸٪ در همه برنامه‌ها", "بیمه ورزشی سالانه", "اولویت ثبت‌نام", "برنامه‌های ویژه خانواده", "کارت عضویت گروه"],
  },
];

const BENEFITS = [
  { Icon: BadgePercent, title: "تخفیف برنامه‌ها", text: "۱۵ تا ۲۰ درصد تخفیف در تمام صعودها و اردوها" },
  { Icon: ShieldPlus, title: "بیمه ورزشی", text: "بیمه مسئولیت ورزشی معتبر برای همه اعضا" },
  { Icon: Backpack, title: "اجاره تجهیزات", text: "تخفیف ویژه اجاره کرامپون، کلنگ و کوله" },
  { Icon: BookOpen, title: "کتابخانه آموزشی", text: "دسترسی به جزوات، ویدئوها و وبینارهای تخصصی" },
  { Icon: MessagesSquare, title: "مشاوره مسیر", text: "مشاوره تخصصی انتخاب مسیر با کارشناسان فنی" },
  { Icon: IdCard, title: "کارت عضویت", text: "کارت عضویت رسمی گروه آلپ نوردان تهران" },
];

const STEPS = ["اطلاعات شخصی", "مدارک", "انتخاب برنامه", "پرداخت"];

/** پرسش‌های پرتکرار عضویت — copy stays in sync with the 7-day cancel rule. */
const FAQ_ITEMS = [
  {
    q: "برای شرکت در برنامه‌ها حتماً باید عضو گروه شوم؟",
    a: "خیر؛ غیرعضو هم می‌توانید در بیشتر برنامه‌ها ثبت‌نام کنید. اما اعضا ۱۵ تا ۲۰ درصد تخفیف، اولویت ثبت‌نام پیش از اعلام عمومی، بیمه ورزشی سالانه و دسترسی به کتابخانهٔ آموزشی دارند — برای کوهنورد منظم، عضویت معمولاً در همان دو برنامهٔ اول هزینهٔ خود را برمی‌گرداند.",
  },
  {
    q: "شرایط لغو ثبت‌نام و بازگشت وجه چگونه است؟",
    a: "تا ۷ روز مانده به آغاز برنامه می‌توانید از پروفایل خود، ثبت‌نام را بدون هیچ هزینه‌ای لغو کنید و کل مبلغ بازگشت داده می‌شود. کمتر از ۷ روز به آغاز، لغو فقط با تماس تلفنی و با کسر ۱۰ درصد هزینهٔ اداری انجام می‌شود؛ چون ذخیرهٔ اقامتگاه و خودروی کوهپیما در این بازه قطعی شده است.",
  },
  {
    q: "بیمهٔ ورزشی گروه چه پوششی دارد؟",
    a: "همهٔ اعضا تحت پوشش بیمهٔ مسئولیت ورزشی سالانه (حوادث کوهستان، امداد و نجات، هزینهٔ پزشکی) قرار می‌گیرند. پوشش بیمه در روز برنامه توسط راهنما استعلام و فعال می‌شود؛ برای صعودهای فنی، بیمهٔ تکمیلی ارتفاع در توضیحات برنامه ذکر می‌گردد.",
  },
  {
    q: "اگر تجربهٔ کوهنوردی نداشته باشم از کجا شروع کنم؟",
    a: "برای شروع، اردوهای آموزشی کوهپیمایی (سطح «آسان») و برنامه‌های یک‌روزهٔ توچال و الوند پیشنهاد می‌شود. کارشناسان گروه پیش از ثبت‌نام، سطح آمادگی شما را در تماس تلفنی بررسی می‌کنند تا برنامه‌ای هم‌تراز توانتان انتخاب شود.",
  },
  {
    q: "تجهیزات لازم را از کجا تهیه کنم؟",
    a: "هر برنامه چک‌لیست تجهیزات مخصوص به خود دارد (در صفحهٔ برنامه قابل مشاهده و تیک‌زدن است). اعضا برای اجارهٔ کرامپون، کلنگ و کوله تخفیف ویژه دارند و در جلسهٔ توجیهی پیش از صعود، راهنما تجهیزات را بازبینی می‌کند.",
  },
  {
    q: "پرداخت آنلاین امن است و فاکتور رسمی صادر می‌شود؟",
    a: "بله؛ پرداخت از درگاه بانکی امن انجام می‌شود و بلافاصله کد پیگیری اختصاصی صادر می‌گردد (همان کدی که QR آن در پروفایل و گواهی ثبت‌نام شما قرار می‌گیرد). فاکتور رسمی نیز حداکثر ۴۸ ساعت بعد صادر و ارسال می‌شود.",
  },
];

/** FAQPage structured data — mirrors FAQ_ITEMS for rich results. */
const FAQ_JSONLD = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  inLanguage: "fa-IR",
  mainEntity: FAQ_ITEMS.map((f) => ({
    "@type": "Question",
    name: f.q,
    acceptedAnswer: { "@type": "Answer", text: f.a },
  })),
};

export function MembershipView() {
  const settings = useSettings();
  const [selectedPlan, setSelectedPlan] = useState("ویژه");
  const [step, setStep] = useState(0); // stepper starts in sync with panel (audit #3)
  const [done, setDone] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // step 1
  const [fullName, setFullName] = useState("");
  const [nationalId, setNationalId] = useState("");
  const [birthLabel, setBirthLabel] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [city, setCity] = useState("");
  const [experience, setExperience] = useState("مبتدی");
  // step 2
  const [uploads, setUploads] = useState<Record<string, boolean>>({});

  const submit = async () => {
    if (!fullName.trim() || !isValidNationalId(nationalId) || !isValidPhone(phone)) {
      toast.error("نام، کد ملی ۱۰ رقمی و شماره موبایل معتبر الزامی است.");
      setStep(0);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/membership", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName, nationalId: normalizeDigits(nationalId), birthLabel, phone: normalizeDigits(phone), email, plan: selectedPlan, city, experience }),
      });
      const data = await res.json();
      if (data.ok) {
        setDone(data.trackingCode);
        toast.success(data.message);
      } else {
        toast.error(data.error ?? "ثبت‌نام انجام نشد.");
      }
    } catch {
      toast.error("ارتباط با سرور برقرار نشد.");
    } finally {
      setLoading(false);
    }
  };

  const planPrice = PLANS.find((p) => p.id === selectedPlan)?.price ?? 0;

  return (
    <div className="animate-in-fa">
      {/* Hero */}
      <section className="relative h-[320px] -mt-16 lg:-mt-20">
        <Image src={IMAGES.membershipHero} alt={`عضویت در گروه ${settings.clubShortName}`} fill priority className="object-cover" sizes="100vw" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/45 to-ink/25" />
        <div className="relative h-full mx-auto max-w-[1200px] px-4 md:px-6 flex flex-col items-center justify-center text-center">
          <h1 className="font-display text-white text-[34px] md:text-[48px] leading-snug">عضویت در گروه {settings.clubShortName}</h1>
          <p className="text-white/85 mt-2 text-[15px] md:text-lg">یک بار عضو شوید؛ سال‌ها همراه داشته باشید.</p>
        </div>
      </section>

      {/* Plans */}
      <section className="mx-auto max-w-[1200px] px-4 md:px-6 pt-14">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
          {PLANS.map((plan) => (
            <article
              key={plan.id}
              onClick={() => setSelectedPlan(plan.id)}
              className={cn(
                "relative bg-card rounded-2xl border-2 p-6 cursor-pointer transition-all hover:-translate-y-1 hover:shadow-card-hover",
                selectedPlan === plan.id ? "border-forest shadow-card" : "border-line",
                plan.featured && "border-sun premium-glow"
              )}
            >
              {plan.featured && (
                <span className="absolute -top-3.5 right-1/2 translate-x-1/2 rounded-full bg-sun text-ink-on-sun text-xs font-bold px-4 py-1 shadow-card whitespace-nowrap">
                  پیشنهاد ویژه
                </span>
              )}
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-bold text-forest-ink">{plan.id}</h3>
                <span className={cn("size-5 rounded-full border-2 grid place-items-center", selectedPlan === plan.id ? "border-forest bg-forest" : "border-line")}>
                  {selectedPlan === plan.id && <Check className="size-3.5 text-white" />}
                </span>
              </div>
              <div className="mt-3">
                <span className="font-display text-3xl text-forest-ink pt-1">{faPrice(plan.price)}</span>
                <span className="text-sm text-smoke"> / سال{plan.id === "خانوادگی" ? " (۳ نفر)" : ""}</span>
              </div>
              <ul className="mt-5 space-y-2.5">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-center gap-2.5 text-sm text-ink/85">
                    <Check className="size-4 text-ok shrink-0" />
                    {f}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>

      {/* Benefits */}
      <section className="mx-auto max-w-[1200px] px-4 md:px-6 pt-14">
        <h2 className="text-[26px] md:text-[32px] text-forest-ink text-center mb-8">مزایای عضویت</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {BENEFITS.map(({ Icon, title, text }) => (
            <div key={title} className="bg-card rounded-2xl border border-line p-5 flex gap-4 hover:shadow-card transition-shadow">
              <span className="size-12 rounded-xl bg-forest-tint text-forest-ink grid place-items-center shrink-0">
                <Icon className="size-6" />
              </span>
              <div>
                <h3 className="font-bold text-[15px]">{title}</h3>
                <p className="text-sm text-smoke leading-7 mt-1">{text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* سوالات پرتکرار */}
      <section className="mx-auto max-w-[860px] px-4 md:px-6 pt-14">
        <h2 className="text-[26px] md:text-[32px] text-forest-ink text-center flex items-center justify-center gap-2">
          <HelpCircle className="size-6 text-sun" aria-hidden="true" />
          پرسش‌های پرتکرار
        </h2>
        <p className="text-smoke text-center text-sm mt-2">پاسخ کوتاه به چیزهایی که بیشترین بار پرسیده می‌شوند.</p>
        <Accordion type="single" collapsible className="mt-8">
          {FAQ_ITEMS.map((f, i) => (
            <AccordionItem key={i} value={`faq-${i}`} className="border-line">
              <AccordionTrigger className="text-right text-[15px] font-bold text-ink hover:text-forest-ink hover:no-underline py-4">
                {f.q}
              </AccordionTrigger>
              <AccordionContent className="text-smoke text-sm leading-8 pb-4 text-balance-fa">
                {f.a}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(FAQ_JSONLD) }}
        />
      </section>

      {/* Multi-step form */}
      <section className="mx-auto max-w-[860px] px-4 md:px-6 pt-14">
        <div className="bg-card rounded-2xl border border-line shadow-card p-6 md:p-8">
          {done ? (
            <div className="text-center py-10">
              <PartyPopper className="size-16 text-sun mx-auto" />
              <h2 className="text-2xl font-bold text-forest-ink mt-4">ثبت‌نام شما با موفقیت انجام شد!</h2>
              <div className="mt-6 flex items-center justify-center gap-4">
                <TrackingQr value={done} size={112} />
                <div className="text-right">
                  <p className="text-xs text-smoke">کد پیگیری</p>
                  <b className="text-ink text-2xl tabular-fa">{toFa(done)}</b>
                  <p className="text-[11px] text-smoke mt-1 leading-5">در نخستین مراجعه، کد را اسکن کنید</p>
                </div>
              </div>
              <p className="text-smoke mt-4 leading-8">
                کارشناسان عضویت حداکثر تا ۲۴ ساعت آینده برای تایید مدارک با شما تماس می‌گیرند.
              </p>
              <Button
                className="mt-6 bg-forest hover:bg-forest-deep h-11 px-8"
                onClick={() => {
                  setDone(null);
                  setStep(0);
                }}
              >
                ثبت‌نام عضو جدید
              </Button>
            </div>
          ) : (
            <>
              {/* Stepper — RTL: step ۱ rightmost */}
              <ol className="flex items-center mb-8" aria-label="مراحل عضویت">
                {STEPS.map((s, i) => (
                  <li key={s} className="flex items-center flex-1 last:flex-none">
                    <button
                      onClick={() => i <= step && setStep(i)}
                      className="flex items-center gap-2.5"
                      aria-current={i === step ? "step" : undefined}
                    >
                      <span
                        className={cn(
                          "size-9 rounded-full grid place-items-center text-sm font-bold transition-colors shrink-0",
                          i < step ? "bg-ok text-white" : i === step ? "bg-forest text-white shadow-card" : "bg-sand text-smoke"
                        )}
                      >
                        {i < step ? <Check className="size-4" /> : toFa(i + 1)}
                      </span>
                      <span className={cn("hidden sm:block text-[13px] whitespace-nowrap", i === step ? "font-bold text-forest-ink" : "text-smoke")}>
                        {s}
                      </span>
                    </button>
                    {i < STEPS.length - 1 && <span className={cn("flex-1 h-0.5 mx-2 rounded", i < step ? "bg-ok" : "bg-line")} />}
                  </li>
                ))}
              </ol>
              <Progress value={((step + 1) / 4) * 100} className="h-1.5 bg-sand mb-7 [&>div]:bg-forest" />

              {/* Step panels */}
              {step === 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="ms-name">نام و نام خانوادگی</Label>
                    <Input id="ms-name" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="مثلاً سارا محمدی" className="h-11" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ms-nid">کد ملی</Label>
                    <Input id="ms-nid" inputMode="numeric" dir="ltr" className="text-left h-11" value={toFa(nationalId)} onChange={(e) => setNationalId(e.target.value.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))))} placeholder="۰۰۱۲۳۴۵۶۷۸" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ms-birth">تاریخ تولد</Label>
                    <Input id="ms-birth" value={birthLabel} onChange={(e) => setBirthLabel(e.target.value)} placeholder="مثلاً ۱۳۷۰/۰۵/۱۲" className="h-11" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ms-phone">شماره تماس</Label>
                    <Input id="ms-phone" inputMode="numeric" dir="ltr" className="text-left h-11" value={toFa(phone)} onChange={(e) => setPhone(e.target.value.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))))} placeholder="۰۹۱۲۳۴۵۶۷۸۹" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ms-email">ایمیل</Label>
                    <Input id="ms-email" type="email" dir="ltr" className="text-left h-11" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ms-city">شهر</Label>
                    <Input id="ms-city" value={city} onChange={(e) => setCity(e.target.value)} placeholder="مثلاً تهران" className="h-11" />
                  </div>
                  <div className="space-y-1.5">
                    <Label>سطح تجربه</Label>
                    <RadioGroup dir="rtl" value={experience} onValueChange={setExperience} className="flex gap-4 h-11 items-center">
                      {["مبتدی", "متوسط", "پیشرفته"].map((lv) => (
                        <label key={lv} className="flex items-center gap-2 text-sm cursor-pointer">
                          <RadioGroupItem value={lv} />
                          {lv}
                        </label>
                      ))}
                    </RadioGroup>
                  </div>
                </div>
              )}

              {step === 1 && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {["آپلود کارت ملی", "عکس پرسنلی", "گواهی سلامت"].map((doc) => (
                    <label
                      key={doc}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        setUploads((u) => ({ ...u, [doc]: true }));
                        toast.success(`${doc}: فایل نمونه دریافت شد.`);
                      }}
                      className={cn(
                        "flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-6 cursor-pointer text-center transition-colors min-h-[150px]",
                        uploads[doc] ? "border-ok bg-ok-tint" : "border-line hover:border-forest hover:bg-cream"
                      )}
                    >
                      <input
                        type="file"
                        className="hidden"
                        onChange={() => {
                          setUploads((u) => ({ ...u, [doc]: true }));
                          toast.success(`${doc}: فایل نمونه دریافت شد.`);
                        }}
                      />
                      {uploads[doc] ? <BadgeCheck className="size-9 text-ok" /> : <CloudUpload className="size-9 text-smoke" />}
                      <span className="text-sm font-bold">{doc}</span>
                      <span className="text-xs text-smoke flex items-center gap-1">
                        <Upload className="size-3.5" />
                        {uploads[doc] ? "بارگذاری شد" : "فایل را بکشید یا انتخاب کنید"}
                      </span>
                    </label>
                  ))}
                </div>
              )}

              {step === 2 && (
                <div className="space-y-3">
                  <p className="text-sm text-smoke mb-1">طرح انتخاب‌شده شما:</p>
                  {PLANS.map((plan) => (
                    <label
                      key={plan.id}
                      className={cn(
                        "flex items-center justify-between rounded-xl border-2 p-4 cursor-pointer transition-colors",
                        selectedPlan === plan.id ? "border-forest bg-forest-tint" : "border-line hover:border-forest/40"
                      )}
                    >
                      <span className="flex items-center gap-3">
                        <input
                          type="radio"
                          name="plan"
                          checked={selectedPlan === plan.id}
                          onChange={() => setSelectedPlan(plan.id)}
                          className="accent-forest size-4"
                        />
                        <b>{plan.id}</b>
                        {plan.featured && <span className="text-xs bg-sun text-ink-on-sun rounded-full px-2 py-0.5 font-bold">پیشنهاد ویژه</span>}
                      </span>
                      <span className="text-forest-ink font-extrabold text-sm">{faPrice(plan.price)} / سال</span>
                    </label>
                  ))}
                </div>
              )}

              {step === 3 && (
                <div className="space-y-5">
                  <RadioGroup dir="rtl" defaultValue="online" className="grid sm:grid-cols-2 gap-3">
                    <label className="flex items-center gap-3 rounded-xl border border-line p-4 cursor-pointer has-[button[data-state=checked]]:border-forest has-[button[data-state=checked]]:bg-forest-tint">
                      <RadioGroupItem value="online" />
                      <CreditCard className="size-5 text-forest-ink" />
                      <span className="text-sm font-bold">پرداخت آنلاین (درگاه بانکی)</span>
                    </label>
                    <label className="flex items-center gap-3 rounded-xl border border-line p-4 cursor-pointer has-[button[data-state=checked]]:border-forest has-[button[data-state=checked]]:bg-forest-tint">
                      <RadioGroupItem value="card" />
                      <Landmark className="size-5 text-forest-ink" />
                      <span className="text-sm font-bold">کارت به کارت</span>
                    </label>
                  </RadioGroup>
                  <div className="rounded-xl bg-cream border border-line p-4 space-y-2.5 text-sm">
                    <div className="flex justify-between">
                      <span className="text-smoke">طرح عضویت</span>
                      <b>{selectedPlan}</b>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-smoke">مدیریت حساب</span>
                      <b>{fullName || "—"}</b>
                    </div>
                    <div className="flex justify-between border-t border-line pt-2.5">
                      <span className="text-smoke">مبلغ سالانه</span>
                      <b className="text-forest-ink text-base">{faPrice(planPrice)}</b>
                    </div>
                  </div>
                </div>
              )}

              {/* Nav buttons */}
              <div className="flex items-center justify-between mt-7 pt-5 border-t border-line">
                <Button
                  variant="outline"
                  className="h-11 px-6"
                  disabled={step === 0}
                  onClick={() => setStep((s) => Math.max(0, s - 1))}
                >
                  مرحله قبل
                </Button>
                {step < 3 ? (
                  <Button
                    className="h-11 px-7 bg-forest hover:bg-forest-deep"
                    onClick={() => {
                      if (step === 0 && (!fullName.trim() || !isValidNationalId(nationalId) || !isValidPhone(phone))) {
                        toast.error("برای ادامه، نام، کد ملی ۱۰ رقمی و شماره تماس معتبر را وارد کنید.");
                        return;
                      }
                      setStep((s) => Math.min(3, s + 1));
                    }}
                  >
                    مرحله بعد
                  </Button>
                ) : (
                  <Button variant="amber" className="h-11 px-7" onClick={submit} disabled={loading}>
                    {loading && <Loader2 className="size-4 animate-spin" />}
                    پرداخت و تکمیل عضویت
                  </Button>
                )}
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
