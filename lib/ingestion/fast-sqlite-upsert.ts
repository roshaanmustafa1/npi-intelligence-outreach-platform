import path from "node:path"
import crypto from "node:crypto"
import { DatabaseSync } from "node:sqlite"
import { normalizePhoneNumber } from "@/lib/contacts/phone"
import type { NormalizedProviderInput } from "@/lib/nppes/types"

let cachedDb: DatabaseSync | null = null

function resolveSqlitePath(): string {
  const url = process.env.DATABASE_URL || "file:./data/npi.db"
  const rel = url.replace(/^file:/, "")
  // Prisma resolves relative paths in schema.prisma relative to prisma/
  return path.isAbsolute(rel) ? rel : path.resolve(process.cwd(), "prisma", rel)
}

function getSqliteDb(): DatabaseSync {
  if (cachedDb) return cachedDb
  const dbPath = resolveSqlitePath()
  const db = new DatabaseSync(dbPath)
  db.exec("PRAGMA journal_mode = WAL;")
  db.exec("PRAGMA synchronous = NORMAL;")
  db.exec("PRAGMA cache_size = -64000;")
  db.exec("PRAGMA temp_store = MEMORY;")
  cachedDb = db
  return db
}

export function closeFastSqliteDb(): void {
  if (cachedDb) {
    cachedDb.close()
    cachedDb = null
  }
}

export function updateSqliteImportJob(
  jobId: string,
  fields: {
    status?: string
    processedRows?: number
    insertedRows?: number
    updatedRows?: number
    failedRows?: number
    lastCheckpoint?: number
    errorSummary?: string | null
    completedAt?: Date | null
  }
): void {
  const db = getSqliteDb()
  db.exec("PRAGMA busy_timeout = 15000;")
  const nowIso = new Date().toISOString()
  db.prepare(`
    UPDATE ImportJob
    SET status = COALESCE(?, status),
        processedRows = COALESCE(?, processedRows),
        insertedRows = COALESCE(?, insertedRows),
        updatedRows = COALESCE(?, updatedRows),
        failedRows = COALESCE(?, failedRows),
        lastCheckpoint = COALESCE(?, lastCheckpoint),
        errorSummary = COALESCE(?, errorSummary),
        completedAt = COALESCE(?, completedAt),
        updatedAt = ?
    WHERE id = ?
  `).run(
    fields.status ?? null,
    fields.processedRows ?? null,
    fields.insertedRows ?? null,
    fields.updatedRows ?? null,
    fields.failedRows ?? null,
    fields.lastCheckpoint ?? null,
    fields.errorSummary ?? null,
    fields.completedAt ? fields.completedAt.toISOString() : null,
    nowIso,
    jobId
  )
}

/**
 * High-throughput transactional batch upsert using Node's native node:sqlite DatabaseSync.
 * Preserves existing records via ON CONFLICT upserts and avoids Prisma per-row overhead.
 */
export function fastSqliteUpsertBatch(
  providers: NormalizedProviderInput[],
  datasetVersionId?: string | null
): { inserted: number; updated: number } {
  if (providers.length === 0) return { inserted: 0, updated: 0 }

  const db = getSqliteDb()
  const nowIso = new Date().toISOString()

  const checkExistingStmt = db.prepare("SELECT 1 FROM Provider WHERE npi = ? LIMIT 1")
  const lookupTaxDescStmt = db.prepare(
    "SELECT displayName FROM TaxonomyReference WHERE code = ? LIMIT 1"
  )

  const upsertProviderStmt = db.prepare(`
    INSERT INTO Provider (
      npi, entityType, status, replacementNpi, ein, organizationName,
      lastName, firstName, middleName, namePrefix, nameSuffix, credential,
      sexCode, isSoleProprietor, isOrganizationSubpart, parentOrgLbn, parentOrgTin,
      authOfficialLastName, authOfficialFirstName, authOfficialMiddleName,
      authOfficialTitle, authOfficialPhone, authOfficialPrefix, authOfficialSuffix,
      authOfficialCredential, enumerationDate, lastUpdateDate, certificationDate,
      deactivationDate, deactivationReason, reactivationDate,
      primaryTaxonomyCode, primaryTaxonomyDesc, practiceCity, practiceState,
      practiceZip, practicePhone, mailingPhone, hasPhone,
      sourceSystem, datasetVersionId, rawSourceJson, createdAt, updatedAt
    ) VALUES (
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?, ?
    )
    ON CONFLICT(npi) DO UPDATE SET
      entityType = excluded.entityType,
      status = excluded.status,
      replacementNpi = excluded.replacementNpi,
      ein = excluded.ein,
      organizationName = excluded.organizationName,
      lastName = excluded.lastName,
      firstName = excluded.firstName,
      middleName = excluded.middleName,
      namePrefix = excluded.namePrefix,
      nameSuffix = excluded.nameSuffix,
      credential = excluded.credential,
      sexCode = excluded.sexCode,
      isSoleProprietor = excluded.isSoleProprietor,
      isOrganizationSubpart = excluded.isOrganizationSubpart,
      parentOrgLbn = excluded.parentOrgLbn,
      parentOrgTin = excluded.parentOrgTin,
      authOfficialLastName = excluded.authOfficialLastName,
      authOfficialFirstName = excluded.authOfficialFirstName,
      authOfficialMiddleName = excluded.authOfficialMiddleName,
      authOfficialTitle = excluded.authOfficialTitle,
      authOfficialPhone = excluded.authOfficialPhone,
      authOfficialPrefix = excluded.authOfficialPrefix,
      authOfficialSuffix = excluded.authOfficialSuffix,
      authOfficialCredential = excluded.authOfficialCredential,
      enumerationDate = excluded.enumerationDate,
      lastUpdateDate = excluded.lastUpdateDate,
      certificationDate = excluded.certificationDate,
      deactivationDate = excluded.deactivationDate,
      deactivationReason = excluded.deactivationReason,
      reactivationDate = excluded.reactivationDate,
      primaryTaxonomyCode = excluded.primaryTaxonomyCode,
      primaryTaxonomyDesc = COALESCE(excluded.primaryTaxonomyDesc, Provider.primaryTaxonomyDesc),
      practiceCity = excluded.practiceCity,
      practiceState = excluded.practiceState,
      practiceZip = excluded.practiceZip,
      practicePhone = excluded.practicePhone,
      mailingPhone = excluded.mailingPhone,
      hasPhone = excluded.hasPhone,
      sourceSystem = excluded.sourceSystem,
      datasetVersionId = COALESCE(excluded.datasetVersionId, Provider.datasetVersionId),
      updatedAt = excluded.updatedAt
  `)

  const deleteTaxStmt = db.prepare("DELETE FROM ProviderTaxonomy WHERE npi = ?")
  const insertTaxStmt = db.prepare(`
    INSERT INTO ProviderTaxonomy (
      id, npi, taxonomyCode, taxonomyRefCode, slotIndex, isPrimary, switchRaw, licenseNumber, licenseState, taxonomyGroup
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  const deleteAddrStmt = db.prepare("DELETE FROM ProviderAddress WHERE npi = ?")
  const insertAddrStmt = db.prepare(`
    INSERT INTO ProviderAddress (
      id, npi, addressType, line1, line2, city, state, postalCode, zip5, countryCode
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  const deletePhoneStmt = db.prepare("DELETE FROM ProviderPhone WHERE npi = ?")
  const insertPhoneStmt = db.prepare(`
    INSERT INTO ProviderPhone (
      id, npi, phoneType, rawNumber, normalizedE164, isValid, isDuplicate
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `)

  let inserted = 0
  let updated = 0

  db.exec("BEGIN IMMEDIATE")
  try {
    for (const item of providers) {
      const exists = Boolean(checkExistingStmt.get(item.npi))
      if (exists) updated++
      else inserted++

      const primaryTax =
        item.taxonomies.find((t) => t.isPrimary) ?? item.taxonomies[0] ?? null
      const primaryTaxCode = primaryTax?.taxonomyCode ?? null
      let primaryTaxDesc: string | null = primaryTax?.description ?? null
      if (!primaryTaxDesc && primaryTaxCode) {
        const ref = lookupTaxDescStmt.get(primaryTaxCode) as { displayName?: string } | undefined
        if (ref?.displayName) primaryTaxDesc = ref.displayName
      }

      const practiceAddr = item.addresses.find((a) => a.addressType === "PRACTICE")
      const practicePhone = item.phones.find((p) => p.phoneType === "PRACTICE")?.rawNumber ?? null
      const mailingPhone = item.phones.find((p) => p.phoneType === "MAILING")?.rawNumber ?? null
      const hasPhone = practicePhone || mailingPhone || item.authOfficialPhone ? 1 : 0

      upsertProviderStmt.run(
        item.npi,
        item.entityType,
        item.status,
        item.replacementNpi ?? null,
        item.ein ?? null,
        item.organizationName ?? null,
        item.lastName ?? null,
        item.firstName ?? null,
        item.middleName ?? null,
        item.namePrefix ?? null,
        item.nameSuffix ?? null,
        item.credential ?? null,
        item.sexCode ?? null,
        item.isSoleProprietor ?? null,
        item.isOrganizationSubpart ?? null,
        item.parentOrgLbn ?? null,
        item.parentOrgTin ?? null,
        item.authOfficialLastName ?? null,
        item.authOfficialFirstName ?? null,
        item.authOfficialMiddleName ?? null,
        item.authOfficialTitle ?? null,
        item.authOfficialPhone ?? null,
        item.authOfficialPrefix ?? null,
        item.authOfficialSuffix ?? null,
        item.authOfficialCredential ?? null,
        item.enumerationDate ? item.enumerationDate.toISOString() : null,
        item.lastUpdateDate ? item.lastUpdateDate.toISOString() : null,
        item.certificationDate ? item.certificationDate.toISOString() : null,
        item.deactivationDate ? item.deactivationDate.toISOString() : null,
        item.deactivationReason ?? null,
        item.reactivationDate ? item.reactivationDate.toISOString() : null,
        primaryTaxCode,
        primaryTaxDesc,
        practiceAddr?.city ?? null,
        practiceAddr?.state ?? null,
        practiceAddr?.zip5 ?? null,
        practicePhone,
        mailingPhone,
        hasPhone,
        item.sourceSystem,
        datasetVersionId ?? null,
        null, // Avoid storing 330-column JSON duplicate per row during multi-million row bulk load
        nowIso,
        nowIso
      )

      if (exists) {
        deleteTaxStmt.run(item.npi)
        deleteAddrStmt.run(item.npi)
        deletePhoneStmt.run(item.npi)
      }

      for (const t of item.taxonomies) {
        const refExists = lookupTaxDescStmt.get(t.taxonomyCode)
        insertTaxStmt.run(
          crypto.randomUUID(),
          item.npi,
          t.taxonomyCode,
          refExists ? t.taxonomyCode : null,
          t.slotIndex,
          t.isPrimary ? 1 : 0,
          t.switchRaw,
          t.licenseNumber,
          t.licenseState,
          t.taxonomyGroup
        )
      }

      for (const a of item.addresses) {
        insertAddrStmt.run(
          crypto.randomUUID(),
          item.npi,
          a.addressType,
          a.line1,
          a.line2,
          a.city,
          a.state,
          a.postalCode,
          a.zip5,
          a.countryCode ?? "US"
        )
      }

      for (const ph of item.phones) {
        const norm = normalizePhoneNumber(ph.rawNumber)
        insertPhoneStmt.run(
          crypto.randomUUID(),
          item.npi,
          ph.phoneType,
          ph.rawNumber,
          norm?.normalizedE164 ?? null,
          norm?.isValid ? 1 : 0,
          0
        )
      }
    }
    db.exec("COMMIT")
  } catch (err) {
    db.exec("ROLLBACK")
    throw err
  }

  return { inserted, updated }
}
