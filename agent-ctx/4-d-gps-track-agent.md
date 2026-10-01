# Task 4-d — Real GPS Tracks (GPX/KML/KMZ): parser, APIs, renderer, admin CMS

Agent: gps-track agent (Task ID 4-d)
Date: 2026-09-30

## What was built

### 1. `src/lib/gpx.ts` (NEW — server-safe, no DOM)
- `parseTrackFile(name, buffer)`: type detection by extension + content sniffing (PK zip magic → kmz, `<gpx` → gpx, `<kml` → kml). KMZ unzipped with `fflate.unzipSync` (first non-`__MACOSX` `.kml` entry). XML parsed with `fast-xml-parser` (`ignoreAttributes:false`, `@_lat/@_lon` attrs, trim, no value coercion).
  - GPX: `trk→trkseg→trkpt` (+`ele`,`time`); `rte→rtept` fallback when no track segment; `wpt` → waypoints (name/ele).
  - KML: recursive walk over Document/Folder collecting Placemarks; `LineString.coordinates` (lon,lat[,alt] tuples), `gx:Track/gx:coord`, `Point.coordinates`; single-point placemarks (beyond the first) become waypoints.
  - Output `{ points:{lat,lng,ele?,t?}[], waypoints:{lat,lng,name,type?,ele?}[], fileType }`; Persian Errors: «فایل مسیر قابل خواندن نیست…» / «فرمت فایل پشتیبانی نمی‌شود…».
- `computeStats(points)`: haversine cumulative meters; distanceKm (2 dec); min/max/start/end elevation; gain/loss; durationMin from first/last `<time>` when ≥2 stamped points (else 0); pointsCount.
- `simplify(points, max=1200)`: stride thinning, first/last preserved.

### 2. `src/app/api/admin/tracks/route.ts` (NEW; guard() 401 everywhere)
- `GET` list ordered createdAt desc, **strips pointsJson/waypointsJson** (`{items,total}`); `GET ?id=` single → full item **with parsed `points`** (powers the editor mini-preview) + parsed `waypoints`.
- `POST multipart`: `file`+`name`(+description/peakName) → parse → stats → simplify → saves original to `public/uploads/tracks/<YYYY-MM>/<sanitized-basename>.<ext>` (mkdir recursive; basename sanitized to `[a-z0-9._-]`), creates row (color/width/opacity defaults, waypointsJson = file waypoints), logs audit («مسیر»). Invalid file → Persian 400. Response item excludes heavy JSON, includes parsed waypoints.
- `PUT ?id=`: name (required non-empty), description/peakName/programSlug/reportSlug, color (`#rrggbb` validated), width clamped 2–8, opacity clamped 0.3–1, published/featured, and `waypoints` array → server stringifies into waypointsJson (names defaulted, lat/lng numeric).
- `DELETE ?id=`: deletes row, best-effort `unlink` of the stored file (only for URLs under `/uploads/tracks/`), audit detail notes whether the file was removed. Returns `{ok, fileRemoved}`.

### 3. `src/app/api/tracks/[id]/route.ts` (NEW — public)
- GET published track by id → flat `track` object with parsed `points` + `waypoints` (no JSON strings). Missing/unpublished → 404 «مسیر یافت نشد یا منتشر نشده است.»

### 4. `src/components/site/track-view.tsx` (NEW — "use client", dependency-free)
- `<TrackView track>`: responsive figure card.
  - **Map SVG** (viewBox 640×400, PAD 44): uniform-scale projection of the file's own lat/lng bounds (north up, centered), land gradient via `--map-land-1/2` + dashed graticule `--chart-grid` (same visual language as gps-track.tsx); polyline `stroke=track.color`, `strokeWidth=track.width*1.4`, `strokeOpacity=track.opacity`; START = green dot + «شروع»; FINISH = pole+flag + «پایان»; waypoints = small circles with native `<title>` tooltips «name (type)»; compass «ش» + dynamic scale bar (nice 0.5/1/2/5… km rounded at mid-latitude).
  - **Elevation profile SVG** (640×235): X = cumulative haversine km (LTR: شروع left), Y = elevation m with 250/500/1000 m grid, area gradient + forest-ink line, Persian axis labels + quarter-mark km ticks.
  - **Hover sync**: shared `hoveredIndex`; pointermove over profile → nearest point by binary search on cumulative km → gold cursor line+dot on profile AND gold ring marker on map + floating tooltip chip «ارتفاع: X متر — فاصله: Y کیلومتر» (Persian digits, ٫ decimal separator).
  - Stats chips (مسافت/حداقل/حداکثر/صعود/فرود/زمان تقریبی — duration chip hidden when 0), description line, footer with pointsCount + original filename + plain `<a download>` «دانلود فایل GPS».
- Geometry extracted to module-level `computeGeo()` inside a trivial useMemo (React-compiler lint clean); 1200 points is trivial work.

### 5. Public page wiring (minimal diffs)
- `program-detail.tsx`: new `RealTrackSection` (useQuery `/api/tracks/<trackSlug>`, retry:false, null on error) rendered in `Main` **above** the synthetic «مسیر GPS و پروفایل ارتفاع» section, titled «مسیر واقعی برنامه»; 404 → silently skipped, synthetic fallback stays.
- `report-detail.tsx`: `ReportRealTrack` «مسیر ثبت‌شده گزارش» between gallery and route-stats; same silent-skip pattern.

### 6. Admin UI
- `sections/tracks.tsx` (stub replaced): card grid list (color dot, name, file badge, منتشر شده/پیش‌نویس, distance/gain/points/min–max chips, peakName/programSlug/reportSlug badges, published Switch → PUT, «دانلود فایل اصلی», edit, DeleteButton confirm); **Upload dialog** (file input .gpx/.kml/.kmz → native fetch multipart with `x-admin-key`, 401 handling → parsed preview panel: نقاط/مسافت/صعود/حداکثر ارتفاع → metadata fields (نام/قله/رنگ swatches قرمز #d9364c آبی #2563eb سبز #16a34a نارنجی #ea580c بنفش #7c3aed/ضخامت 2–8/شفافیت slider 0.3–1/توضیحات) → PUT → toasts); **Edit dialog** (same stats panel + metadata + mini SVG polyline preview via `GET /api/admin/tracks?id=` + **waypoint manager**: rows name/type-Select/readonly lat/lng/ele, per-row «تعیین به‌عنوان شروع/پایان» buttons, delete, add-point via lat/lng inputs, save PUTs full waypoints array).
- Exports `TrackLinkSelect` (id-keyed Select with «— بدون مسیر» sentinel) used by:
  - `sections/programs.tsx`: one field at top of «مسیر روزشمار» card, bound to `program.trackSlug`, flows through existing `...f` save payload.
  - `sections/reports.tsx`: same field in «اطلاعات سفر», bound to `report.trackSlug`.
- Required whitelist additions (pickData would otherwise drop the field): `trackSlug: "string"` in SPEC of `api/admin/programs/route.ts` + `api/admin/reports/route.ts`; `trackSlug?: string` added to `Program`/`Report` in `lib/types.ts`.

## E2E evidence
- Synthetic GPX (40 pts, lat≈35.7/lng≈51.4, ele 1800→4200, 20-min `<time>` stamps, 2 wpt) → `POST /api/admin/tracks` → `ok:true`, distanceKm 6.05, elevationGain 2400, durationMin 780, pointsCount 40, fileUrl `/uploads/tracks/2026-09/test-track.gpx` (HTTP 200, 4671 B), waypoints parsed (مبدأ، پناهگاه).
- `GET /api/tracks/<id>` → 40 points + 2 waypoints; bad id → 404.
- PUT program damavand-south (id cmui57xwf0000nbkouq9rfx9u) `trackSlug=<trackId>` → merge PUT kept itinerary (5) + departureTime «۰۵:۰۰» intact; public API reflects trackSlug.
- `/programs/damavand-south` in agent-browser: «مسیر واقعی برنامه» section rendered above «مسیر GPS و پروفایل ارتفاع»; DOM asserts: map polyline ✓, profile path ✓, download link ✓; hover dispatched → tooltip chip «ارتفاع: ۳٬۳۳۶ متر — فاصله: ۳٫۶ کیلومتر» + gold marker on map; screenshots `qa-shots/4d/real-track-{section,hover,viewport}.png`; console 0 errors.
- Revert PUT trackSlug:"" → section gone (silent), synthetic fallback intact.
- Admin UI: list shows card; edit dialog (preview + both waypoints); type change via «تعیین به‌عنوان شروع» → save → API shows `مبدأ type=شروع` persisted; published Switch toggle false→true persisted (API-confirmed both ways); KML upload via UI dialog (9 pts, gain ۱۴۰۰ متر toast, KML badge, green swatch #16a34a saved); delete via confirm dialog ×2 → 0 tracks left, files unlinked (uploads/tracks/2026-09 empty); audit log shows مسیر create/update/delete with «(فایل حذف شد)».
- `bun run lint`: **0 errors** (benign `no-page-custom-font` warning in layout.tsx only — pre-existing).
- No leftover test rows; damavand-south restored to `trackSlug:""`.

## Risks / notes
- File writes go to `public/uploads/tracks/…` at runtime — fine in dev; for production `next start` uploads should move to object storage/CDN (same caveat as the media gallery).
- `GET /api/admin/tracks?id=` returns the full parsed point list for the editor preview — intentionally only for the single-item fetch; the list endpoint stays light.
- Program/Report `trackSlug` stores the Track **id** (admin Select uses id as value); the naming follows the existing schema column.
- The elevation profile falls back to `startElevation` for points without `ele` (KML without altitudes) — profile renders a flat line rather than hiding.
- TrackLinkSelect caches under `["admin-tracks"]` — newly uploaded tracks appear in program/report editors after refetch (react-query dedupes with the tracks section).
