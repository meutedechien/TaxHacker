"use client"

import { SidebarMenuItem } from "@/components/ui/sidebar"
import { cn } from "@/lib/utils"
import { usePathname } from "next/navigation"
import { ComponentProps } from "react"

export function SidebarMenuItemWithHighlight({
  href,
  exact = false,
  children,
  className,
  ...props
}: { href: string; exact?: boolean } & ComponentProps<typeof SidebarMenuItem>) {
  const pathname = usePathname()
  let isActive = false
  if (exact || href === "/") {
    isActive = pathname === href
  } else {
    isActive = pathname.startsWith(href)
  }

  return (
    <SidebarMenuItem
      className={cn(
        // style « bento card » (uselayouts) : pastille discrète + petite barre de couleur à gauche
        "relative rounded-lg border font-medium transition-colors duration-300",
        isActive
          ? "border-border/60 bg-background text-foreground shadow-sm before:absolute before:left-0 before:top-1/2 before:h-4 before:w-[2px] before:-translate-y-1/2 before:rounded-full before:bg-primary"
          : "border-transparent text-muted-foreground hover:text-foreground",
        className
      )}
      {...props}
    >
      {children}
    </SidebarMenuItem>
  )
}

