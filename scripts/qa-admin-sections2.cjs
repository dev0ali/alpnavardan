#!/usr/bin/env node
/** تست بخش‌های پنل ادمین با ref‌های واقعی + چک خطا و اسکرین‌شات وضعیت خطا */
const { execSync } = require("child_process");
function ab(cmd, t = 45000) {
  try {
    return execSync(`agent-browser ${cmd}`, { encoding: "utf8", timeout: t }).trim();
  } catch (e) {
    return "ERR:" + (e.stdout || e.message || "").slice(0, 100);
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ref های دکمه‌های ناوبری پنل از اسنپ‌شات
const sections = [
  ["custom", "e284"],
  ["programs", "e285"],
  ["reports", "e286"],
  ["articles", "e287"],
  ["peaks", "e288"],
  ["tracks", "e289"],
  ["media", "e290"],
  ["users", "e291"],
  ["bookings", "e292"],
  ["docs", "e293"],
  ["comments", "e294"],
  ["messages", "e295"],
  ["notifications", "e296"],
  ["settings", "e297"],
  ["audit", "e298"],
  ["dashboard", "e283"],
];

(async () => {
  for (const [key, ref] of sections) {
    ab("console --clear");
    const click = ab(`click @${ref}`);
    await sleep(2000);
    const cons = ab("console");
    const errs = ab("errors");
    const errLines = cons.split("\n").filter((l) => /\[error\]/i.test(l));
    const pageErrs = errs.split("\n").filter((l) => l.trim() && !l.startsWith("✓"));
    const hasRetry = ab(`get count "text=تلاش دوباره"`) ;
    const bad = errLines.length + pageErrs.length;
    console.log(`${bad ? "!!! " : "OK  "}${key.padEnd(14)} consErr=${errLines.length} pageErr=${pageErrs.length} click=${click.includes("✓") ? "ok" : "FAIL"}`);
    for (const l of [...pageErrs.slice(0, 2), ...errLines.slice(0, 3)]) console.log("     > " + l.slice(0, 200));
    await sleep(150);
  }
})();
