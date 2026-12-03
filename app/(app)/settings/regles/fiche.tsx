"use client"

import { Button } from "@/components/ui/button"
import type { Regle } from "@/models/releves"
import { useState, useTransition } from "react"
import { enregistrerRegleAction, supprimerRegleAction } from "./actions"

type Choix = { code: string; name: string }[]

// une règle (ou, sans regle, le formulaire « nouvelle règle »)
export function FicheRegle({
  regle,
  categories,
  projets,
  touchees,
}: {
  regle?: Regle
  categories: Choix
  projets: Choix
  touchees?: number
}) {
  const [enCours, demarrer] = useTransition()
  const [message, setMessage] = useState("")
  const champ = "w-full rounded-md border bg-background px-2 py-1.5 text-sm"
  return (
    <form
      className={`grid gap-3 rounded-lg border p-4 text-sm ${regle ? "" : "border-dashed"}`}
      action={(fd) =>
        demarrer(async () => {
          const v = (k: string) => String(fd.get(k) ?? "")
          const r = await enregistrerRegleAction({
            id: regle?.id,
            motif: v("motif"),
            valider: fd.get("valider") === "on",
            fournisseur: v("fournisseur"),
            categorie: v("categorie"),
            projet: v("projet"),
            note: v("note"),
          })
          setMessage(r.ok ? `✔ Enregistrée${r.n ? ` · ${r.n} ligne(s) validée(s)` : ""}` : "✖ " + r.erreur)
        })
      }
    >
      <div className="flex items-center justify-between gap-2">
        <b className="text-base">{regle ? "Règle" : "＋ Nouvelle règle"}</b>
        {regle && touchees !== undefined && (
          <span className="text-muted-foreground">
            touche {touchees} ligne{touchees > 1 ? "s" : ""} du relevé
          </span>
        )}
      </div>
      <label className="grid gap-1">
        Si le libellé de la banque contient
        <input
          name="motif"
          required
          defaultValue={regle?.motif}
          placeholder="Prix pour la gestion du compte"
          className={champ}
        />
      </label>
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          name="valider"
          defaultChecked={regle?.valider ?? true}
          className="h-4 w-4 accent-primary"
        />
        ✔ Valider sans pièce (pas de justificatif nécessaire)
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1">
          Fournisseur
          <input
            name="fournisseur"
            defaultValue={regle?.fournisseur ?? ""}
            placeholder="(tiré du libellé)"
            className={champ}
          />
        </label>
        <label className="grid gap-1">
          Catégorie
          <select name="categorie" defaultValue={regle?.categorie ?? ""} className={champ}>
            <option value="">—</option>
            {categories.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1">
          Projet
          <select name="projet" defaultValue={regle?.projet ?? ""} className={champ}>
            <option value="">—</option>
            {projets.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1">
          Note ajoutée
          <input
            name="note"
            defaultValue={regle?.note ?? ""}
            placeholder="Frais de tenue de compte"
            className={champ}
          />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={enCours}>
          {regle ? "Enregistrer" : "Ajouter la règle"}
        </Button>
        {regle && (
          <Button
            type="button"
            variant="ghost"
            disabled={enCours}
            onClick={() =>
              confirm("Supprimer cette règle ? (les transactions déjà créées restent)") &&
              demarrer(() => supprimerRegleAction(regle.id))
            }
          >
            Supprimer
          </Button>
        )}
        <span className="text-muted-foreground">{message}</span>
      </div>
    </form>
  )
}
