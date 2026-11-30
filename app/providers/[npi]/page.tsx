"use client"

import * as React from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import {
  ArrowLeft,
  AtSign,
  Building2,
  MapPin,
  Phone,
  ShieldAlert,
  Stethoscope,
  Tags,
  UserRound,
} from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import {
  Alert,
  HeroPill,
  PageHeader,
  SectionHeader,
} from "@/components/ui/page-kit"
import { Button, buttonVariants } from "@/components/ui/button"

interface ProviderDetail {
  npi: string
  entityType: string
  status: string
  firstName: string | null
  lastName: string | null
  middleName: string | null
  credential: string | null
  organizationName: string | null
  authOfficialFirstName: string | null
  authOfficialLastName: string | null
  authOfficialTitle: string | null
  authOfficialPhone: string | null
  enumerationDate: string | null
  lastUpdateDate: string | null
  deactivationDate: string | null
  deactivationReason: string | null
  sourceSystem: string
  taxonomies: Array<{
    id: string
    slotIndex: number
    taxonomyCode: string
    isPrimary: boolean
    switchRaw: string | null
    licenseNumber: string | null
    licenseState: string | null
    taxonomyRef: {
      displayName: string
      grouping: string | null
      classification: string | null
    } | null
  }>
  addresses: Array<{
    id: string
    addressType: string
    line1: string | null
    line2: string | null
    city: string | null
    state: string | null
    postalCode: string | null
  }>
  phones: Array<{
    id: string
    phoneType: string
    rawNumber: string
    normalizedE164: string | null
    isValid: boolean
    isDuplicate: boolean
  }>
  consentRecords: Array<{
    id: string
    normalizedPhone: string
    consentStatus: string
    source: string
  }>
  secondaryLocations: Array<{
    id: string
    line1: string | null
    line2: string | null
    city: string | null
    state: string | null
    postalCode: string | null
    phone: string | null
    fax: string | null
  }>
  otherNames: Array<{
    id: string
    otherOrganizationName: string
    nameTypeCode: string | null
    createdDate: string | null
  }>
  endpoints: Array<{
    id: string
    endpointType: string | null
    endpointTypeDesc: string | null
    endpoint: string
    affiliationLegalName: string | null
    useDesc: string | null
    contentDesc: string | null
  }>
}

export default function ProviderDetailPage() {
  const params = useParams<{ npi: string }>()
  const [provider, setProvider] = React.useState<ProviderDetail | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)

  const loadProvider = React.useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/providers/${params.npi}`, {
        cache: "no-store",
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || "Not found")
      setProvider(json.provider)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load provider")
    } finally {
      setLoading(false)
    }
  }, [params.npi])

  React.useEffect(() => {
    const id = setTimeout(() => {
      void loadProvider()
    }, 0)
    return () => clearTimeout(id)
  }, [loadProvider])

  async function updateConsent(
    phone: string,
    consentStatus: "OPTED_IN" | "OPTED_OUT" | "UNKNOWN"
  ) {
    await fetch("/api/contacts/consent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        phone,
        npi: provider?.npi,
        consentStatus,
        source: "MANUAL",
      }),
    })
    await loadProvider()
  }

  if (loading) {
    return (
      <div role="status" className="space-y-4">
        <span className="sr-only">Loading provider record...</span>
        <div className="h-40 rounded-3xl bg-muted motion-safe:animate-pulse" />
        <div className="h-64 rounded-2xl bg-muted motion-safe:animate-pulse" />
      </div>
    )
  }

  if (error || !provider) {
    return (
      <div className="space-y-3">
        <Link
          href="/explorer"
          className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline"
        >
          <ArrowLeft className="size-3.5" /> Back to NPI Explorer
        </Link>
        <Alert tone="error">{error || "Provider not found"}</Alert>
      </div>
    )
  }

  const fullName =
    provider.entityType === "2"
      ? provider.organizationName || "Organization"
      : [
          provider.firstName,
          provider.middleName,
          provider.lastName,
          provider.credential,
        ]
          .filter(Boolean)
          .join(" ")

  return (
    <div className="space-y-6">
      <PageHeader
        icon={provider.entityType === "2" ? Building2 : UserRound}
        eyebrow="Provider Dossier"
        title={fullName}
        description={
          <span className="font-mono text-xs">
            NPI: {provider.npi} · Source: {provider.sourceSystem} · Enumerated:{" "}
            {provider.enumerationDate
              ? new Date(provider.enumerationDate).toLocaleDateString()
              : "N/A"}{" "}
            · Updated:{" "}
            {provider.lastUpdateDate
              ? new Date(provider.lastUpdateDate).toLocaleDateString()
              : "N/A"}
          </span>
        }
        actions={
          <Link
            href="/explorer"
            className={buttonVariants({ variant: "glass" })}
          >
            <ArrowLeft /> Back to NPI Explorer
          </Link>
        }
      >
        <div className="mt-6 flex flex-wrap gap-2">
          <HeroPill>
            <span
              className={`size-2 rounded-full ${provider.status === "A" ? "bg-emerald-300" : "bg-rose-300"}`}
            />
            {provider.status === "A" ? "Active" : "Deactivated"}
          </HeroPill>
          <HeroPill>
            {provider.entityType === "2"
              ? "Organization (NPI-2)"
              : "Individual (NPI-1)"}
          </HeroPill>
        </div>
      </PageHeader>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Addresses */}
        <Card>
          <SectionHeader
            icon={MapPin}

            title="Practice & Mailing Addresses"
          />
          <CardContent className="space-y-3 text-[13px]">
            {provider.addresses.length > 0 ? (
              provider.addresses.map((addr) => (
                <div
                  key={addr.id}
                  className="rounded-xl border border-border bg-muted/50 p-4"
                >
                  <div className="mb-1 font-semibold text-primary">
                    {addr.addressType}
                  </div>
                  <div>{addr.line1}</div>
                  {addr.line2 && <div>{addr.line2}</div>}
                  <div className="text-muted-foreground">
                    {[addr.city, addr.state, addr.postalCode]
                      .filter(Boolean)
                      .join(", ")}
                  </div>
                </div>
              ))
            ) : (
              <p className="text-muted-foreground">
                No address records available.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Phones & Consent */}
        <Card>
          <SectionHeader
            icon={Phone}

            title="Phone Numbers & Consent Status"
          />
          <CardContent className="space-y-3 text-[13px]">
            {provider.phones.length > 0 ? (
              provider.phones.map((ph) => {
                const consent = provider.consentRecords.find(
                  (c) => c.normalizedPhone === ph.normalizedE164
                )
                const status = consent?.consentStatus ?? "UNKNOWN"
                return (
                  <div
                    key={ph.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/50 p-4"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold">{ph.phoneType}</span>
                        {ph.isDuplicate && (
                          <Badge variant="warning">Duplicate Phone</Badge>
                        )}
                      </div>
                      <div className="font-mono text-muted-foreground">
                        Raw: {ph.rawNumber} · E.164:{" "}
                        {ph.normalizedE164 ?? "Unparsed"}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Badge
                        variant={
                          status === "OPTED_IN"
                            ? "success"
                            : status === "OPTED_OUT"
                              ? "destructive"
                              : "secondary"
                        }
                      >
                        {status}
                      </Badge>
                      {ph.normalizedE164 && (
                        <>
                          <Button
                            size="xs"
                            variant="outline"
                            onClick={() =>
                              updateConsent(ph.normalizedE164!, "OPTED_IN")
                            }
                          >
                            Opt-In
                          </Button>
                          <Button
                            size="xs"
                            variant="destructive"
                            onClick={() =>
                              updateConsent(ph.normalizedE164!, "OPTED_OUT")
                            }
                          >
                            Opt-Out
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                )
              })
            ) : (
              <p className="text-muted-foreground">
                No phone numbers listed in NPPES.
              </p>
            )}
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-3 text-xs font-medium">
              <ShieldAlert className="size-4 shrink-0 text-amber-700" />
              Public NPPES numbers default to UNKNOWN and are never
              auto-consented.
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Taxonomies */}
      <Card>
        <SectionHeader
          icon={Stethoscope}

          title={`Taxonomies (${provider.taxonomies.length})`}
        />
        <CardContent>
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Slot</th>
                  <th>Code</th>
                  <th>Role</th>
                  <th>NUCC Description</th>
                  <th>License</th>
                </tr>
              </thead>
              <tbody>
                {provider.taxonomies.map((t) => (
                  <tr key={t.id}>
                    <td className="font-mono">{t.slotIndex}</td>
                    <td className="font-mono text-primary">{t.taxonomyCode}</td>
                    <td>
                      <Badge variant={t.isPrimary ? "default" : "secondary"}>
                        {t.isPrimary
                          ? "Primary (Y)"
                          : `Secondary (${t.switchRaw ?? "N"})`}
                      </Badge>
                    </td>
                    <td>{t.taxonomyRef?.displayName ?? "Not in NUCC table"}</td>
                    <td className="font-mono text-muted-foreground">
                      {[t.licenseState, t.licenseNumber]
                        .filter(Boolean)
                        .join(" ") || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Authorized Official */}
      {(provider.authOfficialFirstName || provider.authOfficialLastName) && (
        <Card>
          <SectionHeader
            icon={Building2}

            title="Authorized Official"
          />
          <CardContent className="text-xs">
            <p className="font-medium">
              {[provider.authOfficialFirstName, provider.authOfficialLastName]
                .filter(Boolean)
                .join(" ")}
              {provider.authOfficialTitle
                ? ` — ${provider.authOfficialTitle}`
                : ""}
            </p>
            {provider.authOfficialPhone && (
              <p className="font-mono text-muted-foreground">
                Phone: {provider.authOfficialPhone}
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Additional Practice Locations */}
      {provider.secondaryLocations?.length > 0 && (
        <Card>
          <SectionHeader
            icon={MapPin}

            title={`Additional Practice Locations (${provider.secondaryLocations.length})`}
          />
          <CardContent className="grid gap-3 text-[13px] md:grid-cols-2">
            {provider.secondaryLocations.map((loc) => (
              <div
                key={loc.id}
                className="rounded-xl border border-border bg-muted/50 p-4"
              >
                <div>{loc.line1}</div>
                {loc.line2 && <div>{loc.line2}</div>}
                <div className="text-muted-foreground">
                  {[loc.city, loc.state, loc.postalCode]
                    .filter(Boolean)
                    .join(", ")}
                </div>
                {loc.phone && (
                  <div className="mt-1 font-mono text-primary">
                    Phone: {loc.phone}
                  </div>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Other Names & Endpoints */}
      <div className="grid gap-4 lg:grid-cols-2">
        {provider.otherNames?.length > 0 && (
          <Card>
            <SectionHeader
              icon={Tags}

              title={`Alternate Provider / Organization Names (${provider.otherNames.length})`}
            />
            <CardContent className="space-y-2 text-xs">
              {provider.otherNames.map((n) => (
                <div
                  key={n.id}
                  className="flex items-center justify-between rounded-xl border border-border bg-muted/50 px-4 py-3"
                >
                  <span className="font-medium">{n.otherOrganizationName}</span>
                  {n.nameTypeCode && (
                    <Badge variant="secondary">Type {n.nameTypeCode}</Badge>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {provider.endpoints?.length > 0 && (
          <Card>
            <SectionHeader
              icon={AtSign}

              title={`Healthcare Endpoints (${provider.endpoints.length})`}
            />
            <CardContent className="space-y-2 text-xs">
              {provider.endpoints.map((ep) => (
                <div
                  key={ep.id}
                  className="rounded-xl border border-border bg-muted/50 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-medium break-all text-primary">
                      {ep.endpoint}
                    </span>
                    {ep.endpointType && (
                      <Badge variant="secondary">{ep.endpointType}</Badge>
                    )}
                  </div>
                  {(ep.affiliationLegalName || ep.useDesc) && (
                    <div className="mt-1 text-muted-foreground">
                      {[ep.affiliationLegalName, ep.useDesc, ep.contentDesc]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
