"use client"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { formatCurrency } from "@/lib/utils"
import { ChevronLeft, ChevronRight, Pencil } from "lucide-react"
import Link from "next/link"
import { useEffect, useState } from "react"

export type Piece = {
  id: string
  titre: string
  montant: number | null
  devise: string | null
  sortie: boolean
  date: string | null
  categorie: string | null
  projet: string | null
  note: string | null
  libelle: string // libellé de la banque, pour se repérer
  fichiers: { id: string; nom: string }[]
}

// lien dans le tableau → ouvre la visionneuse sur la pièce n° i (un événement évite de passer tout le tableau en client)
export function LienPiece({ i, children }: { i: number; children: React.ReactNode }) {
  return (
    <button
      type="button"
      className="text-left underline"
      onClick={() => window.dispatchEvent(new CustomEvent("piece", { detail: i }))}
    >
      {children}
    </button>
  )
}

export function Visionneuse({ pieces }: { pieces: Piece[] }) {
  const [i, setI] = useState<number | null>(null)
  const p = i === null ? null : pieces[i]
  const aller = (d: number) => setI((x) => (x === null ? x : (x + d + pieces.length) % pieces.length))

  useEffect(() => {
    const ouvrir = (e: Event) => setI((e as CustomEvent<number>).detail)
    window.addEventListener("piece", ouvrir)
    return () => window.removeEventListener("piece", ouvrir)
  }, [])
  useEffect(() => {
    if (i === null) return
    const touche = (e: KeyboardEvent) => (e.key === "ArrowLeft" ? aller(-1) : e.key === "ArrowRight" ? aller(1) : null)
    window.addEventListener("keydown", touche)
    return () => window.removeEventListener("keydown", touche)
  })

  return (
    <Dialog open={!!p} onOpenChange={(o) => !o && setI(null)}>
      <DialogContent className="max-w-3xl">
        {p && (
          <>
            <div className="flex items-start gap-3 pr-6">
              <div className="min-w-0 flex-1">
                <DialogTitle className="truncate">{p.titre}</DialogTitle>
                <DialogDescription className="truncate">Banque : {p.libelle}</DialogDescription>
              </div>
              <span className="text-sm text-muted-foreground">
                {i! + 1} / {pieces.length}
              </span>
            </div>
            <div className="grid gap-4 sm:grid-cols-[1fr_1.2fr]">
              <div className="flex max-h-[60vh] flex-col gap-2 overflow-y-auto">
                {p.fichiers.length ? (
                  p.fichiers.map((f) => (
                    <a key={f.id} href={`/files/download/${f.id}`} target="_blank" title={f.nom}>
                      {/* eslint-disable-next-line @next/next/no-img-element -- aperçu généré par le serveur */}
                      <img
                        src={`/files/preview/${f.id}`}
                        alt={f.nom}
                        className="w-full rounded-md border object-contain"
                      />
                    </a>
                  ))
                ) : (
                  <div className="flex aspect-[3/4] items-center justify-center rounded-md border border-dashed text-sm text-muted-foreground">
                    Pas de justificatif
                  </div>
                )}
              </div>
              <dl className="grid grid-cols-[auto_1fr] content-start gap-x-4 gap-y-2 text-sm">
                <dt className="text-muted-foreground">Montant</dt>
                <dd className="font-semibold">
                  {p.sortie ? "▲ " : "▼ "}
                  {p.montant !== null && p.devise ? formatCurrency(p.montant, p.devise) : "—"}
                  <span className="ml-1 font-normal text-muted-foreground">{p.sortie ? "(sortie)" : "(entrée)"}</span>
                </dd>
                <dt className="text-muted-foreground">Date</dt>
                <dd>{p.date ? new Date(p.date).toLocaleDateString("fr-CH") : "—"}</dd>
                <dt className="text-muted-foreground">Catégorie</dt>
                <dd>{p.categorie || "—"}</dd>
                <dt className="text-muted-foreground">Projet</dt>
                <dd>{p.projet || "—"}</dd>
                {p.note && (
                  <>
                    <dt className="text-muted-foreground">Note</dt>
                    <dd className="whitespace-pre-line">{p.note}</dd>
                  </>
                )}
              </dl>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="icon"
                onClick={() => aller(-1)}
                title="Précédente (←)"
                disabled={pieces.length < 2}
              >
                <ChevronLeft />
              </Button>
              <Button
                variant="outline"
                size="icon"
                onClick={() => aller(1)}
                title="Suivante (→)"
                disabled={pieces.length < 2}
              >
                <ChevronRight />
              </Button>
              <Button asChild className="ml-auto">
                <Link href={`/transactions/${p.id}`}>
                  <Pencil /> Éditer
                </Link>
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
