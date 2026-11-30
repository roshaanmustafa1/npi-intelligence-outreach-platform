import { NextRequest, NextResponse } from "next/server"
import { prisma, ensureSqliteWal, logActivity } from "@/lib/db/prisma"
import { normalizePhoneNumber } from "@/lib/contacts/phone"

/**
 * Meta WhatsApp Cloud API Webhook verification (GET).
 */
export async function GET(req: NextRequest) {
  const mode = req.nextUrl.searchParams.get("hub.mode")
  const token = req.nextUrl.searchParams.get("hub.verify_token")
  const challenge = req.nextUrl.searchParams.get("hub.challenge")

  const expected = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN?.trim()
  if (mode === "subscribe" && expected && token === expected && challenge) {
    return new NextResponse(challenge, { status: 200 })
  }
  return NextResponse.json({ error: "Webhook verification failed" }, { status: 403 })
}

/**
 * Meta WhatsApp Cloud API Webhook receiver (POST):
 * Processes delivery statuses and inbound replies/opt-outs (STOP/UNSUBSCRIBE).
 */
export async function POST(req: NextRequest) {
  try {
    await ensureSqliteWal()
    const payload = (await req.json()) as {
      entry?: Array<{
        changes?: Array<{
          value?: {
            statuses?: Array<{
              id?: string
              status?: string
              timestamp?: string
              errors?: Array<{ code?: number; title?: string }>
            }>
            messages?: Array<{
              from?: string
              text?: { body?: string }
            }>
          }
        }>
      }>
    }

    for (const entry of payload.entry ?? []) {
      for (const change of entry.changes ?? []) {
        const val = change.value
        if (!val) continue

        for (const st of val.statuses ?? []) {
          if (!st.id) continue
          const mappedStatus =
            st.status === "delivered"
              ? "DELIVERED"
              : st.status === "read"
                ? "READ"
                : st.status === "failed"
                  ? "FAILED"
                  : st.status === "sent"
                    ? "SENT"
                    : null

          if (mappedStatus) {
            await prisma.outreachMessage.updateMany({
              where: { externalMessageId: st.id },
              data: {
                status: mappedStatus,
                deliveredAt: mappedStatus === "DELIVERED" ? new Date() : undefined,
                errorCode: st.errors?.[0]?.code ? String(st.errors[0].code) : undefined,
                errorMessage: st.errors?.[0]?.title ?? undefined,
              },
            })
          }
        }

        for (const msg of val.messages ?? []) {
          if (!msg.from) continue
          const norm = normalizePhoneNumber(msg.from)
          const phone = norm?.normalizedE164 ?? `+${msg.from.replace(/\D/g, "")}`
          const text = msg.text?.body?.trim() ?? ""
          const isOptOut = /^(stop|unsubscribe|optout|opt-out|cancel|quit)$/i.test(text)

          if (isOptOut) {
            await prisma.consentRecord.upsert({
              where: { normalizedPhone: phone },
              create: {
                normalizedPhone: phone,
                consentStatus: "OPTED_OUT",
                source: "WEBHOOK_OPT_OUT",
                notes: `Inbound opt-out: "${text}"`,
              },
              update: {
                consentStatus: "OPTED_OUT",
                source: "WEBHOOK_OPT_OUT",
                notes: `Inbound opt-out: "${text}"`,
              },
            })
            await logActivity("CONSENT", "Inbound Opt-Out Recorded", `Phone ${phone} replied "${text}"`)
          }

          await prisma.outreachMessage.updateMany({
            where: { recipientPhone: phone, status: { in: ["SENT", "DELIVERED", "READ"] } },
            data: {
              status: "REPLIED",
              replyText: text,
              repliedAt: new Date(),
            },
          })
        }
      }
    }

    return NextResponse.json({ received: true })
  } catch (err) {
    console.error("POST /api/outreach/webhook error:", err)
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 })
  }
}
