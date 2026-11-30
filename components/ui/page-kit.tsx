import * as React from "react"
import { AlertCircle, CheckCircle2, type LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"

export function PageHeader({
  icon: Icon,
  eyebrow,
  title,
  description,
  actions,
  children,
}: {
  icon: LucideIcon
  eyebrow: string
  title: React.ReactNode
  description: React.ReactNode
  actions?: React.ReactNode
  children?: React.ReactNode
}) {
  return (
    <section className="grad-hero rounded-2xl p-6 text-white shadow-lg shadow-[#0a2f5c]/20 md:p-7">
      <div className="flex flex-wrap items-center justify-between gap-5">
        <div className="flex min-w-0 items-start gap-4">
          <div className="hidden size-14 shrink-0 items-center justify-center rounded-2xl border border-white/25 bg-white/15 backdrop-blur-sm sm:flex">
            <Icon className="size-7" />
          </div>
          <div className="min-w-0 space-y-1.5">
            <p className="text-[11px] font-bold tracking-[0.18em] text-[#cde8f5] uppercase">
              {eyebrow}
            </p>
            <h1 className="text-2xl leading-tight font-extrabold tracking-tight break-words md:text-3xl">
              {title}
            </h1>
            <div className="max-w-2xl text-sm leading-relaxed text-white/85">
              {description}
            </div>
          </div>
        </div>
        {actions && (
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        )}
      </div>
      {children}
    </section>
  )
}

export function HeroPill({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/15 px-3.5 py-1.5 text-xs font-semibold backdrop-blur-sm">
      {children}
    </span>
  )
}

/** Icon chip for dark gradient surfaces. */
export function IconTile({
  icon: Icon,
  className,
}: {
  icon: LucideIcon
  className?: string
}) {
  return (
    <span
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/12 text-white",
        className
      )}
    >
      <Icon className="size-5" />
    </span>
  )
}

/** Card header with an icon tile, title, description and optional right-side slot. */
export function SectionHeader({
  icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon
  title: React.ReactNode
  description?: React.ReactNode
  action?: React.ReactNode
}) {
  return (
    <div className="grad-dark flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-white">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <IconTile icon={icon} />
        <div className="min-w-0">
          <h3 className="text-base font-bold tracking-tight">{title}</h3>
          {description && (
            <p className="text-[13px] leading-relaxed text-[#cde8f5]">
              {description}
            </p>
          )}
        </div>
      </div>
      {action}
    </div>
  )
}

export function Field({
  label,
  className,
  children,
}: {
  label: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <label className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <span className="text-xs font-bold text-secondary-foreground">
        {label}
      </span>
      {children}
    </label>
  )
}

export function Alert({
  tone,
  children,
}: {
  tone: "success" | "error"
  children: React.ReactNode
}) {
  const Icon = tone === "success" ? CheckCircle2 : AlertCircle
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex items-center gap-3 rounded-2xl border px-4 py-3 text-[13px] font-semibold",
        tone === "success"
          ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-800"
          : "border-destructive/35 bg-destructive/10 text-destructive"
      )}
    >
      <Icon className="size-4.5 shrink-0" />
      <span className="min-w-0">{children}</span>
    </div>
  )
}

export function EmptyState({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon
  title: string
  children?: React.ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
      <span className="flex size-12 items-center justify-center rounded-2xl bg-accent text-primary">
        <Icon className="size-6" />
      </span>
      <p className="text-sm font-bold text-foreground">{title}</p>
      {children && (
        <p className="max-w-sm text-[13px] text-muted-foreground">{children}</p>
      )}
    </div>
  )
}
