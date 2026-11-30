import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { queryNppesApi, type NppesQueryParams } from "@/lib/nppes/api-client"
import { upsertProvidersBatch } from "@/lib/nppes/persist"
import { prisma } from "@/lib/db/prisma"
import { normalizePhoneNumber } from "@/lib/contacts/phone"
import type { NormalizedProviderInput } from "@/lib/nppes/types"

// The NPPES API returns at most 200 records per request and only lets you skip
// the first 1,000, i.e. a single search can reach ~1,200 matches.
const MAX_SKIP = 1000

const ExploreSchema = z.object({
  npi: z.string().trim().optional(),
  name: z.string().trim().optional(),
  organization: z.string().trim().optional(),
  entityType: z.enum(["ALL", "1", "2"]).default("ALL"),
  taxonomyDescription: z.string().trim().optional(),
  state: z.string().trim().max(2).optional(),
  city: z.string().trim().optional(),
  zip: z.string().trim().optional(),
  status: z.enum(["ALL", "A", "D"]).default("ALL"),
  phoneStatus: z.enum(["ALL", "AVAILABLE", "MISSING"]).default("ALL"),
  sortBy: z
    .enum(["npi", "lastName", "organizationName", "practiceState", "enumerationDate", "lastUpdateDate"])
    .default("npi"),
  sortOrder: z.enum(["asc", "desc"]).default("asc"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
})

type ExploreFilters = z.infer<typeof ExploreSchema>

/** Trailing wildcard = "starts with" in NPPES (needs at least 2 leading characters). */
function prefix(value: string): string {
  return value.endsWith("*") ? value : `${value}*`
}

function toNppesParams(f: ExploreFilters): NppesQueryParams {
  const params: Record<string, string | number> = {
    limit: f.pageSize,
    skip: (f.page - 1) * f.pageSize,
  }
  if (f.npi) params.number = f.npi
  if (f.entityType !== "ALL") params.enumeration_type = f.entityType === "1" ? "NPI-1" : "NPI-2"
  if (f.taxonomyDescription) params.taxonomy_description = prefix(f.taxonomyDescription)
  if (f.organization) params.organization_name = prefix(f.organization)
  if (f.state) params.state = f.state.toUpperCase()
  if (f.city) params.city = f.city
  if (f.zip) params.postal_code = f.zip

  if (f.name) {
    const tokens = f.name.split(/\s+/).filter(Boolean)
    if (tokens.length === 1) {
      params.last_name = prefix(tokens[0])
    } else {
      params.first_name = prefix(tokens[0])
      params.last_name = prefix(tokens[tokens.length - 1])
    }
  }
  return params as unknown as NppesQueryParams
}

function toRow(p: NormalizedProviderInput) {
  const primary = p.taxonomies.find((t) => t.isPrimary) ?? p.taxonomies[0] ?? null
  const practice = p.addresses.find((a) => a.addressType === "PRACTICE")
  const practicePhone = p.phones.find((ph) => ph.phoneType === "PRACTICE")?.rawNumber ?? null
  const mailingPhone = p.phones.find((ph) => ph.phoneType === "MAILING")?.rawNumber ?? null
  return {
    practiceAddress:
      [practice?.line1, practice?.line2].filter(Boolean).join(" ") || null,
    practicePhoneE164: practicePhone
      ? (normalizePhoneNumber(practicePhone)?.normalizedE164 ?? null)
      : null,
    mailingPhone,
    npi: p.npi,
    entityType: p.entityType,
    status: p.status,
    firstName: p.firstName ?? null,
    lastName: p.lastName ?? null,
    credential: p.credential ?? null,
    organizationName: p.organizationName ?? null,
    primaryTaxonomyCode: primary?.taxonomyCode ?? null,
    primaryTaxonomyDesc: primary?.description ?? null,
    practiceCity: practice?.city ?? null,
    practiceState: practice?.state ?? null,
    practiceZip: practice?.zip5 ?? null,
    practicePhone,
    hasPhone: Boolean(practicePhone || mailingPhone || p.authOfficialPhone),
    enumerationDate: p.enumerationDate ? p.enumerationDate.toISOString() : null,
    lastUpdateDate: p.lastUpdateDate ? p.lastUpdateDate.toISOString() : null,
  }
}

type Row = ReturnType<typeof toRow>

function compare(a: Row, b: Row, key: ExploreFilters["sortBy"]): number {
  const av = a[key] ?? ""
  const bv = b[key] ?? ""
  return av < bv ? -1 : av > bv ? 1 : 0
}

export async function GET(req: NextRequest) {
  try {
    const raw: Record<string, string> = {}
    req.nextUrl.searchParams.forEach((value, key) => {
      if (value !== "") raw[key] = value
    })
    const filters = ExploreSchema.parse(raw)

    const skip = (filters.page - 1) * filters.pageSize
    if (skip > MAX_SKIP) {
      return NextResponse.json(
        { error: "NPPES only exposes the first ~1,200 matches of a search. Narrow your filters." },
        { status: 400 }
      )
    }

    const { providers } = await queryNppesApi(toNppesParams(filters))

    // Keep what was fetched so lists, exports and provider pages can use it.
    let saved = 0
    let saveError: string | null = null
    try {
      const result = await upsertProvidersBatch(providers)
      saved = result.inserted + result.updated
    } catch (err) {
      saveError = err instanceof Error ? err.message : "Could not save results"
      console.error("GET /api/nppes/explore save error:", err)
    }

    // Consent lives only in our database. null = lookup failed, shown as unknown
    // to the UI rather than reported as an "UNKNOWN" consent record.
    let consentByNpi: Map<string, string> | null = null
    try {
      const records = await prisma.consentRecord.findMany({
        where: { npi: { in: providers.map((p) => p.npi) } },
        select: { npi: true, consentStatus: true },
      })
      consentByNpi = new Map()
      for (const r of records) {
        if (r.npi && !consentByNpi.has(r.npi)) consentByNpi.set(r.npi, r.consentStatus)
      }
    } catch (err) {
      console.error("GET /api/nppes/explore consent error:", err)
    }

    // The API cannot filter these, so they apply to the fetched page only.
    let rows = providers.map(toRow).map((r) => ({
      ...r,
      consentStatus: consentByNpi ? (consentByNpi.get(r.npi) ?? "UNKNOWN") : null,
    }))
    if (filters.status !== "ALL") rows = rows.filter((r) => r.status === filters.status)
    if (filters.phoneStatus === "AVAILABLE") rows = rows.filter((r) => r.hasPhone)
    if (filters.phoneStatus === "MISSING") rows = rows.filter((r) => !r.hasPhone)

    const dir = filters.sortOrder === "asc" ? 1 : -1
    rows.sort((a, b) => dir * compare(a, b, filters.sortBy))

    const hasMore = providers.length === filters.pageSize && skip + filters.pageSize <= MAX_SKIP
    return NextResponse.json({
      items: rows,
      total: skip + rows.length,
      page: filters.page,
      pageSize: filters.pageSize,
      totalPages: hasMore ? filters.page + 1 : filters.page,
      hasMore,
      source: "NPPES_API",
      saved,
      saveError,
    })
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.issues[0]?.message ?? "Invalid search filters" }, { status: 400 })
    }
    const msg = err instanceof Error ? err.message : "NPPES search failed"
    return NextResponse.json({ error: msg }, { status: 400 })
  }
}
