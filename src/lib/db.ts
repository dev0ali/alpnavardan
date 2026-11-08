import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

/**
 * سیاست لاگ پرایسما:
 *  - production: فقط error — لاگ query در محیط عملیاتی هم کند است هم
 *    حجم لاگ را بی‌دلیل زیاد می‌کند.
 *  - development: error + warn؛ برای دیدن queryها ALP_LOG_QUERIES=1 بگذارید.
 */
const logEvents: ("query" | "error" | "warn")[] =
  process.env.NODE_ENV === 'production'
    ? ['error']
    : process.env.ALP_LOG_QUERIES === '1'
      ? ['query', 'error', 'warn']
      : ['error', 'warn']

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: logEvents,
  })

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db
