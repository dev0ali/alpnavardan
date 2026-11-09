#!/usr/bin/env node
/**
 * QA مرورگری همه مسیرهای عمومی سایت:
 * بازدید از هر مسیر، جمع‌آوری خطاهای کنسول/صفحه و کد وضعیت.
 * فقط خواندنی است — هیچ کلیک/تغییری انجام نمی‌دهد.
 */
const { execSync } = require("child_process");

const BASE = "http://localhost:3000";
const routes = process.argv.slice(2).length
  ? process.argv.slice(2)
  : ["/", "/programs", "/calendar", "/peaks", "/reports", "/articles", "/gallery", "/about", "/contact", "/terms", "/privacy", "/profile", "/notifications", "/favorites", "/sitemap-page-not-real", "/totally-fake-route-404"];

function ab(cmd) {
  try {
    return execSync(`agent-browser ${cmd}`, { encoding: "utf8", timeout: 60000 }).trim();
  } catch (e) {
    return (e.stdout || "") + "|ERR:" + (e.message || "").slice(0, 120);
  }
}

(async () => {
  // slugs واقعی از API
  const slugs = {};
  for (const kind of ["programs", "articles", "reports", "peaks"]) {
    try {
      const res = await fetch(`${BASE}/api/${kind}`);
      const d = await res.json();
      const arr = d.items || d.programs || d.articles || d.reports || d.peaks || [];
      if (arr.length) slugs[kind] = arr[0].slug;
    } catch {}
  }
  const detailRoutes = [];
  if (slugs.programs) detailRoutes.push(`/programs/${slugs.programs}`);
  if (slugs.articles) detailRoutes.push(`/articles/${slugs.articles}`);
  if (slugs.reports) detailRoutes.push(`/reports/${slugs.reports}`);
  if (slugs.peaks) detailRoutes.push(`/peaks/${slugs.peaks}`);
  console.log("detail routes:", detailRoutes.join(" "));

  const all = [...routes, ...detailRoutes];
  const report = [];
  for (const r of all) {
    ab(`open ${BASE}${r}`);
    ab("wait --load networkidle");
    await new Promise((res) => setTimeout(res, 700));
    ab("errors --clear"); // consume
    const errs = ab("errors");
    const cons = ab("console");
    const title = ab("get title");
    const errLines = errs.split("\n").filter((l) => l.trim() && !l.startsWith("✓"));
    const consErrors = cons.split("\n").filter((l) => /error/i.test(l) && !/✓/.test(l));
    const flag = errLines.length || consErrors.length ? "!!! " : "OK  ";
    report.push({ route: r, errCount: errLines.length, consCount: consErrors.length, title });
    console.log(`${flag}${r}  pageErrors=${errLines.length} consoleErrors=${consErrors.length}  title="${title.slice(0, 60)}"`);
    for (const l of [...errLines.slice(0, 3), ...consErrors.slice(0, 3)]) console.log("      > " + l.slice(0, 160));
  }
  console.log("\n=== SUMMARY ===");
  console.log("total routes:", all.length, "| with errors:", report.filter((x) => x.errCount || x.consCount).length);
})();
