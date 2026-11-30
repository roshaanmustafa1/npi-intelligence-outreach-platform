import { z } from "zod"
import {
  extractZip5,
  parseNppesDate,
  type NormalizedAddressInput,
  type NormalizedPhoneInput,
  type NormalizedProviderInput,
  type NormalizedTaxonomyInput,
} from "@/lib/nppes/types"

const NPPES_API_BASE = "https://npiregistry.cms.hhs.gov/api/"

export const NppesQuerySchema = z.object({
  number: z.string().trim().regex(/^\d{10}$/, "NPI must be 10 digits").optional(),
  enumeration_type: z.enum(["NPI-1", "NPI-2"]).optional(),
  taxonomy_description: z.string().trim().min(1).max(120).optional(),
  first_name: z.string().trim().min(1).max(100).optional(),
  last_name: z.string().trim().min(1).max(100).optional(),
  organization_name: z.string().trim().min(1).max(150).optional(),
  city: z.string().trim().min(1).max(100).optional(),
  state: z.string().trim().length(2).optional(),
  postal_code: z.string().trim().min(3).max(10).optional(),
  country_code: z.string().trim().length(2).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  skip: z.coerce.number().int().min(0).max(1000).default(0),
})

export type NppesQueryParams = z.infer<typeof NppesQuerySchema>

interface RawNppesAddress {
  address_purpose?: string
  address_1?: string
  address_2?: string
  city?: string
  state?: string
  postal_code?: string
  country_code?: string
  telephone_number?: string
  fax_number?: string
}

interface RawNppesTaxonomy {
  code?: string
  desc?: string
  primary?: boolean
  state?: string
  license?: string
  taxonomy_group?: string
}

interface RawNppesResult {
  number: string
  enumeration_type: string
  basic?: {
    first_name?: string
    last_name?: string
    middle_name?: string
    name_prefix?: string
    name_suffix?: string
    credential?: string
    organization_name?: string
    sole_proprietor?: string
    sex?: string
    enumeration_date?: string
    last_updated?: string
    certification_date?: string
    status?: string
    deactivation_reason_code?: string
    deactivation_date?: string
    reactivation_date?: string
    authorized_official_first_name?: string
    authorized_official_last_name?: string
    authorized_official_middle_name?: string
    authorized_official_title_or_position?: string
    authorized_official_telephone_number?: string
    authorized_official_name_prefix?: string
    authorized_official_name_suffix?: string
    authorized_official_credential?: string
  }
  addresses?: RawNppesAddress[]
  taxonomies?: RawNppesTaxonomy[]
}

interface RawNppesApiResponse {
  result_count?: number
  results?: RawNppesResult[]
  Errors?: Array<{ description?: string; number?: string }>
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export function normalizeNppesApiResult(raw: RawNppesResult): NormalizedProviderInput {
  const b = raw.basic ?? {}
  const entityType: "1" | "2" = raw.enumeration_type === "NPI-2" ? "2" : "1"
  const isDeactivated = Boolean(b.deactivation_date) || b.status === "D"

  const taxonomies: NormalizedTaxonomyInput[] = (raw.taxonomies ?? [])
    .filter((t) => Boolean(t.code))
    .slice(0, 15)
    .map((t, idx) => ({
      slotIndex: idx + 1,
      taxonomyCode: t.code!.trim(),
      description: t.desc?.trim() ?? null,
      isPrimary: Boolean(t.primary),
      switchRaw: t.primary ? "Y" : "N",
      licenseNumber: t.license?.trim() || null,
      licenseState: t.state?.trim() || null,
      taxonomyGroup: t.taxonomy_group?.trim() || null,
    }))

  const addresses: NormalizedAddressInput[] = []
  const phones: NormalizedPhoneInput[] = []

  const practice = raw.addresses?.find((a) => a.address_purpose === "LOCATION")
  const mailing = raw.addresses?.find((a) => a.address_purpose === "MAILING")

  if (practice) {
    addresses.push({
      addressType: "PRACTICE",
      line1: practice.address_1?.trim() || null,
      line2: practice.address_2?.trim() || null,
      city: practice.city?.trim() || null,
      state: practice.state?.trim() || null,
      postalCode: practice.postal_code?.trim() || null,
      zip5: extractZip5(practice.postal_code),
      countryCode: practice.country_code?.trim() || "US",
    })
    if (practice.telephone_number?.trim()) {
      phones.push({ phoneType: "PRACTICE", rawNumber: practice.telephone_number.trim() })
    }
    if (practice.fax_number?.trim()) {
      phones.push({ phoneType: "PRACTICE_FAX", rawNumber: practice.fax_number.trim() })
    }
  }

  if (mailing) {
    addresses.push({
      addressType: "MAILING",
      line1: mailing.address_1?.trim() || null,
      line2: mailing.address_2?.trim() || null,
      city: mailing.city?.trim() || null,
      state: mailing.state?.trim() || null,
      postalCode: mailing.postal_code?.trim() || null,
      zip5: extractZip5(mailing.postal_code),
      countryCode: mailing.country_code?.trim() || "US",
    })
    if (mailing.telephone_number?.trim()) {
      phones.push({ phoneType: "MAILING", rawNumber: mailing.telephone_number.trim() })
    }
    if (mailing.fax_number?.trim()) {
      phones.push({ phoneType: "MAILING_FAX", rawNumber: mailing.fax_number.trim() })
    }
  }

  if (b.authorized_official_telephone_number?.trim()) {
    phones.push({
      phoneType: "AUTH_OFFICIAL",
      rawNumber: b.authorized_official_telephone_number.trim(),
    })
  }

  return {
    npi: String(raw.number).trim(),
    entityType,
    status: isDeactivated ? "D" : "A",
    organizationName: b.organization_name?.trim() || null,
    lastName: b.last_name?.trim() || null,
    firstName: b.first_name?.trim() || null,
    middleName: b.middle_name?.trim() || null,
    namePrefix: b.name_prefix?.trim() || null,
    nameSuffix: b.name_suffix?.trim() || null,
    credential: b.credential?.trim() || null,
    sexCode: b.sex?.trim() || null,
    isSoleProprietor: b.sole_proprietor?.trim() || null,
    authOfficialLastName: b.authorized_official_last_name?.trim() || null,
    authOfficialFirstName: b.authorized_official_first_name?.trim() || null,
    authOfficialMiddleName: b.authorized_official_middle_name?.trim() || null,
    authOfficialTitle: b.authorized_official_title_or_position?.trim() || null,
    authOfficialPhone: b.authorized_official_telephone_number?.trim() || null,
    authOfficialPrefix: b.authorized_official_name_prefix?.trim() || null,
    authOfficialSuffix: b.authorized_official_name_suffix?.trim() || null,
    authOfficialCredential: b.authorized_official_credential?.trim() || null,
    enumerationDate: parseNppesDate(b.enumeration_date),
    lastUpdateDate: parseNppesDate(b.last_updated),
    certificationDate: parseNppesDate(b.certification_date),
    deactivationDate: parseNppesDate(b.deactivation_date),
    deactivationReason: b.deactivation_reason_code?.trim() || null,
    reactivationDate: parseNppesDate(b.reactivation_date),
    sourceSystem: "NPPES_API",
    rawSourceJson: JSON.stringify(raw),
    taxonomies,
    addresses,
    phones,
  }
}

export async function queryNppesApi(params: NppesQueryParams): Promise<{
  resultCount: number
  providers: NormalizedProviderInput[]
}> {
  const validated = NppesQuerySchema.parse(params)

  const hasFilter = Boolean(
    validated.number ||
      validated.first_name ||
      validated.last_name ||
      validated.organization_name ||
      validated.taxonomy_description ||
      validated.city ||
      validated.state ||
      validated.postal_code
  )
  if (!hasFilter) {
    throw new Error(
      "NPPES API requires at least one search criterion (NPI, name, organization, taxonomy, city, state, or postal code)."
    )
  }

  const url = new URL(NPPES_API_BASE)
  url.searchParams.set("version", "2.1")
  for (const [key, val] of Object.entries(validated)) {
    if (val !== undefined && val !== "") {
      url.searchParams.set(key, String(val))
    }
  }

  let lastError: Error | null = null
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) await sleep(400 * attempt)

    const res = await fetch(url.toString(), {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
    })

    if (res.status === 429 || res.status >= 500) {
      lastError = new Error(`NPPES API returned HTTP ${res.status}`)
      continue
    }

    if (!res.ok) {
      throw new Error(`NPPES API request failed with HTTP ${res.status}`)
    }

    const data = (await res.json()) as RawNppesApiResponse
    if (data.Errors && data.Errors.length > 0) {
      const msg = data.Errors.map((e) => e.description || e.number).join("; ")
      throw new Error(`NPPES API error: ${msg}`)
    }

    const results = data.results ?? []
    return {
      resultCount: data.result_count ?? results.length,
      providers: results.map(normalizeNppesApiResult),
    }
  }

  throw lastError ?? new Error("NPPES API request failed after retries")
}
