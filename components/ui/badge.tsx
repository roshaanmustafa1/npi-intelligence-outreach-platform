import * as React from "react"
import { cn } from "@/lib/utils"

const badgeVariants: Record<string, string> = {
  default: "bg-primary/10 text-primary border-primary/25",
  secondary: "bg-secondary text-secondary-foreground border-border",
  success:
    "bg-emerald-500/12 text-emerald-700 border-emerald-500/30",
  warning:
    "bg-amber-500/12 text-amber-800 border-amber-500/35",
  destructive: "bg-destructive/10 text-destructive border-destructive/25",
}

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: keyof typeof badgeVariants
}

export function Badge({
  className,
  variant = "default",
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] leading-none font-bold whitespace-nowrap",
        (variant === "success" ||
          variant === "warning" ||
          variant === "destructive") &&
          "before:size-1.5 before:rounded-full before:bg-current",
        badgeVariants[variant],
        className
      )}
      {...props}
    />
  )
}
