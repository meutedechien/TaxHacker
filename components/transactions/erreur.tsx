"use client"

import { erreurAction } from "@/app/(app)/transactions/actions"
import { Button } from "@/components/ui/button"
import Link from "next/link"
import { useState, useTransition } from "react"

type Autre = { id: string; libelle: string; total?: number; date?: string | null }

// ⚠ Erreur : signaler une erreur, la commenter, la lier à la transaction qui la corrige, la marquer rectifiée
export function ErreurPanel({
  transactionId,
  ligneId = null,
  erreur,
  corrigee,
  correctionId,
  autres,
  corrige,
  moi,
}: {
  transactionId: string | null // null : ligne du relevé pas encore transformée en transaction
  ligneId?: string | null
  erreur: string | null
  corrigee: boolean
  correctionId: string | null
  autres: Autre[] // transactions qu'on peut choisir comme correction
  corrige: Autre[] // transactions dont celle-ci est la correction
  moi?: Autre // celle-ci (montant, date) pour proposer les corrections probables
}) {
  const [texte, setTexte] = useState(erreur || "")
  const [ok, setOk] = useState(corrigee)
  const [lien, setLien] = useState(correctionId || "")
  const [message, setMessage] = useState("")
  const [recherche, setRecherche] = useState("")
  const choisie = autres.find((a) => a.id === lien)
  // même montant (au centime), à moins de 90 jours de celle-ci
  const ici = moi
  const suggestions = autres
    .filter(
      (a) =>
        ici?.total &&
        a.total === ici.total &&
        a.date &&
        ici.date &&
        Math.abs(new Date(a.date).getTime() - new Date(ici.date).getTime()) < 90 * 86400000
    )
    .slice(0, 5)
  // chaque mot tapé doit se trouver dans « date · montant · nom » (sans tenir compte des majuscules)
  const mots = recherche.toLowerCase().split(/\s+/).filter(Boolean)
  const trouvees = autres.filter((a) => mots.every((m) => a.libelle.toLowerCase().includes(m))).slice(0, 30)
  const [enCours, demarrer] = useTransition()
  const enregistrer = (signalee: boolean) =>
    demarrer(async () => {
      await erreurAction(
        transactionId,
        { erreur: signalee ? texte : null, corrigee: ok, correctionId: lien || null },
        ligneId
      )
      setMessage("✔ Enregistré")
    })

  const [ouvert, setOuvert] = useState(false)
  const etat = erreur === null ? "! Erreur" : corrigee ? "✔ Erreur rectifiée" : "⚠ Erreur"

  return (
    <>
      <button
        type="button"
        className="text-xs text-muted-foreground hover:text-foreground hover:underline"
        title="Signaler ou corriger une erreur sur cette transaction"
        onClick={() => setOuvert(!ouvert)}
      >
        {etat}
        {corrige.length > 0 && " · ↩ corrige une erreur"}
      </button>
      {ouvert && (
        <div className="order-last flex w-full basis-full flex-col gap-2 rounded-md border p-3 text-xs">
          {corrige.map((c) => (
            <p key={c.id}>
              ↩ Corrige l’erreur de :{" "}
              <Link href={`/transactions/${c.id}`} className="underline">
                {c.libelle}
              </Link>
            </p>
          ))}
          <textarea
            className="min-h-12 rounded-md border bg-background p-2"
            placeholder="Quelle erreur ? Ex. « Transfert fait deux fois pour le même ticket »"
            value={texte}
            onChange={(e) => setTexte(e.target.value)}
          />
          <div className="flex flex-col gap-1">
            Corrigée par :
            {choisie ? (
              <span className="flex items-center gap-2 rounded-md border p-2">
                ✔ <span className="flex-1">{choisie.libelle}</span>
                <button type="button" title="Retirer" onClick={() => setLien("")}>
                  ✖
                </button>
              </span>
            ) : (
              <>
                {suggestions.map((a) => (
                  <button key={a.id} type="button" className="text-left hover:underline" onClick={() => setLien(a.id)}>
                    › {a.libelle}
                  </button>
                ))}
                <input
                  className="rounded-md border bg-background p-2"
                  placeholder="Chercher : montant, nom ou date (ex. 2000, Transfert, 12.2024)"
                  value={recherche}
                  onChange={(e) => setRecherche(e.target.value)}
                />
                {recherche.trim() && (
                  <span className="flex max-h-40 flex-col gap-1 overflow-y-auto">
                    {trouvees.length === 0 && <span className="text-muted-foreground">Rien trouvé</span>}
                    {trouvees.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        className="text-left hover:underline"
                        onClick={() => {
                          setLien(a.id)
                          setRecherche("")
                        }}
                      >
                        › {a.libelle}
                      </button>
                    ))}
                  </span>
                )}
              </>
            )}
          </div>
          <label className="flex items-center gap-2">
            <input type="checkbox" className="h-4 w-4" checked={ok} onChange={(e) => setOk(e.target.checked)} />✔ Erreur
            rectifiée
          </label>
          <span className="flex flex-wrap items-center gap-3">
            <Button type="button" size="sm" variant="secondary" disabled={enCours} onClick={() => enregistrer(true)}>
              Enregistrer l’erreur
            </Button>
            {erreur !== null && (
              <button type="button" className="underline" disabled={enCours} onClick={() => enregistrer(false)}>
                Retirer l’erreur
              </button>
            )}
            {message && <span className="text-muted-foreground">{message}</span>}
          </span>
        </div>
      )}
    </>
  )
}
