"use client"

import { Button } from "@/components/ui/button"
import { useEffect, useState, useTransition } from "react"
import {
  ajouterLigneAction,
  groupeAction,
  regleAction,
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
                  (r.regles ? `\n✔ ${r.regles} ligne(s) validée(s) par les règles automatiques.` : "") +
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

function Petit({
  onClick,
  children,
  title,
}: {
  onClick: () => Promise<unknown>
  children: React.ReactNode
  title?: string
}) {
  const [enCours, demarrer] = useTransition()
  return (
    <Button
      size="sm"
      variant="outline"
      className="h-7 px-2 text-xs"
      title={title}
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
  <Petit
    onClick={() => creerDepuisLigneAction(ligneId)}
    title="Pas de ticket (frais bancaires, virement…) : la ligne est pointée sans justificatif"
  >
    ✔ Valider sans pièce
  </Petit>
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
    <tr className={`border-y-2 border-foreground/15 ${valide ? "bg-primary/15" : "bg-foreground/[0.08]"}`}>
      <td colSpan={colonnes} className="px-2 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="relative flex items-center gap-2 text-base font-bold capitalize">
            {valide && (
              <span className="relative inline-flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground animate-in zoom-in-50 spin-in-45 duration-500">
                ✔{fete && <span className="absolute inset-0 rounded-full bg-primary animate-ping" />}
              </span>
            )}
            {titre}
          </span>
          <span className="text-sm text-muted-foreground">
            {nb} ligne{nb > 1 ? "s" : ""}
          </span>
          {sansPiece ? (
            <span className="rounded-full border-2 border-foreground/70 bg-background px-2 py-0.5 text-xs font-bold">
              ✖ {sansPiece} sans pièce
            </span>
          ) : (
            <span className="rounded-full border-2 border-primary bg-background px-2 py-0.5 text-xs font-bold text-primary">
              ✔ tout est pointé
            </span>
          )}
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

// ＋ ligne à la main (caisse) : repliée par défaut
export function FormulaireCaisse({ comptes }: { comptes: string[] }) {
  const [enCours, demarrer] = useTransition()
  const [message, setMessage] = useState("")
  const champ = "rounded-md border bg-background px-2 py-1.5 text-sm"
  return (
    <details className="rounded-md border px-5 py-3">
      <summary className="cursor-pointer text-sm font-medium">＋ Ajouter une ligne à la main (caisse, cash…)</summary>
      <form
        className="mt-3 flex flex-wrap items-end gap-3 text-sm"
        action={(fd) =>
          demarrer(async () => {
            const r = await ajouterLigneAction(fd)
            setMessage(r.ok ? "✔ Ligne ajoutée" : "✖ " + r.erreur)
          })
        }
      >
        <label className="grid gap-1">
          Compte
          <input name="compte" defaultValue="Caisse" list="comptes-connus" className={`${champ} w-36`} />
          <datalist id="comptes-connus">
            {comptes.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>
        <label className="grid gap-1">
          Date
          <input
            type="date"
            name="date"
            required
            defaultValue={new Date().toLocaleDateString("sv-SE")}
            className={champ}
          />
        </label>
        <label className="grid gap-1">
          Sens
          <select name="sens" className={champ}>
            <option value="sortie">▲ Sortie</option>
            <option value="entree">▼ Entrée</option>
          </select>
        </label>
        <label className="grid gap-1">
          Montant CHF
          <input name="montant" inputMode="decimal" required placeholder="12.50" className={`${champ} w-28`} />
        </label>
        <label className="grid flex-1 gap-1">
          Libellé
          <input name="libelle" required placeholder="Ex. : Achat cordes, Migros" className={`${champ} min-w-48`} />
        </label>
        <Button type="submit" disabled={enCours}>
          Ajouter
        </Button>
        {message && <p className="w-full">{message}</p>}
      </form>
    </details>
  )
}

type Choix = { code: string; name: string }[]

// ⚙ règles automatiques : « libellé contient … » → validée sans pièce (à l'import et tout de suite)
export function ReglesAuto({
  regles,
  categories,
}: {
  regles: { motif: string; categorie: string | null }[]
  categories: Choix
}) {
  const [enCours, demarrer] = useTransition()
  const [message, setMessage] = useState("")
  const nomCat = (c: string | null) => categories.find((x) => x.code === c)?.name
  const champ = "rounded-md border bg-background px-2 py-1.5 text-sm"
  return (
    <details className="rounded-md border px-5 py-3">
      <summary className="cursor-pointer text-sm font-medium">
        ⚙ Règles automatiques {regles.length > 0 && <span className="text-muted-foreground">({regles.length})</span>}
      </summary>
      <p className="mt-2 text-sm text-muted-foreground">
        Une ligne dont le libellé contient ce texte est validée sans pièce, à chaque import (sauf si un ticket lui
        correspond). Ex. : « Prix pour la gestion du compte », « Bouclement des intérêts ».
      </p>
      <ul className="mt-3 flex flex-col gap-1 text-sm">
        {regles.map((r) => (
          <li key={r.motif} className="flex items-center gap-2">
            <span>
              Contient « <b>{r.motif}</b> » → ✔ validée sans pièce
              {nomCat(r.categorie) && <span className="text-muted-foreground"> · {nomCat(r.categorie)}</span>}
            </span>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 w-7 p-0"
              title="Retirer la règle"
              disabled={enCours}
              onClick={() => demarrer(async () => void (await regleAction(r.motif, null, true)))}
            >
              ✕
            </Button>
          </li>
        ))}
      </ul>
      <form
        className="mt-3 flex flex-wrap items-end gap-3 text-sm"
        action={(fd) =>
          demarrer(async () => {
            const r = await regleAction(String(fd.get("motif") || ""), String(fd.get("categorie") || "") || null)
            setMessage(r.ok ? `✔ Règle ajoutée${r.n ? `, ${r.n} ligne(s) validée(s)` : ""}` : "✖ " + r.erreur)
          })
        }
      >
        <label className="grid flex-1 gap-1">
          Le libellé contient
          <input name="motif" required placeholder="Prix pour la gestion du compte" className={`${champ} min-w-56`} />
        </label>
        <label className="grid gap-1">
          Catégorie
          <select name="categorie" className={champ}>
            <option value="">—</option>
            {categories.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" disabled={enCours}>
          Ajouter la règle
        </Button>
        {message && <p className="w-full">{message}</p>}
      </form>
    </details>
  )
}

// coches : « tout cocher » dans l'en-tête, et la barre d'actions qui apparaît dès qu'une ligne est cochée
const cases = () => Array.from(document.querySelectorAll<HTMLInputElement>('input[name="sel"]'))
export function CocherTout() {
  return (
    <input
      type="checkbox"
      title="Tout cocher"
      className="h-4 w-4 accent-primary"
      onChange={(e) => {
        cases().forEach((c) => (c.checked = e.target.checked))
        document.dispatchEvent(new Event("selection"))
      }}
    />
  )
}
export function BarreSelection({ categories }: { categories: Choix }) {
  const [ids, setIds] = useState<string[]>([])
  const [enCours, demarrer] = useTransition()
  useEffect(() => {
    const lire = () =>
      setIds(
        cases()
          .filter((c) => c.checked)
          .map((c) => c.value)
      )
    document.addEventListener("change", lire)
    document.addEventListener("selection", lire)
    return () => {
      document.removeEventListener("change", lire)
      document.removeEventListener("selection", lire)
    }
  }, [])
  const vider = () => {
    cases().forEach((c) => (c.checked = false))
    document.querySelectorAll<HTMLInputElement>('input[title="Tout cocher"]').forEach((c) => (c.checked = false))
    setIds([])
  }
  const faire = (quoi: "valider" | "delier" | "categorie", cat: string | null = null) =>
    demarrer(async () => {
      await groupeAction(ids, quoi, cat)
      vider()
    })
  if (!ids.length) return null
  return (
    <div className="fixed inset-x-0 bottom-4 z-40 mx-auto flex w-fit flex-wrap items-center gap-2 rounded-2xl border bg-card px-4 py-2 text-sm shadow-xl animate-in slide-in-from-bottom-4 fade-in">
      <b>
        {ids.length} ligne{ids.length > 1 ? "s" : ""}
      </b>
      <Button size="sm" disabled={enCours} onClick={() => faire("valider")}>
        ✔ Valider sans pièce
      </Button>
      <Button size="sm" variant="outline" disabled={enCours} onClick={() => faire("delier")}>
        Délier
      </Button>
      <select
        disabled={enCours}
        value=""
        onChange={(e) => e.target.value && faire("categorie", e.target.value)}
        className="h-8 rounded-md border bg-background px-2"
      >
        <option value="">Catégorie…</option>
        {categories.map((c) => (
          <option key={c.code} value={c.code}>
            {c.name}
          </option>
        ))}
      </select>
      <Button size="sm" variant="ghost" disabled={enCours} onClick={vider}>
        ✕ Décocher
      </Button>
      {enCours && <span className="text-muted-foreground">…</span>}
    </div>
  )
}
