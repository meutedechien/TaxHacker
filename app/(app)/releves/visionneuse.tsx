"use client"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { formatCurrency } from "@/lib/utils"
import { ChevronLeft, ChevronRight, ExternalLink, Sparkles } from "lucide-react"
import Link from "next/link"
import { ErreurPanel } from "@/components/transactions/erreur"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState, useTransition } from "react"
import { uploadTransactionFilesAction } from "../transactions/actions"
import { analyserLigneAction, deposerSurLigneAction, enregistrerLigneAction } from "./actions"

// une ligne du relevé (avec sa transaction si elle en a une), ou une transaction seule (page Transactions)
export type Piece = {
  cle: string // id de la ligne, ou de la transaction s'il n'y a pas de ligne
  ligneId: string | null
  libelle: string | null
  compte: string | null
  montant: number // centimes, négatif = sortie
  devise: string
  date: string
  tx: {
    id: string
    name: string | null
    merchant: string | null
    categoryCode: string | null
    projectCode: string | null
    note: string | null
    fichiers: { id: string; nom: string }[]
    erreur?: string | null
    erreurCorrigee?: boolean
    correctionId?: string | null
  } | null
}
type Choix = { code: string; name: string }[]

// clic dans le tableau → ouvre la fenêtre sur la ligne (un événement évite de passer tout le tableau en client)
export function LienPiece({
  ligneId: cle,
  children,
  className = "text-left underline",
}: {
  ligneId: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <button
      type="button"
      className={className}
      onClick={() => window.dispatchEvent(new CustomEvent("piece", { detail: cle }))}
    >
      {children}
    </button>
  )
}

export function Visionneuse({
  pieces,
  categories,
  projets,
  toutes = [],
}: {
  pieces: Piece[]
  categories: Choix
  projets: Choix
  toutes?: { id: string; libelle: string; correctionId: string | null; total: number; date: string | null }[]
}) {
  const [id, setId] = useState<string | null>(null)
  const i = pieces.findIndex((p) => p.cle === id)
  // pendant le rechargement après un dépôt, la ligne peut manquer un instant : on garde la dernière vue
  const derniere = useRef<Piece | null>(null)
  if (i >= 0) derniere.current = pieces[i]
  const p = i >= 0 ? pieces[i] : id && derniere.current?.cle === id ? derniere.current : null
  const aller = (d: number) => pieces.length && setId(pieces[(i + d + pieces.length) % pieces.length].cle)
  const [enCours, demarrer] = useTransition()
  const [message, setMessage] = useState("")
  const [survol, setSurvol] = useState(false)
  const router = useRouter()

  useEffect(() => {
    const ouvrir = (e: Event) => setId((e as CustomEvent<string>).detail)
    window.addEventListener("piece", ouvrir)
    return () => window.removeEventListener("piece", ouvrir)
  }, [])
  useEffect(() => setMessage(""), [id])
  useEffect(() => {
    if (!p) return
    const touche = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea, select")) return // on écrit : les flèches restent au champ
      if (e.key === "ArrowLeft") aller(-1)
      else if (e.key === "ArrowRight") aller(1)
    }
    window.addEventListener("keydown", touche)
    return () => window.removeEventListener("keydown", touche)
  })

  const lancer = (
    texte: string,
    f: () => Promise<{ ok?: boolean; success?: boolean; erreur?: string; error?: string | null }>
  ) =>
    demarrer(async () => {
      setMessage(texte)
      // la ligne va changer de statut (ticket joint, transaction créée) : elle reste dans le tableau filtré et dans la fenêtre
      if (p?.ligneId) {
        const u = new URL(window.location.href)
        if (u.searchParams.get("garde") !== p.ligneId) {
          u.searchParams.set("garde", p.ligneId)
          router.replace(u.pathname + u.search, { scroll: false })
        }
      }
      try {
        const r = await f()
        setMessage(r.ok || r.success ? "" : "Erreur : " + (r.erreur || r.error || "inconnue"))
      } catch (e) {
        setMessage("Erreur : " + (e instanceof Error ? e.message : String(e)) + " (recharge la page et réessaie)")
      }
    })
  const deposer = (fichiers: FileList | null) => {
    if (!p || !fichiers?.length) return
    const fd = new FormData()
    Array.from(fichiers).forEach((f) => fd.append("files", f))
    if (p.ligneId) lancer("Envoi du ticket…", () => deposerSurLigneAction(p.ligneId!, fd))
    else if (p.tx) {
      fd.set("transactionId", p.tx.id)
      lancer("Envoi du ticket…", () => uploadTransactionFilesAction(fd))
    }
  }
  const enregistrer = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!p) return
    const f = new FormData(e.currentTarget)
    const v = (k: string) => String(f.get(k) ?? "")
    lancer("Enregistrement…", async () => {
      const r = await enregistrerLigneAction(
        p.ligneId,
        {
          name: v("name"),
          merchant: v("merchant"),
          categoryCode: v("categoryCode"),
          projectCode: v("projectCode"),
          note: v("note"),
        },
        p.tx?.id ?? null
      )
      if (r.ok) setTimeout(() => setMessage("✔ Enregistré"), 0)
      return r
    })
  }

  const t = p?.tx
  const champ = "w-full rounded-md border bg-background px-2 py-1.5 text-sm"
  return (
    <Dialog open={!!p} onOpenChange={(o) => !o && setId(null)}>
      <DialogContent className="max-w-3xl">
        {p && (
          <>
            <div className="flex items-start gap-3 pr-6">
              <div className="min-w-0 flex-1">
                <DialogTitle className="truncate">
                  {t ? t.merchant || t.name || "Transaction" : "Sans pièce"}
                </DialogTitle>
                <DialogDescription className="truncate">
                  {p.compte ? `${p.compte} : ${p.libelle}` : t?.name || "Transaction"}
                </DialogDescription>
              </div>
              <span className="text-sm text-muted-foreground">
                {i + 1} / {pieces.length}
              </span>
            </div>
            <div className="grid gap-4 sm:grid-cols-[1fr_1.2fr]">
              <div className="flex max-h-[60vh] flex-col gap-2 overflow-y-auto">
                {t?.fichiers.map((f) => (
                  <a key={f.id} href={`/files/download/${f.id}`} target="_blank" title={f.nom}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- aperçu généré par le serveur */}
                    <img
                      src={`/files/preview/${f.id}`}
                      alt={f.nom}
                      className="max-h-[42vh] w-full rounded-md border object-contain"
                    />
                  </a>
                ))}
                {/* case pour glisser (ou choisir) un ticket ; data-depot : la zone de dépôt globale laisse faire */}
                <label
                  data-depot
                  onDragOver={(e) => (e.preventDefault(), setSurvol(true))}
                  onDragLeave={() => setSurvol(false)}
                  onDrop={(e) => (e.preventDefault(), setSurvol(false), deposer(e.dataTransfer.files))}
                  className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-md border-2 border-dashed p-4 text-center text-sm text-muted-foreground ${t?.fichiers.length ? "min-h-24" : "aspect-[3/4]"} ${survol ? "border-primary bg-primary/10" : ""}`}
                >
                  <b className="text-foreground">Glisse un ticket ici</b>
                  <span>ou clique pour en choisir un (image ou PDF)</span>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    multiple
                    className="sr-only"
                    onChange={(e) => deposer(e.target.files)}
                  />
                </label>
                {!!t?.fichiers.length && (
                  <Button
                    variant="outline"
                    disabled={enCours}
                    onClick={() =>
                      lancer("Analyse du ticket par l'IA… (1 à 2 minutes)", () =>
                        analyserLigneAction(p.ligneId, p.tx?.id ?? null)
                      )
                    }
                  >
                    <Sparkles /> Analyser le ticket par IA
                  </Button>
                )}
              </div>
              {/* key : le formulaire se remet à jour quand la transaction change (enregistrée, analysée) */}
              <form key={p.cle + JSON.stringify(t)} onSubmit={enregistrer} className="grid content-start gap-3 text-sm">
                <div className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                  <span className="text-muted-foreground">Montant</span>
                  <span className="font-semibold">
                    {p.montant < 0 ? "▲ " : "▼ "}
                    {formatCurrency(Math.abs(p.montant), p.devise)}
                    <span className="ml-1 font-normal text-muted-foreground">
                      {p.montant < 0 ? "(sortie)" : "(entrée)"}
                    </span>
                  </span>
                  <span className="text-muted-foreground">Date</span>
                  <span>{p.date ? new Date(p.date).toLocaleDateString("fr-CH") : "—"}</span>
                </div>
                <label className="grid gap-1">
                  Nom
                  <input name="name" defaultValue={t?.name ?? p.libelle?.slice(0, 120) ?? ""} className={champ} />
                </label>
                <label className="grid gap-1">
                  Fournisseur ou client
                  <input name="merchant" defaultValue={t?.merchant ?? ""} className={champ} />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="grid gap-1">
                    Catégorie
                    <select name="categoryCode" defaultValue={t?.categoryCode ?? ""} className={champ}>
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
                    <select name="projectCode" defaultValue={t?.projectCode ?? ""} className={champ}>
                      <option value="">—</option>
                      {projets.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <label className="grid gap-1">
                  Note
                  <textarea name="note" rows={3} defaultValue={t?.note ?? ""} className={champ} />
                </label>
                <Button type="submit" disabled={enCours}>
                  {t ? "Enregistrer" : "Créer la transaction"}
                </Button>
                <p className="min-h-5 text-muted-foreground" aria-live="polite">
                  {message}
                </p>
              </form>
              <div className="sm:col-span-2">
                <ErreurPanel
                  key={p.cle + (t?.id ?? "")}
                  transactionId={t?.id ?? null}
                  ligneId={p.ligneId}
                  erreur={t?.erreur ?? null}
                  corrigee={!!t?.erreurCorrigee}
                  correctionId={t?.correctionId ?? null}
                  autres={toutes.filter((x) => x.id !== t?.id)}
                  moi={
                    toutes.find((x) => x.id === t?.id) ?? {
                      id: p.cle,
                      libelle: "",
                      total: Math.abs(p.montant),
                      date: p.date,
                    }
                  }
                  corrige={t ? toutes.filter((x) => x.correctionId === t.id) : []}
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="icon"
                onClick={() => aller(-1)}
                title="Précédente (←)"
                disabled={pieces.length < 2}
              >
                <ChevronLeft />
              </Button>
              <Button
                variant="outline"
                size="icon"
                onClick={() => aller(1)}
                title="Suivante (→)"
                disabled={pieces.length < 2}
              >
                <ChevronRight />
              </Button>
              {t && (
                <Link
                  href={`/transactions/${t.id}`}
                  className="ml-auto flex items-center gap-1 text-sm text-muted-foreground underline"
                >
                  Tous les champs <ExternalLink className="h-3 w-3" />
                </Link>
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
