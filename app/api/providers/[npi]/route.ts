import { NextRequest, NextResponse } from "next/server"
import { prisma, ensureSqliteWal } from "@/lib/db/prisma"

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ npi: string }> }
) {
  try {
    await ensureSqliteWal()
    const { npi } = await context.params

    const provider = await prisma.provider.findUnique({
      where: { npi },
      include: {
        taxonomies: {
          orderBy: { slotIndex: "asc" },
          include: { taxonomyRef: true },
        },
        addresses: true,
        phones: true,
        secondaryLocations: true,
        otherNames: true,
        endpoints: true,
        datasetVersion: true,
        contactListMembers: {
          include: {
            contactList: { select: { id: true, name: true } },
          },
        },
        consentRecords: true,
        outreachMessages: {
          orderBy: { createdAt: "desc" },
          take: 20,
          include: {
            campaign: { select: { id: true, name: true } },
          },
        },
      },
    })

    if (!provider) {
      return NextResponse.json({ error: "Provider not found" }, { status: 404 })
    }

    return NextResponse.json({ provider })
  } catch (err) {
    console.error("GET /api/providers/[npi] error:", err)
    return NextResponse.json({ error: "Failed to load provider details" }, { status: 500 })
  }
}
