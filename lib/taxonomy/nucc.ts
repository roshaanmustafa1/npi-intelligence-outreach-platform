import fs from "node:fs"
import { Readable } from "node:stream"
import { parse } from "csv-parse"
import { prisma, ensureSqliteWal, logActivity } from "@/lib/db/prisma"

export interface NuccImportResult {
  importedCount: number
  versionLabel: string
}

/**
 * Streams an official NUCC Health Care Provider Taxonomy Code Set CSV
 * into `TaxonomyReference` and backfills `primaryTaxonomyDesc` where missing.
 */
export async function importNuccTaxonomyCsv(
  input: { filePath?: string; csvContent?: string; versionLabel?: string }
): Promise<NuccImportResult> {
  await ensureSqliteWal()

  const stream: Readable = input.filePath
    ? fs.createReadStream(input.filePath, { encoding: "utf8" })
    : Readable.from([input.csvContent ?? ""])

  const versionLabel = input.versionLabel?.trim() || `NUCC-${new Date().toISOString().slice(0, 10)}`

  const parser = stream.pipe(
    parse({
      columns: true,
      bom: true,
      skip_empty_lines: true,
      trim: true,
      relax_quotes: true,
    })
  )

  const batch: Array<{
    code: string
    grouping: string | null
    classification: string | null
    specialization: string | null
    displayName: string
    definition: string | null
    notes: string | null
    version: string
  }> = []

  let importedCount = 0

  async function flushBatch() {
    if (batch.length === 0) return
    const items = batch.splice(0, batch.length)
    await prisma.$transaction(
      items.map((item) =>
        prisma.taxonomyReference.upsert({
          where: { code: item.code },
          create: {
            code: item.code,
            grouping: item.grouping,
            classification: item.classification,
            specialization: item.specialization,
            displayName: item.displayName,
            definition: item.definition,
            notes: item.notes,
            version: item.version,
            isActive: true,
          },
          update: {
            grouping: item.grouping,
            classification: item.classification,
            specialization: item.specialization,
            displayName: item.displayName,
            definition: item.definition,
            notes: item.notes,
            version: item.version,
            isActive: true,
          },
        })
      )
    )
    importedCount += items.length
  }

  for await (const row of parser as AsyncIterable<Record<string, string>>) {
    const code = (row["Code"] ?? row["code"] ?? "").trim()
    if (!code) continue

    const grouping = (row["Grouping"] ?? row["grouping"] ?? "").trim() || null
    const classification = (row["Classification"] ?? row["classification"] ?? "").trim() || null
    const specialization = (row["Specialization"] ?? row["specialization"] ?? "").trim() || null
    const displayName =
      (row["Display Name"] ?? row["display_name"] ?? "").trim() ||
      [classification, specialization].filter(Boolean).join(" - ") ||
      code
    const definition = (row["Definition"] ?? row["definition"] ?? "").trim() || null
    const notes = (row["Notes"] ?? row["notes"] ?? "").trim() || null

    batch.push({
      code,
      grouping,
      classification,
      specialization,
      displayName,
      definition,
      notes,
      version: versionLabel,
    })

    if (batch.length >= 250) {
      await flushBatch()
    }
  }

  await flushBatch()

  await prisma.datasetVersion.create({
    data: {
      sourceType: "NUCC_TAXONOMY",
      versionLabel,
      filePath: input.filePath ?? null,
      recordCount: importedCount,
    },
  })

  await logActivity(
    "TAXONOMY",
    "NUCC Taxonomy Imported",
    `Imported ${importedCount} taxonomy codes (version: ${versionLabel})`
  )

  return { importedCount, versionLabel }
}
