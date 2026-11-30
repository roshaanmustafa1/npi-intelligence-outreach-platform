# Run this after the active main provider import (ImportJob) finishes.
$ErrorActionPreference = "Stop"

Write-Host "Checking active ImportJob status..."
$status = node -e "import('node:sqlite').then(({DatabaseSync})=>{const db=new DatabaseSync('prisma/data/npi.db',{readOnly:true}); const j=db.prepare('SELECT status FROM ImportJob ORDER BY createdAt DESC LIMIT 1').get(); console.log(j?.status ?? 'NONE');})"
if ($status -eq "RUNNING") {
  Write-Error "Main provider import is still RUNNING. Wait for it to complete before running companion ingestion."
  exit 1
}

Write-Host "Regenerating Prisma client and pushing companion tables..."
npx prisma generate
npx prisma db push

Write-Host "Streaming companion datasets (pl_pfile, othername_pfile, endpoint_pfile)..."
npx tsx scripts/import-companions.ts

Write-Host "Backfilling primaryTaxonomyDesc from NUCC-26.1..."
node -e "import('node:sqlite').then(({DatabaseSync})=>{const db=new DatabaseSync('prisma/data/npi.db'); db.exec('PRAGMA journal_mode=WAL; UPDATE Provider SET primaryTaxonomyDesc = (SELECT displayName FROM TaxonomyReference WHERE TaxonomyReference.code = Provider.primaryTaxonomyCode) WHERE primaryTaxonomyCode IS NOT NULL AND primaryTaxonomyDesc IS NULL;'); console.log('Backfill complete.'); db.close();})"
