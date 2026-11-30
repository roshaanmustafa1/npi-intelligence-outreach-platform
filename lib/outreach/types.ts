export type OutreachChannel = "CLOUD_API" | "EXTENSION"

export interface SendMessageInput {
  recipientPhone: string
  templateName?: string
  languageCode?: string
  bodyVariables?: string[]
  renderedBody: string
}

export interface SendMessageResult {
  success: boolean
  externalMessageId?: string
  errorCode?: string
  errorMessage?: string
}

export interface WhatsAppProviderAdapter {
  readonly channel: OutreachChannel
  isConfigured(): boolean
  sendMessage(input: SendMessageInput): Promise<SendMessageResult>
}

export interface ExtensionHandoffPackage {
  contractVersion: "extension-handoff-v1"
  generatedAt: string
  campaignId: string
  campaignName: string
  contacts: Array<{
    npi: string
    recipientPhone: string
    providerName: string
    renderedBody: string
  }>
}
