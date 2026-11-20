import { faRangeLabel, faDateParts } from "/home/z/my-project/src/lib/fa";
const cases: [string, string, string][] = [
  ["1-day (end empty)", faRangeLabel("2027-01-08", ""), "۱۸ دی ۱۴۰۵"],
  ["1-day (same date)", faRangeLabel("2027-01-08", "2027-01-08"), "۱۸ دی ۱۴۰۵"],
  ["same month", faRangeLabel("2026-12-13", "2026-12-15T20:00"), "۲۲ تا ۲۴ آذر ۱۴۰۵"],
  ["same month (damavand-s)", faRangeLabel("2026-10-17", "2026-10-21"), "۲۵ تا ۲۹ مهر ۱۴۰۵"],
  ["diff month (user example)", faRangeLabel("2027-01-19", "2027-01-21"), "۲۹ دی تا ۱ بهمن ۱۴۰۵"],
  ["diff year", faRangeLabel("2027-01-19", "2027-03-25"), "۲۹ دی ۱۴۰۵ تا ۵ فروردین ۱۴۰۶"],
  ["bad start", faRangeLabel("", "2027-01-08"), ""],
  ["no args", faRangeLabel(), ""],
];
let fail = 0;
for (const [name, got, want] of cases) {
  const ok = got === want;
  if (!ok) fail++;
  console.log((ok ? "PASS" : "FAIL") + " | " + name + " => " + JSON.stringify(got) + (ok ? "" : " (want " + JSON.stringify(want) + ")"));
}
const card = [
  ["card tochal-night", faDateParts("2027-01-08")?.yearLabel ?? "", "۱۸ دی ۱۴۰۵"],
  ["card sabalan", faDateParts("2026-12-13")?.yearLabel ?? "", "۲۲ آذر ۱۴۰۵"],
] as [string, string, string][];
for (const [name, got, want] of card) {
  const ok = got === want;
  if (!ok) fail++;
  console.log((ok ? "PASS" : "FAIL") + " | " + name + " => " + JSON.stringify(got) + (ok ? "" : " (want " + JSON.stringify(want) + ")"));
}
process.exit(fail ? 1 : 0);
