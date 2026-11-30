import { z } from "zod"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db/prisma"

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

const ci = { mode: "insensitive" } as const

/** Filters over the providers already saved in PostgreSQL. */
export function buildProviderWhere(filters: ProviderSearchFilters): Prisma.ProviderWhereInput {
  const andConditions: Prisma.ProviderWhereInput[] = []

  if (filters.npi) {
    andConditions.push({ npi: { startsWith: filters.npi } })
  }

  if (filters.name) {
    for (const term of filters.name.split(/\s+/).filter(Boolean)) {
      andConditions.push({
        OR: [
          { firstName: { contains: term, ...ci } },
          { lastName: { contains: term, ...ci } },
          { middleName: { contains: term, ...ci } },
        ],
      })
    }
  }

  if (filters.organization) {
    andConditions.push({ organizationName: { contains: filters.organization, ...ci } })
  }

  if (filters.taxonomyCode) {
    const code = filters.taxonomyCode.toUpperCase()
    if (filters.taxonomyScope === "PRIMARY") {
      andConditions.push({
        OR: [
          { primaryTaxonomyCode: { startsWith: code } },
          { taxonomies: { some: { taxonomyCode: { startsWith: code }, isPrimary: true } } },
        ],
      })
    } else if (filters.taxonomyScope === "SECONDARY") {
      andConditions.push({
        taxonomies: { some: { taxonomyCode: { startsWith: code }, isPrimary: false } },
      })
    } else {
      andConditions.push({
        taxonomies: { some: { taxonomyCode: { startsWith: code } } },
      })
    }
  }

  if (filters.taxonomyDescription) {
    const desc = filters.taxonomyDescription
    const refFilter: Prisma.TaxonomyReferenceWhereInput = {
      OR: [
        { displayName: { contains: desc, ...ci } },
        { classification: { contains: desc, ...ci } },
        { specialization: { contains: desc, ...ci } },
      ],
    }

    if (filters.taxonomyScope === "PRIMARY") {
      andConditions.push({
        OR: [
          { primaryTaxonomyDesc: { contains: desc, ...ci } },
          { taxonomies: { some: { isPrimary: true, taxonomyRef: refFilter } } },
        ],
      })
    } else if (filters.taxonomyScope === "SECONDARY") {
      andConditions.push({
        taxonomies: { some: { isPrimary: false, taxonomyRef: refFilter } },
      })
    } else {
      andConditions.push({
        OR: [
          { primaryTaxonomyDesc: { contains: desc, ...ci } },
          { taxonomies: { some: { taxonomyRef: refFilter } } },
        ],
      })
    }
  }

  if (filters.taxonomyCategory) {
    andConditions.push({
      taxonomies: {
        some: {
          taxonomyRef: {
            OR: [
              { grouping: { contains: filters.taxonomyCategory, ...ci } },
              { classification: { contains: filters.taxonomyCategory, ...ci } },
            ],
          },
        },
      },
    })
  }

  if (filters.alternateName) {
    andConditions.push({
      otherNames: {
        some: { otherOrganizationName: { contains: filters.alternateName, ...ci } },
      },
    })
  }

  if (filters.endpointQuery) {
    andConditions.push({
      endpoints: {
        some: {
          OR: [
            { endpoint: { contains: filters.endpointQuery, ...ci } },
            { endpointType: { contains: filters.endpointQuery, ...ci } },
            { affiliationLegalName: { contains: filters.endpointQuery, ...ci } },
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
          { practiceCity: { contains: filters.city, ...ci } },
          { secondaryLocations: { some: { city: { contains: filters.city, ...ci } } } },
        ],
      })
    } else {
      andConditions.push({ practiceCity: { contains: filters.city, ...ci } })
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

  return andConditions.length > 0 ? { AND: andConditions } : {}
}

/** Ordered NPIs of one page of saved providers, plus the total match count. */
export async function searchProviderNpis(
  filters: ProviderSearchFilters,
  page: { skip: number; take: number }
): Promise<{ total: number; npis: string[] }> {
  const where = buildProviderWhere(filters)
  const [total, rows] = await Promise.all([
    prisma.provider.count({ where }),
    prisma.provider.findMany({
      where,
      orderBy: { [filters.sortBy]: filters.sortOrder },
      skip: page.skip,
      take: page.take,
      select: { npi: true },
    }),
  ])
  return { total, npis: rows.map((r) => r.npi) }
}

export async function searchProviders(filters: ProviderSearchFilters) {
  const where = buildProviderWhere(filters)
  const skip = (filters.page - 1) * filters.pageSize

  const [total, items] = await Promise.all([
    prisma.provider.count({ where }),
    prisma.provider.findMany({
      where,
      orderBy: { [filters.sortBy]: filters.sortOrder },
      skip,
      take: filters.pageSize,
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
    }),
  ])

  return {
    items,
    total,
    page: filters.page,
    pageSize: filters.pageSize,
    totalPages: Math.max(1, Math.ceil(total / filters.pageSize)),
  }
}
