import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { NppesQuerySchema, queryNppesApi } from "@/lib/nppes/api-client"
import { upsertProvidersBatch } from "@/lib/nppes/persist"
import { logActivity } from "@/lib/db/prisma"

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams
    const rawParams = {
      number: sp.get("number") || undefined,
      enumeration_type: sp.get("enumeration_type") || undefined,
      taxonomy_description: sp.get("taxonomy_description") || undefined,
      first_name: sp.get("first_name") || undefined,
      last_name: sp.get("last_name") || undefined,
      organization_name: sp.get("organization_name") || undefined,
      city: sp.get("city") || undefined,
      state: sp.get("state") || undefined,
      postal_code: sp.get("postal_code") || undefined,
      limit: sp.get("limit") || undefined,
      skip: sp.get("skip") || undefined,
    }

    const parsed = NppesQuerySchema.parse(rawParams)
    const result = await queryNppesApi(parsed)
    return NextResponse.json(result)
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.issues[0]?.message ?? "Invalid query" }, { status: 400 })
    }
    const msg = err instanceof Error ? err.message : "NPPES API query failed"
    return NextResponse.json({ error: msg }, { status: 400 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const parsed = NppesQuerySchema.parse(body)
    const result = await queryNppesApi(parsed)

    let inserted = 0
    let updated = 0
    if (result.providers.length > 0) {
      const persisted = await upsertProvidersBatch(result.providers)
      inserted = persisted.inserted
      updated = persisted.updated
      await logActivity(
        "NPPES_API",
        "Synced Providers from NPPES API",
        `Fetched ${result.providers.length} records (${inserted} inserted, ${updated} updated)`
      )
    }

    return NextResponse.json({
      resultCount: result.resultCount,
      fetched: result.providers.length,
      inserted,
      updated,
      providers: result.providers,
    })
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.issues[0]?.message ?? "Invalid request" }, { status: 400 })
    }
    const msg = err instanceof Error ? err.message : "NPPES API sync failed"
    return NextResponse.json({ error: msg }, { status: 400 })
  }
}
