"use client"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Folder, FolderUp } from "lucide-react"
import { useState, useTransition } from "react"
import { dossiersAction, enregistrerDossierAction, releverAction, remotesAction } from "./actions"

// Navigateur de dossiers : on part d'un compte (« tnt: »), on descend dans les sous-dossiers, on choisit.
export function ChoixDossier({ code, titre, valeur }: { code: "cloud_entree" | "cloud_trie"; titre: string; valeur: string }) {
  const [chemin, setChemin] = useState(valeur)
  const [liste, setListe] = useState<string[] | null>(null)
  const [ici, setIci] = useState("")
  const [message, setMessage] = useState("")
  const [enCours, demarrer] = useTransition()

  const ouvrir = (c: string) =>
    demarrer(async () => {
      setMessage("")
      const r = c ? await dossiersAction(c) : await remotesAction()
      if (!r.ok) return setMessage("⚠ " + r.erreur)
      setIci(c)
      setListe(r.liste)
    })
  const dans = (nom: string) => (!ici ? nom : ici.endsWith(":") ? ici + nom : `${ici}/${nom}`)
  const parent = () => (ici.includes("/") ? ici.slice(0, ici.lastIndexOf("/")) : ici.endsWith(":") ? "" : ici.slice(0, ici.indexOf(":") + 1))

  return (
    <div className="space-y-2">
      <span className="text-sm font-medium">{titre}</span>
      <div className="flex gap-2">
        <Input value={chemin} onChange={(e) => setChemin(e.target.value)} placeholder="aucun (désactivé)" />
        <Button type="button" variant="outline" onClick={() => ouvrir(chemin.replace(/\/?\{annee\}.*$/, ""))} disabled={enCours}>
          Parcourir
        </Button>
        <Button
          type="button"
          onClick={() => demarrer(async () => (await enregistrerDossierAction(code, chemin), setMessage("✓ Enregistré")))}
          disabled={enCours}
        >
          Enregistrer
        </Button>
      </div>
      {liste && (
        <div className="rounded-md border p-2 text-sm">
          <div className="mb-1 flex items-center justify-between text-muted-foreground">
            <span>{ici || "Comptes"}</span>
            {ici && (
              <button type="button" className="flex items-center gap-1" onClick={() => setChemin(ici)}>
                Choisir ce dossier
              </button>
            )}
          </div>
          {ici && (
            <button type="button" className="flex w-full items-center gap-2 rounded px-2 py-1 hover:bg-muted" onClick={() => ouvrir(parent())}>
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
                <Folder className="h-4 w-4" /> {n}
              </button>
            ))}
            {!liste.length && <p className="px-2 py-1 text-muted-foreground">(aucun sous-dossier)</p>}
          </div>
        </div>
      )}
      {message && <p className="text-sm">{message}</p>}
    </div>
  )
}

export function BoutonRelever() {
  const [fait, setFait] = useState(false)
  return (
    <Button type="button" variant="outline" onClick={async () => (await releverAction(), setFait(true))}>
      {fait ? "✓ Relevé lancé : regarde « À trier » dans un moment" : "Relever le dossier d'entrée maintenant"}
    </Button>
  )
}
