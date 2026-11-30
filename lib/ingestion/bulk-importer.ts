import fs from "node:fs"
import path from "node:path"
import { Readable } from "node:stream"
import yauzl from "yauzl"
import { parse } from "csv-parse"
import { prisma, ensureSqliteWal, logActivity } from "@/lib/db/prisma"
import { upsertProvidersBatch } from "@/lib/nppes/persist"
import { fastSqliteUpsertBatch, updateSqliteImportJob } from "@/lib/ingestion/fast-sqlite-upsert"
import {
  extractZip5,
  parseNppesDate,
  type NormalizedAddressInput,
  type NormalizedPhoneInput,
  type NormalizedProviderInput,
  type NormalizedTaxonomyInput,
} from "@/lib/nppes/types"

export interface DatasetInspectionResult {
  filePath: string
  fileName: string
  fileSizeBytes: number
  isZip: boolean
  targetEntryName: string | null
  targetEntrySizeBytes: number | null
  headers: string[]
  columnCount: number
  sampleRows: Array<Record<string, string>>
  hasNpiColumn: boolean
  hasTaxonomyColumns: boolean
}

function openCsvStreamFromPath(
  filePath: string
): Promise<{ stream: Readable; entryName: string; entrySize: number | null; cleanup: () => void }> {
  const isZip = filePath.toLowerCase().endsWith(".zip")
  if (!isZip) {
    const stat = fs.statSync(filePath)
    const stream = fs.createReadStream(filePath, { encoding: "utf8" })
    return Promise.resolve({
      stream,
      entryName: path.basename(filePath),
      entrySize: stat.size,
      cleanup: () => stream.destroy(),
    })
  }

  return new Promise((resolve, reject) => {
    yauzl.open(filePath, { lazyEntries: true }, (err, zipfile) => {
      if (err || !zipfile) {
        return reject(err ?? new Error("Failed to open ZIP archive"))
      }

      let found = false
      zipfile.readEntry()

      zipfile.on("entry", (entry) => {
        const lower = entry.fileName.toLowerCase()
        // Pick the main NPPES data CSV (not _fileheader.csv, not pl_pfile, not endpoint_pfile, not othername_pfile)
        const isMainNpiCsv =
          lower.endsWith(".csv") &&
          !lower.includes("fileheader") &&
          (lower.includes("npidata_pfile") || !lower.includes("_pfile_"))

        if (isMainNpiCsv && !found) {
          found = true
          zipfile.openReadStream(entry, (streamErr, readStream) => {
            if (streamErr || !readStream) {
              zipfile.close()
              return reject(streamErr ?? new Error("Failed to open ZIP entry stream"))
            }
            resolve({
              stream: readStream,
              entryName: entry.fileName,
              entrySize: entry.uncompressedSize,
              cleanup: () => {
                readStream.destroy()
                zipfile.close()
              },
            })
          })
        } else {
          zipfile.readEntry()
        }
      })

      zipfile.on("end", () => {
        if (!found) {
          zipfile.close()
          reject(new Error("No main NPPES CSV file found inside ZIP archive"))
        }
      })

      zipfile.on("error", (zipErr) => {
        reject(zipErr)
      })
    })
  })
}

/**
 * Inspects the actual NPPES dataset file (ZIP or CSV) without loading it into memory.
 * Returns exact headers, column count, and first 3 sample rows.
 */
export async function inspectDatasetFile(filePath: string): Promise<DatasetInspectionResult> {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Dataset file not found at path: ${filePath}`)
  }

  const stat = fs.statSync(filePath)
  const isZip = filePath.toLowerCase().endsWith(".zip")
  const { stream, entryName, entrySize, cleanup } = await openCsvStreamFromPath(filePath)

  try {
    const parser = stream.pipe(
      parse({
        columns: false,
        bom: true,
        to_line: 4,
        relax_quotes: true,
      })
    )

    const rows: string[][] = []
    for await (const record of parser as AsyncIterable<string[]>) {
      rows.push(record)
      if (rows.length >= 4) break
    }

    const headers = rows[0] ?? []
    const sampleRows = rows.slice(1).map((r) => {
      const obj: Record<string, string> = {}
      // Include key preview columns
      const previewCols = [0, 1, 4, 5, 6, 10, 30, 31, 32, 34, 36, 47, 50]
      for (const idx of previewCols) {
        if (headers[idx]) {
          obj[headers[idx]] = r[idx] ?? ""
        }
      }
      return obj
    })

    return {
      filePath,
      fileName: path.basename(filePath),
      fileSizeBytes: stat.size,
      isZip,
      targetEntryName: entryName,
      targetEntrySizeBytes: entrySize,
      headers,
      columnCount: headers.length,
      sampleRows,
      hasNpiColumn: headers.includes("NPI"),
      hasTaxonomyColumns: headers.includes("Healthcare Provider Taxonomy Code_1"),
    }
  } finally {
    cleanup()
  }
}

function clean(val: string | undefined): string | null {
  if (!val) return null
  const t = val.trim()
  return t.length > 0 ? t : null
}

/**
 * Maps a single 330-column NPPES CSV row object into NormalizedProviderInput.
 */
export function normalizeBulkCsvRow(row: Record<string, string>): NormalizedProviderInput {
  const npi = clean(row["NPI"])
  if (!npi || !/^\d{10}$/.test(npi)) {
    throw new Error(`Invalid or missing NPI: "${row["NPI"] ?? ""}"`)
  }

  const entityRaw = clean(row["Entity Type Code"])
  const deactivationDate = parseNppesDate(row["NPI Deactivation Date"])
  const reactivationDate = parseNppesDate(row["NPI Reactivation Date"])
  const isDeactivated =
    Boolean(deactivationDate) &&
    (!reactivationDate || deactivationDate!.getTime() > reactivationDate.getTime())

  // Entity Type Code can be blank on deactivated-only rows; default safely to "1" if org name absent
  const orgName = clean(row["Provider Organization Name (Legal Business Name)"])
  const entityType: "1" | "2" = entityRaw === "2" || (!entityRaw && Boolean(orgName)) ? "2" : "1"

  const taxonomies: NormalizedTaxonomyInput[] = []
  for (let i = 1; i <= 15; i++) {
    const code = clean(row[`Healthcare Provider Taxonomy Code_${i}`])
    if (!code) continue
    const sw = clean(row[`Healthcare Provider Primary Taxonomy Switch_${i}`])
    taxonomies.push({
      slotIndex: i,
      taxonomyCode: code,
      isPrimary: sw === "Y",
      switchRaw: sw,
      licenseNumber: clean(row[`Provider License Number_${i}`]),
      licenseState: clean(row[`Provider License Number State Code_${i}`]),
      taxonomyGroup: clean(row[`Healthcare Provider Taxonomy Group_${i}`]),
    })
  }

  const addresses: NormalizedAddressInput[] = []
  const phones: NormalizedPhoneInput[] = []

  const pracLine1 = clean(row["Provider First Line Business Practice Location Address"])
  const pracCity = clean(row["Provider Business Practice Location Address City Name"])
  const pracState = clean(row["Provider Business Practice Location Address State Name"])
  const pracPostal = clean(row["Provider Business Practice Location Address Postal Code"])
  if (pracLine1 || pracCity || pracState || pracPostal) {
    addresses.push({
      addressType: "PRACTICE",
      line1: pracLine1,
      line2: clean(row["Provider Second Line Business Practice Location Address"]),
      city: pracCity,
      state: pracState,
      postalCode: pracPostal,
      zip5: extractZip5(pracPostal),
      countryCode:
        clean(row["Provider Business Practice Location Address Country Code (If outside U.S.)"]) ??
        "US",
    })
  }

  const mailLine1 = clean(row["Provider First Line Business Mailing Address"])
  const mailCity = clean(row["Provider Business Mailing Address City Name"])
  const mailState = clean(row["Provider Business Mailing Address State Name"])
  const mailPostal = clean(row["Provider Business Mailing Address Postal Code"])
  if (mailLine1 || mailCity || mailState || mailPostal) {
    addresses.push({
      addressType: "MAILING",
      line1: mailLine1,
      line2: clean(row["Provider Second Line Business Mailing Address"]),
      city: mailCity,
      state: mailState,
      postalCode: mailPostal,
      zip5: extractZip5(mailPostal),
      countryCode:
        clean(row["Provider Business Mailing Address Country Code (If outside U.S.)"]) ?? "US",
    })
  }

  const pracPhone = clean(row["Provider Business Practice Location Address Telephone Number"])
  if (pracPhone) phones.push({ phoneType: "PRACTICE", rawNumber: pracPhone })

  const pracFax = clean(row["Provider Business Practice Location Address Fax Number"])
  if (pracFax) phones.push({ phoneType: "PRACTICE_FAX", rawNumber: pracFax })

  const mailPhone = clean(row["Provider Business Mailing Address Telephone Number"])
  if (mailPhone) phones.push({ phoneType: "MAILING", rawNumber: mailPhone })

  const mailFax = clean(row["Provider Business Mailing Address Fax Number"])
  if (mailFax) phones.push({ phoneType: "MAILING_FAX", rawNumber: mailFax })

  const authPhone = clean(row["Authorized Official Telephone Number"])
  if (authPhone) phones.push({ phoneType: "AUTH_OFFICIAL", rawNumber: authPhone })

  // Note: rawSourceJson is omitted during multi-million-row bulk import to conserve storage & memory
  return {
    npi,
    entityType,
    status: isDeactivated ? "D" : "A",
    replacementNpi: clean(row["Replacement NPI"]),
    ein: clean(row["Employer Identification Number (EIN)"]),
    organizationName: orgName,
    lastName: clean(row["Provider Last Name (Legal Name)"]),
    firstName: clean(row["Provider First Name"]),
    middleName: clean(row["Provider Middle Name"]),
    namePrefix: clean(row["Provider Name Prefix Text"]),
    nameSuffix: clean(row["Provider Name Suffix Text"]),
    credential: clean(row["Provider Credential Text"]),
    sexCode: clean(row["Provider Sex Code"]),
    isSoleProprietor: clean(row["Is Sole Proprietor"]),
    isOrganizationSubpart: clean(row["Is Organization Subpart"]),
    parentOrgLbn: clean(row["Parent Organization LBN"]),
    parentOrgTin: clean(row["Parent Organization TIN"]),
    authOfficialLastName: clean(row["Authorized Official Last Name"]),
    authOfficialFirstName: clean(row["Authorized Official First Name"]),
    authOfficialMiddleName: clean(row["Authorized Official Middle Name"]),
    authOfficialTitle: clean(row["Authorized Official Title or Position"]),
    authOfficialPhone: authPhone,
    authOfficialPrefix: clean(row["Authorized Official Name Prefix Text"]),
    authOfficialSuffix: clean(row["Authorized Official Name Suffix Text"]),
    authOfficialCredential: clean(row["Authorized Official Credential Text"]),
    enumerationDate: parseNppesDate(row["Provider Enumeration Date"]),
    lastUpdateDate: parseNppesDate(row["Last Update Date"]),
    certificationDate: parseNppesDate(row["Certification Date"]),
    deactivationDate,
    deactivationReason: clean(row["NPI Deactivation Reason Code"]),
    reactivationDate,
    sourceSystem: "BULK_CSV",
    rawSourceJson: null,
    taxonomies,
    addresses,
    phones,
  }
}

/**
 * Streams an NPPES CSV or ZIP file into PostgreSQL/SQLite in bounded-memory chunks.
 * Supports resumability via `skipRows`, optional `maxRowsLimit`, and live ImportJob tracking.
 */
export async function runBulkImportJob(options: {
  filePath: string
  jobId?: string
  maxRowsLimit?: number | null
  resumeFromRow?: number
  batchSize?: number
  versionLabel?: string
}): Promise<{ jobId: string; processedRows: number; insertedRows: number; updatedRows: number; failedRows: number }> {
  await ensureSqliteWal()

  const {
    filePath,
    maxRowsLimit = null,
    resumeFromRow = 0,
    batchSize = 500,
    versionLabel = `NPPES-${new Date().toISOString().slice(0, 10)}`,
  } = options

  if (!fs.existsSync(filePath)) {
    throw new Error(`File not found: ${filePath}`)
  }

  const isZip = filePath.toLowerCase().endsWith(".zip")

  const datasetVersion = await prisma.datasetVersion.create({
    data: {
      sourceType: "BULK_MONTHLY",
      versionLabel,
      fileName: path.basename(filePath),
      filePath,
    },
  })

  const job = options.jobId
    ? await prisma.importJob.update({
        where: { id: options.jobId },
        data: {
          status: "RUNNING",
          startedAt: new Date(),
          datasetVersionId: datasetVersion.id,
        },
      })
    : await prisma.importJob.create({
        data: {
          datasetVersionId: datasetVersion.id,
          sourceType: isZip ? "BULK_ZIP" : "BULK_CSV",
          sourcePath: filePath,
          status: "RUNNING",
          maxRowsLimit,
          lastCheckpoint: resumeFromRow,
          startedAt: new Date(),
        },
      })

  const { stream, cleanup } = await openCsvStreamFromPath(filePath)

  let rowIndex = 0
  let processedRows = 0
  let insertedRows = 0
  let updatedRows = 0
  let failedRows = 0
  let batch: NormalizedProviderInput[] = []

  try {
    const parser = stream.pipe(
      parse({
        columns: true,
        bom: true,
        skip_empty_lines: true,
        relax_quotes: true,
      })
    )

    for await (const rawRow of parser as AsyncIterable<Record<string, string>>) {
      rowIndex++
      if (rowIndex <= resumeFromRow) {
        continue
      }

      if (maxRowsLimit && processedRows >= maxRowsLimit) {
        break
      }

      try {
        const normalized = normalizeBulkCsvRow(rawRow)
        batch.push(normalized)
      } catch (rowErr) {
        failedRows++
        await prisma.importError.create({
          data: {
            importJobId: job.id,
            rowNumber: rowIndex,
            npi: rawRow["NPI"] ?? null,
            errorMessage: rowErr instanceof Error ? rowErr.message : "Row normalization error",
            rawSnippet: JSON.stringify(rawRow).slice(0, 1000),
          },
        })
      }

      processedRows++

      if (batch.length >= batchSize) {
        const isSqlite = (process.env.DATABASE_URL ?? "file:").startsWith("file:")
        const res = isSqlite
          ? fastSqliteUpsertBatch(batch, datasetVersion.id)
          : await upsertProvidersBatch(batch, datasetVersion.id)
        insertedRows += res.inserted
        updatedRows += res.updated
        batch = []

        if (isSqlite) {
          updateSqliteImportJob(job.id, {
            processedRows,
            insertedRows,
            updatedRows,
            failedRows,
            lastCheckpoint: rowIndex,
          })
        } else {
          await prisma.importJob.update({
            where: { id: job.id },
            data: {
              processedRows,
              insertedRows,
              updatedRows,
              failedRows,
              lastCheckpoint: rowIndex,
            },
          })
        }
      }
    }

    if (batch.length > 0) {
      const isSqlite = (process.env.DATABASE_URL ?? "file:").startsWith("file:")
      const res = isSqlite
        ? fastSqliteUpsertBatch(batch, datasetVersion.id)
        : await upsertProvidersBatch(batch, datasetVersion.id)
      insertedRows += res.inserted
      updatedRows += res.updated
    }

    const isSqliteFinal = (process.env.DATABASE_URL ?? "file:").startsWith("file:")
    if (isSqliteFinal) {
      updateSqliteImportJob(job.id, {
        status: "COMPLETED",
        processedRows,
        insertedRows,
        updatedRows,
        failedRows,
        lastCheckpoint: rowIndex,
        completedAt: new Date(),
      })
    } else {
      await prisma.importJob.update({
        where: { id: job.id },
        data: {
          status: "COMPLETED",
          processedRows,
          insertedRows,
          updatedRows,
          failedRows,
          lastCheckpoint: rowIndex,
          completedAt: new Date(),
        },
      })
    }

    await prisma.datasetVersion.update({
      where: { id: datasetVersion.id },
      data: { recordCount: insertedRows + updatedRows },
    })

    await logActivity(
      "IMPORT",
      "Bulk Import Completed",
      `Job ${job.id}: processed ${processedRows} rows (${insertedRows} inserted, ${updatedRows} updated, ${failedRows} failed)`
    )

    return { jobId: job.id, processedRows, insertedRows, updatedRows, failedRows }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown bulk import error"
    await prisma.importJob.update({
      where: { id: job.id },
      data: {
        status: "FAILED",
        processedRows,
        insertedRows,
        updatedRows,
        failedRows,
        lastCheckpoint: rowIndex,
        errorSummary: message,
        completedAt: new Date(),
      },
    })
    throw err
  } finally {
    cleanup()
  }
}
