# Project memory — آلپ نوردان تهران (Next.js site)

## Stack / conventions

- Next.js 16.4.5 (App Router, Turbopack), React 19, Tailwind v4, Prisma 6 + SQLite,
  Bun for tests. RTL Persian UI. `db/custom.db` is the local database.
- `src/components/views/` = page views; `src/components/site/` = shared UI;
  `src/app/` = routes/api. Docs: `docs/PRODUCTION.md`, `docs/PHASE2-REPORT.md`.
- Tailwind v4: custom hover utilities need `@utility`, plain CSS in `@layer utilities`
  does not generate `hover:` variants.
- ESLint forbids `setState` inside `useEffect` (`react-hooks/set-state-in-effect`) —
  use derived state instead.
- Tests are NOT to be run against the live production server.
- User communicates in Persian (Farsi).

## Encoding (Persian source files)

- Source files are UTF-8. If Persian shows as mojibake (`ØµØ¨Ø­`, `Ù†Ø§Ù…Ø¹Øª`),
  the file was **double-encoded** (UTF-8 bytes read as CP1252, re-saved as UTF-8).
  Repair with `scripts/fix_mojibake.py <file> --write`.
- The safest correctness check after a repair: compare the file's **ASCII skeleton**
  (all non-ASCII chars stripped) with the pre-repair copy — if identical, only the
  Persian text changed and the code logic is untouched.
- `src/lib/mountain-forecast.ts` used to own every Persian label; day/period
  labels now live in `src/lib/mountain-forecast-shared.ts` (`MF_DAY_FA`,
  `MF_PERIOD_FA`, `mfDayNameFa`) as the single source of truth.

## Weather (mountain-forecast) specifics

- The crawler cache is **in-memory only** (`SH.cache` on globalThis), TTL 4–6h, and
  survives HMR. Clear it with `POST /api/admin/weather-cache`.
- **After ANY change to `mountain-forecast.ts`, fully restart the server.**
  `instrumentation.ts` starts `weather-cron` once at boot and keeps its own stale
  module instance; HMR only refreshes API route chunks. The stale cron keeps
  re-crawling with old code into the shared cache — clearing the cache is NOT
  enough. In dev this showed up as mixed labels (`condFa` correct, `label` mojibake).
- A failed refresh must NOT delete the peak: the cache entry keeps the last-good
  `data` and `getForecast` returns `{ok:true, stale:true}`. Routes accept `r.data`
  and log `stale`. `relabelForecast()` rebuilds `label`/`periodFa` on every read.
- Network errors: 1 retry in `fetchHtml`, 60s negative TTL, raw cause logged as
  `cause=...`. Regression test: `scripts/test-weather-resilience.ts` (bun).
- Current rule: the crawl payload is stored **as-is**; no morning-column merge or
  reconstruction (`src/lib/mf-morning-backup.ts` was removed on purpose).
- Guest provider defaults to Open-Meteo; members get mountain-forecast
  (`audience` in the `weatherDisplay` setting).


## Note on the running server

The server address and run mode (localhost / LAN IP / another machine) change between
sessions and are supplied by the user at the start of each session. Do not persist an
address or a start/stop rule here — keep it in the current conversation only.
