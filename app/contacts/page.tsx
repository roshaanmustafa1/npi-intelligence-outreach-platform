"use client"

import * as React from "react"
import Link from "next/link"
import {
  Download,
  ListPlus,
  Plus,
  ShieldCheck,
  Trash2,
  Users,
} from "lucide-react"
import {
  Alert,
  EmptyState,
  Field,
  PageHeader,
  SectionHeader,
} from "@/components/ui/page-kit"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input, Select } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { EXPORT_COLUMNS, type ExportColumnKey } from "@/lib/export-columns"

interface ContactList {
  id: string
  name: string
  description: string | null
  tags: string | null
  _count: { members: number; campaigns: number }
}

interface ConsentItem {
  id: string
  normalizedPhone: string
  npi: string | null
  consentStatus: string
  source: string
  notes: string | null
  updatedAt: string
}

export default function ContactsAndConsentPage() {
  const [lists, setLists] = React.useState<ContactList[]>([])
  const [consents, setConsents] = React.useState<ConsentItem[]>([])
  const [newListName, setNewListName] = React.useState("")
  const [newListTags, setNewListTags] = React.useState("")
  const [consentPhone, setConsentPhone] = React.useState("")
  const [consentNpi, setConsentNpi] = React.useState("")
  const [consentStatus, setConsentStatus] = React.useState<
    "OPTED_IN" | "OPTED_OUT" | "UNKNOWN"
  >("OPTED_IN")
  const [feedback, setFeedback] = React.useState<string | null>(null)
  // Opt-in: only the columns the user ticks are exported.
  const [exportColumns, setExportColumns] = React.useState<
    Set<ExportColumnKey>
  >(() => new Set())

  const loadAll = React.useCallback(async () => {
    const [listsRes, consentRes] = await Promise.all([
      fetch("/api/contacts/lists", { cache: "no-store" }),
      fetch("/api/contacts/consent", { cache: "no-store" }),
    ])
    if (listsRes.ok) {
      const lj = await listsRes.json()
      setLists(lj.lists ?? [])
    }
    if (consentRes.ok) {
      const cj = await consentRes.json()
      setConsents(cj.records ?? [])
    }
  }, [])

  React.useEffect(() => {
    const id = setTimeout(() => {
      void loadAll()
    }, 0)
    return () => clearTimeout(id)
  }, [loadAll])

  async function handleCreateList(e: React.FormEvent) {
    e.preventDefault()
    if (!newListName.trim()) return
    const res = await fetch("/api/contacts/lists", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newListName,
        tags: newListTags || undefined,
      }),
    })
    if (res.ok) {
      setNewListName("")
      setNewListTags("")
      setFeedback("Contact list created.")
      await loadAll()
    }
  }

  async function handleDeleteList(id: string) {
    await fetch(`/api/contacts/lists/${id}`, { method: "DELETE" })
    await loadAll()
  }

  function handleToggleExportColumn(key: ExportColumnKey) {
    setExportColumns((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  async function handleExportList(
    contactListId: string,
    format: "csv" | "xlsx"
  ) {
    const columns = EXPORT_COLUMNS.filter((c) =>
      exportColumns.has(c.key)
    ).map((c) => c.key)
    if (columns.length === 0) {
      setFeedback("Tick at least one export column to export a list.")
      return
    }
    const res = await fetch("/api/exports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contactListId, format, columns }),
    })
    if (!res.ok) {
      setFeedback("Export failed. Please try again.")
      return
    }
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `contact-list-${contactListId}.${format}`
    a.click()
    URL.revokeObjectURL(url)
  }

  async function handleDedupePhones() {
    const res = await fetch("/api/imports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "dedupe_phones" }),
    })
    const json = await res.json()
    if (res.ok) {
      setFeedback(
        `Deduplication complete: ${json.duplicateNumbersCount} shared numbers flagged across ${json.flaggedRowsCount} rows.`
      )
    }
  }

  async function handleSaveConsent(e: React.FormEvent) {
    e.preventDefault()
    if (!consentPhone.trim()) return
    const res = await fetch("/api/contacts/consent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        phone: consentPhone,
        npi: consentNpi.trim() || null,
        consentStatus,
        source: "MANUAL",
      }),
    })
    if (res.ok) {
      setConsentPhone("")
      setConsentNpi("")
      setFeedback("Consent record updated.")
      await loadAll()
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        icon={Users}
        eyebrow="Outreach & Compliance"
        title="Contacts & Consent Governance"
        description={`${lists.length} contact lists · ${consents.length} consent records`}
        actions={
          <Button variant="inverted" onClick={handleDedupePhones}>
            Run Phone Deduplication
          </Button>
        }
      />

      {feedback && <Alert tone="success">{feedback}</Alert>}

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Contact Lists */}
        <Card>
          <SectionHeader
            icon={Users}
            title="Contact Lists & Segments"
            description="Create lists and add providers from the NPI Explorer."
          />
          <CardContent className="space-y-4">
            <form
              onSubmit={handleCreateList}
              className="flex flex-wrap items-end gap-3"
            >
              <Field label="List Name" className="min-w-48 flex-1">
                <Input
                  placeholder="e.g. CA Cardiologists"
                  value={newListName}
                  onChange={(e) => setNewListName(e.target.value)}
                />
              </Field>
              <Field label="Tags" className="w-full sm:w-44">
                <Input
                  placeholder="Comma-separated"
                  value={newListTags}
                  onChange={(e) => setNewListTags(e.target.value)}
                />
              </Field>
              <Button type="submit">
                <Plus />
                Create
              </Button>
            </form>

            <fieldset className="rounded-xl border border-border p-4 text-[13px]">
              <legend className="px-1 font-bold">Export columns</legend>
              <p className="mb-3 text-muted-foreground">
                Only ticked columns are included in the CSV / Excel file.
              </p>
              <div className="flex flex-wrap gap-x-4 gap-y-2">
                {EXPORT_COLUMNS.map((col) => (
                  <label
                    key={col.key}
                    className="flex cursor-pointer items-center gap-2"
                  >
                    <input
                      type="checkbox"
                      checked={exportColumns.has(col.key)}
                      onChange={() => handleToggleExportColumn(col.key)}
                    />
                    {col.label}
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="space-y-2">
              {lists.length > 0 ? (
                lists.map((l) => (
                  <div
                    key={l.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/50 p-4 text-[13px] transition-colors hover:border-primary/40 hover:bg-accent/40"
                  >
                    <div>
                      <div className="text-sm font-bold">{l.name}</div>
                      <div className="text-muted-foreground">
                        {l._count.members} members · {l._count.campaigns}{" "}
                        campaigns
                        {l.tags ? ` · Tags: ${l.tags}` : ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() => handleExportList(l.id, "csv")}
                      >
                        <Download className="size-3" /> CSV
                      </Button>
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() => handleExportList(l.id, "xlsx")}
                      >
                        <Download className="size-3" /> Excel
                      </Button>
                      <Button
                        size="xs"
                        variant="destructive"
                        aria-label={`Delete list ${l.name}`}
                        onClick={() => handleDeleteList(l.id)}
                      >
                        <Trash2 className="size-3" />
                      </Button>
                    </div>
                  </div>
                ))
              ) : (
                <EmptyState icon={ListPlus} title="No contact lists yet.">
                  Create one above or select providers in{" "}
                  <Link
                    href="/explorer"
                    className="font-bold text-primary underline"
                  >
                    NPI Explorer
                  </Link>
                  .
                </EmptyState>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Consent & Opt-Out Ledger */}
        <Card>
          <SectionHeader
            icon={ShieldCheck}

            title="Consent & Opt-Out Ledger"
            description="Public NPPES phones are never auto-consented. Explicit OPTED_IN status is required before outreach."
          />
          <CardContent className="space-y-4">
            <form
              onSubmit={handleSaveConsent}
              className="grid items-end gap-3 sm:grid-cols-2"
            >
              <Field label="Phone">
                <Input
                  placeholder="+1..."
                  value={consentPhone}
                  onChange={(e) => setConsentPhone(e.target.value)}
                />
              </Field>
              <Field label="NPI">
                <Input
                  placeholder="Optional"
                  value={consentNpi}
                  onChange={(e) => setConsentNpi(e.target.value)}
                />
              </Field>
              <Field label="Consent Status">
                <Select
                  value={consentStatus}
                  onChange={(e) =>
                    setConsentStatus(
                      e.target.value as "OPTED_IN" | "OPTED_OUT" | "UNKNOWN"
                    )
                  }
                >
                  <option value="OPTED_IN">OPTED_IN</option>
                  <option value="OPTED_OUT">OPTED_OUT</option>
                  <option value="UNKNOWN">UNKNOWN</option>
                </Select>
              </Field>
              <Button type="submit">Save Consent</Button>
            </form>

            <div className="max-h-72 space-y-2 overflow-auto">
              {consents.length > 0 ? (
                consents.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between rounded-xl border border-border bg-muted/50 px-4 py-3 text-xs"
                  >
                    <div>
                      <div className="font-mono font-medium">
                        {c.normalizedPhone}
                      </div>
                      <div className="text-muted-foreground">
                        {c.npi ? `NPI ${c.npi} · ` : ""}Source: {c.source}
                      </div>
                    </div>
                    <Badge
                      variant={
                        c.consentStatus === "OPTED_IN"
                          ? "success"
                          : c.consentStatus === "OPTED_OUT"
                            ? "destructive"
                            : "secondary"
                      }
                    >
                      {c.consentStatus}
                    </Badge>
                  </div>
                ))
              ) : (
                <EmptyState
                  icon={ShieldCheck}
                  title="No consent records recorded yet."
                />
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
