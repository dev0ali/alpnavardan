import { NextRequest, NextResponse } from "next/server";
import { mkdir, unlink, writeFile, access, rename as fsRename } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { guard, apiErr, dbError, parseJson } from "@/lib/admin-helpers";
import { logAudit } from "@/lib/audit";
import { computeStats, elevationProfile, parseTrackFile, simplify, type TrackPoint, type TrackWaypoint } from "@/lib/gpx";
import { finglishFileBase } from "@/lib/filename";
import { relFromUploadUrl, uploadDiskPath, UPLOADS_ROOT } from "@/lib/media-thumbs";
import type { ParkingLocation } from "@/lib/types";

export const dynamic = "force-dynamic";

const VALID_TYPES = new Set(["gpx", "kml", "kmz"]);
const TRACK_DIR = "uploads/tracks";

type Row = Record<string, unknown>;

/** Row → API shape without the heavy JSON payloads (stats + links only). */
function stripHeavy(row: Row): Row {
  const { pointsJson: _p, waypointsJson: _w, parkingLocationJson: _pk, ...rest } = row;
  return rest;
}

function withWaypoints(row: Row): Row {
  const pk = parseJson<ParkingLocation | null>(row.parkingLocationJson, null);
  return {
    ...stripHeavy(row),
    waypoints: parseJson<TrackWaypoint[]>(row.waypointsJson, []),
    parkingLocation: pk && typeof pk.lat === "number" && typeof pk.lng === "number" ? pk : null,
  };
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

/** نام پایهٔ امن برای ذخیره — فینگلیش (پچ ۲۰۲۶-۱۱-۰۸): حروف فارسی حرف‌به‌حرف
 *  به لاتین برگردانده می‌شوند و هر نویسهٔ غیر انگلیسی حذف می‌شود. */
function safeBaseName(original: string): string {
  return finglishFileBase(original, "track", 60);
}

/** Absolute filesystem path for a stored fileUrl (best-effort unlink support). */
function fsPathForUrl(fileUrl: string): string | null {
  if (!fileUrl.startsWith(`/${TRACK_DIR}/`)) return null;
  const rel = relFromUploadUrl(fileUrl);
  return rel ? uploadDiskPath(rel) : null;
}

/** آیا فایل اصلی این مسیر روی دیسک هست؟ — برای نشان دادن هشدار ۴۰۴ در پنل (پچ ۲۰۲۶-۱۱-۰۸). */
async function fileExistsFor(fileUrl: string): Promise<boolean> {
  const p = fsPathForUrl(fileUrl);
  if (!p) return false;
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

/** GET /api/admin/tracks            → list (heavy payloads stripped)
 *  GET /api/admin/tracks?id=<id>   → single track incl. parsed points (editor preview) */
export async function GET(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;

  const id = req.nextUrl.searchParams.get("id");
  if (id) {
    try {
      const row = await db.track.findUnique({ where: { id } });
      if (!row) return apiErr("مسیر مورد نظر یافت نشد.", 404);
      return NextResponse.json({
        ok: true,
        item: {
          ...withWaypoints(row),
          points: parseJson<TrackPoint[]>(row.pointsJson, []),
        },
      });
    } catch (e) {
      return dbError(e);
    }
  }

  try {
    const rows = await db.track.findMany({ orderBy: { createdAt: "desc" } });
    const items = await Promise.all(
      rows.map(async (row) => ({
        ...stripHeavy(row),
        // پروفایلِ ارتفاعِ نمونه‌شده — برای نمودارِ کوچکِ کارتِ مسیر در پنل.
        // از همان pointsJson نمودارِ نقشه ساخته می‌شود، پس با آن هم‌خوان است؛
        // با هر بارگذاری/ویرایشِ GPX هم خودکار تازه می‌شود.
        profile: elevationProfile(parseJson<TrackPoint[]>(row.pointsJson, [])),
        hasParkingLocation: (row.parkingLocationJson ?? "{}") !== "{}",
        fileExists: await fileExistsFor(row.fileUrl),
      }))
    );
    return NextResponse.json({ items, total: rows.length });
  } catch (e) {
    return dbError(e);
  }
}

/** POST multipart/form-data — file + name (+ optional description/peakName).
 *  Parses + computes stats + simplifies server-side, stores the original file
 *  under public/uploads/tracks/<YYYY-MM>/ and creates the DB row. */
export async function POST(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return apiErr("بدنه درخواست باید multipart/form-data باشد.");
  }

  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return apiErr("فایل مسیر (GPX/KML/KMZ) الزامی است.");
  }
  const name = String(form.get("name") ?? "").trim();
  if (!name) return apiErr("نام مسیر الزامی است.");

  const description = String(form.get("description") ?? "").trim();
  const peakName = String(form.get("peakName") ?? "").trim();

  let parsed: ReturnType<typeof parseTrackFile>;
  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    parsed = parseTrackFile(file.name, buffer);

    // Store the original file — public/uploads/tracks/<YYYY-MM>/<sanitized>.<ext>
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const dir = path.join(UPLOADS_ROOT, "tracks", ym);
    await mkdir(dir, { recursive: true });
    const base = safeBaseName(file.name);
    const ext = parsed.fileType;
    // نام یکتا — هم دیسک، هم ردیف‌های موجود (پسوند -2، -3… مثل رسانه‌ها) تا
    // آپلود هم‌نام، فایل مسیر قبلی را بازنویسی نکند.
    let fileName = `${base}.${ext}`;
    for (let n = 2; ; n++) {
      if (n > 999) {
        fileName = `${base}-${Date.now().toString(36)}.${ext}`;
        break;
      }
      let taken = false;
      try { await access(path.join(dir, fileName)); taken = true; } catch { taken = false; }
      if (!taken && (await db.track.findFirst({ where: { fileUrl: `/${TRACK_DIR}/${ym}/${fileName}` }, select: { id: true } })) === null) break;
      fileName = `${base}-${n}.${ext}`;
    }
    const fileUrl = `/${TRACK_DIR}/${ym}/${fileName}`;
    await writeFile(path.join(dir, fileName), buffer);

    const stats = computeStats(parsed.points);
    const simplified = simplify(parsed.points);

    const row = await db.track.create({
      data: {
        name,
        description,
        peakName,
        color: "#d9364c",
        width: 4,
        opacity: 0.9,
        distanceKm: stats.distanceKm,
        minElevation: stats.minElevation,
        maxElevation: stats.maxElevation,
        elevationGain: stats.elevationGain,
        elevationLoss: stats.elevationLoss,
        startElevation: stats.startElevation,
        endElevation: stats.endElevation,
        durationMin: stats.durationMin,
        distanceToSummitKm: stats.distanceToSummitKm,
        returnDistanceKm: stats.returnDistanceKm,
        summitElevation: stats.summitElevation,
        elevationFromStart: stats.elevationFromStart,
        pointsCount: stats.pointsCount,
        pointsJson: JSON.stringify(simplified),
        waypointsJson: JSON.stringify(parsed.waypoints ?? []),
        // نام ذخیره‌شده = نام امن فینگلیش (نام اصلی با حروف غیر انگلیسی ذخیره نمی‌شود)
        originalName: fileName,
        fileType: ext,
        fileUrl,
        published: true,
        featured: false,
      },
    });

    await logAudit("مدیر", "create", "مسیر", row.id, `«${name}» — ${fileName}`);
    return NextResponse.json({ ok: true, item: withWaypoints(row) });
  } catch (e) {
    if (e instanceof Error && /فایل|فرمت/.test(e.message)) return apiErr(e.message, 400);
    console.error("[admin-tracks]", e);
    return apiErr("ذخیره‌سازی مسیر انجام نشد.", 500);
  }
}

/** PUT ?id= — metadata edits (name, description, color, width, opacity,
 *  published, featured, peakName, programSlug, reportSlug, waypoints[]). */
export async function PUT(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;

  const id = req.nextUrl.searchParams.get("id");
  if (!id) return apiErr("شناسه مسیر الزامی است.");
  const body = (await req.json().catch(() => null)) as Row | null;
  if (!body) return apiErr("بدنه درخواست نامعتبر است.");

  const data: Row = {};
  if ("name" in body) {
    const name = String(body.name ?? "").trim();
    if (!name) return apiErr("نام مسیر نمی‌تواند خالی باشد.");
    data.name = name;
  }
  for (const key of ["description", "peakName", "programSlug", "reportSlug"] as const) {
    if (key in body) data[key] = String(body[key] ?? "").trim();
  }
  if ("color" in body) {
    const color = String(body.color ?? "").trim();
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) return apiErr("رنگ مسیر نامعتبر است.");
    data.color = color;
  }
  if ("width" in body) data.width = clamp(Math.round(Number(body.width) || 4), 2, 8);
  if ("opacity" in body) data.opacity = clamp(Number(body.opacity) || 0.9, 0.3, 1);
  if ("published" in body) data.published = Boolean(body.published);
  if ("featured" in body) data.featured = Boolean(body.featured);
  // آمار قابل ویرایش — پیش‌فرض‌ها از computeStats؛ مدیر می‌تواند دستی تصحیح کند
  if ("distanceToSummitKm" in body) {
    const v = Number(body.distanceToSummitKm);
    data.distanceToSummitKm = Number.isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : 0;
  }
  if ("returnDistanceKm" in body) {
    const v = Number(body.returnDistanceKm);
    data.returnDistanceKm = Number.isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : 0;
  }
  if ("summitElevation" in body) {
    const v = Number(body.summitElevation);
    data.summitElevation = Number.isFinite(v) ? Math.round(v) : 0;
  }
  if ("elevationFromStart" in body) {
    const v = Number(body.elevationFromStart);
    data.elevationFromStart = Number.isFinite(v) ? Math.round(v) : 0;
  }
  // Client sends the edited vertex array (trimmed/extended/repaired in the
  // map tab) — sanitize, recompute the base stats from the new geometry and
  // store simplified. Manually-tuned summit fields are left untouched.
  if ("points" in body) {
    const raw = Array.isArray(body.points) ? body.points : [];
    const clean: TrackPoint[] = [];
    for (const p of raw) {
      const q = p as Record<string, unknown>;
      if (!q || typeof q !== "object") continue;
      const lat = Number(q.lat);
      const lng = Number(q.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) continue;
      const pt: TrackPoint = { lat, lng };
      const ele = Number(q.ele);
      if (q.ele !== undefined && q.ele !== null && q.ele !== "" && Number.isFinite(ele)) {
        pt.ele = Math.round(ele * 10) / 10;
      }
      if (typeof q.t === "string" && q.t) pt.t = q.t.slice(0, 32);
      clean.push(pt);
    }
    if (clean.length < 2) return apiErr("مسیر باید حداقل ۲ نقطه داشته باشد.");
    const stats = computeStats(clean);
    Object.assign(data, {
      pointsJson: JSON.stringify(simplify(clean)),
      distanceKm: stats.distanceKm,
      minElevation: stats.minElevation,
      maxElevation: stats.maxElevation,
      elevationGain: stats.elevationGain,
      elevationLoss: stats.elevationLoss,
      startElevation: stats.startElevation,
      endElevation: stats.endElevation,
      durationMin: stats.durationMin,
      pointsCount: stats.pointsCount,
    });
  }
  // Client sends the full waypoint array — server stringifies.
  if ("waypoints" in body) {
    const wps = Array.isArray(body.waypoints) ? body.waypoints : [];
    data.waypointsJson = JSON.stringify(
      wps.map((w) => {
        const wp = w as Record<string, unknown>;
        const out: Record<string, unknown> = {
          lat: Number(wp.lat) || 0,
          lng: Number(wp.lng) || 0,
          name: String(wp.name ?? "").trim() || "نقطه",
        };
        if (wp.type) out.type = String(wp.type);
        if (wp.ele !== undefined && wp.ele !== null && Number.isFinite(Number(wp.ele))) out.ele = Number(wp.ele);
        // متن اختیاری بالای نشانگر روی نقشه
        const label = String(wp.label ?? "").trim();
        if (label) out.label = label.slice(0, 80);
        return out;
      })
    );
  }
  // Client sends/updates parking location (lat/lng + optional name/ele) — required, cannot be cleared.
  if ("parkingLocation" in body) {
    const raw = body.parkingLocation;
    if (raw === null) {
      return apiErr("مختصات محل پارک خودرو الزامی است — ابتدا آن را در تب «ناوبری مقصد» ثبت کنید.");
    } else if (raw && typeof raw === "object") {
      const q = raw as Record<string, unknown>;
      const lat = Number(q.lat);
      const lng = Number(q.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
        return apiErr("مختصات محل پارک خودرو نامعتبر است.");
      }
      const pk: Record<string, unknown> = { lat, lng };
      const name = String(q.name ?? "").trim();
      if (name) pk.name = name.slice(0, 60);
      const ele = Number(q.ele);
      if (q.ele !== undefined && q.ele !== null && Number.isFinite(ele)) pk.ele = Math.round(ele);
      data.parkingLocationJson = JSON.stringify(pk);
    }
  }

  // fileName هم یک تغییر مجاز است (تغییر نام فایل در تب «اطلاعات مسیر») —
  // پردازشش پایین‌تر بعد از خواندن ردیف فعلی انجام می‌شود.
  if (Object.keys(data).length === 0 && !("fileName" in body)) return apiErr("تغییری برای ذخیره ارسال نشده است.");

  try {
    const current = await db.track.findUnique({ where: { id } });
    if (!current) return apiErr("مسیر مورد نظر یافت نشد.", 404);

    // تغییر نام فایل ذخیره‌شده (تب «اطلاعات مسیر» — پچ ۲۰۲۶-۱۱-۰۸):
    // نام فینگلیش می‌شود، فایل روی دیسک در همان پوشه rename می‌شود و fileUrl
    // به‌روز می‌شود؛ پسوند حفظ می‌شود و در تداخل نام، پسوند -2، -3… اضافه می‌شود.
    if ("fileName" in body) {
      const stem = finglishFileBase(String(body.fileName ?? ""), "", 60);
      if (!stem) return apiErr("نام فایل معتبر نیست — حداقل یک حرف یا رقم انگلیسی لازم است.");
      if (!current.fileUrl.startsWith(`/${TRACK_DIR}/`)) {
        return apiErr("این مسیر فایل ذخیره‌شده ندارد؛ نام فایل قابل تغییر نیست.");
      }
      const oldPath = fsPathForUrl(current.fileUrl);
      if (!oldPath) return apiErr("مسیر فایل معتبر نیست.", 400);
      const curName = current.fileUrl.split("/").pop() ?? "";
      const dot = curName.lastIndexOf(".");
      const ext = dot > 0 ? curName.slice(dot + 1).toLowerCase() : "";
      const curStem = dot > 0 ? curName.slice(0, dot) : curName;
      const dirUrl = current.fileUrl.split("/").slice(0, -1).join("/");
      if (stem !== curStem) {
        const dirPath = path.dirname(oldPath);
        let target = ext ? `${stem}.${ext}` : stem;
        for (let n = 2; ; n++) {
          if (n > 999) return apiErr("نام‌های هم‌شکل زیادند؛ نام دیگری انتخاب کنید.", 409);
          let taken = false;
          try { await access(path.join(dirPath, target)); taken = true; } catch { taken = false; }
          if (!taken && (await db.track.findFirst({ where: { fileUrl: `${dirUrl}/${target}` }, select: { id: true } })) === null) break;
          target = `${stem}-${n}.${ext}`;
        }
        try {
          await fsRename(oldPath, path.join(dirPath, target));
        } catch {
          return apiErr("تغییر نام فایل روی سرور انجام نشد.", 500);
        }
        data.fileUrl = `${dirUrl}/${target}`;
        data.originalName = target;
        await logAudit("مدیر", "update", "مسیر", id, `تغییر نام فایل: ${curName} → ${target}`);
      }
    }

    const row = await db.track.update({ where: { id }, data: { ...data, updatedAt: new Date() } });
    await logAudit("مدیر", "update", "مسیر", id, `«${row.name}»`);
    return NextResponse.json({ ok: true, item: withWaypoints(row) });
  } catch (e) {
    return dbError(e);
  }
}

/** DELETE ?id= — remove the row and best-effort unlink the stored original. */
export async function DELETE(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;

  const id = req.nextUrl.searchParams.get("id");
  if (!id) return apiErr("شناسه مسیر الزامی است.");

  try {
    const row = await db.track.findUnique({ where: { id } });
    if (!row) return apiErr("مسیر مورد نظر یافت نشد.", 404);
    await db.track.delete({ where: { id } });

    let fileRemoved = false;
    const fsPath = fsPathForUrl(row.fileUrl);
    if (fsPath) {
      try {
        await unlink(fsPath);
        fileRemoved = true;
      } catch {
        fileRemoved = false;
      }
    }

    await logAudit("مدیر", "delete", "مسیر", id, `«${row.name}»${fileRemoved ? " (فایل حذف شد)" : ""}`);
    return NextResponse.json({ ok: true, fileRemoved });
  } catch (e) {
    return dbError(e);
  }
}
