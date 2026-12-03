"use client"

import { Button } from "@/components/ui/button"
import { useState, useTransition } from "react"
import {
  activerMembreAction,
  ajouterMembreAction,
  nouveauCodeAction,
  nouveauLienAction,
  supprimerMembreAction,
} from "./actions"

type M = { id: string; nom: string; actif: boolean; lien: string; provisoire: boolean }

const message = (asso: string, m: M, code?: string) =>
  `Salut ${m.nom} ! Pour envoyer tes tickets et factures à ${asso}, ouvre ce lien sur ton téléphone :\n${m.lien}\n` +
  (code
    ? `Ton code provisoire : ${code}\nÀ ta première visite, choisis ton propre code (la page te le demande).\n`
    : "") +
  `Coche « payé avec mon argent » si on doit te rembourser.`

// envoi par l'appli de son choix ; le code n'existe que dans ce message
function Partage({ asso, m, code }: { asso: string; m: M; code?: string }) {
  const [copie, setCopie] = useState(false)
  const txt = message(asso, m, code),
    e = encodeURIComponent(txt)
  const lien = "rounded-md border px-3 py-1.5 text-sm hover:bg-muted"
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm text-muted-foreground">Envoyer :</span>
      <a className={lien} href={`mailto:?subject=${encodeURIComponent(`Tickets pour ${asso}`)}&body=${e}`}>
        ✉️ E-mail
      </a>
      <a className={lien} href={`https://wa.me/?text=${e}`} target="_blank" rel="noreferrer">
        💬 WhatsApp
      </a>
      <a className={lien} href={`sms:?&body=${e}`}>
        📱 SMS
      </a>
      {typeof navigator !== "undefined" && "share" in navigator && (
        <button type="button" className={lien} onClick={() => navigator.share({ text: txt }).catch(() => {})}>
          ↗ Autre…
        </button>
      )}
      <button
        type="button"
        className={lien}
        onClick={async () => {
          await navigator.clipboard.writeText(txt)
          setCopie(true)
          setTimeout(() => setCopie(false), 1500)
        }}
      >
        {copie ? "✔ Copié" : "📋 Copier"}
      </button>
    </div>
  )
}

export function Membres({ asso, membres }: { asso: string; membres: M[] }) {
  const [enCours, demarrer] = useTransition()
  const [nom, setNom] = useState("")
  const [codes, setCodes] = useState<Record<string, string>>({})
  const montrer = (r: { ok: boolean; id?: string; code?: string; erreur?: string }) => {
    if (r.ok && r.id) setCodes((c) => ({ ...c, [r.id!]: r.code! }))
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
        <input
          value={nom}
          onChange={(e) => setNom(e.target.value)}
          placeholder="Nom du membre"
          required
          className="min-w-48 flex-1 rounded-md border px-3 py-2"
        />
        <Button disabled={enCours}>＋ Ajouter</Button>
      </form>
      <div className="divide-y rounded-md border">
        {membres.map((m) => (
          <div key={m.id} className={`flex flex-col gap-3 p-4 ${m.actif ? "" : "opacity-50"}`}>
            <div className="flex flex-wrap items-center gap-2">
              <b className="min-w-40 flex-1 text-base">
                {m.nom}
                {!m.actif && " (désactivé)"}
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  {m.provisoire ? "code provisoire" : "a choisi son code"}
                </span>
              </b>
              <Button
                size="sm"
                variant="outline"
                disabled={enCours}
                onClick={() => demarrer(async () => montrer(await nouveauCodeAction(m.id)))}
              >
                Nouveau code
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={enCours}
                onClick={() => demarrer(() => nouveauLienAction(m.id))}
              >
                Nouveau lien
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={enCours}
                onClick={() => demarrer(() => activerMembreAction(m.id, !m.actif))}
              >
                {m.actif ? "Désactiver" : "Réactiver"}
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="text-red-700"
                disabled={enCours}
                onClick={() =>
                  confirm(`Supprimer ${m.nom} ? Ses tickets déjà envoyés restent dans la compta.`) &&
                  demarrer(() => supprimerMembreAction(m.id))
                }
              >
                Supprimer
              </Button>
            </div>
            {codes[m.id] && (
              <p className="text-sm">
                Code provisoire : <b className="font-mono text-base tracking-widest">{codes[m.id]}</b> — il ne sera plus
                affiché, envoie-le maintenant.
              </p>
            )}
            <Partage asso={asso} m={m} code={codes[m.id]} />
          </div>
        ))}
        {!membres.length && <p className="p-3 text-sm text-muted-foreground">Aucun membre pour l&apos;instant.</p>}
      </div>
    </div>
  )
}
