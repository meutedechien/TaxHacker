"use client"

import { Button } from "@/components/ui/button"
import { useState, useTransition } from "react"
import { annulerCreeeAction, creerDepuisLigneAction, importerReleveAction, lierAction } from "./actions"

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
        <input name="compte" list="comptes" required defaultValue={comptes[0] || "PostFinance"} className="rounded-md border px-3 py-2" />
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
    <Button size="sm" variant="outline" className="h-7 px-2 text-xs" disabled={enCours} onClick={() => demarrer(async () => void (await onClick()))}>
      {enCours ? "…" : children}
    </Button>
  )
}

export const BoutonLier = ({ ligneId, transactionId }: { ligneId: string; transactionId: string }) => (
  <Petit onClick={() => lierAction(ligneId, transactionId)}>C&apos;est elle</Petit>
)
export const BoutonDelier = ({ ligneId }: { ligneId: string }) => <Petit onClick={() => lierAction(ligneId, null)}>Délier</Petit>
export const BoutonCreer = ({ ligneId }: { ligneId: string }) => (
  <Petit onClick={() => creerDepuisLigneAction(ligneId)}>Créer la transaction</Petit>
)
export const BoutonAnnuler = ({ ligneId }: { ligneId: string }) => (
  <Button
    size="sm"
    variant="ghost"
    title="Supprimer cette transaction sans justificatif (la ligne redevient « sans pièce »)"
    className="h-7 w-7 p-0 text-base"
    onClick={() => confirm("Supprimer cette transaction ? La ligne redeviendra « sans pièce ».") && annulerCreeeAction(ligneId)}
  >
    ✕
  </Button>
)
