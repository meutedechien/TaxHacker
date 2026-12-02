"use client"

import { changerAssoAction, creerAssoAction } from "@/app/(app)/associations"
import { cn } from "@/lib/utils"
import { Check, ChevronsUpDown, Plus } from "lucide-react"
import { useEffect, useRef, useState, useTransition } from "react"

// passer d'une association à l'autre : discret (la plupart n'en ont qu'une),
// en bas de la barre : le lien s'ouvre en menu vers le haut (inspiré de uselayouts smooth-dropdown, en CSS seul)
export function ChoixAsso({ assos, assoId }: { assos: { id: string; nom: string }[]; assoId?: string }) {
  const [ouvert, setOuvert] = useState(false)
  const [enCours, demarrer] = useTransition()
  const boite = useRef<HTMLDivElement>(null)
  const aller = (f: () => Promise<unknown>) => demarrer(async () => { await f(); location.assign("/dashboard") })

  useEffect(() => {
    if (!ouvert) return
    const fermer = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !boite.current?.contains(e.target as Node)) setOuvert(false)
    }
    document.addEventListener("pointerdown", fermer)
    document.addEventListener("keydown", fermer)
    return () => {
      document.removeEventListener("pointerdown", fermer)
      document.removeEventListener("keydown", fermer)
    }
  }, [ouvert])

  const items = [
    ...assos.map((a) => ({ cle: a.id, nom: a.nom, actif: a.id === assoId, faire: () => aller(() => changerAssoAction(a.id)) })),
    {
      cle: "+",
      nom: "Nouvelle association…",
      actif: false,
      faire: () => {
        const nom = prompt("Nom de la nouvelle association")
        if (nom?.trim()) aller(() => creerAssoAction(nom))
      },
    },
  ]

  return (
    <div
      ref={boite}
      className={cn(
        "mx-2 overflow-hidden rounded-xl border transition-[background-color,border-color,box-shadow] duration-300",
        ouvert ? "border-border bg-background shadow-lg" : "border-transparent"
      )}
    >
      {/* hauteur 0fr → 1fr : la boîte grandit, les lignes arrivent l'une après l'autre */}
      <div className={cn("grid transition-[grid-template-rows] duration-300 ease-out", ouvert ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}>
        <ul className="min-h-0 overflow-hidden px-1">
          {items.map((it, i) => (
            <li
              key={it.cle}
              style={{ transitionDelay: ouvert ? `${60 + i * 40}ms` : "0ms" }}
              className={cn("transition-all duration-300", ouvert ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0", i === items.length - 1 && "border-t pt-1", i === 0 && "pt-1")}
            >
              <button
                type="button"
                tabIndex={ouvert ? 0 : -1}
                onClick={() => (setOuvert(false), it.faire())}
                className={cn(
                  "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted",
                  it.actif && "font-semibold"
                )}
              >
                {it.cle === "+" ? <Plus className="h-4 w-4 shrink-0" /> : <Check className={cn("h-4 w-4 shrink-0", !it.actif && "invisible")} />}
                <span className="truncate">{it.nom}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <button
        type="button"
        aria-expanded={ouvert}
        disabled={enCours}
        onClick={() => setOuvert(!ouvert)}
        className="flex w-full items-center gap-1 px-2 py-1 text-xs text-muted-foreground hover:text-foreground"
      >
        <span className="truncate">{enCours ? "Changement…" : ouvert ? "Associations" : "Changer d’association"}</span>
        <ChevronsUpDown className="ml-auto h-3.5 w-3.5 shrink-0" />
      </button>
    </div>
  )
}
