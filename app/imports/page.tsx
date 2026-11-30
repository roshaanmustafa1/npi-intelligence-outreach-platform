"use client"

import * as React from "react"
import {
  CloudDownload,
  Database,
  FileSearch,
  Play,
  RefreshCw,
  Upload,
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

interface ImportJob {
  id: string
  sourceType: string
  sourcePath: string | null
  status: string
  processedRows: number
  insertedRows: number
  updatedRows: number
  failedRows: number
  lastCheckpoint: number
  errorSummary: string | null
  createdAt: string
}

interface InspectionResult {
  fileName: string
  fileSizeBytes: number
  targetEntryName: string | null
  columnCount: number
  hasNpiColumn: boolean
  hasTaxonomyColumns: boolean
  sampleRows: Array<Record<string, string>>
}

export default function ImportsAndApiPage() {
  const [filePath, setFilePath] = React.useState("")
  const [maxRowsLimit, setMaxRowsLimit] = React.useState("5000")
  const [jobs, setJobs] = React.useState<ImportJob[]>([])
  const [inspection, setInspection] = React.useState<InspectionResult | null>(
    null
  )
  const [message, setMessage] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)

  // NPPES Live API state
  const [apiNpi, setApiNpi] = React.useState("")
  const [apiFirst, setApiFirst] = React.useState("")
  const [apiLast, setApiLast] = React.useState("")
  const [apiState, setApiState] = React.useState("")
  const [apiOrg, setApiOrg] = React.useState("")
  const [apiResults, setApiResults] = React.useState<
    Array<{
      npi: string
      entityType: string
      firstName?: string | null
      lastName?: string | null
      organizationName?: string | null
      status: string
    }>
  >([])

  // Taxonomy state
  const [taxQuery, setTaxQuery] = React.useState("")
  const [taxRefs, setTaxRefs] = React.useState<
    Array<{
      code: string
      displayName: string
      classification: string | null
    }>
  >([])

  const loadJobs = React.useCallback(async () => {
    const res = await fetch("/api/imports", { cache: "no-store" })
    if (!res.ok) return
    const json = await res.json()
    setJobs(json.jobs ?? [])
    if (!filePath && json.defaultDatasetPath) {
      setFilePath(json.defaultDatasetPath)
    }
  }, [filePath])

  const loadTaxonomies = React.useCallback(async (q = "") => {
    const res = await fetch(
      `/api/taxonomies?q=${encodeURIComponent(q)}&limit=20`
    )
    if (!res.ok) return
    const json = await res.json()
    setTaxRefs(json.references ?? [])
  }, [])

  React.useEffect(() => {
    const initTimer = setTimeout(() => {
      void loadJobs()
      void loadTaxonomies()
    }, 0)
    const timer = setInterval(() => {
      void loadJobs()
    }, 4000)
    return () => {
      clearTimeout(initTimer)
      clearInterval(timer)
    }
  }, [loadJobs, loadTaxonomies])

  async function handleInspect() {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      const res = await fetch("/api/imports/inspect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filePath }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || "Inspection failed")
      setInspection(json)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Inspection error")
    } finally {
      setBusy(false)
    }
  }

  async function handleStartImport(resumeFromRow = 0) {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      const limitNum = Number(maxRowsLimit)
      const res = await fetch("/api/imports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filePath,
          maxRowsLimit:
            Number.isFinite(limitNum) && limitNum > 0 ? limitNum : null,
          resumeFromRow,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || "Failed to start import")
      setMessage(
        `Started streaming import job ${json.jobId}. Progress updates automatically.`
      )
      await loadJobs()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import start failed")
    } finally {
      setBusy(false)
    }
  }

  async function handleNuccUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const fd = new FormData()
      fd.append("file", file)
      const res = await fetch("/api/taxonomies", { method: "POST", body: fd })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || "NUCC import failed")
      setMessage(
        `Imported ${json.importedCount} NUCC taxonomy codes (${json.versionLabel}).`
      )
      await loadTaxonomies(taxQuery)
    } catch (err) {
      setError(err instanceof Error ? err.message : "NUCC upload failed")
    } finally {
      setBusy(false)
    }
  }

  async function handleNppesApiSync(persistToDb: boolean) {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      const payload = {
        number: apiNpi || undefined,
        first_name: apiFirst || undefined,
        last_name: apiLast || undefined,
        state: apiState || undefined,
        organization_name: apiOrg || undefined,
        limit: 50,
      }
      const res = persistToDb
        ? await fetch("/api/nppes/search", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          })
        : await fetch(
            `/api/nppes/search?${new URLSearchParams(
              Object.entries(payload)
                .filter(([, v]) => v !== undefined)
                .map(([k, v]) => [k, String(v)])
            ).toString()}`
          )
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || "NPPES API request failed")
      setApiResults(json.providers ?? [])
      if (persistToDb) {
        setMessage(
          `Synced ${json.fetched} providers from NPPES API (${json.inserted} inserted, ${json.updated} updated).`
        )
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "NPPES API error")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        icon={Database}
        eyebrow="Data Pipeline"
        title="Data Ingestion & NPPES API"
        description="Streaming bulk archives, NUCC taxonomy reference, and live API sync."
      />

      {message && <Alert tone="success">{message}</Alert>}
      {error && <Alert tone="error">{error}</Alert>}

      {/* Bulk Dataset Inspector & Importer */}
      <Card>
        <SectionHeader
          icon={Database}
          title="Streaming Bulk NPPES Importer (ZIP / CSV)"
          description="Streams directly from disk without loading the 11.7 GB CSV into memory. Set Row Limit to 0 for full dataset import."
        />
        <CardContent className="space-y-4">
          <div className="grid items-end gap-3 md:grid-cols-4">
            <Field label="Dataset File Path" className="md:col-span-2">
              <Input
                placeholder="Local path to NPPES .zip or .csv"
                value={filePath}
                onChange={(e) => setFilePath(e.target.value)}
              />
            </Field>
            <Field label="Row Limit">
              <Select
                value={maxRowsLimit}
                onChange={(e) => setMaxRowsLimit(e.target.value)}
              >
                <option value="2000">Limit: 2,000 rows</option>
                <option value="10000">Limit: 10,000 rows</option>
                <option value="50000">Limit: 50,000 rows</option>
                <option value="0">Full Dataset (All Rows)</option>
              </Select>
            </Field>
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={handleInspect}
                disabled={busy}
              >
                <FileSearch />
                Inspect
              </Button>
              <Button
                className="flex-1"
                onClick={() => handleStartImport(0)}
                disabled={busy}
              >
                <Play />
                Import
              </Button>
            </div>
          </div>

          {inspection && (
            <div className="space-y-2 rounded-xl border border-border bg-muted/50 p-4 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <Badge>{inspection.targetEntryName}</Badge>
                <span className="font-mono text-muted-foreground">
                  {inspection.columnCount} columns ·{" "}
                  {(inspection.fileSizeBytes / 1024 / 1024).toFixed(1)} MB
                  archive
                </span>
                <Badge
                  variant={inspection.hasNpiColumn ? "success" : "destructive"}
                >
                  NPI Column: {inspection.hasNpiColumn ? "Verified" : "Missing"}
                </Badge>
                <Badge
                  variant={
                    inspection.hasTaxonomyColumns ? "success" : "destructive"
                  }
                >
                  Taxonomy Slots:{" "}
                  {inspection.hasTaxonomyColumns ? "Verified" : "Missing"}
                </Badge>
              </div>
              {inspection.sampleRows[0] && (
                <pre className="max-h-36 overflow-auto rounded bg-muted/40 p-2 font-mono text-[11px]">
                  {JSON.stringify(inspection.sampleRows[0], null, 2)}
                </pre>
              )}
            </div>
          )}

          {/* Import Jobs Table */}
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Source</th>
                  <th>Status</th>
                  <th>Processed</th>
                  <th>Inserted</th>
                  <th>Updated</th>
                  <th>Failed</th>
                  <th>Checkpoint</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {jobs.length === 0 && (
                  <tr>
                    <td colSpan={8}>
                      <EmptyState
                        icon={Database}
                        title="No import jobs recorded yet."
                      />
                    </td>
                  </tr>
                )}
                {jobs.map((job) => (
                  <tr key={job.id}>
                    <td className="font-mono">{job.sourceType}</td>
                    <td>
                      <Badge
                        variant={
                          job.status === "COMPLETED"
                            ? "success"
                            : job.status === "FAILED"
                              ? "destructive"
                              : "default"
                        }
                      >
                        {job.status}
                      </Badge>
                    </td>
                    <td className="font-mono">
                      {job.processedRows.toLocaleString()}
                    </td>
                    <td className="font-mono">
                      {job.insertedRows.toLocaleString()}
                    </td>
                    <td className="font-mono">
                      {job.updatedRows.toLocaleString()}
                    </td>
                    <td className="font-mono text-destructive">
                      {job.failedRows}
                    </td>
                    <td className="font-mono text-muted-foreground">
                      Row {job.lastCheckpoint.toLocaleString()}
                    </td>
                    <td>
                      {job.status === "COMPLETED" || job.status === "FAILED" ? (
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() => handleStartImport(job.lastCheckpoint)}
                        >
                          <RefreshCw className="size-3" />
                          Resume Next
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Official NPPES API v2.1 Live Sync */}
        <Card>
          <SectionHeader
            icon={CloudDownload}

            title="Official NPPES API v2.1 Live Sync"
            description="Query CMS NPPES API directly (max 200/request) and upsert into local database."
          />
          <CardContent className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="NPI">
                <Input
                  placeholder="10 digits"
                  value={apiNpi}
                  onChange={(e) => setApiNpi(e.target.value)}
                />
              </Field>
              <Field label="State">
                <Input
                  placeholder="State (e.g. CA)"
                  maxLength={2}
                  value={apiState}
                  onChange={(e) => setApiState(e.target.value.toUpperCase())}
                />
              </Field>
              <Field label="First Name">
                <Input
                  placeholder="First Name"
                  value={apiFirst}
                  onChange={(e) => setApiFirst(e.target.value)}
                />
              </Field>
              <Field label="Last Name">
                <Input
                  placeholder="Last Name"
                  value={apiLast}
                  onChange={(e) => setApiLast(e.target.value)}
                />
              </Field>
              <Field label="Organization Name" className="sm:col-span-2">
                <Input
                  placeholder="Organization name"
                  value={apiOrg}
                  onChange={(e) => setApiOrg(e.target.value)}
                />
              </Field>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                onClick={() => handleNppesApiSync(false)}
                disabled={busy}
              >
                Preview API Results
              </Button>
              <Button onClick={() => handleNppesApiSync(true)} disabled={busy}>
                Fetch & Sync to DB
              </Button>
            </div>
            {apiResults.length > 0 && (
              <div className="max-h-48 overflow-auto rounded-xl border border-border bg-muted/40 px-3 py-2 text-[13px]">
                {apiResults.map((r) => (
                  <div
                    key={r.npi}
                    className="flex items-center justify-between border-b border-border/60 py-2 last:border-0"
                  >
                    <span className="font-mono text-primary">{r.npi}</span>
                    <span className="truncate px-2">
                      {r.entityType === "2"
                        ? r.organizationName
                        : `${r.firstName ?? ""} ${r.lastName ?? ""}`}
                    </span>
                    <Badge
                      variant={r.status === "A" ? "success" : "destructive"}
                    >
                      {r.status}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* NUCC Taxonomy Reference Manager */}
        <Card>
          <SectionHeader
            icon={Upload}

            title="NUCC Taxonomy Reference Engine"
            description="Upload official NUCC Taxonomy Code Set CSV to map codes to readable descriptions."
          />
          <CardContent className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-primary/50 bg-accent px-4 text-[13px] font-bold text-accent-foreground transition-colors focus-within:ring-4 focus-within:ring-ring/20 hover:border-primary">
                <Upload className="size-4" />
                Upload NUCC CSV
                <input
                  type="file"
                  accept=".csv"
                  className="sr-only"
                  onChange={handleNuccUpload}
                />
              </label>
              <Input
                className="min-w-40 flex-1"
                aria-label="Search loaded taxonomies"
                placeholder="Search loaded taxonomies..."
                value={taxQuery}
                onChange={(e) => {
                  setTaxQuery(e.target.value)
                  void loadTaxonomies(e.target.value)
                }}
              />
            </div>
            <div className="max-h-56 overflow-auto rounded-xl border border-border bg-muted/40 px-3 py-2 text-[13px]">
              {taxRefs.length > 0 ? (
                taxRefs.map((t) => (
                  <div
                    key={t.code}
                    className="flex items-center justify-between gap-2 border-b border-border/60 py-2 last:border-0"
                  >
                    <span className="font-mono text-primary">{t.code}</span>
                    <span className="truncate text-muted-foreground">
                      {t.displayName}
                    </span>
                  </div>
                ))
              ) : (
                <p className="p-3 text-center text-muted-foreground">
                  No NUCC reference CSV uploaded yet. Upload a NUCC CSV above to
                  populate descriptions.
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
