"use client"

import { SidebarMenuItem } from "@/components/ui/sidebar"
import { cn } from "@/lib/utils"
import { usePathname } from "next/navigation"
import { ComponentProps, useLayoutEffect, useRef, useState } from "react"

export function SidebarMenuItemWithHighlight({
  href,
  exact = false,
  children,
  className,
  ...props
}: { href: string; exact?: boolean } & ComponentProps<typeof SidebarMenuItem>) {
  const pathname = usePathname()
  const isActive = exact || href === "/" ? pathname === href : pathname.startsWith(href)

  return (
    <SidebarMenuItem
      data-actif={isActive}
      className={cn(
        "relative z-10 rounded-lg font-medium transition-colors duration-300",
        isActive ? "text-foreground" : "text-muted-foreground hover:text-foreground",
        className
      )}
      {...props}
    >
      {children}
    </SidebarMenuItem>
  )
}

// style « bento card » (uselayouts) : une seule pastille, avec sa barre de couleur à gauche,
// qui glisse jusqu'à la ligne active (à placer dans un parent en position relative)
export function IndicateurActif() {
  const pathname = usePathname()
  const moi = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ top: number; height: number } | null>(null)
  useLayoutEffect(() => {
    const parent = moi.current?.parentElement
    const actif = parent?.querySelector<HTMLElement>('[data-actif="true"]')
    if (!parent || !actif) return setPos(null)
    const a = actif.getBoundingClientRect(),
      p = parent.getBoundingClientRect()
    setPos({ top: a.top - p.top + parent.scrollTop, height: a.height })
  }, [pathname])
  return (
    <div
      ref={moi}
      aria-hidden
      style={pos ? { top: pos.top, height: pos.height } : undefined}
      className={cn(
        "pointer-events-none absolute left-2 right-2 z-0 rounded-lg border border-border/60 bg-background shadow-sm transition-[top,height,opacity] duration-500 ease-[cubic-bezier(.34,1.25,.64,1)] motion-reduce:transition-none",
        "before:absolute before:left-0 before:top-1/2 before:h-4 before:w-[2px] before:-translate-y-1/2 before:rounded-full before:bg-primary",
        "group-data-[collapsible=icon]:hidden",
        pos ? "opacity-100" : "opacity-0"
      )}
    />
  )
}
