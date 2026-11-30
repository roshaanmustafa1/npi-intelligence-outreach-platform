import { NextResponse } from "next/server"
import { prisma, ensureSqliteWal } from "@/lib/db/prisma"

export async function GET() {
  try {
    await ensureSqliteWal()

    const [
      totalProviders,
      individualCount,
      organizationCount,
      activeCount,
      deactivatedCount,
      withPhoneCount,
      taxonomyCount,
      contactListCount,
      optedInCount,
      optedOutCount,
      campaignCount,
      topStatesRaw,
      topTaxonomiesRaw,
      recentImports,
      recentActivity,
    ] = await Promise.all([
      prisma.provider.count(),
      prisma.provider.count({ where: { entityType: "1" } }),
      prisma.provider.count({ where: { entityType: "2" } }),
      prisma.provider.count({ where: { status: "A" } }),
      prisma.provider.count({ where: { status: "D" } }),
      prisma.provider.count({ where: { hasPhone: true } }),
      prisma.taxonomyReference.count(),
      prisma.contactList.count(),
      prisma.consentRecord.count({ where: { consentStatus: "OPTED_IN" } }),
      prisma.consentRecord.count({ where: { consentStatus: "OPTED_OUT" } }),
      prisma.outreachCampaign.count(),
      prisma.provider.groupBy({
        by: ["practiceState"],
        where: { practiceState: { not: null } },
        _count: { npi: true },
        orderBy: { _count: { npi: "desc" } },
        take: 10,
      }),
      prisma.provider.groupBy({
        by: ["primaryTaxonomyCode"],
        where: { primaryTaxonomyCode: { not: null } },
        _count: { npi: true },
        orderBy: { _count: { npi: "desc" } },
        take: 10,
      }),
      prisma.importJob.findMany({
        orderBy: { createdAt: "desc" },
        take: 5,
        include: { datasetVersion: true },
      }),
      prisma.activityLog.findMany({
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
    ])

    const taxCodes = topTaxonomiesRaw
      .map((t) => t.primaryTaxonomyCode)
      .filter((c): c is string => Boolean(c))

    const taxRefs =
      taxCodes.length > 0
        ? await prisma.taxonomyReference.findMany({
            where: { code: { in: taxCodes } },
            select: { code: true, displayName: true },
          })
        : []
    const taxRefMap = new Map(taxRefs.map((r) => [r.code, r.displayName]))

    return NextResponse.json({
      overview: {
        totalProviders,
        individualCount,
        organizationCount,
        activeCount,
        deactivatedCount,
        withPhoneCount,
        missingPhoneCount: Math.max(0, totalProviders - withPhoneCount),
        taxonomyReferenceCount: taxonomyCount,
        contactListCount,
        optedInCount,
        optedOutCount,
        campaignCount,
      },
      topStates: topStatesRaw.map((s) => ({
        state: s.practiceState ?? "N/A",
        count: s._count.npi,
      })),
      topTaxonomies: topTaxonomiesRaw.map((t) => ({
        code: t.primaryTaxonomyCode ?? "N/A",
        description: t.primaryTaxonomyCode
          ? taxRefMap.get(t.primaryTaxonomyCode) ?? t.primaryTaxonomyCode
          : "Unknown",
        count: t._count.npi,
      })),
      recentImports,
      recentActivity,
    })
  } catch (err) {
    console.error("GET /api/stats error:", err)
    return NextResponse.json({ error: "Failed to load dashboard statistics" }, { status: 500 })
  }
}
