import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { prisma, ensureSqliteWal, logActivity } from "@/lib/db/prisma"

const CreateCampaignSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).optional(),
  providerChannel: z.enum(["CLOUD_API", "EXTENSION"]).default("CLOUD_API"),
  contactListId: z.string().min(1),
  templateId: z.string().optional().nullable(),
  variableMapJson: z.string().optional().nullable(),
  scheduledAt: z.string().datetime().optional().nullable(),
})

function renderBody(templateText: string, provider: {
  firstName: string | null
  lastName: string | null
  organizationName: string | null
  practiceCity: string | null
  practiceState: string | null
  npi: string
}) {
  const fullName =
    [provider.firstName, provider.lastName].filter(Boolean).join(" ") ||
    provider.organizationName ||
    "Provider"
  return templateText
    .replaceAll("{{name}}", fullName)
    .replaceAll("{{first_name}}", provider.firstName ?? "")
    .replaceAll("{{last_name}}", provider.lastName ?? "")
    .replaceAll("{{organization}}", provider.organizationName ?? "")
    .replaceAll("{{city}}", provider.practiceCity ?? "")
    .replaceAll("{{state}}", provider.practiceState ?? "")
    .replaceAll("{{npi}}", provider.npi)
}

export async function GET() {
  try {
    await ensureSqliteWal()
    const campaigns = await prisma.outreachCampaign.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        contactList: { select: { id: true, name: true } },
        template: { select: { id: true, name: true, approvalStatus: true } },
        _count: { select: { messages: true } },
      },
    })
    return NextResponse.json({ campaigns })
  } catch (err) {
    console.error("GET /api/campaigns error:", err)
    return NextResponse.json({ error: "Failed to load campaigns" }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureSqliteWal()
    const body = await req.json()
    const parsed = CreateCampaignSchema.parse(body)

    const [list, template] = await Promise.all([
      prisma.contactList.findUnique({
        where: { id: parsed.contactListId },
        include: {
          members: {
            include: {
              provider: {
                include: { phones: true },
              },
            },
          },
        },
      }),
      parsed.templateId
        ? prisma.outreachTemplate.findUnique({ where: { id: parsed.templateId } })
        : Promise.resolve(null),
    ])

    if (!list) {
      return NextResponse.json({ error: "Contact list not found" }, { status: 404 })
    }

    const templateBody =
      template?.bodyText ?? "Hello {{name}}, we are reaching out regarding NPI {{npi}}."

    // Preload consent records for all normalized phones in this list
    const allPhones = list.members.flatMap((m) =>
      m.provider.phones.map((p) => p.normalizedE164).filter((v): v is string => Boolean(v))
    )
    const consents =
      allPhones.length > 0
        ? await prisma.consentRecord.findMany({
            where: { normalizedPhone: { in: allPhones } },
          })
        : []
    const consentMap = new Map(consents.map((c) => [c.normalizedPhone, c.consentStatus]))

    let suppressedCount = 0
    const messageDrafts: Array<{
      npi: string
      recipientPhone: string
      providerChannel: string
      status: string
      renderedBody: string
      errorCode?: string
      errorMessage?: string
    }> = []

    for (const member of list.members) {
      const pracPhone =
        member.provider.phones.find((p) => p.phoneType === "PRACTICE" && p.normalizedE164) ??
        member.provider.phones.find((p) => p.normalizedE164)

      if (!pracPhone?.normalizedE164) {
        suppressedCount++
        continue
      }

      const consentStatus = consentMap.get(pracPhone.normalizedE164) ?? "UNKNOWN"
      const isAllowed = consentStatus === "OPTED_IN"
      if (!isAllowed) {
        suppressedCount++
      }

      messageDrafts.push({
        npi: member.npi,
        recipientPhone: pracPhone.normalizedE164,
        providerChannel: parsed.providerChannel,
        status: isAllowed ? "QUEUED" : "SUPPRESSED",
        renderedBody: renderBody(templateBody, member.provider),
        errorCode: isAllowed ? undefined : `CONSENT_${consentStatus}`,
        errorMessage: isAllowed
          ? undefined
          : `Suppressed: consent status is ${consentStatus} (explicit OPTED_IN required)`,
      })
    }

    const campaign = await prisma.outreachCampaign.create({
      data: {
        name: parsed.name,
        description: parsed.description,
        providerChannel: parsed.providerChannel,
        contactListId: parsed.contactListId,
        templateId: parsed.templateId ?? null,
        variableMapJson: parsed.variableMapJson ?? null,
        status: parsed.scheduledAt ? "SCHEDULED" : "DRAFT",
        scheduledAt: parsed.scheduledAt ? new Date(parsed.scheduledAt) : null,
        totalTargets: messageDrafts.length,
        suppressedCount,
        messages: {
          create: messageDrafts,
        },
      },
      include: {
        _count: { select: { messages: true } },
      },
    })

    await logActivity(
      "CAMPAIGN",
      "Campaign Drafted",
      `Created "${campaign.name}" (${campaign.totalTargets} targets, ${suppressedCount} suppressed by consent)`
    )

    return NextResponse.json({ campaign }, { status: 201 })
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.issues[0]?.message ?? "Invalid campaign" }, { status: 400 })
    }
    console.error("POST /api/campaigns error:", err)
    return NextResponse.json({ error: "Failed to create campaign" }, { status: 500 })
  }
}
