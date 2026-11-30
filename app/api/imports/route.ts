import fs from "node:fs"
import path from "node:path"
import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { prisma, ensureSqliteWal } from "@/lib/db/prisma"
import { runBulkImportJob } from "@/lib/ingestion/bulk-importer"
import { recomputeDuplicatePhones } from "@/lib/contacts/dedupe"

const StartImportSchema = z.object({
  filePath: z.string().trim().min(1).optional(),
  maxRowsLimit: z.number().int().positive().nullable().optional(),
  resumeFromRow: z.number().int().min(0).optional(),
  versionLabel: z.string().trim().optional(),
  action: z.enum(["import", "dedupe_phones"]).optional(),
})

export async function GET() {
  try {
    await ensureSqliteWal()
    const defaultPath = process.env.NPPES_DEFAULT_DATASET_PATH ?? ""
    const defaultExists = defaultPath ? fs.existsSync(defaultPath) : false

    const [jobs, versions] = await Promise.all([
      prisma.importJob.findMany({
        orderBy: { createdAt: "desc" },
        take: 25,
        include: {
          datasetVersion: true,
          errors: { take: 20, orderBy: { rowNumber: "asc" } },
        },
      }),
      prisma.datasetVersion.findMany({
        orderBy: { createdAt: "desc" },
        take: 15,
      }),
    ])

    return NextResponse.json({
      defaultDatasetPath: defaultPath,
      defaultDatasetExists: defaultExists,
      jobs,
      versions,
    })
  } catch (err) {
    console.error("GET /api/imports error:", err)
    return NextResponse.json({ error: "Failed to fetch import history" }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") ?? ""

    // Support multipart file upload (.csv or .zip)
    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData()
      const file = formData.get("file")
      const maxRowsRaw = formData.get("maxRowsLimit")
      if (!(file instanceof File)) {
        return NextResponse.json({ error: "No file uploaded" }, { status: 400 })
      }

      const uploadDir = path.join(process.cwd(), "data", "uploads")
      fs.mkdirSync(uploadDir, { recursive: true })
      const safeName = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`
      const savedPath = path.join(uploadDir, safeName)

      const buffer = Buffer.from(await file.arrayBuffer())
      fs.writeFileSync(savedPath, buffer)

      const maxRowsLimit =
        typeof maxRowsRaw === "string" && maxRowsRaw.trim() !== ""
          ? Number(maxRowsRaw)
          : 5000

      const job = await prisma.importJob.create({
        data: {
          sourceType: safeName.toLowerCase().endsWith(".zip") ? "BULK_ZIP" : "BULK_CSV",
          sourcePath: savedPath,
          status: "PENDING",
          maxRowsLimit: Number.isFinite(maxRowsLimit) && maxRowsLimit > 0 ? maxRowsLimit : null,
        },
      })

      void runBulkImportJob({
        filePath: savedPath,
        jobId: job.id,
        maxRowsLimit: job.maxRowsLimit,
      }).catch((err) => console.error("Background upload import failed:", err))

      return NextResponse.json({ jobId: job.id, status: "PENDING" }, { status: 202 })
    }

    const body = await req.json()
    const parsed = StartImportSchema.parse(body)

    if (parsed.action === "dedupe_phones") {
      const res = await recomputeDuplicatePhones()
      return NextResponse.json(res)
    }

    const filePath = parsed.filePath || process.env.NPPES_DEFAULT_DATASET_PATH
    if (!filePath || !fs.existsSync(filePath)) {
      return NextResponse.json(
        { error: "Dataset file path does not exist on disk." },
        { status: 400 }
      )
    }

    const job = await prisma.importJob.create({
      data: {
        sourceType: filePath.toLowerCase().endsWith(".zip") ? "BULK_ZIP" : "BULK_CSV",
        sourcePath: filePath,
        status: "PENDING",
        maxRowsLimit: parsed.maxRowsLimit ?? null,
        lastCheckpoint: parsed.resumeFromRow ?? 0,
      },
    })

    // Run streaming import asynchronously so the UI can poll progress
    void runBulkImportJob({
      filePath,
      jobId: job.id,
      maxRowsLimit: parsed.maxRowsLimit ?? null,
      resumeFromRow: parsed.resumeFromRow ?? 0,
      versionLabel: parsed.versionLabel,
    }).catch((err) => console.error("Background bulk import failed:", err))

    return NextResponse.json({ jobId: job.id, status: "PENDING" }, { status: 202 })
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.issues[0]?.message ?? "Invalid request" }, { status: 400 })
    }
    const msg = err instanceof Error ? err.message : "Failed to start import"
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
