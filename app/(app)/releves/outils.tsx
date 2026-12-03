"use client"

import { Button } from "@/components/ui/button"
import { useState, useTransition } from "react"
import {
  annulerCreeeAction,
  creerDepuisLigneAction,
  deposerSurLigneAction,
  importerReleveAction,
  lierAction,
  validerMoisAction,
} from "./actions"
import Link from "next/link"

export function FormulaireImport({ comptes }: { comptes: string[] }) {
  const [enCours, demarrer] = useTransition()
  const [message, setMessage] = useState("")
  return (
    <form
      className="flex flex-wrap items-end gap-4 rounded-md border p-5"
      action={(fd) =>
        demarrer(async () => {
          setMessage("")
          const r = await importerReleveAction(fd)
          setMessage(
            r.ok
              ? (r.nouvelles
                  ? `✔ ${r.nouvelles} ligne(s) ajoutée(s) sur ${r.lues} lue(s)`
                  : `Rien de nouveau : les ${r.lues} ligne(s) étaient déjà là`) +
                  ` (${r.fichiers} fichier${r.fichiers > 1 ? "s" : ""}).` +
                  (r.refus.length ? "\n✖ " + r.refus.join("\n✖ ") : "")
              : `✖ ${r.erreur}`
          )
        })
      }
    >
      <label className="flex flex-col gap-1 text-sm">
        Compte
        <input
          name="compte"
          list="comptes"
          required
          defaultValue={comptes[0] || "PostFinance"}
          className="rounded-md border px-3 py-2"
        />
        <datalist id="comptes">
          {comptes.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Fichiers (CSV ou camt.053 XML)
        <input name="fichiers" type="file" multiple accept=".csv,.xml,.txt,text/csv,application/xml,text/xml" />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        … ou tout un dossier de l&apos;ordinateur
        {/* webkitdirectory : le navigateur envoie tous les fichiers du dossier choisi */}
        <input name="dossier" type="file" multiple {...{ webkitdirectory: "" }} />
      </label>
      <Button type="submit" disabled={enCours}>
        {enCours ? "Import…" : "Importer le relevé"}
      </Button>
      {message && <p className="w-full whitespace-pre-line text-sm">{message}</p>}
    </form>
  )
}

function Petit({ onClick, children }: { onClick: () => Promise<unknown>; children: React.ReactNode }) {
  const [enCours, demarrer] = useTransition()
  return (
    <Button
      size="sm"
      variant="outline"
      className="h-7 px-2 text-xs"
      disabled={enCours}
      onClick={() => demarrer(async () => void (await onClick()))}
    >
      {enCours ? "…" : children}
    </Button>
  )
}

export const BoutonLier = ({ ligneId, transactionId }: { ligneId: string; transactionId: string }) => (
  <Petit onClick={() => lierAction(ligneId, transactionId)}>C&apos;est elle</Petit>
)
export const BoutonDelier = ({ ligneId }: { ligneId: string }) => (
  <Petit onClick={() => lierAction(ligneId, null)}>Délier</Petit>
)
export const BoutonCreer = ({ ligneId }: { ligneId: string }) => (
  <Petit onClick={() => creerDepuisLigneAction(ligneId)}>Créer la transaction</Petit>
)
export const BoutonAnnuler = ({ ligneId }: { ligneId: string }) => (
  <Button
    size="sm"
    variant="ghost"
    title="Supprimer cette transaction sans justificatif (la ligne redevient « sans pièce »)"
    className="h-7 w-7 p-0 text-base"
    onClick={() =>
      confirm("Supprimer cette transaction ? La ligne redeviendra « sans pièce ».") && annulerCreeeAction(ligneId)
    }
  >
    ✕
  </Button>
)

// ligne du tableau qui accepte un ticket glissé dessus (images, PDF)
export function LigneDepot({ ligneId, children }: { ligneId: string; children: React.ReactNode }) {
  const [survol, setSurvol] = useState(false)
  const [etat, setEtat] = useState("")
  return (
    <tr
      data-depot
      className={`border-t align-top ${survol ? "bg-primary/10 outline-2 outline-dashed outline-primary" : ""}`}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return
        e.preventDefault()
        setSurvol(true)
      }}
      onDragLeave={() => setSurvol(false)}
      onDrop={async (e) => {
        e.preventDefault()
        setSurvol(false)
        const fd = new FormData()
        for (const f of e.dataTransfer.files) fd.append("files", f)
        setEtat("Envoi…")
        const r = await deposerSurLigneAction(ligneId, fd)
        setEtat(r.success ? "" : `✖ ${r.error}`)
      }}
      title="Glisse un ticket ici pour le joindre à cette ligne"
    >
      {children}
      {etat && <td className="p-2 text-xs">{etat}</td>}
    </tr>
  )
}

// ligne de séparation d'un mois (tri par date) : bilan + « Valider le mois » ; un mois validé se replie
export function EnteteMois({
  mois,
  titre,
  comptes,
  nb,
  sansPiece,
  valide,
  ouvert,
  lienOuvrir,
  colonnes,
}: {
  mois: string
  titre: string
  comptes: string[]
  nb: number
  sansPiece: number
  valide: boolean
  ouvert: boolean
  lienOuvrir: string
  colonnes: number
}) {
  const [enCours, demarrer] = useTransition()
  const [fete, setFete] = useState(false)
  const basculer = () =>
    demarrer(async () => {
      if (!valide && sansPiece && !confirm(`${sansPiece} ligne(s) sans pièce. Valider le mois quand même ?`)) return
      await validerMoisAction(mois, comptes, !valide)
      if (!valide) {
        setFete(true)
        setTimeout(() => setFete(false), 1600)
      }
    })
  return (
    <tr className={`border-t-2 ${valide ? "bg-primary/5" : "bg-muted/40"}`}>
      <td colSpan={colonnes} className="p-2">
        <div className="flex flex-wrap items-center gap-3">
          <span className="relative flex items-center gap-2 font-semibold capitalize">
            {valide && (
              <span className="relative inline-flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground animate-in zoom-in-50 spin-in-45 duration-500">
                ✔{fete && <span className="absolute inset-0 rounded-full bg-primary animate-ping" />}
              </span>
            )}
            {titre}
          </span>
          <span className="text-xs text-muted-foreground">
            {nb} ligne{nb > 1 ? "s" : ""}
            {sansPiece ? ` · ✖ ${sansPiece} sans pièce` : " · tout est pointé"}
          </span>
          {fete && (
            <span className="text-sm font-medium animate-in fade-in slide-in-from-left-2">Mois validé, bravo !</span>
          )}
          <span className="ml-auto flex items-center gap-3">
            {valide && (
              <Link href={lienOuvrir} className="text-xs underline">
                {ouvert ? "Replier" : "Afficher les lignes"}
              </Link>
            )}
            <Button size="sm" variant={valide ? "ghost" : "default"} disabled={enCours} onClick={basculer}>
              {valide ? "Rouvrir" : "✔ Valider le mois"}
            </Button>
          </span>
        </div>
      </td>
    </tr>
  )
}
