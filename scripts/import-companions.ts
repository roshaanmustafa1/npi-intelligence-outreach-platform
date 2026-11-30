import "dotenv/config"
import fs from "node:fs"
import path from "node:path"
import { importCompanionCsv } from "../lib/ingestion/companion-importer"
import { prisma } from "../lib/db/prisma"

async function main() {
  const dataDir = path.join(process.cwd(), "data")
  const files = fs.readdirSync(dataDir)

  const plFile = files.find((f) => f.startsWith("pl_pfile_") && f.endsWith(".csv") && !f.includes("fileheader"))
  const otherFile = files.find((f) => f.startsWith("othername_pfile_") && f.endsWith(".csv") && !f.includes("fileheader"))
  const endpointFile = files.find((f) => f.startsWith("endpoint_pfile_") && f.endsWith(".csv") && !f.includes("fileheader"))

  if (plFile) {
    console.log("Importing Secondary Practice Locations:", plFile)
    console.log(await importCompanionCsv("pl", path.join(dataDir, plFile)))
  }
  if (otherFile) {
    console.log("Importing Other Provider Names:", otherFile)
    console.log(await importCompanionCsv("othername", path.join(dataDir, otherFile)))
  }
  if (endpointFile) {
    console.log("Importing Healthcare Endpoints:", endpointFile)
    console.log(await importCompanionCsv("endpoint", path.join(dataDir, endpointFile)))
  }
}

main()
  .catch((err) => {
    console.error("Companion import failed:", err)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
