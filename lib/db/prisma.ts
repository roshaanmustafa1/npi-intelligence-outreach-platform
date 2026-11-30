import { PrismaClient } from "@prisma/client"

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  })

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma
}

/**
 * Kept only so existing call sites keep working. The database is PostgreSQL now,
 * so the old SQLite PRAGMA tuning no longer applies.
 */
export async function ensureSqliteWal(): Promise<void> {}

export async function logActivity(
  category: string,
  action: string,
  details?: string
): Promise<void> {
  try {
    await prisma.activityLog.create({
      data: { category, action, details },
    })
  } catch {
    // Activity logging should never break primary operations
  }
}
