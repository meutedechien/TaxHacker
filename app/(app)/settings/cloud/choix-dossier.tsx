"use client"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { MODELE_DEFAUT, nomTrie } from "@/lib/trie"
import { Folder, FolderSync, FolderUp, Loader2 } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"
import { dossiersAction, enregistrerDossierAction, releverAction, remotesAction, rangerToutAction } from "./actions"

const LOCAL = "/app/data/dossiers"
const nomRacine = (r: string) => (r === LOCAL ? "Dossier local du HP" : r.replace(/:$/, ""))

// Navigateur : on part d'un compte (« tnt: ») ou du dossier local, on descend, puis « Choisir ce dossier ».
export function ChoixDossier({
  code,
  titre,
  aide,
  valeur,
}: {
  code: "cloud_entree" | "cloud_trie"
  titre: string
  aide: string
  valeur: string
}) {
  const [chemin, setChemin] = useState(valeur)
  const [liste, setListe] = useState<string[] | null>(null)
  const [racines, setRacines] = useState<string[]>([])
  const [ici, setIci] = useState("")
  const [message, setMessage] = useState("")
  const [enCours, demarrer] = useTransition()

  const enregistrer = (v: string) =>
    demarrer(async () => {
      await enregistrerDossierAction(code, v)
      setChemin(v)
      setListe(null)
      setMessage(v ? "✓ Enregistré" : "✓ Désactivé")
    })
  const ouvrir = (c: string) =>
    demarrer(async () => {
      setMessage("")
      const r = c ? await dossiersAction(c) : await remotesAction()
      if (!r.ok) return setMessage("⚠ " + r.erreur)
      if (!c) setRacines(r.liste)
      setIci(c)
      setListe(r.liste)
    })
  const dans = (nom: string) => (!ici ? nom : ici.endsWith(":") ? ici + nom : `${ici}/${nom}`)
  const parent = () =>
    racines.includes(ici)
      ? ""
      : ici.includes("/") && !ici.endsWith(":")
        ? ici.slice(0, ici.lastIndexOf("/")) || ""
        : ici.slice(0, ici.indexOf(":") + 1)
  const depart = chemin.replace(/\/?\{annee\}.*$/, "")

  return (
    <div className="space-y-2">
      <div>
        <span className="text-sm font-medium">{titre}</span>
        <p className="text-xs text-muted-foreground">{aide}</p>
      </div>
      <div className="flex gap-2">
        <Input value={chemin} onChange={(e) => setChemin(e.target.value)} placeholder="aucun (désactivé)" />
        <Button type="button" variant="outline" onClick={() => ouvrir(liste ? "" : depart)} disabled={enCours}>
          Parcourir
        </Button>
        <Button type="button" onClick={() => enregistrer(chemin)} disabled={enCours}>
          Enregistrer
        </Button>
      </div>
      {liste && (
        <div className="rounded-md border p-2 text-sm">
          <div className="mb-1 flex items-center justify-between gap-2 text-muted-foreground">
            <span className="truncate">{ici ? ici.replace(LOCAL, "Dossier local du HP") : "Emplacements"}</span>
            {enCours && <Loader2 className="h-4 w-4 shrink-0 animate-spin" />}
            {ici && (
              <Button type="button" size="sm" onClick={() => enregistrer(ici)} disabled={enCours}>
                Choisir ce dossier
              </Button>
            )}
          </div>
          <div className={enCours ? "pointer-events-none opacity-50" : ""}>
            {ici && (
              <button
                type="button"
                className="flex w-full items-center gap-2 rounded px-2 py-1 hover:bg-muted"
                onClick={() => ouvrir(parent())}
              >
                <FolderUp className="h-4 w-4" /> ..
              </button>
            )}
            <div className="max-h-64 overflow-y-auto">
              {liste.map((n) => (
                <button
                  key={n}
                  type="button"
                  className="flex w-full items-center gap-2 rounded px-2 py-1 text-left hover:bg-muted"
                  onClick={() => ouvrir(dans(n))}
                >
                  <Folder className="h-4 w-4" /> {ici ? n : nomRacine(n)}
                </button>
              ))}
              {!liste.length && <p className="px-2 py-1 text-muted-foreground">(aucun sous-dossier)</p>}
            </div>
          </div>
        </div>
      )}
      {message && <p className="text-sm">{message}</p>}
    </div>
  )
}

export function SousDossiers({ coche }: { coche: boolean }) {
  const [v, setV] = useState(coche)
  return (
    <label className="flex items-center gap-2 text-sm">
      <input
        type="checkbox"
        checked={v}
        onChange={async (e) => {
          setV(e.target.checked)
          await enregistrerDossierAction("cloud_entree_sous", e.target.checked ? "1" : "")
        }}
      />
      Importer aussi les sous-dossiers (le dossier de rangement est toujours ignoré)
    </label>
  )
}

const BALISES = [
  "date",
  "jour",
  "mois",
  "annee",
  "fournisseur",
  "nom",
  "description",
  "montant",
  "devise",
  "categorie",
  "projet",
]
const EXEMPLE = {
  issuedAt: new Date("2026-02-11"),
  merchant: "Papeterie",
  name: "Bois à la coupe",
  description: "Fournitures de bureau",
  total: 6305,
  currencyCode: "CHF",
  categorie: "Matériel et outillage",
  projet: "Atelier",
}

export function ModeleNom({ valeur }: { valeur: string }) {
  const [m, setM] = useState(valeur)
  const [message, setMessage] = useState("")
  return (
    <div className="space-y-2">
      <div>
        <span className="text-sm font-medium">Nom des fichiers rangés</span>
        <p className="text-xs text-muted-foreground">
          Clique sur une balise pour l&apos;ajouter. Exemple : {nomTrie(EXEMPLE, ".pdf", m)}
        </p>
      </div>
      <div className="flex gap-2">
        <Input value={m} onChange={(e) => (setM(e.target.value), setMessage(""))} />
        <Button type="button" variant="outline" onClick={() => setM(MODELE_DEFAUT)}>
          Par défaut
        </Button>
        <Button
          type="button"
          onClick={async () => (await enregistrerDossierAction("cloud_nom", m), setMessage("✓ Enregistré"))}
        >
          Enregistrer
        </Button>
      </div>
      <div className="flex flex-wrap gap-1">
        {BALISES.map((b) => (
          <button
            key={b}
            type="button"
            className="rounded border px-2 py-0.5 text-xs hover:bg-muted"
            onClick={() => setM((x) => `${x} {${b}}`.trim())}
          >
            {`{${b}}`}
          </button>
        ))}
      </div>
      {message && <p className="text-sm">{message}</p>}
    </div>
  )
}

export function BoutonRelever() {
  const [message, setMessage] = useState("")
  const [enCours, demarrer] = useTransition()
  const router = useRouter()
  const verifier = () =>
    demarrer(async () => {
      const r = await releverAction()
      if (!r.ok) return setMessage("⚠ " + r.erreur)
      setMessage(
        (r.importes ? `✓ ${r.importes} fichier(s) importé(s), analyse en cours` : "✓ Rien de nouveau dans le dossier") +
          (r.ignores
            ? `\n${r.ignores} fichier(s) déjà importé(s) avant (dans À trier ou tes transactions) : ignoré(s)`
            : "") +
          (r.refus.length ? "\n" + r.refus.join("\n") : "")
      )
      router.refresh()
    })
  return (
    <div className="space-y-2">
      <Button type="button" variant="outline" onClick={verifier} disabled={enCours}>
        {enCours ? <Loader2 className="h-4 w-4 animate-spin" /> : <FolderSync className="h-4 w-4" />}
        {enCours ? "Vérification…" : "Vérifier le dossier d'import maintenant"}
      </Button>
      {message && <p className="whitespace-pre-line text-sm text-muted-foreground">{message}</p>}
    </div>
  )
}

export function BoutonTrier() {
  const [message, setMessage] = useState("")
  const [enCours, demarrer] = useTransition()
  const trier = () =>
    demarrer(async () => {
      const r = await rangerToutAction()
      if (!r.ok) return setMessage("✖ " + r.erreur)
      setMessage(
        (r.ranges ? `✔ ${r.ranges} pièce(s) rangée(s) et renommée(s)` : "✔ Tout était déjà rangé") +
          (r.erreurs.length ? "\n✖ " + r.erreurs.join("\n✖ ") : "")
      )
    })
  return (
    <div className="space-y-2">
      <Button type="button" variant="outline" onClick={trier} disabled={enCours}>
        {enCours ? <Loader2 className="h-4 w-4 animate-spin" /> : <FolderSync className="h-4 w-4" />}
        {enCours ? "Rangement… (Google peut être lent)" : "Trier maintenant les pièces déjà validées"}
      </Button>
      {message && <p className="whitespace-pre-line text-sm text-muted-foreground">{message}</p>}
    </div>
  )
}
