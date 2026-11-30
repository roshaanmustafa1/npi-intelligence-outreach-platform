import type { Metadata } from "next"
import { Geist_Mono, Plus_Jakarta_Sans } from "next/font/google"
import "./globals.css"
import { AppShell } from "@/components/layout/app-shell"
import { cn } from "@/lib/utils"

const sans = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-sans" })
const fontMono = Geist_Mono({ subsets: ["latin"], variable: "--font-mono" })

export const metadata: Metadata = {
  title: "NPI Intelligence & Outreach Platform",
  description: "Private CMS NPPES provider intelligence, taxonomy, and compliant outreach platform",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      className={cn("antialiased", fontMono.variable, "font-sans", sans.variable)}
    >
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  )
}
