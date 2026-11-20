import { PrismaClient } from '@prisma/client'
import path from 'node:path'
import fs from 'node:fs'

function getDatabaseUrl(): string {
  const envUrl = process.env.DATABASE_URL?.trim()

  if (envUrl && envUrl.startsWith('file:')) {
    const rawPath = envUrl.slice('file:'.length).split('?')[0]
    const absPath = path.isAbsolute(rawPath) ? rawPath : path.resolve(/*turbopackIgnore: true*/ process.cwd(), rawPath)
    if (fs.existsSync(/*turbopackIgnore: true*/ absPath)) {
      return `file:${absPath}`
    }
  }

  const candidates: string[] = [
    path.resolve(process.cwd(), 'db/custom.db'),
    path.resolve(process.cwd(), '../db/custom.db'),
    path.resolve(process.cwd(), '.next/standalone/db/custom.db'),
    '/app/applet/db/custom.db',
    '/app/db/custom.db',
    path.resolve(__dirname, '../../../../db/custom.db'),
    path.resolve(__dirname, '../../../db/custom.db'),
    path.resolve(__dirname, '../../db/custom.db'),
  ]

  for (const candidate of candidates) {
    if (fs.existsSync(/*turbopackIgnore: true*/ candidate)) {
      const resolved = `file:${candidate}`
      process.env.DATABASE_URL = resolved
      return resolved
    }
  }

  const fallback = `file:${path.resolve(process.cwd(), 'db/custom.db')}`
  process.env.DATABASE_URL = fallback
  return fallback
}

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

const dbUrl = getDatabaseUrl()

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: logEvents,
    datasources: {
      db: {
        url: dbUrl,
      },
    },
  })

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db

