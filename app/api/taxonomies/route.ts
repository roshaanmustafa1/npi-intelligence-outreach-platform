import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { prisma, ensureSqliteWal } from "@/lib/db/prisma"
import { importNuccTaxonomyCsv } from "@/lib/taxonomy/nucc"

const ImportTaxonomySchema = z.object({
  filePath: z.string().trim().min(1).optional(),
  csvContent: z.string().min(1).optional(),
  versionLabel: z.string().trim().optional(),
})

export async function GET(req: NextRequest) {
  try {
    await ensureSqliteWal()
    const q = req.nextUrl.searchParams.get("q")?.trim() || ""
    const limit = Math.min(200, Math.max(10, Number(req.nextUrl.searchParams.get("limit") || 50)))

    const where = q
      ? {
          OR: [
            { code: { contains: q } },
            { displayName: { contains: q } },
            { classification: { contains: q } },
            { specialization: { contains: q } },
            { grouping: { contains: q } },
          ],
        }
      : {}

    const [references, totalCount, usedCounts] = await Promise.all([
      prisma.taxonomyReference.findMany({
        where,
        take: limit,
        orderBy: { code: "asc" },
      }),
      prisma.taxonomyReference.count({ where }),
      prisma.providerTaxonomy.groupBy({
        by: ["taxonomyCode"],
        _count: { npi: true },
        orderBy: { _count: { npi: "desc" } },
        take: 30,
      }),
    ])

    return NextResponse.json({
      references,
      totalCount,
      topUsedCodes: usedCounts.map((u) => ({
        code: u.taxonomyCode,
        providerCount: u._count.npi,
      })),
    })
  } catch (err) {
    console.error("GET /api/taxonomies error:", err)
    return NextResponse.json({ error: "Failed to search taxonomies" }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") ?? ""
    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData()
      const file = formData.get("file")
      const versionLabel = formData.get("versionLabel")
      if (!(file instanceof File)) {
        return NextResponse.json({ error: "No CSV file uploaded" }, { status: 400 })
      }
      const csvContent = await file.text()
      const res = await importNuccTaxonomyCsv({
        csvContent,
        versionLabel: typeof versionLabel === "string" ? versionLabel : undefined,
      })
      return NextResponse.json(res)
    }

    const body = await req.json()
    const parsed = ImportTaxonomySchema.parse(body)
    if (!parsed.filePath && !parsed.csvContent) {
      return NextResponse.json(
        { error: "Provide either filePath or csvContent for NUCC taxonomy import" },
        { status: 400 }
      )
    }

    const res = await importNuccTaxonomyCsv(parsed)
    return NextResponse.json(res)
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.issues[0]?.message ?? "Invalid input" }, { status: 400 })
    }
    const msg = err instanceof Error ? err.message : "Taxonomy import failed"
    return NextResponse.json({ error: msg }, { status: 400 })
  }
}
