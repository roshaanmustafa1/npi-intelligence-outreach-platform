import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { prisma, ensureSqliteWal, logActivity } from "@/lib/db/prisma"

const CreateContactListSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).optional(),
  tags: z.string().trim().max(300).optional(),
  npis: z.array(z.string().regex(/^\d{10}$/)).optional(),
})

export async function GET() {
  try {
    await ensureSqliteWal()
    const lists = await prisma.contactList.findMany({
      orderBy: { updatedAt: "desc" },
      include: {
        _count: { select: { members: true, campaigns: true } },
      },
    })
    return NextResponse.json({ lists })
  } catch (err) {
    console.error("GET /api/contacts/lists error:", err)
    return NextResponse.json({ error: "Failed to load contact lists" }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureSqliteWal()
    const body = await req.json()
    const parsed = CreateContactListSchema.parse(body)

    const list = await prisma.contactList.create({
      data: {
        name: parsed.name,
        description: parsed.description,
        tags: parsed.tags,
      },
    })

    let addedCount = 0
    if (parsed.npis && parsed.npis.length > 0) {
      const existingProviders = await prisma.provider.findMany({
        where: { npi: { in: parsed.npis } },
        select: { npi: true },
      })
      for (const p of existingProviders) {
        await prisma.contactListMember.upsert({
          where: { contactListId_npi: { contactListId: list.id, npi: p.npi } },
          create: { contactListId: list.id, npi: p.npi },
          update: {},
        })
        addedCount++
      }
    }

    await logActivity(
      "CONTACT",
      "Contact List Created",
      `Created "${list.name}" with ${addedCount} members`
    )

    return NextResponse.json({ list, addedCount }, { status: 201 })
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.issues[0]?.message ?? "Invalid input" }, { status: 400 })
    }
    return NextResponse.json({ error: "Failed to create contact list" }, { status: 500 })
  }
}
