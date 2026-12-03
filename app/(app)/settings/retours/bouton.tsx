"use client"

import { Button } from "@/components/ui/button"
import { useTransition } from "react"
import { traiterRetourAction } from "./actions"

export function BoutonTraite({ id, traite }: { id: string; traite: boolean }) {
  const [enCours, demarrer] = useTransition()
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={enCours}
      onClick={() => demarrer(() => traiterRetourAction(id, !traite))}
    >
      {traite ? "↺ Rouvrir" : "✔ Traité"}
    </Button>
  )
}
