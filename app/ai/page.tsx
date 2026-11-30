"use client"

import * as React from "react"
import Link from "next/link"
import { ListFilter, Sparkles, Wand2 } from "lucide-react"
import {
  Alert,
  Field,
  HeroPill,
  PageHeader,
  SectionHeader,
} from "@/components/ui/page-kit"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Select, Textarea } from "@/components/ui/input"

export default function AiIntelligencePage() {
  const [status, setStatus] = React.useState<{
    configured: boolean
    model: string
  } | null>(null)
  const [action, setAction] = React.useState<
    "nl_search" | "explain_taxonomy" | "draft_message" | "summarize_campaign"
  >("nl_search")
  const [prompt, setPrompt] = React.useState(
    "Find active cardiologists in California with practice phone numbers."
  )
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [response, setResponse] = React.useState<{
    explanation?: string
    filters?: Record<string, unknown>
    results?: {
      items: Array<{
        npi: string
        firstName: string | null
        lastName: string | null
        organizationName: string | null
        practiceState: string | null
        primaryTaxonomyCode: string | null
      }>
      total: number
    }
    answer?: string
  } | null>(null)

  React.useEffect(() => {
    fetch("/api/ai")
      .then((r) => r.json())
      .then((j) => setStatus(j))
      .catch(() => {})
  }, [])

  async function handleRun(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setResponse(null)
    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, prompt }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || "AI request failed")
      setResponse(json)
    } catch (err) {
      setError(err instanceof Error ? err.message : "AI request failed")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        icon={Sparkles}
        eyebrow="Assistant"
        title="AI Query Intelligence"
        description="Natural-language-to-filter translation and compliant message drafting."
      >
        <div className="mt-6 flex flex-wrap gap-2">
          <HeroPill>
            <span
              className={`size-2 rounded-full ${status?.configured ? "bg-emerald-300" : "bg-amber-300"}`}
            />
            {status?.configured
              ? `Gemini Ready (${status.model})`
              : "GEMINI_API_KEY Not Set"}
          </HeroPill>
          <HeroPill>
            Validated Zod filter translation · No raw SQL execution
          </HeroPill>
        </div>
      </PageHeader>

      <Card>
        <SectionHeader
          icon={Wand2}
          title="AI Assistant Console"
          description="AI never executes raw SQL or bypasses consent checks. Natural-language queries are strictly validated with Zod."
        />
        <CardContent>
          <form onSubmit={handleRun} className="space-y-4">
            <Field label="Task">
              <Select
                value={action}
                onChange={(e) =>
                  setAction(
                    e.target.value as
                      | "nl_search"
                      | "explain_taxonomy"
                      | "draft_message"
                      | "summarize_campaign"
                  )
                }
              >
                <option value="nl_search">
                  Natural-Language Provider Search
                </option>
                <option value="explain_taxonomy">
                  Explain NUCC Taxonomy Code
                </option>
                <option value="draft_message">
                  Draft Compliant WhatsApp Template
                </option>
                <option value="summarize_campaign">
                  Summarize Campaign Metrics
                </option>
              </Select>
            </Field>
            <Field label="Prompt">
              <Textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
              />
            </Field>
            <Button
              type="submit"
              size="lg"
              disabled={loading || !prompt.trim()}
            >
              <Sparkles className={loading ? "animate-pulse" : undefined} />
              {loading ? "Running..." : "Run AI Task"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {error && <Alert tone="error">{error}</Alert>}

      {response?.answer && (
        <Card>
          <SectionHeader icon={Sparkles} title="AI Output" />
          <CardContent>
            <div className="text-sm leading-relaxed whitespace-pre-wrap">
              {response.answer}
            </div>
          </CardContent>
        </Card>
      )}

      {response?.results && (
        <Card>
          <SectionHeader
            icon={ListFilter}

            title={`Structured Search Results (${response.results.total.toLocaleString()} matches)`}
            description={response.explanation}
          />
          <CardContent className="space-y-3">
            <pre className="overflow-auto rounded-xl bg-muted/60 p-4 font-mono text-[11px]">
              {JSON.stringify(response.filters, null, 2)}
            </pre>
            <div className="space-y-2">
              {response.results.items.map((p) => (
                <div
                  key={p.npi}
                  className="flex items-center justify-between rounded-xl border border-border bg-muted/50 px-4 py-3 text-xs"
                >
                  <div>
                    <Link
                      href={`/providers/${p.npi}`}
                      className="font-mono text-primary hover:underline"
                    >
                      {p.npi}
                    </Link>{" "}
                    —{" "}
                    {p.organizationName ||
                      `${p.firstName ?? ""} ${p.lastName ?? ""}`}
                  </div>
                  <div className="font-mono text-muted-foreground">
                    {p.practiceState ?? "—"} · {p.primaryTaxonomyCode ?? "—"}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
