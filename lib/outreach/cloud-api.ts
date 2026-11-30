import type {
  SendMessageInput,
  SendMessageResult,
  WhatsAppProviderAdapter,
} from "@/lib/outreach/types"

export function getCloudApiStatus() {
  const token = process.env.WHATSAPP_CLOUD_ACCESS_TOKEN?.trim() || ""
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || ""
  const businessAccountId = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID?.trim() || ""
  const verifyToken = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN?.trim() || ""

  return {
    configured: Boolean(token && phoneNumberId),
    hasAccessToken: Boolean(token),
    phoneNumberIdMasked: phoneNumberId ? `***${phoneNumberId.slice(-4)}` : null,
    hasBusinessAccountId: Boolean(businessAccountId),
    hasWebhookVerifyToken: Boolean(verifyToken),
  }
}

export class MetaCloudApiAdapter implements WhatsAppProviderAdapter {
  readonly channel = "CLOUD_API" as const

  isConfigured(): boolean {
    return getCloudApiStatus().configured
  }

  async sendMessage(input: SendMessageInput): Promise<SendMessageResult> {
    const token = process.env.WHATSAPP_CLOUD_ACCESS_TOKEN?.trim()
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim()

    if (!token || !phoneNumberId) {
      return {
        success: false,
        errorCode: "MISSING_CREDENTIALS",
        errorMessage:
          "Meta WhatsApp Cloud API credentials (WHATSAPP_CLOUD_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID) are not configured.",
      }
    }

    const to = input.recipientPhone.replace(/[^\d]/g, "")
    const payload = input.templateName
      ? {
          messaging_product: "whatsapp",
          to,
          type: "template",
          template: {
            name: input.templateName,
            language: { code: input.languageCode || "en_US" },
            components:
              input.bodyVariables && input.bodyVariables.length > 0
                ? [
                    {
                      type: "body",
                      parameters: input.bodyVariables.map((text) => ({
                        type: "text",
                        text,
                      })),
                    },
                  ]
                : undefined,
          },
        }
      : {
          messaging_product: "whatsapp",
          to,
          type: "text",
          text: { body: input.renderedBody },
        }

    try {
      const res = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        }
      )

      const data = (await res.json()) as {
        messages?: Array<{ id?: string }>
        error?: { code?: number; message?: string }
      }

      if (!res.ok || data.error) {
        return {
          success: false,
          errorCode: String(data.error?.code ?? res.status),
          errorMessage: data.error?.message ?? `Cloud API HTTP ${res.status}`,
        }
      }

      return {
        success: true,
        externalMessageId: data.messages?.[0]?.id,
      }
    } catch (err) {
      return {
        success: false,
        errorCode: "NETWORK_ERROR",
        errorMessage: err instanceof Error ? err.message : "Failed to reach Meta Cloud API",
      }
    }
  }
}
