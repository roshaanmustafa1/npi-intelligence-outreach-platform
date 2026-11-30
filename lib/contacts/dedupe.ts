import { prisma, ensureSqliteWal, logActivity } from "@/lib/db/prisma"

/**
 * Marks ProviderPhone rows as duplicate when the same normalized E.164 number
 * appears on more than one distinct NPI record.
 */
export async function recomputeDuplicatePhones(): Promise<{
  duplicateNumbersCount: number
  flaggedRowsCount: number
}> {
  await ensureSqliteWal()

  await prisma.providerPhone.updateMany({
    data: { isDuplicate: false },
  })

  const grouped = await prisma.providerPhone.groupBy({
    by: ["normalizedE164"],
    where: {
      normalizedE164: { not: null },
    },
    _count: {
      npi: true,
    },
    having: {
      npi: {
        _count: {
          gt: 1,
        },
      },
    },
  })

  const duplicateNumbers = grouped
    .map((g) => g.normalizedE164)
    .filter((v): v is string => Boolean(v))

  let flaggedRowsCount = 0
  if (duplicateNumbers.length > 0) {
    const chunkSize = 200
    for (let i = 0; i < duplicateNumbers.length; i += chunkSize) {
      const slice = duplicateNumbers.slice(i, i + chunkSize)
      const res = await prisma.providerPhone.updateMany({
        where: { normalizedE164: { in: slice } },
        data: { isDuplicate: true },
      })
      flaggedRowsCount += res.count
    }
  }

  await logActivity(
    "CONTACT",
    "Phone Deduplication Completed",
    `Found ${duplicateNumbers.length} duplicate E.164 numbers across ${flaggedRowsCount} phone rows`
  )

  return {
    duplicateNumbersCount: duplicateNumbers.length,
    flaggedRowsCount,
  }
}
