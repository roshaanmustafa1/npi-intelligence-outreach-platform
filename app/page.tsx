"use client"

import * as React from "react"
import Link from "next/link"
import {
  ArrowUpRight,
  Building2,
  Database,
  History,
  LayoutDashboard,
  MapPin,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  Stethoscope,
  type LucideIcon,
} from "lucide-react"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  Alert,
  EmptyState,
  HeroPill,
  IconTile,
  PageHeader,
  SectionHeader,
} from "@/components/ui/page-kit"

interface StatsResponse {
  overview: {
    totalProviders: number
    individualCount: number
    organizationCount: number
    activeCount: number
    deactivatedCount: number
    withPhoneCount: number
    missingPhoneCount: number
    taxonomyReferenceCount: number
    contactListCount: number
    optedInCount: number
    optedOutCount: number
    campaignCount: number
  }
  topStates: Array<{ state: string; count: number }>
  topTaxonomies: Array<{ code: string; description: string; count: number }>
  recentImports: Array<{
    id: string
    sourceType: string
    status: string
    processedRows: number
    insertedRows: number
    failedRows: number
    createdAt: string
  }>
  recentActivity: Array<{
    id: string
    category: string
    action: string
    details: string | null
    createdAt: string
  }>
}

export default function DashboardOverviewPage() {
  const [data, setData] = React.useState<StatsResponse | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)

  const loadStats = React.useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch("/api/stats", { cache: "no-store" })
      if (!res.ok) throw new Error("Failed to fetch dashboard stats")
      const json = (await res.json()) as StatsResponse
      setData(json)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error loading stats")
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    const id = setTimeout(() => {
      void loadStats()
    }, 0)
    return () => clearTimeout(id)
  }, [loadStats])

  const o = data?.overview
  const total = o?.totalProviders ?? 0
  const activePct =
    total > 0 ? Math.round(((o?.activeCount ?? 0) / total) * 100) : 0
  const indivPct =
    total > 0 ? Math.round(((o?.individualCount ?? 0) / total) * 100) : 0
  const phonePct =
    total > 0 ? Math.round(((o?.withPhoneCount ?? 0) / total) * 100) : 0

  const maxStateCount = Math.max(
    1,
    ...(data?.topStates.map((s) => s.count) ?? [1])
  )
  const maxTaxCount = Math.max(
    1,
    ...(data?.topTaxonomies.map((t) => t.count) ?? [1])
  )

  const stats: Array<{
    label: string
    value: string
    suffix?: string
    icon: LucideIcon
    gradient: string
    pct: number
    foot: string[]
  }> = [
    {
      label: "Total NPI Records",
      value: o ? o.totalProviders.toLocaleString() : "—",
      icon: Database,
      gradient: "grad-01",
      pct: activePct,
      foot: o
        ? [
            `${o.activeCount.toLocaleString()} active`,
            `${o.deactivatedCount.toLocaleString()} deactivated`,
          ]
        : ["—"],
    },
    {
      label: "Entity Mix (NPI-1 / NPI-2)",
      value: o ? `${indivPct}%` : "—",
      suffix: "Individual",
      icon: Building2,
      gradient: "grad-02",
      pct: indivPct,
      foot: o
        ? [
            `${o.individualCount.toLocaleString()} indiv`,
            `${o.organizationCount.toLocaleString()} org`,
          ]
        : ["—"],
    },
    {
      label: "Phone Coverage",
      value: o ? `${phonePct}%` : "—",
      icon: Phone,
      gradient: "grad-03",
      pct: phonePct,
      foot: o
        ? [
            `${o.withPhoneCount.toLocaleString()} listed`,
            `${o.missingPhoneCount.toLocaleString()} missing`,
          ]
        : ["—"],
    },
    {
      label: "Outreach & Consent",
      value: o ? o.optedInCount.toLocaleString() : "—",
      suffix: "Opted-In",
      icon: ShieldCheck,
      gradient: "grad-04",
      pct:
        o && o.optedInCount + o.optedOutCount > 0
          ? Math.round(
              (o.optedInCount / (o.optedInCount + o.optedOutCount)) * 100
            )
          : 0,
      foot: o
        ? [
            `${o.contactListCount} lists`,
            `${o.optedOutCount} opted-out`,
            `${o.campaignCount} campaigns`,
          ]
        : ["—"],
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        icon={LayoutDashboard}
        eyebrow="Registry Snapshot"
        title="Executive Overview"
        description="CMS NPPES registry coverage, taxonomy distribution, and ingestion status."
        actions={
          <>
            <Button variant="glass" onClick={loadStats} disabled={loading}>
              <RefreshCw className={loading ? "animate-spin" : ""} />
              Refresh
            </Button>
            <Link
              href="/imports"
              className={buttonVariants({ variant: "glass" })}
            >
              <Database />
              Ingestion
            </Link>
            <Link
              href="/explorer"
              className={buttonVariants({ variant: "inverted" })}
            >
              <Search />
              NPI Explorer
            </Link>
          </>
        }
      >
        <div className="mt-6 flex flex-wrap gap-2">
          <HeroPill>
            {o
              ? `${o.taxonomyReferenceCount.toLocaleString()} NUCC codes loaded`
              : "Loading..."}
          </HeroPill>
          <HeroPill>Consent-gated outreach</HeroPill>
        </div>
      </PageHeader>

      {error && <Alert tone="error">{error}</Alert>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className={`flex min-h-56 flex-col rounded-2xl p-5 text-white shadow-lg shadow-[#0a2f5c]/20 transition-transform duration-300 hover:-translate-y-1 ${stat.gradient}`}
          >
            <div className="flex items-start justify-between gap-3">
              <span className="text-[13px] font-semibold">{stat.label}</span>
              <IconTile icon={stat.icon} />
            </div>
            <div className="mt-2 text-3xl font-extrabold tracking-tight tabular-nums">
              {stat.value}
              {stat.suffix && (
                <span className="ml-2 text-sm font-semibold tracking-normal">
                  {stat.suffix}
                </span>
              )}
            </div>
            <div className="mt-auto space-y-2.5 pt-6 text-[#0a2f5c]">
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#0a2f5c]/25">
                <div
                  className="h-full rounded-full bg-white transition-[width] duration-700"
                  style={{ width: `${stat.pct}%` }}
                />
              </div>
              <div className="flex flex-wrap justify-between gap-x-2 text-xs font-bold tabular-nums">
                {stat.foot.map((text) => (
                  <span key={text}>{text}</span>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="flex flex-col">
          <SectionHeader
            icon={MapPin}
            title="Geographic Distribution (Top 10 States)"
            description="Primary practice location volume by state"
            action={
              <Link
                href="/explorer"
                className={buttonVariants({ variant: "glass", size: "xs" })}
              >
                Filter <ArrowUpRight />
              </Link>
            }
          />
          {data?.topStates.length ? (
            <div className="flex flex-1 flex-col justify-between py-2">
              {data.topStates.map((s) => {
                const pct = Math.max(
                  3,
                  Math.round((s.count / maxStateCount) * 100)
                )
                return (
                  <div
                    key={s.state}
                    className="flex items-center gap-4 px-5 py-2 text-[13px] transition-colors hover:bg-accent/40"
                  >
                    <span className="flex w-10 justify-center rounded-lg bg-accent py-1 font-mono text-xs font-bold text-accent-foreground">
                      {s.state}
                    </span>
                    <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full rounded-full bg-linear-to-r from-[#0a2f5c] to-[#5b7b94]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-20 text-right font-mono font-semibold tabular-nums">
                      {s.count.toLocaleString()}
                    </span>
                  </div>
                )
              })}
            </div>
          ) : (
            <EmptyState icon={MapPin} title="No state distribution data yet." />
          )}
        </Card>

        <Card>
          <SectionHeader
            icon={Stethoscope}

            title="Specialty Distribution (Top 10 Taxonomies)"
            description="Primary NUCC taxonomy codes across active & deactivated NPIs"
            action={
              <Link
                href="/imports"
                className={buttonVariants({ variant: "glass", size: "xs" })}
              >
                NUCC Ref <ArrowUpRight />
              </Link>
            }
          />
          {data?.topTaxonomies.length ? (
            <div className="py-2">
              {data.topTaxonomies.map((t) => {
                const pct = Math.max(
                  3,
                  Math.round((t.count / maxTaxCount) * 100)
                )
                return (
                  <div
                    key={t.code}
                    className="px-5 py-2 text-[13px] transition-colors hover:bg-accent/40"
                  >
                    <div
                      className="flex items-center gap-2"
                      title={t.description}
                    >
                      <span className="font-mono text-xs font-bold text-primary">
                        {t.code}
                      </span>
                      <span className="min-w-0 flex-1 truncate font-medium">
                        {t.description !== t.code
                          ? t.description
                          : "Unmapped code"}
                      </span>
                      <span className="font-mono font-semibold tabular-nums">
                        {t.count.toLocaleString()}
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full rounded-full bg-linear-to-r from-[#114b73] to-[#8abedb]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <EmptyState
              icon={Stethoscope}
              title="No taxonomy distribution data yet."
            />
          )}
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <SectionHeader
            icon={Database}

            title="Recent Ingestion Jobs"
            description="Streaming bulk and incremental dataset runs"
            action={
              <Link
                href="/imports"
                className={buttonVariants({ variant: "glass", size: "xs" })}
              >
                View All
              </Link>
            }
          />
          {data?.recentImports.length ? (
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Source</th>
                    <th>Processed</th>
                    <th>Failed</th>
                    <th className="text-right">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recentImports.map((job) => (
                    <tr key={job.id}>
                      <td className="font-mono font-semibold">
                        {job.sourceType}
                      </td>
                      <td className="font-mono tabular-nums">
                        {job.processedRows.toLocaleString()}
                      </td>
                      <td className="font-mono text-muted-foreground tabular-nums">
                        {job.failedRows}
                      </td>
                      <td className="text-right">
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
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState icon={Database} title="No import jobs recorded yet." />
          )}
        </Card>

        <Card>
          <SectionHeader
            icon={History}

            title="System Audit Log"
            description="Recent registry, consent, and campaign events"
          />
          {data?.recentActivity.length ? (
            <div className="divide-y divide-border/70">
              {data.recentActivity.map((act) => (
                <div
                  key={act.id}
                  className="flex items-start justify-between gap-3 px-5 py-3.5 text-[13px] transition-colors hover:bg-accent/40"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="secondary">{act.category}</Badge>
                      <span className="font-bold">{act.action}</span>
                    </div>
                    {act.details && (
                      <p className="mt-1 truncate text-xs text-muted-foreground">
                        {act.details}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
                    {new Date(act.createdAt).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState icon={History} title="No activity logged yet." />
          )}
        </Card>
      </div>
    </div>
  )
}
