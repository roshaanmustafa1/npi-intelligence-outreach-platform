import { prisma, ensureSqliteWal } from "@/lib/db/prisma"
import { normalizePhoneNumber } from "@/lib/contacts/phone"
import type { NormalizedProviderInput } from "@/lib/nppes/types"

/**
 * Persists a batch of normalized NPPES provider records safely using upserts.
 * Preserves existing records when updating and never fabricates missing fields.
 */
export async function upsertProvidersBatch(
  providers: NormalizedProviderInput[],
  datasetVersionId?: string | null
): Promise<{ inserted: number; updated: number }> {
  if (providers.length === 0) return { inserted: 0, updated: 0 }
  await ensureSqliteWal()

  const npis = providers.map((p) => p.npi)
  const existing = await prisma.provider.findMany({
    where: { npi: { in: npis } },
    select: { npi: true },
  })
  const existingSet = new Set(existing.map((e) => e.npi))

  // Preload matching taxonomy reference descriptions for fast lookup
  const allTaxCodes = Array.from(
    new Set(providers.flatMap((p) => p.taxonomies.map((t) => t.taxonomyCode)))
  )
  const taxRefs =
    allTaxCodes.length > 0
      ? await prisma.taxonomyReference.findMany({
          where: { code: { in: allTaxCodes } },
          select: { code: true, displayName: true },
        })
      : []
  const taxRefMap = new Map(taxRefs.map((r) => [r.code, r.displayName]))

  let inserted = 0
  let updated = 0

  await prisma.$transaction(
    async (tx) => {
      for (const item of providers) {
        const isExisting = existingSet.has(item.npi)
        if (isExisting) updated++
        else inserted++

        const primaryTax =
          item.taxonomies.find((t) => t.isPrimary) ?? item.taxonomies[0] ?? null
        const primaryTaxCode = primaryTax?.taxonomyCode ?? null
        const primaryTaxDesc =
          (primaryTaxCode ? taxRefMap.get(primaryTaxCode) : null) ??
          primaryTax?.description ??
          null

        const practiceAddr = item.addresses.find((a) => a.addressType === "PRACTICE")
        const practicePhone = item.phones.find((p) => p.phoneType === "PRACTICE")?.rawNumber ?? null
        const mailingPhone = item.phones.find((p) => p.phoneType === "MAILING")?.rawNumber ?? null
        const hasPhone = Boolean(practicePhone || mailingPhone || item.authOfficialPhone)

        await tx.provider.upsert({
          where: { npi: item.npi },
          create: {
            npi: item.npi,
            entityType: item.entityType,
            status: item.status,
            replacementNpi: item.replacementNpi ?? null,
            ein: item.ein ?? null,
            organizationName: item.organizationName ?? null,
            lastName: item.lastName ?? null,
            firstName: item.firstName ?? null,
            middleName: item.middleName ?? null,
            namePrefix: item.namePrefix ?? null,
            nameSuffix: item.nameSuffix ?? null,
            credential: item.credential ?? null,
            sexCode: item.sexCode ?? null,
            isSoleProprietor: item.isSoleProprietor ?? null,
            isOrganizationSubpart: item.isOrganizationSubpart ?? null,
            parentOrgLbn: item.parentOrgLbn ?? null,
            parentOrgTin: item.parentOrgTin ?? null,
            authOfficialLastName: item.authOfficialLastName ?? null,
            authOfficialFirstName: item.authOfficialFirstName ?? null,
            authOfficialMiddleName: item.authOfficialMiddleName ?? null,
            authOfficialTitle: item.authOfficialTitle ?? null,
            authOfficialPhone: item.authOfficialPhone ?? null,
            authOfficialPrefix: item.authOfficialPrefix ?? null,
            authOfficialSuffix: item.authOfficialSuffix ?? null,
            authOfficialCredential: item.authOfficialCredential ?? null,
            enumerationDate: item.enumerationDate ?? null,
            lastUpdateDate: item.lastUpdateDate ?? null,
            certificationDate: item.certificationDate ?? null,
            deactivationDate: item.deactivationDate ?? null,
            deactivationReason: item.deactivationReason ?? null,
            reactivationDate: item.reactivationDate ?? null,
            primaryTaxonomyCode: primaryTaxCode,
            primaryTaxonomyDesc: primaryTaxDesc,
            practiceCity: practiceAddr?.city ?? null,
            practiceState: practiceAddr?.state ?? null,
            practiceZip: practiceAddr?.zip5 ?? null,
            practicePhone,
            mailingPhone,
            hasPhone,
            sourceSystem: item.sourceSystem,
            datasetVersionId: datasetVersionId ?? null,
            rawSourceJson: item.rawSourceJson ?? null,
          },
          update: {
            entityType: item.entityType,
            status: item.status,
            replacementNpi: item.replacementNpi ?? null,
            ein: item.ein ?? null,
            organizationName: item.organizationName ?? null,
            lastName: item.lastName ?? null,
            firstName: item.firstName ?? null,
            middleName: item.middleName ?? null,
            namePrefix: item.namePrefix ?? null,
            nameSuffix: item.nameSuffix ?? null,
            credential: item.credential ?? null,
            sexCode: item.sexCode ?? null,
            isSoleProprietor: item.isSoleProprietor ?? null,
            isOrganizationSubpart: item.isOrganizationSubpart ?? null,
            parentOrgLbn: item.parentOrgLbn ?? null,
            parentOrgTin: item.parentOrgTin ?? null,
            authOfficialLastName: item.authOfficialLastName ?? null,
            authOfficialFirstName: item.authOfficialFirstName ?? null,
            authOfficialMiddleName: item.authOfficialMiddleName ?? null,
            authOfficialTitle: item.authOfficialTitle ?? null,
            authOfficialPhone: item.authOfficialPhone ?? null,
            authOfficialPrefix: item.authOfficialPrefix ?? null,
            authOfficialSuffix: item.authOfficialSuffix ?? null,
            authOfficialCredential: item.authOfficialCredential ?? null,
            enumerationDate: item.enumerationDate ?? null,
            lastUpdateDate: item.lastUpdateDate ?? null,
            certificationDate: item.certificationDate ?? null,
            deactivationDate: item.deactivationDate ?? null,
            deactivationReason: item.deactivationReason ?? null,
            reactivationDate: item.reactivationDate ?? null,
            primaryTaxonomyCode: primaryTaxCode,
            primaryTaxonomyDesc: primaryTaxDesc,
            practiceCity: practiceAddr?.city ?? null,
            practiceState: practiceAddr?.state ?? null,
            practiceZip: practiceAddr?.zip5 ?? null,
            practicePhone,
            mailingPhone,
            hasPhone,
            sourceSystem: item.sourceSystem,
            datasetVersionId: datasetVersionId ?? undefined,
            rawSourceJson: item.rawSourceJson ?? undefined,
          },
        })

        // Replace child associations cleanly for this provider
        if (isExisting) {
          await tx.providerTaxonomy.deleteMany({ where: { npi: item.npi } })
          await tx.providerAddress.deleteMany({ where: { npi: item.npi } })
          await tx.providerPhone.deleteMany({ where: { npi: item.npi } })
        }

        if (item.taxonomies.length > 0) {
          await tx.providerTaxonomy.createMany({
            data: item.taxonomies.map((t) => ({
              npi: item.npi,
              taxonomyCode: t.taxonomyCode,
              taxonomyRefCode: taxRefMap.has(t.taxonomyCode) ? t.taxonomyCode : null,
              slotIndex: t.slotIndex,
              isPrimary: t.isPrimary,
              switchRaw: t.switchRaw,
              licenseNumber: t.licenseNumber,
              licenseState: t.licenseState,
              taxonomyGroup: t.taxonomyGroup,
            })),
          })
        }

        if (item.addresses.length > 0) {
          await tx.providerAddress.createMany({
            data: item.addresses.map((a) => ({
              npi: item.npi,
              addressType: a.addressType,
              line1: a.line1,
              line2: a.line2,
              city: a.city,
              state: a.state,
              postalCode: a.postalCode,
              zip5: a.zip5,
              countryCode: a.countryCode ?? "US",
            })),
          })
        }

        if (item.phones.length > 0) {
          await tx.providerPhone.createMany({
            data: item.phones.map((ph) => {
              const norm = normalizePhoneNumber(ph.rawNumber)
              return {
                npi: item.npi,
                phoneType: ph.phoneType,
                rawNumber: ph.rawNumber,
                normalizedE164: norm?.normalizedE164 ?? null,
                isValid: norm?.isValid ?? false,
                isDuplicate: false,
              }
            }),
          })
        }
      }
    },
    { timeout: 60000 }
  )

  return { inserted, updated }
}
