"use client"

import { changerAssoAction, creerAssoAction } from "@/app/(app)/associations"
import { useTransition } from "react"

// passer d'une association à l'autre ; chacune a ses transactions, catégories, membres, dossiers
export function ChoixAsso({ assos, assoId }: { assos: { id: string; nom: string }[]; assoId?: string }) {
  const [enCours, demarrer] = useTransition()
  const aller = (f: () => Promise<unknown>) => demarrer(async () => { await f(); location.assign("/dashboard") })
  return (
    <select
      aria-label="Association"
      value={assoId}
      disabled={enCours}
      className="mt-2 h-9 w-full rounded-md border bg-background px-2 text-sm"
      onChange={(e) => {
        const v = e.target.value
        if (v !== "+") return aller(() => changerAssoAction(v))
        e.target.value = assoId || ""
        const nom = prompt("Nom de la nouvelle association")
        if (nom?.trim()) aller(() => creerAssoAction(nom))
      }}
    >
      {assos.map((a) => (
        <option key={a.id} value={a.id}>
          {a.nom}
        </option>
      ))}
      <option value="+">＋ Nouvelle association…</option>
    </select>
  )
}
