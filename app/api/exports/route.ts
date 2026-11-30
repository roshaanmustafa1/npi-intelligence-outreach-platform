import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import * as XLSX from "xlsx"
import { prisma, ensureSqliteWal, logActivity } from "@/lib/db/prisma"
import { ProviderSearchSchema, searchProviderNpis } from "@/lib/providers/search"

// Export column groups, matching the Search Results table columns.
const EXPORT_COLUMN_KEYS = [
  "npi",
  "provider",
  "type",
  "taxonomy",
  "location",
  "phone",
  "status",
  "consent",
] as const

const ExportRequestSchema = z.object({
  columns: z.array(z.enum(EXPORT_COLUMN_KEYS)).min(1).optional(),
  format: z.enum(["csv", "xlsx"]).default("csv"),
  contactListId: z.string().optional(),
  npis: z.array(z.string().regex(/^\d{10}$/)).optional(),
  filters: ProviderSearchSchema.partial().optional(),
  maxRows: z.number().int().min(1).max(10000).default(2000),
})

export async function POST(req: NextRequest) {
  try {
    await ensureSqliteWal()
    const body = await req.json()
    const parsed = ExportRequestSchema.parse(body)

    let providers
    if (parsed.contactListId) {
      const members = await prisma.contactListMember.findMany({
        where: { contactListId: parsed.contactListId },
        take: parsed.maxRows,
        include: {
          provider: {
            include: { phones: true, addresses: true, consentRecords: true },
          },
        },
      })
      providers = members.map((m) => m.provider)
    } else if (parsed.npis && parsed.npis.length > 0) {
      // No `take` here: Prisma applies it per chunk for long IN lists.
      providers = (
        await prisma.provider.findMany({
          where: { npi: { in: parsed.npis } },
          include: { phones: true, addresses: true, consentRecords: true },
        })
      ).slice(0, parsed.maxRows)
    } else {
      const filters = ProviderSearchSchema.parse({
        ...(parsed.filters ?? {}),
        sortBy: "npi",
        sortOrder: "asc",
      })
      const { npis } = await searchProviderNpis(filters, { skip: 0, take: parsed.maxRows })
      const rows = npis.length
        ? await prisma.provider.findMany({
            where: { npi: { in: npis } },
            include: { phones: true, addresses: true, consentRecords: true },
          })
        : []
      const byNpi = new Map(rows.map((r) => [r.npi, r]))
      providers = npis.flatMap((npi) => {
        const row = byNpi.get(npi)
        return row ? [row] : []
      })
    }

    const selected = new Set<string>(parsed.columns ?? EXPORT_COLUMN_KEYS)

    const rows = providers.map((p) => {
      const practiceAddr = p.addresses.find((a) => a.addressType === "PRACTICE")
      const practicePhoneObj = p.phones.find((ph) => ph.phoneType === "PRACTICE")
      const consent = p.consentRecords[0]?.consentStatus ?? "UNKNOWN"

      const row: Record<string, string> = {}
      if (selected.has("npi")) row.NPI = p.npi
      if (selected.has("provider")) {
        row.FirstName = p.firstName ?? ""
        row.LastName = p.lastName ?? ""
        row.Credential = p.credential ?? ""
        row.OrganizationName = p.organizationName ?? ""
      }
      if (selected.has("type")) {
        row.EntityType = p.entityType === "2" ? "Organization" : "Individual"
      }
      if (selected.has("taxonomy")) {
        row.PrimaryTaxonomyCode = p.primaryTaxonomyCode ?? ""
        row.PrimaryTaxonomyDescription = p.primaryTaxonomyDesc ?? ""
      }
      if (selected.has("location")) {
        row.PracticeAddress = [practiceAddr?.line1, practiceAddr?.line2]
          .filter(Boolean)
          .join(" ")
        row.PracticeCity = p.practiceCity ?? ""
        row.PracticeState = p.practiceState ?? ""
        row.PracticeZip = p.practiceZip ?? ""
      }
      if (selected.has("phone")) {
        row.PracticePhoneRaw = p.practicePhone ?? ""
        row.PracticePhoneE164 = practicePhoneObj?.normalizedE164 ?? ""
        row.MailingPhoneRaw = p.mailingPhone ?? ""
      }
      if (selected.has("status")) {
        row.Status = p.status === "D" ? "Deactivated" : "Active"
      }
      if (selected.has("consent")) row.ConsentStatus = consent
      return row
    })

    const worksheet = XLSX.utils.json_to_sheet(rows)
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, "Providers")

    await logActivity(
      "CONTACT",
      `Exported ${rows.length} Providers (${parsed.format.toUpperCase()})`,
      parsed.contactListId ? `From contact list ${parsed.contactListId}` : "From Explorer/Selection"
    )

    if (parsed.format === "xlsx") {
      const buf = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }) as Buffer
      return new NextResponse(new Uint8Array(buf), {
        status: 200,
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="npi-export-${Date.now()}.xlsx"`,
        },
      })
    }

    const csv = XLSX.utils.sheet_to_csv(worksheet)
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="npi-export-${Date.now()}.csv"`,
      },
    })
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.issues[0]?.message ?? "Invalid export request" }, { status: 400 })
    }
    console.error("POST /api/exports error:", err)
    return NextResponse.json({ error: "Failed to generate export" }, { status: 500 })
  }
}
