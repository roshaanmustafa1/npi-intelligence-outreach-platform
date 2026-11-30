import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { prisma, ensureSqliteWal } from "@/lib/db/prisma"

const CreateSavedSearchSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(300).optional(),
  filtersJson: z.string().min(2),
})

export async function GET() {
  await ensureSqliteWal()
  const items = await prisma.savedSearch.findMany({
    orderBy: { updatedAt: "desc" },
  })
  return NextResponse.json({ items })
}

export async function POST(req: NextRequest) {
  try {
    await ensureSqliteWal()
    const body = await req.json()
    const parsed = CreateSavedSearchSchema.parse(body)
    const item = await prisma.savedSearch.create({ data: parsed })
    return NextResponse.json({ item }, { status: 201 })
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.issues[0]?.message ?? "Invalid input" }, { status: 400 })
    }
    return NextResponse.json({ error: "Failed to save search" }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  await ensureSqliteWal()
  const id = req.nextUrl.searchParams.get("id")
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 })
  await prisma.savedSearch.delete({ where: { id } })
  return NextResponse.json({ deleted: true })
}
