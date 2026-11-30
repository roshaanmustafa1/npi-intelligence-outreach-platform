import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { prisma, ensureSqliteWal, logActivity } from "@/lib/db/prisma"
import { normalizePhoneNumber } from "@/lib/contacts/phone"

const UpsertConsentSchema = z.object({
  phone: z.string().trim().min(7),
  npi: z.string().regex(/^\d{10}$/).optional().nullable(),
  consentStatus: z.enum(["UNKNOWN", "OPTED_IN", "OPTED_OUT"]),
  source: z.enum(["MANUAL", "EXTENSION", "WEBHOOK_OPT_OUT", "IMPORT"]).default("MANUAL"),
  notes: z.string().trim().max(500).optional().nullable(),
})

export async function GET(req: NextRequest) {
  await ensureSqliteWal()
  const status = req.nextUrl.searchParams.get("status")
  const q = req.nextUrl.searchParams.get("q")?.trim()

  const where: Record<string, unknown> = {}
  if (status && ["UNKNOWN", "OPTED_IN", "OPTED_OUT"].includes(status)) {
    where.consentStatus = status
  }
  if (q) {
    where.OR = [
      { normalizedPhone: { contains: q } },
      { npi: { contains: q } },
      { notes: { contains: q } },
    ]
  }

  const records = await prisma.consentRecord.findMany({
    where,
    orderBy: { updatedAt: "desc" },
    take: 200,
    include: {
      provider: {
        select: { npi: true, firstName: true, lastName: true, organizationName: true },
      },
    },
  })

  return NextResponse.json({ records })
}

export async function POST(req: NextRequest) {
  try {
    await ensureSqliteWal()
    const body = await req.json()
    const parsed = UpsertConsentSchema.parse(body)

    const norm = normalizePhoneNumber(parsed.phone)
    const normalizedPhone = norm?.normalizedE164 ?? parsed.phone.trim()

    const record = await prisma.consentRecord.upsert({
      where: { normalizedPhone },
      create: {
        normalizedPhone,
        npi: parsed.npi ?? null,
        consentStatus: parsed.consentStatus,
        source: parsed.source,
        notes: parsed.notes ?? null,
      },
      update: {
        npi: parsed.npi ?? undefined,
        consentStatus: parsed.consentStatus,
        source: parsed.source,
        notes: parsed.notes ?? undefined,
      },
    })

    await logActivity(
      "CONSENT",
      `Consent ${parsed.consentStatus}`,
      `Phone ${normalizedPhone}${parsed.npi ? ` (NPI ${parsed.npi})` : ""} via ${parsed.source}`
    )

    return NextResponse.json({ record })
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.issues[0]?.message ?? "Invalid input" }, { status: 400 })
    }
    return NextResponse.json({ error: "Failed to save consent record" }, { status: 500 })
  }
}
