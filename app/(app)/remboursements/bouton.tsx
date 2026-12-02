"use client"

import { Button } from "@/components/ui/button"
import { useTransition } from "react"
import { rembourserAction } from "./actions"

export function BoutonRembourser({ ids, fait, children }: { ids: string[]; fait: boolean; children: React.ReactNode }) {
  const [enCours, demarrer] = useTransition()
  return (
    <Button size="sm" variant={fait ? "default" : "outline"} disabled={enCours} onClick={() => demarrer(() => rembourserAction(ids, fait))}>
      {enCours ? "…" : fait ? `✔ ${children}` : children}
    </Button>
  )
}
