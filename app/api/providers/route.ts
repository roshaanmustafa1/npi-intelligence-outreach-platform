import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { ProviderSearchSchema, searchProviders } from "@/lib/providers/search"

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams
    const raw: Record<string, string> = {}
    sp.forEach((value, key) => {
      if (value !== "") raw[key] = value
    })

    const filters = ProviderSearchSchema.parse(raw)
    const result = await searchProviders(filters)
    return NextResponse.json(result)
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.issues[0]?.message ?? "Invalid search filters" }, { status: 400 })
    }
    console.error("GET /api/providers error:", err)
    return NextResponse.json({ error: "Provider search failed" }, { status: 500 })
  }
}
