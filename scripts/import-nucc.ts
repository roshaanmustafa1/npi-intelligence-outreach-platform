import "dotenv/config"
import { importNuccTaxonomyCsv } from "../lib/taxonomy/nucc"
import { prisma } from "../lib/db/prisma"

async function main() {
  const filePath = process.argv[2] || "data/nucc_taxonomy_261.csv"
  const versionLabel = process.argv[3] || "NUCC-26.1"
  const res = await importNuccTaxonomyCsv({ filePath, versionLabel })
  console.log("NUCC Taxonomy import result:", res)
}

main()
  .catch((err) => {
    console.error("NUCC import failed:", err)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
