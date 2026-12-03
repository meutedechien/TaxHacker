"use client"

import { envoyerRetourAction } from "@/app/(app)/settings/retours/actions"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { MessageSquareWarning } from "lucide-react"
import { usePathname } from "next/navigation"
import { useState, useTransition } from "react"

// petit bouton en bas du menu : tout le monde peut signaler un bug ou proposer une amélioration
export function Signaler() {
  const [ouvert, setOuvert] = useState(false)
  const [type, setType] = useState<"bug" | "idee">("idee")
  const [fini, setFini] = useState("")
  const [enCours, demarrer] = useTransition()
  const page = usePathname()
  const champ = "w-full rounded-md border bg-background px-3 py-2 text-sm"
  return (
    <>
      <button
        type="button"
        onClick={() => (setOuvert(true), setFini(""))}
        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-muted-foreground hover:bg-accent hover:text-foreground"
      >
        <MessageSquareWarning className="h-4 w-4 shrink-0" />
        <span className="truncate text-left group-data-[collapsible=icon]:hidden">Signaler un bug ou une idée</span>
      </button>
      <Dialog open={ouvert} onOpenChange={setOuvert}>
        <DialogContent className="max-w-md">
          <DialogTitle>Un bug, une idée ?</DialogTitle>
          <DialogDescription>Ton message arrive chez la personne qui s&apos;occupe de l&apos;app.</DialogDescription>
          {fini ? (
            <p className="py-4 text-center">{fini}</p>
          ) : (
            <form
              className="flex flex-col gap-3"
              action={(fd) =>
                demarrer(async () => {
                  const r = await envoyerRetourAction({
                    type,
                    nom: String(fd.get("nom") || ""),
                    message: String(fd.get("message") || ""),
                    page,
                  })
                  setFini(r.ok ? "✔ Merci ! Message envoyé." : "✖ " + r.erreur)
                })
              }
            >
              <div className="flex gap-2" role="radiogroup">
                {(
                  [
                    ["bug", "🐞 Quelque chose ne marche pas"],
                    ["idee", "💡 Une idée d'amélioration"],
                  ] as const
                ).map(([v, t]) => (
                  <button
                    key={v}
                    type="button"
                    role="radio"
                    aria-checked={type === v}
                    onClick={() => setType(v)}
                    className={`flex-1 rounded-md border px-3 py-2 text-sm ${type === v ? "border-primary bg-primary text-primary-foreground" : ""}`}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <textarea
                name="message"
                required
                rows={5}
                placeholder={
                  type === "bug"
                    ? "Qu'est-ce qui s'est passé ? Qu'est-ce que tu attendais ?"
                    : "Qu'est-ce qui te serait utile ?"
                }
                className={champ}
              />
              <input name="nom" placeholder="Ton prénom (facultatif)" className={champ} />
              <p className="text-xs text-muted-foreground">La page où tu es ({page}) est jointe au message.</p>
              <Button type="submit" disabled={enCours}>
                {enCours ? "Envoi…" : "Envoyer"}
              </Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
