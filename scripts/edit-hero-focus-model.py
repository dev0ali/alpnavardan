#!/usr/bin/env python3
"""مدل دادهٔ کادر برداشت هیرو (imageFocus = «X% Y%» همان object-position):
- site-settings.ts: PageHeroItem.imageFocus + پارس در parsePageHeroes
- home-config.ts: HomeHeroConfig.imageFocus + پیش‌فرض + sanitizeHero
- view-helpers.tsx: رندر هیرو صفحات با objectPosition (به‌جای کلاس ثابت)
- views/home.tsx: رندر هیرو صفحه اصلی با objectPosition
"""

def rd(p):
    return open(p, encoding="utf-8").read()

def wr_crlf(p, s):
    open(p, "w", encoding="utf-8", newline="\r\n").write(s)

# ─── 1) site-settings.ts ───
P = "/home/z/my-project/src/lib/site-settings.ts"
src = rd(P)

old = '''export interface PageHeroItem {
  /** متن کوتاه بالای عنوان — داخل لیبل نیمه‌شفاف (مثلاً «بانک اطلاعات کوهستان») */
  eyebrow: string;
  icon: string;
  title: string;
  subtitle: string;
  image: string;
  imageAlt: string;
}'''
new = '''export interface PageHeroItem {
  /** متن کوتاه بالای عنوان — داخل لیبل نیمه‌شفاف (مثلاً «بانک اطلاعات کوهستان») */
  eyebrow: string;
  icon: string;
  title: string;
  subtitle: string;
  image: string;
  imageAlt: string;
  /** محدودهٔ برداشت تصویر برای نمایش هیرو — «X% Y%» (object-position)؛ خالی = پیش‌فرض سایت */
  imageFocus: string;
}'''
assert src.count(old) == 1, "site-settings: PageHeroItem"
src = src.replace(old, new)

old = '''        out[page] = {
          eyebrow: str("eyebrow"),
          icon: str("icon"),
          title: str("title"),
          subtitle: str("subtitle"),
          image: typeof r.image === "string" ? r.image.trim().slice(0, 500) : "",
          imageAlt: str("imageAlt"),
        };'''
new = '''        out[page] = {
          eyebrow: str("eyebrow"),
          icon: str("icon"),
          title: str("title"),
          subtitle: str("subtitle"),
          image: typeof r.image === "string" ? r.image.trim().slice(0, 500) : "",
          imageAlt: str("imageAlt"),
          imageFocus: typeof r.imageFocus === "string" ? r.imageFocus.trim().slice(0, 24) : "",
        };'''
assert src.count(old) == 1, "site-settings: parsePageHeroes"
src = src.replace(old, new)
wr_crlf(P, src)
print("site-settings.ts OK")

# ─── 2) home-config.ts ───
P = "/home/z/my-project/src/lib/home-config.ts"
src = rd(P)

old = '''  /** رنگ تاکیدی هیرو (دکمه اصلی، آیکون‌ها و واژه‌های $...$) — خالی = طلایی پیش‌فرض */
  accentColor: string;'''
new = '''  /** رنگ تاکیدی هیرو (دکمه اصلی، آیکون‌ها و واژه‌های $...$) — خالی = طلایی پیش‌فرض */
  accentColor: string;
  /** محدودهٔ برداشت تصویر برای نمایش هیرو — «X% Y%» (object-position)؛ خالی = مرکز */
  imageFocus: string;'''
assert src.count(old) == 1, "home-config: HomeHeroConfig"
src = src.replace(old, new)

old = '''  accentColor: "",
  facts: [...DEFAULT_HERO_FACTS],
};'''
new = '''  accentColor: "",
  imageFocus: "",
  facts: [...DEFAULT_HERO_FACTS],
};'''
assert src.count(old) == 1, "home-config: DEFAULT_HOME_HERO"
src = src.replace(old, new)

old = '''  return {
    title: str("title"),
    subtitle: str("subtitle"),
    description: str("description"),
    image: str("image"),
    imageAlt: str("imageAlt"),
    primaryLabel: str("primaryLabel"),
    primaryHref: str("primaryHref"),
    secondaryLabel: str("secondaryLabel"),
    secondaryHref: str("secondaryHref"),
    accentColor: str("accentColor"),
    facts: facts.length > 0 ? facts : [...DEFAULT_HERO_FACTS],
  };'''
new = '''  return {
    title: str("title"),
    subtitle: str("subtitle"),
    description: str("description"),
    image: str("image"),
    imageAlt: str("imageAlt"),
    imageFocus: typeof o.imageFocus === "string" ? o.imageFocus.trim().slice(0, 24) : "",
    primaryLabel: str("primaryLabel"),
    primaryHref: str("primaryHref"),
    secondaryLabel: str("secondaryLabel"),
    secondaryHref: str("secondaryHref"),
    accentColor: str("accentColor"),
    facts: facts.length > 0 ? facts : [...DEFAULT_HERO_FACTS],
  };'''
assert src.count(old) == 1, "home-config: sanitizeHero"
src = src.replace(old, new)
wr_crlf(P, src)
print("home-config.ts OK")

# ─── 3) view-helpers.tsx — رندر هیرو صفحات با focus ───
P = "/home/z/my-project/src/components/views/view-helpers.tsx"
src = rd(P)

old = 'import { parsePageHeroes,'
assert src.count(old) == 1
# ایمپورت‌های hero-crop
old_imp = 'import { parsePageHeroes,'
new_imp = 'import { PAGE_HERO_FOCUS_DEFAULT, sanitizeHeroFocus } from "@/lib/hero-crop";\nimport { parsePageHeroes,'
src = src.replace(old_imp, new_imp, 1)

old = '''      <Image src={image} alt={alt} fill priority className="object-cover object-[center_30%]" sizes="100vw" />'''
new = '''      <Image
        src={image}
        alt={alt}
        fill
        priority
        className="object-cover"
        style={{ objectPosition: sanitizeHeroFocus(cfg?.imageFocus, PAGE_HERO_FOCUS_DEFAULT) }}
        sizes="100vw"
      />'''
assert src.count(old) == 1, "view-helpers: hero image"
src = src.replace(old, new)
wr_crlf(P, src)
print("view-helpers.tsx OK")

# ─── 4) views/home.tsx — رندر هیرو صفحه اصلی با focus ───
P = "/home/z/my-project/src/components/views/home.tsx"
src = rd(P)

old = 'import { HERO_IMG } from "@/lib/images";'
new = 'import { HERO_IMG } from "@/lib/images";\nimport { HOME_HERO_FOCUS_DEFAULT, sanitizeHeroFocus } from "@/lib/hero-crop";'
assert src.count(old) == 1, "home view: import"
src = src.replace(old, new)

old = '<Image src={heroImage} alt={hero.imageAlt || "قله دماوند در سپیده‌دم"} fill priority className="object-cover object-center" sizes="100vw" />'
new = '''<Image
              src={heroImage}
              alt={hero.imageAlt || "قله دماوند در سپیده‌دم"}
              fill
              priority
              className="object-cover"
              style={{ objectPosition: sanitizeHeroFocus(hero.imageFocus, HOME_HERO_FOCUS_DEFAULT) }}
              sizes="100vw"
            />'''
assert src.count(old) == 1, "home view: hero image"
src = src.replace(old, new)
wr_crlf(P, src)
print("views/home.tsx OK")
