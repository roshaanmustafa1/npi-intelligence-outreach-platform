import "dotenv/config"
import fs from "node:fs"
import path from "node:path"
import { inspectDatasetFile, runBulkImportJob } from "../lib/ingestion/bulk-importer"
import { closeFastSqliteDb } from "../lib/ingestion/fast-sqlite-upsert"
import { prisma } from "../lib/db/prisma"

function resolveDatasetPath(explicitArg?: string): string {
  if (explicitArg) return explicitArg

  const dataDir = path.join(process.cwd(), "data")
  if (fs.existsSync(dataDir)) {
    const entries = fs.readdirSync(dataDir)
    const mainCsv = entries.find(
      (f) =>
        f.toLowerCase().startsWith("npidata_pfile_") &&
        f.toLowerCase().endsWith(".csv") &&
        !f.toLowerCase().includes("fileheader")
    )
    if (mainCsv) return path.join(dataDir, mainCsv)

    const zipFile = entries.find((f) => f.toLowerCase().endsWith(".zip"))
    if (zipFile) return path.join(dataDir, zipFile)
  }

  return (
    process.env.NPPES_DEFAULT_DATASET_PATH ||
    "C:\\Users\\Roshaan's Pc\\Downloads\\NPPES_Data_Dissemination_September_2026_V2.zip"
  )
}

async function main() {
  const args = process.argv.slice(2)
  const fileArg = args.find((a) => a.startsWith("--file="))?.split("=")[1]
  const limitArg = args.find((a) => a.startsWith("--limit="))?.split("=")[1]
  const resumeArg = args.find((a) => a.startsWith("--resume="))?.split("=")[1]
  const batchArg = args.find((a) => a.startsWith("--batch="))?.split("=")[1]

  const filePath = resolveDatasetPath(fileArg)
  const maxRowsLimit = limitArg !== undefined ? (Number(limitArg) > 0 ? Number(limitArg) : null) : null
  const resumeFromRow = resumeArg ? Number(resumeArg) : 0
  const batchSize = batchArg ? Number(batchArg) : 5000

  console.log(`Inspecting dataset: ${filePath}`)
  const inspection = await inspectDatasetFile(filePath)
  console.log(`Target entry: ${inspection.targetEntryName} (${inspection.columnCount} columns)`)
  console.log(`Valid NPI header: ${inspection.hasNpiColumn}, Taxonomy header: ${inspection.hasTaxonomyColumns}`)

  console.log(
    `Starting streaming import (maxRowsLimit=${maxRowsLimit ?? "UNLIMITED"}, resumeFromRow=${resumeFromRow}, batchSize=${batchSize})...`
  )
  const start = Date.now()
  const result = await runBulkImportJob({
    filePath,
    maxRowsLimit,
    resumeFromRow,
    batchSize,
  })

  const elapsedSec = ((Date.now() - start) / 1000).toFixed(1)
  console.log(`Import complete in ${elapsedSec}s:`, result)
}

main()
  .catch((err) => {
    console.error("Import failed:", err)
    process.exit(1)
  })
  .finally(async () => {
    closeFastSqliteDb()
    await prisma.$disconnect()
  })
