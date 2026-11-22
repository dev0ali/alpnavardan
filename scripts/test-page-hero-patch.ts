/**
 * تست منطق وصلهٔ هیرو (applyPageHeroPatch / normalizePageHeroPatch / parse roundtrip)
 * اجرا: npx tsx scripts/test-page-hero-patch.ts
 */
import {
  applyPageHeroPatch,
  normalizePageHeroPatch,
  parsePageHeroes,
  serializePageHeroesMap,
  type PageHeroItem,
} from "../src/lib/site-settings";

let failed = 0;
const check = (name: string, cond: boolean, extra?: unknown) => {
  if (cond) console.log(`✓ ${name}`);
  else {
    failed += 1;
    console.error(`✗ ${name}`, extra ?? "");
  }
};

// ۱) پچ صفحهٔ contact نباید هیروی صفحات دیگر را پاک کند
const stored = serializePageHeroesMap({
  about: { eyebrow: "درباره ما", icon: "info", title: "عنوان سفارشی", subtitle: "", image: "/uploads/a.jpg", imageAlt: "", imageFocus: "50% 30%" },
  contact: { eyebrow: "", icon: "", title: "", subtitle: "", image: "/uploads/old.jpg", imageAlt: "", imageFocus: "40% 60%" },
});
const patch = normalizePageHeroPatch({ page: "contact", image: "/uploads/media/2026-11/mountain-training-team.jpg", imageAlt: "تیم", imageFocus: "50% 50%" });
check("normalize valid patch", patch !== null);
const next = applyPageHeroPatch(stored, patch!);
const parsed = parsePageHeroes(next);
check("about entry preserved", parsed.about?.title === "عنوان سفارشی" && parsed.about.image === "/uploads/a.jpg", parsed.about);
check("contact image replaced", parsed.contact?.image === "/uploads/media/2026-11/mountain-training-team.jpg");
check("contact focus replaced", parsed.contact?.imageFocus === "50% 50%");
check("contact alt replaced", parsed.contact?.imageAlt === "تیم");

// ۲) state کهنهٔ خالی کلاینت — پچ خالی نباید ورودی‌های دیگر را پاک کند
const patch2 = normalizePageHeroPatch({ page: "contact", image: "", imageAlt: "", imageFocus: "" });
const next2 = applyPageHeroPatch(next, patch2!);
const parsed2 = parsePageHeroes(next2);
check("empty patch removes only contact", parsed2.about !== undefined && parsed2.contact === undefined, Object.keys(parsed2));

// ۳) remove flag
const next3 = applyPageHeroPatch(next, { page: "custom:abc", remove: true, image: "", imageAlt: "", imageFocus: "" });
check("remove unknown custom key keeps others", parsePageHeroes(next3).about !== undefined);
const next4 = applyPageHeroPatch(next, { page: "about", remove: true, image: "", imageAlt: "", imageFocus: "" });
check("remove about deletes entry", parsePageHeroes(next4).about === undefined);

// ۴) ورودی نامعتبر
check("invalid page key rejected", normalizePageHeroPatch({ page: "x;y", image: "" }) === null);
check("js: url rejected", normalizePageHeroPatch({ page: "contact", image: "javascript:alert(1)" }) === null);
check("missing page rejected", normalizePageHeroPatch({ image: "/a.jpg" }) === null);
check("relative url ok", normalizePageHeroPatch({ page: "contact", image: "/uploads/x.jpg" }) !== null);
check("https url ok", normalizePageHeroPatch({ page: "contact", image: "https://cdn.example.com/x.jpg" }) !== null);

// ۵) پچ روی مقدار ذخیره‌شدهٔ خراب/خالی
const next5 = applyPageHeroPatch("", { page: "contact", image: "/uploads/x.jpg", imageAlt: "", imageFocus: "" });
check("patch on empty stored", parsePageHeroes(next5).contact?.image === "/uploads/x.jpg");
const next6 = applyPageHeroPatch("not-json{{{", { page: "contact", image: "/uploads/x.jpg", imageAlt: "", imageFocus: "" });
check("patch on corrupt stored", parsePageHeroes(next6).contact?.image === "/uploads/x.jpg");

// ۶) roundtrip قالب آرایه
const item: PageHeroItem = { eyebrow: "e", icon: "mountain", title: "t", subtitle: "s", image: "/uploads/x.jpg", imageAlt: "a", imageFocus: "10% 20%" };
const rt = parsePageHeroes(serializePageHeroesMap({ contact: item }));
check("serialize/parse roundtrip", JSON.stringify(rt.contact) === JSON.stringify(item), rt.contact);

console.log(failed === 0 ? "\nALL PASSED" : `\n${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
