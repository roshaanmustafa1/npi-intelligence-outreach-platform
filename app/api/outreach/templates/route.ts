import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { prisma, ensureSqliteWal } from "@/lib/db/prisma"

const CreateTemplateSchema = z.object({
  name: z.string().trim().min(1).max(100),
  providerType: z.enum(["CLOUD_API", "EXTENSION"]).default("CLOUD_API"),
  language: z.string().trim().min(2).max(16).default("en_US"),
  category: z.enum(["UTILITY", "MARKETING", "AUTHENTICATION"]).default("UTILITY"),
  approvalStatus: z.enum(["DRAFT", "APPROVED", "REJECTED"]).default("DRAFT"),
  bodyText: z.string().trim().min(1).max(2000),
  variablesJson: z.string().optional(),
})

export async function GET() {
  await ensureSqliteWal()
  const templates = await prisma.outreachTemplate.findMany({
    orderBy: { updatedAt: "desc" },
  })
  return NextResponse.json({ templates })
}

export async function POST(req: NextRequest) {
  try {
    await ensureSqliteWal()
    const body = await req.json()
    const parsed = CreateTemplateSchema.parse(body)
    const template = await prisma.outreachTemplate.create({ data: parsed })
    return NextResponse.json({ template }, { status: 201 })
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.issues[0]?.message ?? "Invalid template" }, { status: 400 })
    }
    return NextResponse.json({ error: "Failed to create template (name may already exist)" }, { status: 400 })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    await ensureSqliteWal()
    const body = await req.json()
    const { id, approvalStatus } = z
      .object({
        id: z.string(),
        approvalStatus: z.enum(["DRAFT", "APPROVED", "REJECTED"]),
      })
      .parse(body)
    const template = await prisma.outreachTemplate.update({
      where: { id },
      data: { approvalStatus },
    })
    return NextResponse.json({ template })
  } catch {
    return NextResponse.json({ error: "Failed to update template" }, { status: 400 })
  }
}
