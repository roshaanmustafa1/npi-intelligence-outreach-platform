import { z } from "zod"
import { Prisma } from "@prisma/client"
import { prisma, ensureSqliteWal } from "@/lib/db/prisma"

export const ProviderSearchSchema = z.object({
  npi: z.string().trim().optional(),
  name: z.string().trim().optional(),
  organization: z.string().trim().optional(),
  taxonomyCode: z.string().trim().optional(),
  taxonomyDescription: z.string().trim().optional(),
  taxonomyCategory: z.string().trim().optional(),
  taxonomyScope: z.enum(["ALL", "PRIMARY", "SECONDARY"]).default("ALL"),
  state: z.string().trim().max(2).optional(),
  city: z.string().trim().optional(),
  zip: z.string().trim().optional(),
  includeSecondaryLocations: z.coerce.boolean().default(false),
  multipleLocationsOnly: z.coerce.boolean().default(false),
  alternateName: z.string().trim().optional(),
  endpointQuery: z.string().trim().optional(),
  entityType: z.enum(["ALL", "1", "2"]).default("ALL"),
  status: z.enum(["ALL", "A", "D"]).default("ALL"),
  phoneStatus: z.enum(["ALL", "AVAILABLE", "MISSING"]).default("ALL"),
  enumFrom: z.string().trim().optional(),
  enumTo: z.string().trim().optional(),
  updatedFrom: z.string().trim().optional(),
  updatedTo: z.string().trim().optional(),
  sortBy: z
    .enum([
      "npi",
      "lastName",
      "organizationName",
      "practiceState",
      "enumerationDate",
      "lastUpdateDate",
    ])
    .default("npi"),
  sortOrder: z.enum(["asc", "desc"]).default("asc"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
})

export type ProviderSearchFilters = z.infer<typeof ProviderSearchSchema>

/**
 * Resolve the taxonomy filters (code / description / category) to concrete NUCC
 * codes using the small TaxonomyReference table. Returns null when no taxonomy
 * filter is set.
 */
async function resolveTaxonomyCodes(filters: ProviderSearchFilters): Promise<string[] | null> {
  const { taxonomyCode, taxonomyDescription, taxonomyCategory } = filters
  if (!taxonomyCode && !taxonomyDescription && !taxonomyCategory) return null

  const and: Prisma.TaxonomyReferenceWhereInput[] = []
  const upperCode = taxonomyCode?.toUpperCase()
  if (upperCode) and.push({ code: { startsWith: upperCode } })
  if (taxonomyDescription) {
    and.push({
      OR: [
        { displayName: { contains: taxonomyDescription } },
        { classification: { contains: taxonomyDescription } },
        { specialization: { contains: taxonomyDescription } },
      ],
    })
  }
  if (taxonomyCategory) {
    and.push({
      OR: [
        { grouping: { contains: taxonomyCategory } },
        { classification: { contains: taxonomyCategory } },
      ],
    })
  }

  const refs = await prisma.taxonomyReference.findMany({
    where: { AND: and },
    select: { code: true },
  })
  const codes = new Set(refs.map((r) => r.code))
  // A provider may carry an exact code that is missing from the reference table.
  if (upperCode && !taxonomyDescription && !taxonomyCategory && /^[0-9A-Z]{10}$/.test(upperCode)) {
    codes.add(upperCode)
  }
  return [...codes]
}

/** SQL yielding the NPIs of providers holding one of `codes` in the requested slot scope. */
function taxonomyNpiSql(
  codes: string[],
  scope: ProviderSearchFilters["taxonomyScope"]
): Prisma.Sql {
  const list = Prisma.join(codes)
  const primaryPart = Prisma.sql`SELECT npi FROM Provider WHERE primaryTaxonomyCode IN (${list})`
  const slotPart = (cond: Prisma.Sql) =>
    Prisma.sql`SELECT npi FROM ProviderTaxonomy WHERE taxonomyCode IN (${list}) AND ${cond}`

  if (scope === "PRIMARY") {
    return Prisma.sql`${primaryPart} UNION ${slotPart(Prisma.sql`isPrimary = 1`)}`
  }
  if (scope === "SECONDARY") return slotPart(Prisma.sql`isPrimary = 0`)
  return Prisma.sql`${primaryPart} UNION ${slotPart(Prisma.sql`1 = 1`)}`
}

/** Prisma relation form of the taxonomy filter; correct but slow on large tables. */
function relationTaxonomyWhere(
  codes: string[],
  scope: ProviderSearchFilters["taxonomyScope"]
): Prisma.ProviderWhereInput {
  if (scope === "PRIMARY") {
    return {
      OR: [
        { primaryTaxonomyCode: { in: codes } },
        { taxonomies: { some: { taxonomyCode: { in: codes }, isPrimary: true } } },
      ],
    }
  }
  if (scope === "SECONDARY") {
    return { taxonomies: { some: { taxonomyCode: { in: codes }, isPrimary: false } } }
  }
  return {
    OR: [
      { primaryTaxonomyCode: { in: codes } },
      { taxonomies: { some: { taxonomyCode: { in: codes } } } },
    ],
  }
}

export interface ProviderQuery {
  /** Every filter except the taxonomy ones. */
  where: Prisma.ProviderWhereInput
  /** Resolved NUCC codes of the taxonomy filters, or null when none is set. */
  taxonomyCodes: string[] | null
}

export async function buildProviderQuery(filters: ProviderSearchFilters): Promise<ProviderQuery> {
  const andConditions: Prisma.ProviderWhereInput[] = []

  if (filters.npi) {
    andConditions.push({ npi: { startsWith: filters.npi } })
  }

  if (filters.name) {
    const terms = filters.name.split(/\s+/).filter(Boolean)
    for (const term of terms) {
      andConditions.push({
        OR: [
          { firstName: { contains: term } },
          { lastName: { contains: term } },
          { middleName: { contains: term } },
        ],
      })
    }
  }

  if (filters.organization) {
    andConditions.push({ organizationName: { contains: filters.organization } })
  }

  const taxonomyCodes = await resolveTaxonomyCodes(filters)

  if (filters.alternateName) {
    andConditions.push({
      otherNames: {
        some: { otherOrganizationName: { contains: filters.alternateName } },
      },
    })
  }

  if (filters.endpointQuery) {
    andConditions.push({
      endpoints: {
        some: {
          OR: [
            { endpoint: { contains: filters.endpointQuery } },
            { endpointType: { contains: filters.endpointQuery } },
            { affiliationLegalName: { contains: filters.endpointQuery } },
          ],
        },
      },
    })
  }

  if (filters.multipleLocationsOnly) {
    andConditions.push({
      secondaryLocations: { some: {} },
    })
  }

  if (filters.state) {
    const st = filters.state.toUpperCase()
    if (filters.includeSecondaryLocations) {
      andConditions.push({
        OR: [{ practiceState: st }, { secondaryLocations: { some: { state: st } } }],
      })
    } else {
      andConditions.push({ practiceState: st })
    }
  }

  if (filters.city) {
    if (filters.includeSecondaryLocations) {
      andConditions.push({
        OR: [
          { practiceCity: { contains: filters.city } },
          { secondaryLocations: { some: { city: { contains: filters.city } } } },
        ],
      })
    } else {
      andConditions.push({ practiceCity: { contains: filters.city } })
    }
  }

  if (filters.zip) {
    if (filters.includeSecondaryLocations) {
      andConditions.push({
        OR: [
          { practiceZip: { startsWith: filters.zip } },
          { secondaryLocations: { some: { zip5: { startsWith: filters.zip } } } },
        ],
      })
    } else {
      andConditions.push({ practiceZip: { startsWith: filters.zip } })
    }
  }

  if (filters.entityType !== "ALL") {
    andConditions.push({ entityType: filters.entityType })
  }

  if (filters.status !== "ALL") {
    andConditions.push({ status: filters.status })
  }

  if (filters.phoneStatus === "AVAILABLE") {
    andConditions.push({ hasPhone: true })
  } else if (filters.phoneStatus === "MISSING") {
    andConditions.push({ hasPhone: false })
  }

  if (filters.enumFrom || filters.enumTo) {
    const enumRange: Prisma.DateTimeNullableFilter = {}
    if (filters.enumFrom) enumRange.gte = new Date(filters.enumFrom)
    if (filters.enumTo) enumRange.lte = new Date(filters.enumTo)
    andConditions.push({ enumerationDate: enumRange })
  }

  if (filters.updatedFrom || filters.updatedTo) {
    const updRange: Prisma.DateTimeNullableFilter = {}
    if (filters.updatedFrom) updRange.gte = new Date(filters.updatedFrom)
    if (filters.updatedTo) updRange.lte = new Date(filters.updatedTo)
    andConditions.push({ lastUpdateDate: updRange })
  }

  return {
    where: andConditions.length > 0 ? { AND: andConditions } : {},
    taxonomyCodes,
  }
}

// Prisma splits `IN` lists of ~1000+ values into separate queries and applies
// `take`/`skip` to each piece, which breaks pagination. Keep every query's NPI
// list below that threshold and page the merged result in memory instead.
const NPI_CHUNK_SIZE = 800
// Above this many taxonomy NPIs (combined with other filters) use the relation filter.
const MAX_INLINE_TAXONOMY_NPIS = 50000

function compareSortValues(a: unknown, b: unknown): number {
  if (a === b) return 0
  if (a === null || a === undefined) return -1 // SQLite sorts NULL first
  if (b === null || b === undefined) return 1
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime()
  return (a as string) < (b as string) ? -1 : 1
}

/**
 * Returns the total match count and the ordered NPIs of one page for the given
 * filters, without loading full provider rows.
 */
export async function searchProviderNpis(
  filters: ProviderSearchFilters,
  page: { skip: number; take: number }
): Promise<{ total: number; npis: string[] }> {
  await ensureSqliteWal()
  const { where, taxonomyCodes } = await buildProviderQuery(filters)
  const { sortBy, sortOrder, taxonomyScope } = filters

  const plainSearch = async (finalWhere: Prisma.ProviderWhereInput) => {
    const [total, rows] = await Promise.all([
      prisma.provider.count({ where: finalWhere }),
      prisma.provider.findMany({
        where: finalWhere,
        orderBy: { [sortBy]: sortOrder },
        skip: page.skip,
        take: page.take,
        select: { npi: true },
      }),
    ])
    return { total, npis: rows.map((r) => r.npi) }
  }

  if (taxonomyCodes === null) return plainSearch(where)
  if (taxonomyCodes.length === 0) return { total: 0, npis: [] }

  const npiSql = taxonomyNpiSql(taxonomyCodes, taxonomyScope)

  if (Object.keys(where).length === 0) {
    // Taxonomy is the only filter: count and page entirely in SQL via the indexes.
    const dir = sortOrder === "asc" ? Prisma.sql`ASC` : Prisma.sql`DESC`
    const pageQuery =
      sortBy === "npi"
        ? Prisma.sql`SELECT npi FROM (${npiSql}) ORDER BY npi ${dir} LIMIT ${page.take} OFFSET ${page.skip}`
        : Prisma.sql`SELECT p.npi AS npi FROM Provider p WHERE p.npi IN (${npiSql})
            ORDER BY p.${Prisma.raw(sortBy)} ${dir}, p.npi ASC LIMIT ${page.take} OFFSET ${page.skip}`
    const [countRows, pageRows] = await Promise.all([
      prisma.$queryRaw<{ c: bigint | number }[]>(Prisma.sql`SELECT COUNT(*) AS c FROM (${npiSql})`),
      prisma.$queryRaw<{ npi: string }[]>(pageQuery),
    ])
    return { total: Number(countRows[0]?.c ?? 0), npis: pageRows.map((r) => r.npi) }
  }

  const matched = await prisma.$queryRaw<{ npi: string }[]>(
    Prisma.sql`SELECT npi FROM (${npiSql}) LIMIT ${MAX_INLINE_TAXONOMY_NPIS + 1}`
  )
  if (matched.length > MAX_INLINE_TAXONOMY_NPIS) {
    return plainSearch({ AND: [where, relationTaxonomyWhere(taxonomyCodes, taxonomyScope)] })
  }
  const taxonomyNpis = matched.map((r) => r.npi)

  if (taxonomyNpis.length <= NPI_CHUNK_SIZE) {
    return plainSearch({ AND: [where, { npi: { in: taxonomyNpis } }] })
  }

  const entries: { npi: string; key: unknown }[] = []
  const select = { npi: true, [sortBy]: true } as Prisma.ProviderSelect
  for (let i = 0; i < taxonomyNpis.length; i += NPI_CHUNK_SIZE) {
    const rows = await prisma.provider.findMany({
      where: { AND: [where, { npi: { in: taxonomyNpis.slice(i, i + NPI_CHUNK_SIZE) } }] },
      select,
    })
    for (const row of rows) {
      entries.push({ npi: row.npi, key: (row as Record<string, unknown>)[sortBy] })
    }
  }

  const dir = sortOrder === "asc" ? 1 : -1
  entries.sort((a, b) => {
    const byKey = compareSortValues(a.key, b.key)
    return byKey !== 0 ? dir * byKey : a.npi < b.npi ? -1 : a.npi > b.npi ? 1 : 0
  })
  return {
    total: entries.length,
    npis: entries.slice(page.skip, page.skip + page.take).map((e) => e.npi),
  }
}

export async function searchProviders(filters: ProviderSearchFilters) {
  const skip = (filters.page - 1) * filters.pageSize
  const { total, npis } = await searchProviderNpis(filters, { skip, take: filters.pageSize })

  const rows = npis.length
    ? await prisma.provider.findMany({
        where: { npi: { in: npis } },
        include: {
          taxonomies: {
            orderBy: { slotIndex: "asc" },
            include: {
              taxonomyRef: {
                select: { displayName: true, classification: true, specialization: true },
              },
            },
          },
          phones: true,
          addresses: true,
          _count: {
            select: {
              secondaryLocations: true,
              otherNames: true,
              endpoints: true,
            },
          },
        },
      })
    : []
  const byNpi = new Map(rows.map((r) => [r.npi, r]))
  const items = npis.flatMap((npi) => {
    const row = byNpi.get(npi)
    return row ? [row] : []
  })

  return {
    items,
    total,
    page: filters.page,
    pageSize: filters.pageSize,
    totalPages: Math.max(1, Math.ceil(total / filters.pageSize)),
  }
}
