#!/usr/bin/env python3
"""باقی‌ماندهٔ edit-hero-focus-model: رندر هیروها با objectPosition (فایل‌های view)."""

def rd(p):
    return open(p, encoding="utf-8").read()

def wr_crlf(p, s):
    open(p, "w", encoding="utf-8", newline="\r\n").write(s)

# ─── view-helpers.tsx — رندر هیرو صفحات با focus ───
P = "/home/z/my-project/src/components/views/view-helpers.tsx"
src = rd(P)

old = '''import {
  type CustomPage,
  type PageHeroIconKey,
  PAGE_HERO_ICON_KEYS,
  pageHeroDefs,
  pageHeroIconKey,
  parsePageHeroes,
} from "@/lib/site-settings";'''
new = '''import {
  type CustomPage,
  type PageHeroIconKey,
  PAGE_HERO_ICON_KEYS,
  pageHeroDefs,
  pageHeroIconKey,
  parsePageHeroes,
} from "@/lib/site-settings";
import { PAGE_HERO_FOCUS_DEFAULT, sanitizeHeroFocus } from "@/lib/hero-crop";'''
assert src.count(old) == 1, "view-helpers: import"
src = src.replace(old, new)

old = '<Image src={image} alt={alt} fill priority className="object-cover object-[center_30%]" sizes="100vw" />'
new = '''<Image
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

# ─── views/home.tsx — رندر هیرو صفحه اصلی با focus ───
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
