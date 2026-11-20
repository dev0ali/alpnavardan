#!/usr/bin/env python3
"""جدا کردن بصری باکس‌های خلاصه از کارت آب و هوا در تب «هواشناسی دقیق کوهستان».

تغییرات (درخواست کاربر — فقط ظاهری، نه دیتا):
1) WeatherSection: تب عمومی کارت خودش را می‌سازد؛ تب دقیق کامل به PreciseWeather واگذار می‌شود.
2) PreciseWeather (حالت داده): دو SummaryNote از داخل کارت بیرون می‌آیند —
   باکس‌های مستقل بالای کارت، هم‌عرضِ کارت، با فاصله (space-y-4) از آن.
   نوار lake-tint که آن‌ها را به کارت می‌چسباند حذف می‌شود.
3) حالت‌های قفل/لودینگ/خطای PreciseWeather: هرکدام داخل همان کارت سفید می‌مانند.

فایل CRLF است — با newline='' و join('\\r\\n') ویرایش می‌شود.
"""
PATH = "src/components/site/weather-panel.tsx"

with open(PATH, encoding="utf-8", newline="") as f:
    content = f.read()

assert "\r\n" in content, "expected CRLF file"
NL = "\r\n"
lines = content.split(NL)

def find_one(pred, desc):
    hits = [i for i, l in enumerate(lines) if pred(l)]
    assert len(hits) == 1, f"{desc}: expected 1 hit, got {len(hits)}"
    return hits[0]

CARD = "overflow-hidden rounded-3xl bg-card shadow-xl ring-1 ring-line"

edits = []  # (start_idx, end_idx_exclusive, replacement_lines)

# ── 1) حالت قفل: wrap در کارت ──────────────────────────────────────────
i = find_one(lambda l: l == '      <div className="text-center py-12 px-4">', "lock inner div")
close = next(k for k in range(i + 1, len(lines)) if lines[k] == "      </div>") # اولین </div> بعد از i
assert close > i
inner = lines[i : close]
inner[0] = "  " + inner[0]
inner = [("  " + l if l.strip() else l) for l in inner]
rep = (
    [f'      <div className="{CARD}">']
    + inner
    + ["        </div>", "      </div>"]
)
edits.append((i, close + 1, rep))

# ── 2) حالت لودینگ: wrap در کارت ───────────────────────────────────────
i = find_one(lambda l: l.startswith('      <div className="space-y-2 p-5" aria-label="در حال دریافت'), "loading inner div")
close = next(k for k in range(i + 1, len(lines)) if lines[k] == "      </div>")
inner = lines[i : close]
inner[0] = "  " + inner[0]
inner = [("  " + l if l.strip() else l) for l in inner]
rep = (
    [f'      <div className="{CARD}">']
    + inner
    + ["        </div>", "      </div>"]
)
edits.append((i, close + 1, rep))

# ── 3) حالت خطا: wrap در کارت ──────────────────────────────────────────
i = find_one(lambda l: l == '      <div className="text-center py-10 px-5">', "error inner div")
close = next(k for k in range(i + 1, len(lines)) if lines[k] == "      </div>")
inner = lines[i : close]
inner[0] = "  " + inner[0]
inner = [("  " + l if l.strip() else l) for l in inner]
rep = (
    [f'      <div className="{CARD}">']
    + inner
    + ["        </div>", "      </div>"]
)
edits.append((i, close + 1, rep))

# ── 4) return داده: خلاصه‌ها بیرون کارت + هم‌عرض ───────────────────────
i = find_one(lambda l: "خلاصه‌های «روزهای ۱–۳»" in l, "data-return comment")
start = i - 2  # '  return (' + '    <div>'
assert lines[start] == "  return (" and lines[start + 1] == "    <div>", (
    f"unexpected data-return anchor: {lines[start]!r} / {lines[start+1]!r}"
)
ft = find_one(lambda l: l.strip() == "<ForecastTable forecast={data} name={name} />", "ForecastTable")
end = ft + 4  # شامل '</div>' و '  );'
assert lines[end - 1] == "  );", f"expected '  );' at {end-1}, got {lines[end-1]!r}"
rep = [
    "  return (",
    '    <div className="space-y-4">',
    "      {/* خلاصه‌های «روزهای ۱–۳» و «روزهای ۴–۶» — از همان یک فچِ منبع، ترجمه‌شده سمت سرور؛",
    "          باکس‌های مستقلِ بالای کارت، هم‌عرضِ خود کارت آب و هوا و جدا از آن (درخواست کاربر) */}",
    "      {data.summaries?.short || data.summaries?.long ? (",
    '        <div className="space-y-2.5">',
    "          {data.summaries.short ? (",
    "            <SummaryNote",
    "              title={summaryRangeTitleFa(data.days, 0, 2)}",
    "              text={data.summaries.shortFa ?? data.summaries.short}",
    "              auto={googleAuto}",
    "            />",
    "          ) : null}",
    "          {data.summaries.long ? (",
    "            <SummaryNote",
    "              title={summaryRangeTitleFa(data.days, 3, 5)}",
    "              text={data.summaries.longFa ?? data.summaries.long}",
    "              auto={googleAuto}",
    "            />",
    "          ) : null}",
    "        </div>",
    "      ) : null}",
    f'      <div className="{CARD}">',
    "        <ForecastTable forecast={data} name={name} />",
    "        <ForecastFooter forecast={data} />",
    "      </div>",
    "    </div>",
    "  );",
]
edits.append((start, end, rep))

# ── 5) weatherBody: کارت فقط برای تب عمومی ─────────────────────────────
i = find_one(lambda l: l == "  const weatherBody =", "weatherBody start")
close = next(k for k in range(i + 1, len(lines)) if lines[k] == "    );")
rep = [
    "  const weatherBody =",
    '    active === "general" ? (',
    f'      <div className="{CARD}">',
    '        <div className="p-5">',
    "          {generalMf ? (",
    "            <MfGeneralBox context={context} name={peakName} />",
    "          ) : (",
    "            <GeneralWeather name={peakName} provider={weatherApiProvider(effective)} />",
    "          )}",
    "        </div>",
    "      </div>",
    "    ) : (",
    "      <PreciseWeather context={context} name={peakName} />",
    "    );",
]
edits.append((i, close + 1, rep))

# ── 6) حذف کارت تکراری انتهای WeatherSection ───────────────────────────
i = find_one(lambda l: "کارت واحد" in l and "/*" in l, "final card comment")
assert lines[i + 1].startswith(f'      <div className="{CARD}">'), "final card div mismatch"
assert lines[i + 2] == "        {weatherBody}", "final card body mismatch"
assert lines[i + 3] == "      </div>", "final card close mismatch"
rep = [
    "      {/* کارت آب و هوا — تب عمومی؛ تب دقیق خلاصه‌ها را بیرون از کارت و هم‌عرضِ آن می‌چیند */}",
    "      {weatherBody}",
]
edits.append((i, i + 4, rep))

# ── اعمال از پایین به بالا ─────────────────────────────────────────────
edits.sort(key=lambda e: e[0], reverse=True)
for start, end, rep in edits:
    lines[start:end] = rep

out = NL.join(lines)
with open(PATH, "w", encoding="utf-8", newline="") as f:
    f.write(out)

# راستی‌آزمایی
assert out.count("bg-lake-tint/50 p-4 sm:p-5") == 0, "lake-tint band still present!"
assert out.count('"' + CARD + '"') == 6, f"card class count = {out.count(CARD)} (expected 6)"
print("OK — 6 edits applied")
