import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { inspectDatasetFile } from "@/lib/ingestion/bulk-importer"

const InspectSchema = z.object({
  filePath: z.string().trim().min(1, "File path is required"),
})

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { filePath } = InspectSchema.parse(body)
    const inspection = await inspectDatasetFile(filePath)
    return NextResponse.json(inspection)
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.issues[0]?.message ?? "Invalid input" }, { status: 400 })
    }
    const msg = err instanceof Error ? err.message : "Failed to inspect dataset file"
    return NextResponse.json({ error: msg }, { status: 400 })
  }
}
