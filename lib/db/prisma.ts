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

let walInitialized = false

export async function ensureSqliteWal(): Promise<void> {
  if (walInitialized) return
  walInitialized = true
  try {
    await prisma.$queryRawUnsafe("PRAGMA journal_mode = WAL;")
    await prisma.$queryRawUnsafe("PRAGMA synchronous = NORMAL;")
    await prisma.$queryRawUnsafe("PRAGMA busy_timeout = 15000;")
  } catch {
    // Non-SQLite or read-only environments safely ignore PRAGMA
  }
}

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
