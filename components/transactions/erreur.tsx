"use client"

import { erreurAction } from "@/app/(app)/transactions/actions"
import { Button } from "@/components/ui/button"
import Link from "next/link"
import { useState, useTransition } from "react"

type Autre = { id: string; libelle: string }

// ⚠ Erreur : signaler une erreur, la commenter, la lier à la transaction qui la corrige, la marquer rectifiée
export function ErreurPanel({
  transactionId,
  ligneId = null,
  erreur,
  corrigee,
  correctionId,
  autres,
  corrige,
}: {
  transactionId: string | null // null : ligne du relevé pas encore transformée en transaction
  ligneId?: string | null
  erreur: string | null
  corrigee: boolean
  correctionId: string | null
  autres: Autre[] // transactions qu'on peut choisir comme correction
  corrige: Autre[] // transactions dont celle-ci est la correction
}) {
  const [actif, setActif] = useState(erreur !== null)
  const [texte, setTexte] = useState(erreur || "")
  const [ok, setOk] = useState(corrigee)
  const [lien, setLien] = useState(correctionId || "")
  const [message, setMessage] = useState("")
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
          <label className="flex flex-col gap-1">
            Corrigée par la transaction :
            <select
              className="rounded-md border bg-background p-2"
              value={lien}
              onChange={(e) => setLien(e.target.value)}
            >
              <option value="">— aucune (pas encore, ou pas besoin) —</option>
              {autres.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.libelle}
                </option>
              ))}
            </select>
          </label>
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
