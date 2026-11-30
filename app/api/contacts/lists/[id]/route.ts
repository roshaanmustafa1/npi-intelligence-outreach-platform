import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { prisma, ensureSqliteWal, logActivity } from "@/lib/db/prisma"

const PatchListSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  tags: z.string().trim().max(300).nullable().optional(),
  addNpis: z.array(z.string().regex(/^\d{10}$/)).optional(),
  removeNpis: z.array(z.string().regex(/^\d{10}$/)).optional(),
  memberTagUpdate: z
    .object({
      npi: z.string().regex(/^\d{10}$/),
      tags: z.string().max(300).nullable().optional(),
      notes: z.string().max(1000).nullable().optional(),
    })
    .optional(),
})

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  await ensureSqliteWal()
  const { id } = await context.params

  const list = await prisma.contactList.findUnique({
    where: { id },
    include: {
      members: {
        orderBy: { addedAt: "desc" },
        include: {
          provider: {
            include: {
              phones: true,
              consentRecords: true,
            },
          },
        },
      },
    },
  })

  if (!list) {
    return NextResponse.json({ error: "Contact list not found" }, { status: 404 })
  }

  return NextResponse.json({ list })
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureSqliteWal()
    const { id } = await context.params
    const body = await req.json()
    const parsed = PatchListSchema.parse(body)

    if (parsed.name !== undefined || parsed.description !== undefined || parsed.tags !== undefined) {
      await prisma.contactList.update({
        where: { id },
        data: {
          name: parsed.name,
          description: parsed.description,
          tags: parsed.tags,
        },
      })
    }

    if (parsed.addNpis && parsed.addNpis.length > 0) {
      const validProviders = await prisma.provider.findMany({
        where: { npi: { in: parsed.addNpis } },
        select: { npi: true },
      })
      for (const p of validProviders) {
        await prisma.contactListMember.upsert({
          where: { contactListId_npi: { contactListId: id, npi: p.npi } },
          create: { contactListId: id, npi: p.npi },
          update: {},
        })
      }
      await logActivity(
        "CONTACT",
        "Added Members to List",
        `Added ${validProviders.length} providers to list ${id}`
      )
    }

    if (parsed.removeNpis && parsed.removeNpis.length > 0) {
      await prisma.contactListMember.deleteMany({
        where: { contactListId: id, npi: { in: parsed.removeNpis } },
      })
    }

    if (parsed.memberTagUpdate) {
      await prisma.contactListMember.update({
        where: {
          contactListId_npi: {
            contactListId: id,
            npi: parsed.memberTagUpdate.npi,
          },
        },
        data: {
          tags: parsed.memberTagUpdate.tags,
          notes: parsed.memberTagUpdate.notes,
        },
      })
    }

    const updated = await prisma.contactList.findUnique({
      where: { id },
      include: { _count: { select: { members: true } } },
    })

    return NextResponse.json({ list: updated })
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.issues[0]?.message ?? "Invalid input" }, { status: 400 })
    }
    return NextResponse.json({ error: "Failed to update contact list" }, { status: 500 })
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  await ensureSqliteWal()
  const { id } = await context.params
  await prisma.contactList.delete({ where: { id } })
  return NextResponse.json({ deleted: true })
}
