"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  Activity,
  ChevronRight,
  Database,
  LayoutDashboard,
  MessageSquare,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react"
import { cn } from "@/lib/utils"

const navGroups = [
  {
    label: "Intelligence",
    items: [
      { href: "/", label: "Overview", icon: LayoutDashboard },
      { href: "/explorer", label: "NPI Explorer", icon: Search },
    ],
  },
  {
    label: "Data Pipeline",
    items: [{ href: "/imports", label: "Ingestion & API", icon: Database }],
  },
  {
    label: "Outreach & Compliance",
    items: [
      { href: "/contacts", label: "Contacts & Consent", icon: Users },
      { href: "/campaigns", label: "WhatsApp Campaigns", icon: MessageSquare },
    ],
  },
  {
    label: "Assistant",
    items: [{ href: "/ai", label: "AI Query Builder", icon: Sparkles }],
  },
]

const navItems = navGroups.flatMap((g) =>
  g.items.map((item) => ({ ...item, group: g.label }))
)

function isActive(href: string, pathname: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href)
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const current = pathname.startsWith("/providers/")
    ? { group: "Intelligence", label: "Provider Dossier" }
    : (navItems.find((item) => isActive(item.href, pathname)) ?? {
        group: "Workspace",
        label: "NPI Intelligence",
      })

  return (
    <div className="flex min-h-screen text-foreground">
      <aside className="grad-01 sticky top-0 hidden h-screen w-68 shrink-0 flex-col overflow-hidden border-r border-sidebar-border md:flex">
        <Link
          href="/"
          className="relative flex items-center gap-3 px-5 pt-6 pb-4"
        >
          <span className="flex size-11 items-center justify-center rounded-2xl bg-linear-to-br from-white to-[#aeddee] text-[#0a2f5c] shadow-lg shadow-black/20">
            <Activity className="size-6" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[17px] font-extrabold tracking-tight text-white">
              NPI Intelligence
            </span>
            <span className="block truncate text-xs text-sidebar-foreground">
              Provider data workspace
            </span>
          </span>
        </Link>

        <nav className="relative flex-1 space-y-5 overflow-y-auto px-3 py-3">
          {navGroups.map((group) => (
            <div key={group.label} className="space-y-1">
              <div className="px-3 pb-1 text-[10.5px] font-bold tracking-[0.16em] text-sidebar-foreground/60 uppercase">
                {group.label}
              </div>
              {group.items.map((item) => {
                const active = isActive(item.href, pathname)
                const Icon = item.icon
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group flex items-center gap-3 rounded-xl px-2.5 py-2 text-sm font-semibold transition-all",
                      active
                        ? "bg-linear-to-r from-white to-[#d6eef7] text-[#0a2f5c] shadow-lg shadow-black/20"
                        : "text-sidebar-foreground hover:bg-white/8 hover:text-white"
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors",
                        active
                          ? "bg-[#0a2f5c] text-white"
                          : "bg-white/6 group-hover:bg-white/12"
                      )}
                    >
                      <Icon className="size-4" />
                    </span>
                    <span className="truncate">{item.label}</span>
                    {active && (
                      <ChevronRight className="ml-auto size-4 shrink-0 opacity-80" />
                    )}
                  </Link>
                )
              })}
            </div>
          ))}
        </nav>

        <div className="relative p-3">
          <div className="flex items-center gap-3 rounded-2xl bg-[#0a2f5c] p-3.5 shadow-lg shadow-[#0a2f5c]/30">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white/12 text-[#aeddee]">
              <ShieldCheck className="size-5" />
            </span>
            <div className="min-w-0">
              <div className="text-[13px] font-bold text-white">
                Single-Owner Mode
              </div>
              <div className="truncate text-xs text-sidebar-foreground">
                Consent-gated outreach
              </div>
            </div>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-border/80 bg-card">
          <div className="flex h-16 items-center justify-between gap-3 px-4 md:px-8">
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-[#0a2f5c] to-[#5b7b94] text-white md:hidden">
                <Activity className="size-5" />
              </span>
              <span className="hidden truncate font-medium text-muted-foreground sm:block">
                {current.group}
              </span>
              <ChevronRight className="hidden size-4 shrink-0 text-muted-foreground sm:block" />
              <span className="truncate font-bold">{current.label}</span>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="hidden items-center gap-2 rounded-full border border-border bg-card px-3.5 py-2 text-xs font-semibold text-muted-foreground shadow-xs lg:flex">
                <span className="relative flex size-2">
                  <span className="absolute inline-flex size-full rounded-full bg-emerald-400 opacity-70 motion-safe:animate-ping" />
                  <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
                </span>
                CMS V.2 · Local DB
              </div>
            </div>
          </div>

          <nav className="flex gap-2 overflow-x-auto px-4 pb-3 md:hidden">
            {navItems.map((item) => {
              const active = isActive(item.href, pathname)
              const Icon = item.icon
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-bold whitespace-nowrap",
                    active
                      ? "border-transparent bg-linear-to-r from-[#0a2f5c] to-[#2e5c7e] text-white shadow-md"
                      : "border-border bg-card text-muted-foreground"
                  )}
                >
                  <Icon className="size-3.5" />
                  {item.label}
                </Link>
              )
            })}
          </nav>
        </header>

        <main className="page-enter mx-auto w-full max-w-[1440px] flex-1 p-4 md:px-8 md:py-7">
          {children}
        </main>
      </div>
    </div>
  )
}
