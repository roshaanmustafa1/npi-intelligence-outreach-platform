import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import {
  getGeminiStatus,
  runAiAssistantTask,
  translateNaturalLanguageToFilters,
} from "@/lib/ai/gemini"
import { searchProviders } from "@/lib/providers/search"
import { logActivity } from "@/lib/db/prisma"

const AiRequestSchema = z.object({
  action: z.enum(["nl_search", "explain_taxonomy", "draft_message", "summarize_campaign"]),
  prompt: z.string().trim().min(2).max(2000),
})

export async function GET() {
  return NextResponse.json(getGeminiStatus())
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { action, prompt } = AiRequestSchema.parse(body)

    if (!getGeminiStatus().configured) {
      return NextResponse.json(
        {
          error:
            "GEMINI_API_KEY is not configured in .env. Set GEMINI_API_KEY to enable AI Intelligence.",
        },
        { status: 400 }
      )
    }

    if (action === "nl_search") {
      const { filters, explanation } = await translateNaturalLanguageToFilters(prompt)
      const results = await searchProviders(filters)
      await logActivity("AI", "Natural Language Search", prompt.slice(0, 120))
      return NextResponse.json({
        action,
        filters,
        explanation,
        results,
      })
    }

    const answer = await runAiAssistantTask({ task: action, input: prompt })
    await logActivity("AI", `AI ${action}`, prompt.slice(0, 120))
    return NextResponse.json({ action, answer })
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.issues[0]?.message ?? "Invalid AI request" }, { status: 400 })
    }
    const msg = err instanceof Error ? err.message : "AI request failed"
    return NextResponse.json({ error: msg }, { status: 400 })
  }
}
