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
  const [actif, setActif] = useState(erreur !== null)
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
  const enregistrer = (signalee = actif) =>
    demarrer(async () => {
      await erreurAction(
        transactionId,
        { erreur: signalee ? texte : null, corrigee: ok, correctionId: lien || null },
        ligneId
      )
      setMessage("✔ Enregistré")
    })

  return (
    <div className="flex w-full flex-col gap-2 rounded-md border p-4 text-sm">
      {corrige.map((c) => (
        <p key={c.id}>
          ↩ Corrige l’erreur de :{" "}
          <Link href={`/transactions/${c.id}`} className="underline">
            {c.libelle}
          </Link>
        </p>
      ))}
      <label className="flex items-center gap-2 font-medium">
        <input
          type="checkbox"
          className="h-4 w-4"
          checked={actif}
          onChange={(e) => {
            setActif(e.target.checked)
            if (!e.target.checked && erreur !== null) enregistrer(false)
          }}
        />
        ⚠ Cette transaction contient une erreur
      </label>
      {actif && (
        <span className="text-xs text-muted-foreground">
          À l’enregistrement : catégorie « ⚠ Erreur », sans projet. Explique l’erreur et choisis la transaction qui la
          répare.
        </span>
      )}
      {actif && (
        <>
          <textarea
            className="min-h-16 rounded-md border bg-background p-2"
            placeholder="Quelle erreur ? Ex. « Transfert fait deux fois pour le même ticket Natural Goods »"
            value={texte}
            onChange={(e) => setTexte(e.target.value)}
          />
          <div className="flex flex-col gap-1">
            Corrigée par la transaction :
            {choisie ? (
              <span className="flex items-center gap-2 rounded-md border p-2">
                ✔ <span className="flex-1">{choisie.libelle}</span>
                <button type="button" title="Retirer" onClick={() => setLien("")}>
                  ✖
                </button>
              </span>
            ) : (
              <>
                {suggestions.length > 0 && (
                  <span className="flex flex-col gap-1">
                    <span className="text-xs text-muted-foreground">Même montant, à moins de 3 mois :</span>
                    {suggestions.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        className="text-left hover:underline"
                        onClick={() => setLien(a.id)}
                      >
                        › {a.libelle}
                      </button>
                    ))}
                  </span>
                )}
                <input
                  className="rounded-md border bg-background p-2"
                  placeholder="Chercher : montant, nom ou date (ex. 115, Natural, 03.2025)"
                  value={recherche}
                  onChange={(e) => setRecherche(e.target.value)}
                />
                {recherche.trim() && (
                  <span className="flex max-h-48 flex-col gap-1 overflow-y-auto">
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
          {lien && (
            <Link href={`/transactions/${lien}`} className="underline">
              › Voir la transaction de correction
            </Link>
          )}
          <label className="flex items-center gap-2">
            <input type="checkbox" className="h-4 w-4" checked={ok} onChange={(e) => setOk(e.target.checked)} />✔ Erreur
            rectifiée
          </label>
          <span className="flex items-center gap-3">
            <Button type="button" size="sm" variant="secondary" disabled={enCours} onClick={() => enregistrer()}>
              Enregistrer l’erreur
            </Button>
            {message && <span className="text-muted-foreground">{message}</span>}
          </span>
        </>
      )}
    </div>
  )
}
