"use client"

import { Button } from "@/components/ui/button"
import { useState, useTransition } from "react"
import { activerMembreAction, ajouterMembreAction, nouveauCodeAction, nouveauLienAction } from "./actions"

type M = { id: string; nom: string; actif: boolean; lien: string }

export function Membres({ membres }: { membres: M[] }) {
  const [enCours, demarrer] = useTransition()
  const [nom, setNom] = useState("")
  const [codes, setCodes] = useState<Record<string, string>>({})
  const [copie, setCopie] = useState("")
  const montrer = (r: { ok: boolean; id?: string; code?: string; erreur?: string }) => {
    if (r.ok && r.id) setCodes((c) => ({ ...c, [r.id!]: r.code! }))
  }
  const copier = async (m: M) => {
    const code = codes[m.id]
    await navigator.clipboard.writeText(`Pour envoyer tes tickets à l'asso : ${m.lien}${code ? `\nTon code : ${code}` : ""}`)
    setCopie(m.id)
    setTimeout(() => setCopie(""), 1500)
  }
  return (
    <div className="space-y-4">
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          demarrer(async () => {
            montrer(await ajouterMembreAction(nom))
            setNom("")
          })
        }}
      >
        <input value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Nom du membre" required className="min-w-48 flex-1 rounded-md border px-3 py-2" />
        <Button disabled={enCours}>＋ Ajouter</Button>
      </form>
      <div className="divide-y rounded-md border">
        {membres.map((m) => (
          <div key={m.id} className={`flex flex-wrap items-center gap-3 p-3 ${m.actif ? "" : "opacity-50"}`}>
            <div className="min-w-40 flex-1">
              <b>{m.nom}</b>
              {!m.actif && " (désactivé)"}
              {codes[m.id] && (
                <div className="mt-1 text-sm">
                  Code : <b className="font-mono text-base tracking-widest">{codes[m.id]}</b> — note-le, il ne sera plus affiché.
                </div>
              )}
            </div>
            <Button size="sm" variant="outline" onClick={() => copier(m)}>
              {copie === m.id ? "✔ Copié" : codes[m.id] ? "Copier lien + code" : "Copier le lien"}
            </Button>
            <Button size="sm" variant="outline" disabled={enCours} onClick={() => demarrer(async () => montrer(await nouveauCodeAction(m.id)))}>
              Nouveau code
            </Button>
            <Button size="sm" variant="outline" disabled={enCours} onClick={() => demarrer(() => nouveauLienAction(m.id))}>
              Nouveau lien
            </Button>
            <Button size="sm" variant="outline" disabled={enCours} onClick={() => demarrer(() => activerMembreAction(m.id, !m.actif))}>
              {m.actif ? "Désactiver" : "Réactiver"}
            </Button>
          </div>
        ))}
        {!membres.length && <p className="p-3 text-sm text-muted-foreground">Aucun membre pour l&apos;instant.</p>}
      </div>
    </div>
  )
}
