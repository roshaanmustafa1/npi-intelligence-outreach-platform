import fs from "node:fs"
import path from "node:path"
import crypto from "node:crypto"
import { DatabaseSync } from "node:sqlite"
import { parse } from "csv-parse"
import { extractZip5, parseNppesDate } from "@/lib/nppes/types"
import { normalizePhoneNumber } from "@/lib/contacts/phone"
import { logActivity } from "@/lib/db/prisma"

export interface CompanionImportStats {
  file: string
  totalSourceRows: number
  linkedRows: number
  unmatchedNpiRows: number
  duplicateSkippedRows: number
}

function resolveSqlitePath(): string {
  const url = process.env.DATABASE_URL || "file:./data/npi.db"
  const rel = url.replace(/^file:/, "")
  return path.isAbsolute(rel) ? rel : path.resolve(process.cwd(), "prisma", rel)
}

function hashFields(parts: Array<string | null | undefined>): string {
  return crypto
    .createHash("sha256")
    .update(parts.map((p) => p ?? "").join("|"))
    .digest("hex")
    .slice(0, 24)
}

function clean(v: string | undefined): string | null {
  if (!v) return null
  const t = v.trim()
  return t.length > 0 ? t : null
}

/**
 * Streams a companion CSV (pl_pfile, othername_pfile, or endpoint_pfile) into SQLite
 * using chunked transactions, NPI existence checks, and deterministic hash deduplication.
 */
export async function importCompanionCsv(
  kind: "pl" | "othername" | "endpoint",
  filePath: string,
  batchSize = 5000
): Promise<CompanionImportStats> {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Companion file not found: ${filePath}`)
  }

  const db = new DatabaseSync(resolveSqlitePath())
  db.exec("PRAGMA journal_mode = WAL;")
  db.exec("PRAGMA synchronous = NORMAL;")
  db.exec("PRAGMA busy_timeout = 10000;")
  db.exec("PRAGMA cache_size = -64000;")

  const checkNpiStmt = db.prepare("SELECT 1 FROM Provider WHERE npi = ? LIMIT 1")

  const insertPlStmt = db.prepare(`
    INSERT INTO ProviderSecondaryLocation (
      id, npi, recordHash, line1, line2, city, state, postalCode, zip5, countryCode, phone, phoneExt, fax, normalizedPhoneE164
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(npi, recordHash) DO NOTHING
  `)

  const insertOtherNameStmt = db.prepare(`
    INSERT INTO ProviderOtherName (
      id, npi, recordHash, otherOrganizationName, nameTypeCode, createdDate
    ) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(npi, recordHash) DO NOTHING
  `)

  const insertEndpointStmt = db.prepare(`
    INSERT INTO ProviderEndpoint (
      id, npi, recordHash, endpointType, endpointTypeDesc, endpoint, affiliation, endpointDesc,
      affiliationLegalName, useCode, useDesc, otherUseDesc, contentType, contentDesc,
      otherContentDesc, affLine1, affLine2, affCity, affState, affCountry, affPostalCode
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(npi, recordHash) DO NOTHING
  `)

  let totalSourceRows = 0
  let linkedRows = 0
  let unmatchedNpiRows = 0
  let duplicateSkippedRows = 0
  let chunk: Array<Record<string, string>> = []

  function flushChunk() {
    if (chunk.length === 0) return
    const rows = chunk
    chunk = []

    db.exec("BEGIN IMMEDIATE")
    try {
      for (const r of rows) {
        const npi = clean(r["NPI"])
        if (!npi || !checkNpiStmt.get(npi)) {
          unmatchedNpiRows++
          continue
        }

        if (kind === "pl") {
          const line1 = clean(r["Provider Secondary Practice Location Address- Address Line 1"])
          const line2 = clean(r["Provider Secondary Practice Location Address-  Address Line 2"])
          const city = clean(r["Provider Secondary Practice Location Address - City Name"])
          const state = clean(r["Provider Secondary Practice Location Address - State Name"])
          const postalCode = clean(r["Provider Secondary Practice Location Address - Postal Code"])
          const countryCode =
            clean(
              r["Provider Secondary Practice Location Address - Country Code (If outside U.S.)"]
            ) ?? "US"
          const phone = clean(
            r["Provider Secondary Practice Location Address - Telephone Number"]
          )
          const phoneExt = clean(
            r["Provider Secondary Practice Location Address - Telephone Extension"]
          )
          const fax = clean(r["Provider Practice Location Address - Fax Number"])
          const normPhone = normalizePhoneNumber(phone)
          const recordHash = hashFields([npi, line1, line2, city, state, postalCode, phone])

          const res = insertPlStmt.run(
            crypto.randomUUID(),
            npi,
            recordHash,
            line1,
            line2,
            city,
            state,
            postalCode,
            extractZip5(postalCode),
            countryCode,
            phone,
            phoneExt,
            fax,
            normPhone?.normalizedE164 ?? null
          )
          if (res.changes > 0) linkedRows++
          else duplicateSkippedRows++
        } else if (kind === "othername") {
          const otherOrg = clean(r["Provider Other Organization Name"])
          if (!otherOrg) continue
          const typeCode = clean(r["Provider Other Organization Name Type Code"])
          const createdDate = parseNppesDate(r["Created Date"])
          const recordHash = hashFields([npi, otherOrg, typeCode])

          const res = insertOtherNameStmt.run(
            crypto.randomUUID(),
            npi,
            recordHash,
            otherOrg,
            typeCode,
            createdDate ? createdDate.toISOString() : null
          )
          if (res.changes > 0) linkedRows++
          else duplicateSkippedRows++
        } else {
          const endpoint = clean(r["Endpoint"])
          if (!endpoint) continue
          const endpointType = clean(r["Endpoint Type"])
          const endpointTypeDesc = clean(r["Endpoint Type Description"])
          const affiliation = clean(r["Affiliation"])
          const endpointDesc = clean(r["Endpoint Description"])
          const affiliationLegalName = clean(r["Affiliation Legal Business Name"])
          const useCode = clean(r["Use Code"])
          const useDesc = clean(r["Use Description"])
          const otherUseDesc = clean(r["Other Use Description"])
          const contentType = clean(r["Content Type"])
          const contentDesc = clean(r["Content Description"])
          const otherContentDesc = clean(r["Other Content Description"])
          const affLine1 = clean(r["Affiliation Address Line One"])
          const affLine2 = clean(r["Affiliation Address Line Two"])
          const affCity = clean(r["Affiliation Address City"])
          const affState = clean(r["Affiliation Address State"])
          const affCountry = clean(r["Affiliation Address Country"])
          const affPostalCode = clean(r["Affiliation Address Postal Code"])
          const recordHash = hashFields([npi, endpointType, endpoint, affiliationLegalName])

          const res = insertEndpointStmt.run(
            crypto.randomUUID(),
            npi,
            recordHash,
            endpointType,
            endpointTypeDesc,
            endpoint,
            affiliation,
            endpointDesc,
            affiliationLegalName,
            useCode,
            useDesc,
            otherUseDesc,
            contentType,
            contentDesc,
            otherContentDesc,
            affLine1,
            affLine2,
            affCity,
            affState,
            affCountry,
            affPostalCode
          )
          if (res.changes > 0) linkedRows++
          else duplicateSkippedRows++
        }
      }
      db.exec("COMMIT")
    } catch (err) {
      db.exec("ROLLBACK")
      throw err
    }
  }

  try {
    const parser = fs.createReadStream(filePath, { encoding: "utf8" }).pipe(
      parse({
        columns: true,
        bom: true,
        skip_empty_lines: true,
        relax_quotes: true,
      })
    )

    for await (const row of parser as AsyncIterable<Record<string, string>>) {
      totalSourceRows++
      chunk.push(row)
      if (chunk.length >= batchSize) {
        flushChunk()
      }
    }
    flushChunk()

    await logActivity(
      "IMPORT",
      `Companion ${kind} Imported`,
      `${path.basename(filePath)}: ${linkedRows} linked, ${unmatchedNpiRows} unmatched NPIs, ${duplicateSkippedRows} duplicates skipped`
    )

    return {
      file: path.basename(filePath),
      totalSourceRows,
      linkedRows,
      unmatchedNpiRows,
      duplicateSkippedRows,
    }
  } finally {
    db.close()
  }
}
