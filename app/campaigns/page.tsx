"use client"

import * as React from "react"
import {
  BarChart3,
  CheckCircle2,
  Cloud,
  Download,
  FileText,
  MessageSquare,
  Play,
  Plus,
  Puzzle,
  ShieldAlert,
} from "lucide-react"
import {
  Alert,
  EmptyState,
  Field,
  IconTile,
  PageHeader,
  SectionHeader,
} from "@/components/ui/page-kit"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input, Select, Textarea } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"

interface ConfigStatus {
  cloudApi: {
    configured: boolean
    phoneNumberIdMasked: string | null
    hasWebhookVerifyToken: boolean
  }
  extension: {
    contractVersion: string
    supported: boolean
    mode: string
  }
}

interface Template {
  id: string
  name: string
  providerType: string
  approvalStatus: string
  bodyText: string
}

interface Campaign {
  id: string
  name: string
  providerChannel: string
  status: string
  totalTargets: number
  suppressedCount: number
  sentCount: number
  deliveredCount: number
  failedCount: number
  repliedCount: number
  contactList: { id: string; name: string }
  template: { id: string; name: string; approvalStatus: string } | null
}

export default function CampaignsPage() {
  const [config, setConfig] = React.useState<ConfigStatus | null>(null)
  const [templates, setTemplates] = React.useState<Template[]>([])
  const [campaigns, setCampaigns] = React.useState<Campaign[]>([])
  const [lists, setLists] = React.useState<Array<{ id: string; name: string }>>(
    []
  )

  const [tplName, setTplName] = React.useState("")
  const [tplBody, setTplBody] = React.useState(
    "Hello {{name}}, we are reaching out regarding your practice in {{city}}, {{state}}. Reply STOP to opt out."
  )

  const [campName, setCampName] = React.useState("")
  const [campChannel, setCampChannel] = React.useState<
    "CLOUD_API" | "EXTENSION"
  >("CLOUD_API")
  const [campListId, setCampListId] = React.useState("")
  const [campTemplateId, setCampTemplateId] = React.useState("")

  const [feedback, setFeedback] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)

  const loadAll = React.useCallback(async () => {
    const [cfgRes, tplRes, campRes, listRes] = await Promise.all([
      fetch("/api/outreach/config"),
      fetch("/api/outreach/templates"),
      fetch("/api/campaigns"),
      fetch("/api/contacts/lists"),
    ])
    if (cfgRes.ok) setConfig(await cfgRes.json())
    if (tplRes.ok) {
      const tj = await tplRes.json()
      setTemplates(tj.templates ?? [])
      if (!campTemplateId && tj.templates?.[0])
        setCampTemplateId(tj.templates[0].id)
    }
    if (campRes.ok) {
      const cj = await campRes.json()
      setCampaigns(cj.campaigns ?? [])
    }
    if (listRes.ok) {
      const lj = await listRes.json()
      setLists(lj.lists ?? [])
      if (!campListId && lj.lists?.[0]) setCampListId(lj.lists[0].id)
    }
  }, [campListId, campTemplateId])

  React.useEffect(() => {
    const id = setTimeout(() => {
      void loadAll()
    }, 0)
    return () => clearTimeout(id)
  }, [loadAll])

  async function handleCreateTemplate(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    const res = await fetch("/api/outreach/templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: tplName,
        bodyText: tplBody,
        providerType: campChannel,
      }),
    })
    const json = await res.json()
    if (!res.ok) {
      setError(json.error || "Failed to create template")
      return
    }
    setTplName("")
    setFeedback("Template created.")
    await loadAll()
  }

  async function handleApproveTemplate(id: string) {
    await fetch("/api/outreach/templates", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, approvalStatus: "APPROVED" }),
    })
    await loadAll()
  }

  async function handleCreateCampaign(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setFeedback(null)
    const res = await fetch("/api/campaigns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: campName,
        providerChannel: campChannel,
        contactListId: campListId,
        templateId: campTemplateId || null,
      }),
    })
    const json = await res.json()
    if (!res.ok) {
      setError(json.error || "Failed to draft campaign")
      return
    }
    setCampName("")
    setFeedback(
      `Drafted campaign "${json.campaign.name}" (${json.campaign.totalTargets} targets, ${json.campaign.suppressedCount} suppressed by consent).`
    )
    await loadAll()
  }

  async function handleCampaignAction(
    id: string,
    action: "launch" | "export_extension" | "cancel"
  ) {
    setError(null)
    setFeedback(null)
    const res = await fetch(`/api/campaigns/${id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    })
    const json = await res.json()
    if (!res.ok) {
      setError(json.error || "Campaign action failed")
      return
    }
    if (action === "export_extension" && json.handoffPackage) {
      const blob = new Blob([JSON.stringify(json.handoffPackage, null, 2)], {
        type: "application/json",
      })
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `extension-handoff-${id}.json`
      a.click()
      URL.revokeObjectURL(url)
      setFeedback("Downloaded Extension Handoff JSON package.")
    } else {
      setFeedback(`Campaign action "${action}" completed.`)
    }
    await loadAll()
  }

  return (
    <div className="space-y-6">
      <PageHeader
        icon={MessageSquare}
        eyebrow="Outreach & Compliance"
        title="WhatsApp Outreach & Campaigns"
        description="Template governance, Cloud API / Extension channels, and delivery analytics."
      />

      {/* Integration Status */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <IconTile icon={Cloud} className="mb-2" />
            <CardTitle className="flex flex-wrap items-center justify-between gap-2">
              <span>Meta WhatsApp Cloud API</span>
              <Badge
                className="bg-white"
                variant={config?.cloudApi.configured ? "success" : "warning"}
              >
                {config?.cloudApi.configured
                  ? "Configured"
                  : "Credentials Needed"}
              </Badge>
            </CardTitle>
            <CardDescription>
              Webhook endpoint:{" "}
              <code className="font-mono">/api/outreach/webhook</code>
            </CardDescription>
          </CardHeader>
          <CardContent className="text-[13px] leading-relaxed break-words text-muted-foreground">
            {config?.cloudApi.configured
              ? `Phone Number ID: ${config.cloudApi.phoneNumberIdMasked}`
              : "Set WHATSAPP_CLOUD_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID, and WHATSAPP_WEBHOOK_VERIFY_TOKEN in .env to enable live Cloud API dispatch."}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <IconTile icon={Puzzle} className="mb-2" />
            <CardTitle className="flex flex-wrap items-center justify-between gap-2">
              <span>WhatsApp Browser Extension Bridge</span>
              <Badge className="bg-white text-[#0a2f5c]">Contract Ready</Badge>
            </CardTitle>
            <CardDescription>
              Contract:{" "}
              <code className="font-mono">
                {config?.extension.contractVersion ?? "extension-handoff-v1"}
              </code>
            </CardDescription>
          </CardHeader>
          <CardContent className="text-[13px] leading-relaxed break-words text-muted-foreground">
            Exports consented, rendered contact batches as JSON for your
            extension without unsolicited server automation.
          </CardContent>
        </Card>
      </div>

      {feedback && <Alert tone="success">{feedback}</Alert>}
      {error && <Alert tone="error">{error}</Alert>}

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Template Manager */}
        <Card>
          <SectionHeader
            icon={FileText}
            title="Message Templates"
            description={
              <>
                Cloud API requires APPROVED templates. Use {"{{name}}"},{" "}
                {"{{city}}"}, {"{{state}}"}, {"{{npi}}"}.
              </>
            }
          />
          <CardContent className="space-y-4">
            <form onSubmit={handleCreateTemplate} className="space-y-3">
              <Field label="Template Name">
                <Input
                  placeholder="e.g. provider_intro_v1"
                  value={tplName}
                  onChange={(e) => setTplName(e.target.value)}
                />
              </Field>
              <Field label="Message Body">
                <Textarea
                  value={tplBody}
                  onChange={(e) => setTplBody(e.target.value)}
                />
              </Field>
              <Button type="submit">
                <Plus /> Save Template
              </Button>
            </form>

            <div className="max-h-56 space-y-2 overflow-auto">
              {templates.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-border bg-muted/50 p-3.5 text-[13px]"
                >
                  <div className="min-w-0">
                    <div className="truncate font-mono font-bold">{t.name}</div>
                    <div className="truncate text-muted-foreground">
                      {t.bodyText}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Badge
                      variant={
                        t.approvalStatus === "APPROVED"
                          ? "success"
                          : "secondary"
                      }
                    >
                      {t.approvalStatus}
                    </Badge>
                    {t.approvalStatus !== "APPROVED" && (
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() => handleApproveTemplate(t.id)}
                      >
                        <CheckCircle2 className="size-3" /> Mark Approved
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Campaign Builder */}
        <Card>
          <SectionHeader
            icon={MessageSquare}

            title="Draft New Campaign"
            description="Automatically suppresses UNKNOWN and OPTED_OUT numbers before queueing."
          />
          <CardContent>
            <form onSubmit={handleCreateCampaign} className="space-y-3">
              <Field label="Campaign Name">
                <Input
                  placeholder="Name this campaign"
                  value={campName}
                  onChange={(e) => setCampName(e.target.value)}
                />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Channel">
                  <Select
                    value={campChannel}
                    onChange={(e) =>
                      setCampChannel(
                        e.target.value as "CLOUD_API" | "EXTENSION"
                      )
                    }
                  >
                    <option value="CLOUD_API">Meta Cloud API</option>
                    <option value="EXTENSION">Browser Extension Handoff</option>
                  </Select>
                </Field>
                <Field label="Contact List">
                  <Select
                    value={campListId}
                    onChange={(e) => setCampListId(e.target.value)}
                  >
                    <option value="">Select Contact List...</option>
                    {lists.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <Field label="Template">
                <Select
                  value={campTemplateId}
                  onChange={(e) => setCampTemplateId(e.target.value)}
                >
                  <option value="">Default Intro Template</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.approvalStatus})
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-3 text-xs font-medium">
                <ShieldAlert className="size-4 shrink-0 text-amber-700" />
                Drafting creates a safe preview; no messages are sent until you
                explicitly click Launch.
              </div>
              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={!campName.trim() || !campListId}
              >
                Create Campaign Draft
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Campaign History & Analytics */}
      <Card>
        <SectionHeader
          icon={BarChart3}

          title="Campaigns & Delivery Analytics"
          description="Drafted and launched campaigns with delivery counts."
        />
        <CardContent>
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Campaign</th>
                  <th>Channel</th>
                  <th>List</th>
                  <th>Status</th>
                  <th>Targets</th>
                  <th>Suppressed</th>
                  <th>Sent / Failed / Replies</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {campaigns.length > 0 ? (
                  campaigns.map((c) => (
                    <tr key={c.id}>
                      <td className="font-medium">{c.name}</td>
                      <td className="font-mono">{c.providerChannel}</td>
                      <td>{c.contactList.name}</td>
                      <td>
                        <Badge
                          variant={
                            c.status === "COMPLETED" ? "success" : "secondary"
                          }
                        >
                          {c.status}
                        </Badge>
                      </td>
                      <td className="font-mono">{c.totalTargets}</td>
                      <td className="font-mono text-amber-700">
                        {c.suppressedCount}
                      </td>
                      <td className="font-mono">
                        {c.sentCount} / {c.failedCount} / {c.repliedCount}
                      </td>
                      <td>
                        {c.providerChannel === "CLOUD_API" ? (
                          <Button
                            size="xs"
                            onClick={() => handleCampaignAction(c.id, "launch")}
                            disabled={c.status === "COMPLETED"}
                          >
                            <Play className="size-3" /> Launch
                          </Button>
                        ) : (
                          <Button
                            size="xs"
                            variant="outline"
                            onClick={() =>
                              handleCampaignAction(c.id, "export_extension")
                            }
                          >
                            <Download className="size-3" /> Handoff JSON
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={8}>
                      <EmptyState
                        icon={BarChart3}
                        title="No campaigns created yet."
                      />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
