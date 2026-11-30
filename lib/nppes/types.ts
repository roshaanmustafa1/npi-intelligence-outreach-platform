export interface NormalizedTaxonomyInput {
  slotIndex: number
  taxonomyCode: string
  description?: string | null
  isPrimary: boolean
  switchRaw: string | null
  licenseNumber: string | null
  licenseState: string | null
  taxonomyGroup: string | null
}

export interface NormalizedAddressInput {
  addressType: "PRACTICE" | "MAILING"
  line1: string | null
  line2: string | null
  city: string | null
  state: string | null
  postalCode: string | null
  zip5: string | null
  countryCode: string | null
}

export interface NormalizedPhoneInput {
  phoneType: "PRACTICE" | "MAILING" | "AUTH_OFFICIAL" | "PRACTICE_FAX" | "MAILING_FAX"
  rawNumber: string
}

export interface NormalizedProviderInput {
  npi: string
  entityType: "1" | "2"
  status: "A" | "D"
  replacementNpi?: string | null
  ein?: string | null
  organizationName?: string | null
  lastName?: string | null
  firstName?: string | null
  middleName?: string | null
  namePrefix?: string | null
  nameSuffix?: string | null
  credential?: string | null
  sexCode?: string | null
  isSoleProprietor?: string | null
  isOrganizationSubpart?: string | null
  parentOrgLbn?: string | null
  parentOrgTin?: string | null
  authOfficialLastName?: string | null
  authOfficialFirstName?: string | null
  authOfficialMiddleName?: string | null
  authOfficialTitle?: string | null
  authOfficialPhone?: string | null
  authOfficialPrefix?: string | null
  authOfficialSuffix?: string | null
  authOfficialCredential?: string | null
  enumerationDate?: Date | null
  lastUpdateDate?: Date | null
  certificationDate?: Date | null
  deactivationDate?: Date | null
  deactivationReason?: string | null
  reactivationDate?: Date | null
  sourceSystem: "BULK_CSV" | "NPPES_API"
  rawSourceJson?: string | null
  taxonomies: NormalizedTaxonomyInput[]
  addresses: NormalizedAddressInput[]
  phones: NormalizedPhoneInput[]
}

export function extractZip5(postalCode: string | null | undefined): string | null {
  if (!postalCode) return null
  const digits = postalCode.replace(/\D/g, "")
  return digits.length >= 5 ? digits.slice(0, 5) : null
}

export function parseNppesDate(value: string | null | undefined): Date | null {
  if (!value) return null
  const trimmed = value.trim()
  if (!trimmed) return null

  // Handle MM/DD/YYYY (CMS CSV format)
  const slashMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed)
  if (slashMatch) {
    const [, mm, dd, yyyy] = slashMatch
    const d = new Date(`${yyyy}-${mm}-${dd}T00:00:00.000Z`)
    return Number.isNaN(d.getTime()) ? null : d
  }

  // Handle YYYY-MM-DD (NPPES API format)
  const isoDate = new Date(trimmed.length === 10 ? `${trimmed}T00:00:00.000Z` : trimmed)
  return Number.isNaN(isoDate.getTime()) ? null : isoDate
}
