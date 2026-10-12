import { db } from "@/lib/db";

/**
 * Audit trail — «who did what, when, on which record». Never throws: logging
 * must not break the admin operation it records.
 */
export async function logAudit(
  actor: string,
  action: "create" | "update" | "delete" | "login" | string,
  entity: string,
  entityId: string = "",
  detail: string = ""
): Promise<void> {
  try {
    await db.auditLog.create({ data: { actor, action, entity, entityId, detail } });
  } catch (e) {
    console.error("[audit]", e);
  }
}

/** Human-friendly Persian label for the generic CRUD factory log lines. */
export function auditDetail(row: Record<string, unknown>): string {
  const title =
    (row.title as string) ?? (row.name as string) ?? (row.fullName as string) ?? "";
  return title ? `«${title}»` : "";
}
