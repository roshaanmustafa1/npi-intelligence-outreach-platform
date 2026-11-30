"use client"

import * as React from "react"
import Link from "next/link"
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Download,
  Filter,
  ListPlus,
  RotateCcw,
  Search,
  SearchX,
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

interface ProviderRow {
  npi: string
  entityType: string
  status: string
  firstName: string | null
  lastName: string | null
  credential: string | null
  organizationName: string | null
  primaryTaxonomyCode: string | null
  primaryTaxonomyDesc: string | null
  practiceCity: string | null
  practiceState: string | null
  practiceZip: string | null
  practicePhone: string | null
  hasPhone: boolean
  enumerationDate: string | null
  lastUpdateDate: string | null
  _count?: {
    secondaryLocations: number
    otherNames: number
    endpoints: number
  }
}

interface SearchResponse {
  items: ProviderRow[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

interface ContactListOption {
  id: string
  name: string
}

const PAGE_SIZE_OPTIONS = [25, 50, 100] as const

// Result-table columns that can be included in an export. Keys match the
// `columns` accepted by POST /api/exports.
const EXPORT_COLUMNS = [
  { key: "npi", label: "NPI" },
  { key: "provider", label: "Provider / Organization" },
  { key: "type", label: "Type" },
  { key: "taxonomy", label: "Primary Taxonomy" },
  { key: "location", label: "Location" },
  { key: "phone", label: "Practice Phone" },
  { key: "status", label: "Status" },
] as const

type ExportColumnKey = (typeof EXPORT_COLUMNS)[number]["key"]

const DEFAULT_FILTERS = {
  npi: "",
  name: "",
  organization: "",
  taxonomyCode: "",
  taxonomyDescription: "",
  taxonomyCategory: "",
  taxonomyScope: "ALL",
  state: "",
  city: "",
  zip: "",
  includeSecondaryLocations: "false",
  multipleLocationsOnly: "false",
  alternateName: "",
  endpointQuery: "",
  entityType: "ALL",
  status: "ALL",
  phoneStatus: "ALL",
  enumFrom: "",
  enumTo: "",
  updatedFrom: "",
  updatedTo: "",
  sortBy: "npi",
  sortOrder: "asc",
}

export default function NpiExplorerPage() {
  const [filters, setFilters] = React.useState(DEFAULT_FILTERS)
  const [page, setPage] = React.useState(1)
  const [pageSize, setPageSize] = React.useState<number>(25)
  const [exportColumns, setExportColumns] = React.useState<
    Set<ExportColumnKey>
  >(() => new Set(EXPORT_COLUMNS.map((c) => c.key)))
  const [data, setData] = React.useState<SearchResponse | null>(null)
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [selectedNpis, setSelectedNpis] = React.useState<Set<string>>(new Set())
  const [contactLists, setContactLists] = React.useState<ContactListOption[]>(
    []
  )
  const [targetListId, setTargetListId] = React.useState("")
  const [feedback, setFeedback] = React.useState<string | null>(null)

  const runSearch = React.useCallback(
    async (
      targetPage: number,
      overrideFilters = filters,
      size = pageSize
    ) => {
      setLoading(true)
      setError(null)
      try {
        const sp = new URLSearchParams()
        Object.entries(overrideFilters).forEach(([k, v]) => {
          if (v && v !== "ALL" && v !== "false") sp.set(k, v)
        })
        sp.set("page", String(targetPage))
        sp.set("pageSize", String(size))

        const res = await fetch(`/api/providers?${sp.toString()}`, {
          cache: "no-store",
        })
        const json = await res.json()
        if (!res.ok) throw new Error(json.error || "Search failed")
        setData(json as SearchResponse)
        setPage(targetPage)
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to search providers"
        )
      } finally {
        setLoading(false)
      }
    },
    [filters, pageSize]
  )

  React.useEffect(() => {
    const id = setTimeout(() => {
      void runSearch(1, DEFAULT_FILTERS)
    }, 0)
    fetch("/api/contacts/lists")
      .then((r) => r.json())
      .then((j) => {
        if (Array.isArray(j.lists)) {
          setContactLists(j.lists)
          if (j.lists[0]) setTargetListId(j.lists[0].id)
        }
      })
      .catch(() => {})
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function handleToggleNpi(npi: string) {
    setSelectedNpis((prev) => {
      const next = new Set(prev)
      if (next.has(npi)) next.delete(npi)
      else next.add(npi)
      return next
    })
  }

  function handleToggleAllPage() {
    if (!data?.items.length) return
    const allSelected = data.items.every((p) => selectedNpis.has(p.npi))
    setSelectedNpis((prev) => {
      const next = new Set(prev)
      for (const item of data.items) {
        if (allSelected) next.delete(item.npi)
        else next.add(item.npi)
      }
      return next
    })
  }

  async function handleAddSelectedToList() {
    if (!targetListId || selectedNpis.size === 0) return
    setFeedback(null)
    const res = await fetch(`/api/contacts/lists/${targetListId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ addNpis: Array.from(selectedNpis) }),
    })
    if (res.ok) {
      setFeedback(`Added ${selectedNpis.size} provider(s) to contact list.`)
      setSelectedNpis(new Set())
    }
  }

  async function handleSaveSearch() {
    const name = window.prompt("Name for this saved search:")
    if (!name?.trim()) return
    const res = await fetch("/api/saved-searches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: name.trim(),
        filtersJson: JSON.stringify(filters),
      }),
    })
    if (res.ok) {
      setFeedback(`Saved search "${name.trim()}".`)
    }
  }

  function handleToggleExportColumn(key: ExportColumnKey) {
    setExportColumns((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  async function handleExport(format: "csv" | "xlsx") {
    if (exportColumns.size === 0) {
      setFeedback("Select at least one column to export.")
      return
    }
    const columns = EXPORT_COLUMNS.filter((c) => exportColumns.has(c.key)).map(
      (c) => c.key
    )
    const payload =
      selectedNpis.size > 0
        ? { format, columns, npis: Array.from(selectedNpis) }
        : { format, columns, filters }

    const res = await fetch("/api/exports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    if (!res.ok) return
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `npi-export.${format}`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        icon={Search}
        eyebrow="Provider Search"
        title="NPI Explorer"
        description="Multi-attribute provider search, segmentation, and bulk export."
        actions={
          <>
            <Button variant="glass" onClick={handleSaveSearch}>
              <Bookmark />
              Save Search
            </Button>
            <Button variant="glass" onClick={() => handleExport("csv")}>
              <Download />
              Export CSV
            </Button>
            <Button variant="inverted" onClick={() => handleExport("xlsx")}>
              <Download />
              Export Excel
            </Button>
          </>
        }
      />

      {/* Filter Panel */}
      <Card>
        <SectionHeader
          icon={Filter}
          title="Search & Filter Criteria"
          description="Combine any fields, then run the search. Press Enter in a text field to search."
        />
        <CardContent>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              if (!loading) void runSearch(1)
            }}
          >
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[repeat(3,minmax(0,1fr))_minmax(0,1.5fr)]">
              <Field label="NPI Number">
                <Input
                  placeholder="e.g. 1679576722"
                  value={filters.npi}
                  onChange={(e) =>
                    setFilters({ ...filters, npi: e.target.value })
                  }
                />
              </Field>
              <Field label="Provider Name">
                <Input
                  placeholder="First or last name"
                  value={filters.name}
                  onChange={(e) =>
                    setFilters({ ...filters, name: e.target.value })
                  }
                />
              </Field>
              <Field label="Organization">
                <Input
                  placeholder="Organization name"
                  value={filters.organization}
                  onChange={(e) =>
                    setFilters({ ...filters, organization: e.target.value })
                  }
                />
              </Field>
              <div className="flex gap-2">
                <Field label="Entity Type" className="flex-1">
                  <Select
                    value={filters.entityType}
                    onChange={(e) =>
                      setFilters({ ...filters, entityType: e.target.value })
                    }
                  >
                    <option value="ALL">All Entity Types</option>
                    <option value="1">Individual (Type 1)</option>
                    <option value="2">Organization (Type 2)</option>
                  </Select>
                </Field>
                <Field label="Status" className="flex-1">
                  <Select
                    value={filters.status}
                    onChange={(e) =>
                      setFilters({ ...filters, status: e.target.value })
                    }
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="A">Active</option>
                    <option value="D">Deactivated</option>
                  </Select>
                </Field>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[repeat(3,minmax(0,1fr))_minmax(0,1.5fr)]">
              <Field label="Taxonomy Code">
                <Input
                  placeholder="e.g. 207RC0000X"
                  value={filters.taxonomyCode}
                  onChange={(e) =>
                    setFilters({ ...filters, taxonomyCode: e.target.value })
                  }
                />
              </Field>
              <Field label="Taxonomy Description">
                <Input
                  placeholder="e.g. Cardiology"
                  value={filters.taxonomyDescription}
                  onChange={(e) =>
                    setFilters({
                      ...filters,
                      taxonomyDescription: e.target.value,
                    })
                  }
                />
              </Field>
              <Field label="Taxonomy Slot" className="flex-1">
                <Select
                  value={filters.taxonomyScope}
                  onChange={(e) =>
                    setFilters({ ...filters, taxonomyScope: e.target.value })
                  }
                >
                  <option value="ALL">Any Taxonomy Slot</option>
                  <option value="PRIMARY">Primary Taxonomy Only</option>
                  <option value="SECONDARY">Secondary Taxonomies Only</option>
                </Select>
              </Field>
              <Field label="Phone Status" className="flex-1">
                <Select
                  value={filters.phoneStatus}
                  onChange={(e) =>
                    setFilters({ ...filters, phoneStatus: e.target.value })
                  }
                >
                  <option value="ALL">Any Phone Status</option>
                  <option value="AVAILABLE">Phone Available</option>
                  <option value="MISSING">Phone Missing</option>
                </Select>
              </Field>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-[repeat(5,minmax(0,1fr))_minmax(0,2fr)]">
              <Field label="State">
                <Input
                  placeholder="e.g. CA"
                  maxLength={2}
                  value={filters.state}
                  onChange={(e) =>
                    setFilters({
                      ...filters,
                      state: e.target.value.toUpperCase(),
                    })
                  }
                />
              </Field>
              <Field label="City">
                <Input
                  placeholder="Any city"
                  value={filters.city}
                  onChange={(e) =>
                    setFilters({ ...filters, city: e.target.value })
                  }
                />
              </Field>
              <Field label="ZIP">
                <Input
                  placeholder="5-digit ZIP"
                  value={filters.zip}
                  onChange={(e) =>
                    setFilters({ ...filters, zip: e.target.value })
                  }
                />
              </Field>
              <Field label="Enumerated From">
                <Input
                  type="date"
                  title="Enumeration Date From"
                  value={filters.enumFrom}
                  onChange={(e) =>
                    setFilters({ ...filters, enumFrom: e.target.value })
                  }
                />
              </Field>
              <Field label="Enumerated To">
                <Input
                  type="date"
                  title="Enumeration Date To"
                  value={filters.enumTo}
                  onChange={(e) =>
                    setFilters({ ...filters, enumTo: e.target.value })
                  }
                />
              </Field>
              <div className="flex gap-2">
                <Field label="Sort By" className="flex-1">
                  <Select
                    value={filters.sortBy}
                    onChange={(e) =>
                      setFilters({ ...filters, sortBy: e.target.value })
                    }
                  >
                    <option value="npi">Sort: NPI</option>
                    <option value="lastName">Sort: Last Name</option>
                    <option value="organizationName">Sort: Organization</option>
                    <option value="practiceState">Sort: State</option>
                    <option value="enumerationDate">Sort: Enum Date</option>
                    <option value="lastUpdateDate">Sort: Last Updated</option>
                  </Select>
                </Field>
                <Field label="Order" className="w-28 shrink-0">
                  <Select
                    value={filters.sortOrder}
                    onChange={(e) =>
                      setFilters({ ...filters, sortOrder: e.target.value })
                    }
                  >
                    <option value="asc">ASC</option>
                    <option value="desc">DESC</option>
                  </Select>
                </Field>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[repeat(3,minmax(0,1fr))_minmax(0,1.5fr)]">
              <Field label="Taxonomy Category">
                <Input
                  placeholder="Category or grouping"
                  value={filters.taxonomyCategory}
                  onChange={(e) =>
                    setFilters({ ...filters, taxonomyCategory: e.target.value })
                  }
                />
              </Field>
              <Field label="Alternate Name">
                <Input
                  placeholder="Provider or org alias"
                  value={filters.alternateName}
                  onChange={(e) =>
                    setFilters({ ...filters, alternateName: e.target.value })
                  }
                />
              </Field>
              <Field label="Endpoint">
                <Input
                  placeholder="DIRECT / FHIR / Affiliation"
                  value={filters.endpointQuery}
                  onChange={(e) =>
                    setFilters({ ...filters, endpointQuery: e.target.value })
                  }
                />
              </Field>
              <div className="flex min-h-10 flex-wrap items-center gap-2 self-end text-xs font-semibold">
                <label className="flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-input bg-card px-3 transition-colors hover:border-primary/45 has-checked:border-primary has-checked:bg-accent">
                  <input
                    type="checkbox"
                    checked={filters.includeSecondaryLocations === "true"}
                    onChange={(e) =>
                      setFilters({
                        ...filters,
                        includeSecondaryLocations: e.target.checked
                          ? "true"
                          : "false",
                      })
                    }
                  />
                  Include 2nd Locations
                </label>
                <label className="flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-input bg-card px-3 transition-colors hover:border-primary/45 has-checked:border-primary has-checked:bg-accent">
                  <input
                    type="checkbox"
                    checked={filters.multipleLocationsOnly === "true"}
                    onChange={(e) =>
                      setFilters({
                        ...filters,
                        multipleLocationsOnly: e.target.checked
                          ? "true"
                          : "false",
                      })
                    }
                  />
                  Multi-Location
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4">
              <div className="flex items-center gap-2">
                <Button type="submit" size="lg" disabled={loading}>
                  <Search />
                  {loading ? "Searching..." : "Search Providers"}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="lg"
                  onClick={() => {
                    setFilters(DEFAULT_FILTERS)
                    void runSearch(1, DEFAULT_FILTERS)
                  }}
                >
                  <RotateCcw className="size-3.5" />
                  Reset
                </Button>
              </div>

              {selectedNpis.size > 0 && (
                <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-primary/30 bg-primary/10 px-3 py-2 text-xs">
                  <span className="font-medium text-primary">
                    {selectedNpis.size} selected
                  </span>
                  {contactLists.length > 0 ? (
                    <>
                      <Select
                        value={targetListId}
                        onChange={(e) => setTargetListId(e.target.value)}
                        className="h-8 w-44 text-xs"
                      >
                        {contactLists.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.name}
                          </option>
                        ))}
                      </Select>
                      <Button
                        type="button"
                        size="xs"
                        onClick={handleAddSelectedToList}
                      >
                        <ListPlus className="size-3" />
                        Add to List
                      </Button>
                    </>
                  ) : (
                    <Link href="/contacts" className="text-primary underline">
                      Create a Contact List first
                    </Link>
                  )}
                </div>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      {feedback && <Alert tone="success">{feedback}</Alert>}
      {error && <Alert tone="error">{error}</Alert>}

      {/* Results Table */}
      <Card>
        <SectionHeader
          icon={Users}

          title="Search Results"
          description="Select rows to add to a contact list or export only those. Tick column headers to choose which columns go into the export."
          action={
            <Badge className="border-white bg-white px-3.5 py-2 text-xs text-[#0a2f5c] tabular-nums">
              {data
                ? `${data.total.toLocaleString()} matching records`
                : "Ready to search"}
            </Badge>
          }
        />
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th className="w-10">
                  <input
                    type="checkbox"
                    aria-label="Select all on page"
                    checked={
                      Boolean(data?.items.length) &&
                      data!.items.every((p) => selectedNpis.has(p.npi))
                    }
                    onChange={handleToggleAllPage}
                  />
                </th>
                {EXPORT_COLUMNS.map((col) => (
                  <th key={col.key}>
                    <label
                      className="flex cursor-pointer items-center gap-2"
                      title="Include this column in CSV / Excel export"
                    >
                      <input
                        type="checkbox"
                        aria-label={`Export column: ${col.label}`}
                        checked={exportColumns.has(col.key)}
                        onChange={() => handleToggleExportColumn(col.key)}
                      />
                      {col.label}
                    </label>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data?.items.length ? (
                data.items.map((p) => {
                  const displayName =
                    p.entityType === "2"
                      ? p.organizationName || "Unnamed Organization"
                      : [p.firstName, p.lastName, p.credential]
                          .filter(Boolean)
                          .join(" ") || "Unnamed Provider"
                  return (
                    <tr
                      key={p.npi}
                      className={
                        selectedNpis.has(p.npi) ? "bg-accent/60" : undefined
                      }
                    >
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`Select ${displayName}`}
                          checked={selectedNpis.has(p.npi)}
                          onChange={() => handleToggleNpi(p.npi)}
                        />
                      </td>
                      <td className="font-mono font-semibold">
                        <Link
                          href={`/providers/${p.npi}`}
                          className="text-primary hover:underline"
                        >
                          {p.npi}
                        </Link>
                      </td>
                      <td className="min-w-48 font-bold">
                        <Link
                          href={`/providers/${p.npi}`}
                          className="hover:underline"
                        >
                          {displayName}
                        </Link>
                        {p._count && p._count.secondaryLocations > 0 && (
                          <Badge variant="secondary" className="ml-2">
                            +{p._count.secondaryLocations} loc
                          </Badge>
                        )}
                      </td>
                      <td>
                        <Badge variant="secondary">
                          {p.entityType === "2" ? "Org" : "Indiv"}
                        </Badge>
                      </td>
                      <td
                        className="max-w-[240px] truncate"
                        title={p.primaryTaxonomyDesc ?? ""}
                      >
                        <span className="font-mono text-muted-foreground">
                          {p.primaryTaxonomyCode ?? "—"}
                        </span>
                        {p.primaryTaxonomyDesc
                          ? ` · ${p.primaryTaxonomyDesc}`
                          : ""}
                      </td>
                      <td className="text-muted-foreground">
                        {[p.practiceCity, p.practiceState, p.practiceZip]
                          .filter(Boolean)
                          .join(", ") || "—"}
                      </td>
                      <td className="font-mono whitespace-nowrap text-muted-foreground">
                        {p.practicePhone ?? "Missing"}
                      </td>
                      <td>
                        <Badge
                          variant={p.status === "A" ? "success" : "destructive"}
                        >
                          {p.status === "A" ? "Active" : "Deactivated"}
                        </Badge>
                      </td>
                    </tr>
                  )
                })
              ) : (
                <tr>
                  <td colSpan={8}>
                    <EmptyState
                      icon={SearchX}
                      title={
                        loading
                          ? "Loading providers..."
                          : "No matching providers found."
                      }
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {data && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-muted/40 px-5 py-4 text-[13px] font-medium text-muted-foreground">
            <span>
              Showing {data.items.length} of {data.total.toLocaleString()}{" "}
              records (Page {page} of {data.totalPages})
            </span>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-2">
                <span>Rows per page</span>
                <Select
                  aria-label="Rows per page"
                  className="h-8 w-[84px] rounded-lg text-[13px]"
                  value={pageSize}
                  disabled={loading}
                  onChange={(e) => {
                    const size = Number(e.target.value)
                    setPageSize(size)
                    void runSearch(1, filters, size)
                  }}
                >
                  {PAGE_SIZE_OPTIONS.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </Select>
              </label>
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1 || loading}
                onClick={() => runSearch(page - 1)}
              >
                <ChevronLeft className="size-3.5" />
                Prev
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= data.totalPages || loading}
                onClick={() => runSearch(page + 1)}
              >
                Next
                <ChevronRight className="size-3.5" />
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  )
}
