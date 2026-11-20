#!/usr/bin/env python3
"""پنل ادمین — انتخاب‌گر محدودهٔ نمایش هیرو + نمایش تصویر فعلی:

A) page-heroes.tsx (دیالوگ ویرایش هیرو هر صفحه):
   - نمایش تصویر «اثرگذار» (انتخابی یا پیش‌فرض صفحه) با نشان «پیش‌فرض»
   - کادر برداشت هم‌مقیاس زیر تصویر (HeroFocusPicker)
   - ذخیرهٔ imageFocus

B) sections/home.tsx (هیرو صفحه اصلی):
   - نمایش تصویر پیش‌فرض گروه وقتی تصویری انتخاب نشده (نشان «پیش‌فرض گروه»)
   - کادر برداشت زیر تصویر + پیش‌نمایش زنده با همان محدوده
"""

def rd(p):
    return open(p, encoding="utf-8").read()

def wr_crlf(p, s):
    open(p, "w", encoding="utf-8", newline="\r\n").write(s)

# ─────────────── A) page-heroes.tsx ───────────────
P = "/home/z/my-project/src/components/views/admin/sections/page-heroes.tsx"
src = rd(P)

# 1) imports
old = 'import { previewSrc } from "@/lib/media-preview";'
new = '''import { previewSrc } from "@/lib/media-preview";
import { HeroFocusPicker } from "@/components/admin/hero-focus-picker";
import { PAGE_HERO_FOCUS_DEFAULT, PAGE_HERO_FRAME } from "@/lib/hero-crop";'''
assert src.count(old) == 1, "page-heroes: import"
src = src.replace(old, new)

# 2) state + تصویر اثرگذار
old = '''  const [image, setImage] = useState(initial?.image ?? "");
  const [imageAlt, setImageAlt] = useState(initial?.imageAlt ?? "");
  const [pickerOpen, setPickerOpen] = useState(false);

  const save = () => {
    onSave(def.key, { eyebrow: eyebrow.trim(), icon: icon.trim(), title: title.trim(), subtitle: subtitle.trim(), image: image.trim(), imageAlt: imageAlt.trim() });
  };'''
new = '''  const [image, setImage] = useState(initial?.image ?? "");
  const [imageFocus, setImageFocus] = useState(initial?.imageFocus ?? "");
  const [imageAlt, setImageAlt] = useState(initial?.imageAlt ?? "");
  const [pickerOpen, setPickerOpen] = useState(false);
  /** تصویر اثرگذار هیرو — انتخاب پنل یا پیش‌فرض همین صفحه */
  const effectiveImage = image.trim() || def.image;

  const save = () => {
    onSave(def.key, { eyebrow: eyebrow.trim(), icon: icon.trim(), title: title.trim(), subtitle: subtitle.trim(), image: image.trim(), imageAlt: imageAlt.trim(), imageFocus: imageFocus.trim() });
  };'''
assert src.count(old) == 1, "page-heroes: state"
src = src.replace(old, new)

# 3) نمایش تصویر فعلی (حتی پیش‌فرض) + کادر برداشت
old = '''          <Field label="تصویر پس‌زمینه" hint={isCustom ? "برای صفحهٔ دستی، تصویر پیش‌فرض کوهستانی گروه" : "خالی = تصویر پیش‌فرض همین صفحه."}>
            <div className="flex flex-wrap items-center gap-2">
              {image ? (
                <div className="relative">
                  <img src={previewSrc(image)} alt="تصویر فعلی هیرو" className="h-16 w-28 rounded-lg border border-line object-cover" />
                  <button
                    type="button"
                    onClick={() => setImage("")}
                    title="حذف تصویر (بازگشت به پیش‌فرض)"
                    aria-label="حذف تصویر"
                    className="absolute -left-2 -top-2 grid size-6 place-items-center rounded-full bg-bad text-white shadow-card hover:bg-bad/90"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              ) : (
                <span className="grid h-16 w-28 place-items-center rounded-lg border border-dashed border-line bg-sand text-[11px] text-smoke">
                  <ImageIcon className="size-4 text-smoke/70" />
                </span>
              )}
              <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setPickerOpen(true)}>
                انتخاب تصویر
              </Button>
            </div>
          </Field>'''
new = '''          <Field label="تصویر پس‌زمینه" hint={isCustom ? "برای صفحهٔ دستی، تصویر پیش‌فرض کوهستانی گروه" : "خالی = تصویر پیش‌فرض همین صفحه."}>
            <div className="flex flex-wrap items-center gap-2">
              {image ? (
                <div className="relative">
                  <img src={previewSrc(image)} alt="تصویر فعلی هیرو" className="h-16 w-28 rounded-lg border border-line object-cover" />
                  <button
                    type="button"
                    onClick={() => setImage("")}
                    title="حذف تصویر (بازگشت به پیش‌فرض)"
                    aria-label="حذف تصویر"
                    className="absolute -left-2 -top-2 grid size-6 place-items-center rounded-full bg-bad text-white shadow-card hover:bg-bad/90"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              ) : def.image ? (
                /* تصویر پیش‌فرض صفحه — دیده می‌شود تا وضعیت فعلی هیرو معلوم باشد (خواستهٔ کاربر) */
                <div className="relative">
                  <img src={previewSrc(def.image)} alt="تصویر پیش‌فرض این صفحه" className="h-16 w-28 rounded-lg border border-line object-cover" />
                  <span className="absolute bottom-1 right-1 rounded-full bg-ink/70 px-1.5 py-0.5 text-[9px] font-bold text-white backdrop-blur-sm">
                    پیش‌فرض
                  </span>
                </div>
              ) : (
                <span className="grid h-16 w-28 place-items-center rounded-lg border border-dashed border-line bg-sand text-[11px] text-smoke">
                  <ImageIcon className="size-4 text-smoke/70" />
                </span>
              )}
              <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setPickerOpen(true)}>
                انتخاب تصویر
              </Button>
            </div>
          </Field>
          {/* کادر برداشت هم‌مقیاس هیرو — روی تصویر اثرگذار (انتخابی یا پیش‌فرض) */}
          {effectiveImage ? (
            <div className="pt-1">
              <HeroFocusPicker
                image={effectiveImage}
                frameW={PAGE_HERO_FRAME.w}
                frameH={PAGE_HERO_FRAME.h}
                focus={imageFocus}
                defaultFocus={PAGE_HERO_FOCUS_DEFAULT}
                onChange={setImageFocus}
              />
            </div>
          ) : null}'''
assert src.count(old) == 1, "page-heroes: image field"
src = src.replace(old, new)

# 4) شرط «خالی» در saveRow — imageFocus هم لحاظ شود
old = "    const empty = !item.eyebrow && !item.icon && !item.title && !item.subtitle && !item.image && !item.imageAlt;"
new = "    const empty = !item.eyebrow && !item.icon && !item.title && !item.subtitle && !item.image && !item.imageAlt && !item.imageFocus;"
assert src.count(old) == 1, "page-heroes: empty check"
src = src.replace(old, new)

wr_crlf(P, src)
print("page-heroes.tsx OK")

# ─────────────── B) sections/home.tsx (هیرو صفحه اصلی) ───────────────
P = "/home/z/my-project/src/components/views/admin/sections/home.tsx"
src = rd(P)

# 1) imports
old = 'import { previewSrc } from "@/lib/media-preview";'
new = '''import { previewSrc } from "@/lib/media-preview";
import { HeroFocusPicker } from "@/components/admin/hero-focus-picker";
import { HOME_HERO_FOCUS_DEFAULT, HOME_HERO_FRAME, sanitizeHeroFocus } from "@/lib/hero-crop";
import { HERO_IMG } from "@/lib/images";'''
assert src.count(old) == 1, "home admin: import"
src = src.replace(old, new)

# 2) پیش‌نمایش زنده — اعمال محدودهٔ انتخابی
old = '''      {hero.image ? (
        <img src={previewSrc(hero.image)} alt={hero.imageAlt || "پیش‌نمایش هیرو"} className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <div className="absolute inset-0 bg-forest-tint" />
      )}'''
new = '''      {hero.image ? (
        <img
          src={previewSrc(hero.image)}
          alt={hero.imageAlt || "پیش‌نمایش هیرو"}
          className="absolute inset-0 h-full w-full object-cover"
          style={{ objectPosition: sanitizeHeroFocus(hero.imageFocus, HOME_HERO_FOCUS_DEFAULT) }}
        />
      ) : (
        <div className="absolute inset-0 bg-forest-tint" />
      )}'''
assert src.count(old) == 1, "home admin: preview"
src = src.replace(old, new)

# 3) فیلد تصویر — نمایش پیش‌فرض گروه + کادر برداشت
old = '''          <div className="space-y-1.5">
            <Field label="تصویر پس‌زمینه" hint="از کتابخانه رسانه انتخاب کنید یا با آدرس اضافه کنید.">
              <div className="flex flex-wrap items-center gap-2">
                {hero.image ? (
                  <div className="relative">
                    <img src={previewSrc(hero.image)} alt="تصویر فعلی هیرو" className="h-16 w-28 rounded-lg border border-line object-cover" />
                    <button
                      type="button"
                      onClick={() => set("image", "")}
                      title="حذف تصویر"
                      aria-label="حذف تصویر"
                      className="absolute -left-2 -top-2 grid size-6 place-items-center rounded-full bg-bad text-white shadow-card hover:bg-bad/90"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                ) : (
                  <span className="grid h-16 w-28 place-items-center rounded-lg border border-dashed border-line bg-sand text-[11px] text-smoke">
                    پیش‌فرض گروه
                  </span>
                )}
                <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setPickerOpen(true)}>
                  <ImagePlus className="size-4" />
                  انتخاب تصویر
                </Button>
              </div>
            </Field>
            <TextField label="متن جایگزین تصویر (Alt)" value={hero.imageAlt} onChange={(v) => set("imageAlt", v)} placeholder="توضیح کوتاه تصویر برای موتورهای جستجو" />
          </div>'''
new = '''          <div className="space-y-1.5">
            <Field label="تصویر پس‌زمینه" hint="از کتابخانه رسانه انتخاب کنید یا با آدرس اضافه کنید.">
              <div className="flex flex-wrap items-center gap-2">
                {hero.image ? (
                  <div className="relative">
                    <img src={previewSrc(hero.image)} alt="تصویر فعلی هیرو" className="h-16 w-28 rounded-lg border border-line object-cover" />
                    <button
                      type="button"
                      onClick={() => set("image", "")}
                      title="حذف تصویر"
                      aria-label="حذف تصویر"
                      className="absolute -left-2 -top-2 grid size-6 place-items-center rounded-full bg-bad text-white shadow-card hover:bg-bad/90"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                ) : (
                  /* تصویر پیش‌فرض گروه — همان چیزی که سایت الان نشان می‌دهد (خواستهٔ کاربر) */
                  <div className="relative">
                    <img src={previewSrc(HERO_IMG)} alt="تصویر پیش‌فرض هیرو صفحه اصلی" className="h-16 w-28 rounded-lg border border-line object-cover" />
                    <span className="absolute bottom-1 right-1 rounded-full bg-ink/70 px-1.5 py-0.5 text-[9px] font-bold text-white backdrop-blur-sm">
                      پیش‌فرض گروه
                    </span>
                  </div>
                )}
                <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setPickerOpen(true)}>
                  <ImagePlus className="size-4" />
                  انتخاب تصویر
                </Button>
              </div>
            </Field>
            {/* کادر برداشت هم‌مقیاس هیروی صفحه اصلی — روی تصویر اثرگذار (انتخابی یا پیش‌فرض گروه) */}
            <div className="pt-1">
              <HeroFocusPicker
                image={hero.image || HERO_IMG}
                frameW={HOME_HERO_FRAME.w}
                frameH={HOME_HERO_FRAME.h}
                focus={hero.imageFocus}
                defaultFocus={HOME_HERO_FOCUS_DEFAULT}
                onChange={(v) => set("imageFocus", v)}
              />
            </div>
            <TextField label="متن جایگزین تصویر (Alt)" value={hero.imageAlt} onChange={(v) => set("imageAlt", v)} placeholder="توضیح کوتاه تصویر برای موتورهای جستجو" />
          </div>'''
assert src.count(old) == 1, "home admin: image field"
src = src.replace(old, new)

wr_crlf(P, src)
print("sections/home.tsx OK")
