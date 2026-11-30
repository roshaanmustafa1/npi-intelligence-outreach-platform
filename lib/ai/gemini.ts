import { GoogleGenAI } from "@google/genai"
import { z } from "zod"
import { ProviderSearchSchema, type ProviderSearchFilters } from "@/lib/providers/search"

export function getGeminiStatus() {
  const key = process.env.GEMINI_API_KEY?.trim() || ""
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash"
  return {
    configured: Boolean(key),
    model,
  }
}

function getClient() {
  const key = process.env.GEMINI_API_KEY?.trim()
  if (!key) {
    throw new Error(
      "GEMINI_API_KEY is not configured in .env. Add your Gemini API key to enable AI Intelligence."
    )
  }
  return new GoogleGenAI({ apiKey: key })
}

const AiFilterResponseSchema = z.object({
  filters: ProviderSearchSchema.partial(),
  explanation: z.string(),
})

export async function translateNaturalLanguageToFilters(prompt: string): Promise<{
  filters: ProviderSearchFilters
  explanation: string
}> {
  const ai = getClient()
  const model = getGeminiStatus().model

  const systemInstruction = `You convert natural-language US healthcare provider search requests into structured JSON filters.
Output ONLY valid JSON matching:
{
  "filters": {
    "npi"?: string,
    "name"?: string,
    "organization"?: string,
    "taxonomyCode"?: string,
    "taxonomyDescription"?: string,
    "taxonomyScope"?: "ALL" | "PRIMARY" | "SECONDARY",
    "state"?: string (2-letter US state code like "CA", "NY", "TX"),
    "city"?: string,
    "zip"?: string,
    "entityType"?: "ALL" | "1" | "2" ("1"=Individual, "2"=Organization),
    "status"?: "ALL" | "A" | "D" ("A"=Active, "D"=Deactivated),
    "phoneStatus"?: "ALL" | "AVAILABLE" | "MISSING"
  },
  "explanation": "Brief human-readable summary of the applied filters"
}
Do not invent SQL. Do not include markdown fences.`

  const response = await ai.models.generateContent({
    model,
    contents: prompt,
    config: {
      systemInstruction,
      responseMimeType: "application/json",
    },
  })

  const rawText = response.text?.trim() || "{}"
  const parsedJson = JSON.parse(rawText)
  const validated = AiFilterResponseSchema.parse(parsedJson)
  const fullFilters = ProviderSearchSchema.parse(validated.filters)

  return {
    filters: fullFilters,
    explanation: validated.explanation,
  }
}

export async function runAiAssistantTask(params: {
  task: "explain_taxonomy" | "draft_message" | "summarize_campaign"
  input: string
}): Promise<string> {
  const ai = getClient()
  const model = getGeminiStatus().model

  const prompts: Record<typeof params.task, string> = {
    explain_taxonomy:
      "You are a US healthcare NUCC taxonomy specialist. Explain this taxonomy code or specialty clearly and concisely, including typical provider types and care settings:",
    draft_message:
      "You are a compliant healthcare outreach copywriter. Draft a concise, professional, opt-out-aware WhatsApp message template (with {{name}} / {{organization}} placeholders) for consented healthcare providers. Include clear opt-out instructions:",
    summarize_campaign:
      "You are a healthcare outreach analytics specialist. Summarize this campaign's delivery, suppression, failure, and reply metrics with actionable next steps:",
  }

  const response = await ai.models.generateContent({
    model,
    contents: `${prompts[params.task]}\n\n${params.input}`,
  })

  return response.text?.trim() || "No response generated."
}
