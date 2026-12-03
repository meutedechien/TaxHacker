"use client"

import { Check, Eye, Wand2, FilePlus2, Link2, MoreHorizontal, Trash2, Unlink } from "lucide-react"
import { useEffect, useRef, useState, useTransition } from "react"
import { annulerCreeeAction, creerDepuisLigneAction, lierAction, regleAction } from "./actions"

type Action = { cle: string; texte: string; Icone: typeof Check; danger?: boolean; faire: () => unknown }

// options d'une ligne, façon « filter-interaction » (uselayouts) : le bouton rond s'ouvre en carte,
// les options montent une à une avec un léger rebond. En CSS seul (pas de bibliothèque d'animation).
export function MenuLigne({
  ligneId,
  libelle = "",
  etat,
  peutSupprimer = false,
  candidats = [],
}: {
  ligneId: string
  libelle?: string
  etat: "pointe" | "propose" | "manquant"
  peutSupprimer?: boolean
  candidats?: { id: string; nom: string }[]
}) {
  const bouton = useRef<HTMLButtonElement>(null)
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)
  const [ouvert, setOuvert] = useState(false)
  const [enCours, demarrer] = useTransition()
  const voir = () => window.dispatchEvent(new CustomEvent("piece", { detail: ligneId }))

  const actions: Action[] = [
    ...candidats.map((c) => ({
      cle: "lier" + c.id,
      texte: `C'est elle : ${c.nom}`,
      Icone: Link2,
      faire: () => lierAction(ligneId, c.id),
    })),
    ...(etat !== "pointe"
      ? [{ cle: "creer", texte: "Valider sans pièce", Icone: Check, faire: () => creerDepuisLigneAction(ligneId) }]
      : []),
    {
      cle: "voir",
      texte: etat === "pointe" ? "Voir et modifier" : "Joindre un ticket, modifier",
      Icone: etat === "pointe" ? Eye : FilePlus2,
      faire: voir,
    },
    ...(etat === "pointe"
      ? [{ cle: "delier", texte: "Délier", Icone: Unlink, faire: () => lierAction(ligneId, null) }]
      : []),
    ...(peutSupprimer
      ? [
          {
            cle: "suppr",
            texte: "Supprimer la transaction",
            Icone: Trash2,
            danger: true,
            faire: () =>
              confirm("Supprimer cette transaction ? La ligne redeviendra « sans pièce ».") &&
              annulerCreeeAction(ligneId),
          },
        ]
      : []),
  ]

  const ouvrir = () => {
    const r = bouton.current!.getBoundingClientRect()
    // la carte s'ouvre depuis le bouton, vers la gauche ; vers le haut si on est en bas de l'écran
    const hauteur = actions.length * 40 + 12
    setPos({
      left: Math.max(8, r.right - 264),
      top: r.bottom + hauteur + 8 > innerHeight ? r.top - hauteur - 4 : r.bottom + 4,
    })
    requestAnimationFrame(() => requestAnimationFrame(() => setOuvert(true)))
  }
  const fermer = () => {
    setOuvert(false)
    setTimeout(() => setPos(null), 250)
  }
  useEffect(() => {
    if (!pos) return
    const dehors = (e: Event) => !(e.target as HTMLElement).closest("[data-menu-ligne]") && fermer()
    const echap = (e: KeyboardEvent) => e.key === "Escape" && fermer()
    addEventListener("pointerdown", dehors)
    addEventListener("keydown", echap)
    addEventListener("scroll", fermer, true)
    return () => {
      removeEventListener("pointerdown", dehors)
      removeEventListener("keydown", echap)
      removeEventListener("scroll", fermer, true)
    }
  }, [pos])

  return (
    <>
      <button
        ref={bouton}
        type="button"
        title="Options de la ligne"
        aria-haspopup="menu"
        aria-expanded={!!pos}
        disabled={enCours}
        onClick={() => (pos ? fermer() : ouvrir())}
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border bg-background transition-transform duration-500 ease-[cubic-bezier(.34,1.4,.64,1)] hover:bg-accent ${pos ? "scale-90" : ""}`}
      >
        {enCours ? "…" : <MoreHorizontal className="h-4 w-4" />}
      </button>
      {pos && (
        <div
          data-menu-ligne
          role="menu"
          style={{ top: pos.top, left: pos.left, transformOrigin: "top right" }}
          className={`fixed z-50 w-64 overflow-hidden border bg-card p-1 shadow-xl transition-[transform,opacity,border-radius] duration-500 ease-[cubic-bezier(.34,1.35,.64,1)] motion-reduce:transition-none ${ouvert ? "scale-100 rounded-2xl opacity-100" : "scale-[.15] rounded-[40px] opacity-0"}`}
        >
          {actions.map((a, i) => (
            <button
              key={a.cle}
              type="button"
              role="menuitem"
              style={{ transitionDelay: ouvert ? `${(i + 2) * 35}ms` : "0ms" }}
              onClick={() => {
                fermer()
                demarrer(async () => void (await a.faire()))
              }}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm transition-[transform,opacity] duration-300 ease-[cubic-bezier(.215,.61,.355,1)] hover:bg-accent motion-reduce:transition-none ${ouvert ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"} ${a.danger ? "text-destructive" : ""}`}
            >
              <a.Icone className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span className="truncate">{a.texte}</span>
            </button>
          ))}
        </div>
      )}
    </>
  )
}
