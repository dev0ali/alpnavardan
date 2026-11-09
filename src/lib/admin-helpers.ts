import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser, type SessionUser } from "@/lib/auth";
import { logAudit, auditDetail } from "@/lib/audit";
import { isPanelRole } from "@/lib/roles";

/** Minimal structural typing over Prisma delegates (model name chosen at runtime). */
type Row = Record<string, unknown>;

interface CrudDelegate {
  findMany(args?: Record<string, unknown>): Promise<Row[]>;
  findUnique(args: Record<string, unknown>): Promise<Row | null>;
  create(args: { data: Row }): Promise<Row>;
  update(args: { where: Row; data: Row }): Promise<Row>;
  delete(args: { where: Row }): Promise<Row>;
}

export function delegate(model: string): CrudDelegate {
  const d = (db as unknown as Record<string, CrudDelegate | undefined>)[model];
  if (!d) throw new Error(`Unknown model: ${model}`);
  return d;
}

/**
 * گارد دسترسی پنل — فقط نشست معتبر کاربر (کوکی cg_session یا توکن Bearer
 * امضاشده) با نقش admin یا editor از دیتابیس. هیچ مسیر secret-محور (هدر
 * «x-admin-key» و مشابه آن) وجود ندارد؛ نقش همیشه از دیتابیس خوانده می‌شود تا
 * تغییر سطح دسترسی در بخش «کاربران» بی‌درنگ اثر کند.
 */
export async function guard(req: NextRequest): Promise<NextResponse | null> {
  const user = await getSessionUser(req);
  if (!user || !isPanelRole(user.role)) {
    return NextResponse.json({ ok: false, error: "دسترسی غیرمجاز" }, { status: 401 });
  }
  if (user.isActive === false) {
    return NextResponse.json({ ok: false, error: "حساب کاربری شما غیرفعال شده است." }, { status: 403 });
  }
  return null;
}

/** گارد فقط-مدیر — کاربران، تنظیمات سایت و گزارش فعالیت‌ها. */
export async function guardAdmin(req: NextRequest): Promise<NextResponse | null> {
  const user = await getSessionUser(req);
  if (!user || !isPanelRole(user.role)) {
    return NextResponse.json({ ok: false, error: "دسترسی غیرمجاز" }, { status: 401 });
  }
  if (user.isActive === false) {
    return NextResponse.json({ ok: false, error: "حساب کاربری شما غیرفعال شده است." }, { status: 403 });
  }
  if (user.role !== "admin") {
    return NextResponse.json(
      { ok: false, error: "این بخش فقط برای مدیر سایت است." },
      { status: 403 }
    );
  }
  return null;
}

/** کاربر نشست جاری برای ثبت در لاگ عملیات (بعد از گارد معتبر). */
export async function auditActor(req: NextRequest): Promise<string> {
  const user: SessionUser | null = await getSessionUser(req);
  return user?.fullName ?? "مدیر";
}

/** نقش کاربر نشست جاری (بعد از گارد معتبر) — سبک‌تر از getSessionUser. */
export async function getSessionRole(req: NextRequest): Promise<string | null> {
  const user: SessionUser | null = await getSessionUser(req);
  return user?.role ?? null;
}

export const apiErr = (error: string, status = 400) =>
  NextResponse.json({ ok: false, error }, { status });

export const apiItem = (item: Row) => NextResponse.json({ ok: true, item });

export const apiOk = (extra: Row = {}) => NextResponse.json({ ok: true, ...extra });

/** Map Prisma errors to friendly Persian messages. */
export function dbError(e: unknown, duplicateMsg = "این مقدار یکتا قبلاً ثبت شده است."): NextResponse {
  const code = (e as { code?: string })?.code;
  if (code === "P2002") return apiErr(duplicateMsg, 409);
  if (code === "P2025") return apiErr("رکورد مورد نظر یافت نشد.", 404);
  console.error("[admin-api]", e);
  return apiErr("خطای سرور در ذخیره‌سازی اطلاعات.", 500);
}

/* ── Payload sanitizing ── */

export type FieldType = "string" | "int" | "float" | "bool" | "json";
export type FieldSpec = Record<string, FieldType>;

const toInt = (v: unknown): number => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? n : 0;
};
const toFloat = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** Pick whitelisted fields from the request body and coerce to Prisma types.
 *  «json» fields arrive as live arrays/objects from the UI and are stringified. */
export function pickData(body: Row, spec: FieldSpec): Row {
  const data: Row = {};
  for (const [key, type] of Object.entries(spec)) {
    if (!(key in body)) continue;
    const v = body[key];
    switch (type) {
      case "int":
        data[key] = toInt(v);
        break;
      case "float":
        data[key] = toFloat(v);
        break;
      case "bool":
        data[key] = Boolean(v);
        break;
      case "json":
        data[key] = JSON.stringify(v ?? []);
        break;
      default:
        data[key] = String(v ?? "");
    }
  }
  return data;
}

/** Safe JSON.parse for stored string columns (never throws on legacy rows). */
export function parseJson<T>(value: unknown, fallback: T): T {
  if (typeof value !== "string") return (value as T) ?? fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

/* ── Generic CRUD factory for admin resources ── */

export interface CrudConfig {
  model: string;
  spec: FieldSpec;
  orderBy?: Row;
  /** Defaults merged under the payload on create (Prisma Ints without @default are required). */
  createDefaults?: Row;
  /** Where-clause from the id — default { id }; Article uses { slug } (@id). */
  idWhere?: (id: string) => Row;
  /** Shape rows on the way out (parse stored JSON strings back to structures). */
  transformOut?: (row: Row) => Row;
  /** Extra validation / mutation before write; return a Persian error string to reject. */
  validate?: (data: Row, body: Row) => string | null;
  duplicateMsg?: string;
  /** پس از ساخت موفق — هم‌گام‌سازی جداول وابسته (مانند تصاحب نشانی در جدول ریدایرکت). */
  afterCreate?: (item: Row) => Promise<void>;
  /** پس از به‌روزرسانی موفق — هم‌گام‌سازی جداول وابسته (مانند جابه‌جایی رکورد سئو با تغییر نشانه). */
  afterUpdate?: (id: string, item: Row, prev: Row) => Promise<void>;
  /** اعتبارسنجی async (نیازمند دیتابیس، مثل یکتایی نام قله) — خطای فارسی = رد درخواست. */
  validateAsync?: (data: Row, body: Row) => Promise<string | null>;
  /** Persian resource name — enables automatic audit logging when set. */
  auditLabel?: string;
  /** پس از حذف موفق — پاک‌سازی جداول وابسته (مانند رکورد سئو). خطای پاک‌سازی، حذف اصلی را باطل نمی‌کند. */
  afterDelete?: (id: string, gone: Row) => Promise<void>;
  /** غنی‌سازی ردیف‌ها در GET — مثلاً افزودن شمارش بازخورد به رکورد مقاله. */
  enrich?: (rows: Row[]) => Promise<Row[]> | Row[];
}

export function crudHandlers(cfg: CrudConfig) {
  const table = delegate(cfg.model);
  const whereOf = cfg.idWhere ?? ((id: string) => ({ id }));

  const GET = async () => {
    const rows = await table.findMany(cfg.orderBy ? { orderBy: cfg.orderBy } : undefined);
    const mapped = rows.map((r) => (cfg.transformOut ? cfg.transformOut(r) : r));
    const out = cfg.enrich ? await cfg.enrich(mapped) : mapped;
    return NextResponse.json({
      items: out,
      total: rows.length,
    });
  };

  const POST = async (req: NextRequest) => {
    const body = (await req.json().catch(() => null)) as Row | null;
    if (!body) return apiErr("بدنه درخواست نامعتبر است.");
    const data = { ...(cfg.createDefaults ?? {}), ...pickData(body, cfg.spec) };
    const invalid = cfg.validate?.(data, body);
    if (invalid) return apiErr(invalid);
    const invalidAsync = cfg.validateAsync ? await cfg.validateAsync(data, body) : null;
    if (invalidAsync) return apiErr(invalidAsync);
    try {
      const item = await table.create({ data });
      if (cfg.auditLabel) await logAudit("مدیر", "create", cfg.auditLabel, String(item.id ?? ""), auditDetail(item));
      if (cfg.afterCreate) await cfg.afterCreate(item).catch(() => undefined);
      return apiItem(cfg.transformOut ? cfg.transformOut(item) : item);
    } catch (e) {
      return dbError(e, cfg.duplicateMsg);
    }
  };

  const PUT = async (req: NextRequest) => {
    const body = (await req.json().catch(() => null)) as Row | null;
    if (!body) return apiErr("بدنه درخواست نامعتبر است.");
    const id = String(body.id ?? "");
    if (!id) return apiErr("شناسه رکورد الزامی است.");
    try {
      // Merge over the current row so partial PUTs (and validators) see a complete record.
      const current = await table.findUnique({ where: whereOf(id) });
      if (!current) return apiErr("رکورد مورد نظر یافت نشد.", 404);
      const merged: Row = { ...current, ...body };
      // Stored «json» columns arrive as JSON strings — revive before re-stringify (no double-encoding).
      for (const [key, type] of Object.entries(cfg.spec)) {
        if (type === "json" && typeof merged[key] === "string") {
          try {
            merged[key] = JSON.parse(merged[key] as string);
          } catch {
            /* keep raw value */
          }
        }
      }
      const data = pickData(merged, cfg.spec);
      const invalid = cfg.validate?.(data, body);
      if (invalid) return apiErr(invalid);
      const invalidAsync = cfg.validateAsync ? await cfg.validateAsync(data, body) : null;
      if (invalidAsync) return apiErr(invalidAsync);
      const item = await table.update({ where: whereOf(id), data });
      if (cfg.auditLabel) await logAudit("مدیر", "update", cfg.auditLabel, id, auditDetail(item));
      if (cfg.afterUpdate) await cfg.afterUpdate(id, item, current).catch(() => undefined);
      return apiItem(cfg.transformOut ? cfg.transformOut(item) : item);
    } catch (e) {
      return dbError(e, cfg.duplicateMsg);
    }
  };

  const DELETE = async (req: NextRequest) => {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return apiErr("شناسه رکورد الزامی است.");
    try {
      const gone = await table.delete({ where: whereOf(id) });
      if (cfg.auditLabel) await logAudit("مدیر", "delete", cfg.auditLabel, id, auditDetail(gone));
      if (cfg.afterDelete) await cfg.afterDelete(id, gone).catch(() => undefined);
      return apiOk();
    } catch (e) {
      return dbError(e);
    }
  };

  return { GET, POST, PUT, DELETE };
}
