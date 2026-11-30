import type {
  ExtensionHandoffPackage,
  SendMessageResult,
  WhatsAppProviderAdapter,
} from "@/lib/outreach/types"

/**
 * Adapter for a user-owned WhatsApp browser extension.
 * Does not invent unsupported extension HTTP/IPC endpoints; instead provides
 * a structured handoff contract (`extension-handoff-v1`) for export/import workflows.
 */
export class ExtensionBridgeAdapter implements WhatsAppProviderAdapter {
  readonly channel = "EXTENSION" as const

  isConfigured(): boolean {
    return true
  }

  async sendMessage(): Promise<SendMessageResult> {
    return {
      success: false,
      errorCode: "HANDOFF_REQUIRED",
      errorMessage:
        "Browser extension channel uses the Extension Handoff Package export rather than server-side automated dispatch.",
    }
  }

  buildHandoffPackage(params: {
    campaignId: string
    campaignName: string
    contacts: ExtensionHandoffPackage["contacts"]
  }): ExtensionHandoffPackage {
    return {
      contractVersion: "extension-handoff-v1",
      generatedAt: new Date().toISOString(),
      campaignId: params.campaignId,
      campaignName: params.campaignName,
      contacts: params.contacts,
    }
  }
}
