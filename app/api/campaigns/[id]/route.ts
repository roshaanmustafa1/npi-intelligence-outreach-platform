import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { prisma, ensureSqliteWal, logActivity } from "@/lib/db/prisma"
import { MetaCloudApiAdapter } from "@/lib/outreach/cloud-api"
import { ExtensionBridgeAdapter } from "@/lib/outreach/extension-bridge"

const ActionSchema = z.object({
  action: z.enum(["launch", "pause", "cancel", "export_extension"]),
})

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  await ensureSqliteWal()
  const { id } = await context.params

  const campaign = await prisma.outreachCampaign.findUnique({
    where: { id },
    include: {
      contactList: { select: { id: true, name: true } },
      template: true,
      messages: {
        take: 200,
        orderBy: { createdAt: "asc" },
        include: {
          provider: {
            select: { npi: true, firstName: true, lastName: true, organizationName: true },
          },
        },
      },
    },
  })

  if (!campaign) {
    return NextResponse.json({ error: "Campaign not found" }, { status: 404 })
  }

  return NextResponse.json({ campaign })
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureSqliteWal()
    const { id } = await context.params
    const body = await req.json()
    const { action } = ActionSchema.parse(body)

    const campaign = await prisma.outreachCampaign.findUnique({
      where: { id },
      include: {
        template: true,
        messages: {
          where: { status: "QUEUED" },
          include: {
            provider: {
              select: { npi: true, firstName: true, lastName: true, organizationName: true },
            },
          },
        },
      },
    })

    if (!campaign) {
      return NextResponse.json({ error: "Campaign not found" }, { status: 404 })
    }

    if (action === "pause" || action === "cancel") {
      const updated = await prisma.outreachCampaign.update({
        where: { id },
        data: { status: action === "pause" ? "PAUSED" : "CANCELLED" },
      })
      return NextResponse.json({ campaign: updated })
    }

    if (action === "export_extension") {
      const bridge = new ExtensionBridgeAdapter()
      const pkg = bridge.buildHandoffPackage({
        campaignId: campaign.id,
        campaignName: campaign.name,
        contacts: campaign.messages.map((m) => ({
          npi: m.npi,
          recipientPhone: m.recipientPhone,
          providerName:
            [m.provider.firstName, m.provider.lastName].filter(Boolean).join(" ") ||
            m.provider.organizationName ||
            m.npi,
          renderedBody: m.renderedBody ?? "",
        })),
      })
      return NextResponse.json({ handoffPackage: pkg })
    }

    // action === "launch"
    if (campaign.providerChannel === "EXTENSION") {
      return NextResponse.json(
        {
          error:
            "Extension campaigns use Export Extension Handoff rather than server-side Cloud API dispatch.",
        },
        { status: 400 }
      )
    }

    const cloudAdapter = new MetaCloudApiAdapter()
    if (!cloudAdapter.isConfigured()) {
      return NextResponse.json(
        {
          error:
            "Meta WhatsApp Cloud API credentials are not configured in .env. Set WHATSAPP_CLOUD_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID before launching.",
        },
        { status: 400 }
      )
    }

    if (campaign.template && campaign.template.approvalStatus !== "APPROVED") {
      return NextResponse.json(
        {
          error: `Template "${campaign.template.name}" is ${campaign.template.approvalStatus}. Only APPROVED templates can be dispatched via Cloud API.`,
        },
        { status: 400 }
      )
    }

    await prisma.outreachCampaign.update({
      where: { id },
      data: { status: "RUNNING", startedAt: new Date() },
    })

    let sentCount = campaign.sentCount
    let failedCount = campaign.failedCount

    for (const msg of campaign.messages) {
      // Re-verify consent right before sending
      const consent = await prisma.consentRecord.findUnique({
        where: { normalizedPhone: msg.recipientPhone },
      })
      if (!consent || consent.consentStatus !== "OPTED_IN") {
        await prisma.outreachMessage.update({
          where: { id: msg.id },
          data: {
            status: "SUPPRESSED",
            errorCode: `CONSENT_${consent?.consentStatus ?? "UNKNOWN"}`,
            errorMessage: "Suppressed at dispatch time due to missing OPTED_IN consent",
          },
        })
        continue
      }

      const result = await cloudAdapter.sendMessage({
        recipientPhone: msg.recipientPhone,
        templateName: campaign.template?.name,
        languageCode: campaign.template?.language,
        renderedBody: msg.renderedBody ?? "",
      })

      if (result.success) {
        sentCount++
        await prisma.outreachMessage.update({
          where: { id: msg.id },
          data: {
            status: "SENT",
            externalMessageId: result.externalMessageId,
            sentAt: new Date(),
          },
        })
      } else {
        failedCount++
        await prisma.outreachMessage.update({
          where: { id: msg.id },
          data: {
            status: "FAILED",
            errorCode: result.errorCode,
            errorMessage: result.errorMessage,
          },
        })
      }
    }

    const completed = await prisma.outreachCampaign.update({
      where: { id },
      data: {
        status: "COMPLETED",
        sentCount,
        failedCount,
        completedAt: new Date(),
      },
    })

    await logActivity(
      "CAMPAIGN",
      "Campaign Dispatched",
      `Campaign "${completed.name}": ${sentCount} sent, ${failedCount} failed`
    )

    return NextResponse.json({ campaign: completed })
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.issues[0]?.message ?? "Invalid action" }, { status: 400 })
    }
    console.error("POST /api/campaigns/[id] error:", err)
    return NextResponse.json({ error: "Campaign action failed" }, { status: 500 })
  }
}
