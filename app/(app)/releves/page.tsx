import { listeCourte } from "@/models/transactions"
import { getCurrentUser } from "@/lib/auth"
import { formatCurrency } from "@/lib/utils"
import { lireRegles, rapprochement, regleTouche, pointerAuto } from "@/models/releves"
import { fournisseurDe } from "@/lib/releves"
import { Metadata } from "next"
import Link from "next/link"
import { prisma } from "@/lib/db"
import { getCategories } from "@/models/categories"
import { getProjects } from "@/models/projects"
import { getSettings } from "@/models/settings"
import { Fragment } from "react"
import {
  BarreSelection,
  CocherTout,
  RechercheDirecte,
  EnteteMois,
  FormulaireCaisse,
  FormulaireImport,
  LigneDepot,
} from "./outils"
import { LienPiece, Piece, Visionneuse } from "./visionneuse"
import { MenuLigne } from "./menu-ligne"

export const metadata: Metadata = { title: "Relevés", description: "Relevés bancaires et pointage" }

const FILTRES = { tout: "Tout", manquant: "Sans pièce", propose: "À confirmer", pointe: "Pointé" } as const

export default async function RelevesPage({
  searchParams,
}: {
  searchParams: Promise<{
    voir?: string
    compte?: string
    tri?: string
    sens?: string
    ouvert?: string
    mois?: string
    q?: string
    garde?: string // ligne ouverte dans la fenêtre : reste visible même si elle ne correspond plus au filtre
  }>
}) {
  const {
    voir = "tout",
    compte,
    tri = "date",
    sens = "desc",
    ouvert,
    mois: rangerMois = "1",
    q = "",
    garde,
  } = await searchParams
  const user = await getCurrentUser()
  // tickets validés après l'import (ou relevé importé après les tickets) : lie ceux qui n'ont qu'une ligne possible
  await pointerAuto(user.id)
  const [{ lignes, candidates }, regles] = await Promise.all([rapprochement(user.id), lireRegles(user.id)])
  const comptes = [...new Set(lignes.map((l) => l.compte))]
  const statut = (l: (typeof lignes)[number]) =>
    l.transactionId ? "pointe" : candidates.get(l.id)?.length ? "propose" : "manquant"
  const compte_ = lignes.filter((l) => !compte || l.compte === compte)
  const nb = { tout: compte_.length, pointe: 0, propose: 0, manquant: 0 }
  for (const l of compte_) nb[statut(l)]++
  // tri par colonne (clic sur l'en-tête) ; à égalité, la date la plus récente d'abord
  const ORDRE_STATUT = { manquant: 0, propose: 1, pointe: 2 }
  // fournisseur : celui de la transaction liée, sinon tiré du libellé de la banque
  const fourn = (l: (typeof lignes)[number]) =>
    l.transaction?.merchant ||
    regles.find((r) => regleTouche(r, l.libelle))?.fournisseur ||
    fournisseurDe(l.libelle) ||
    ""
  const cle = (l: (typeof lignes)[number]): string | number =>
    tri === "montant"
      ? l.montant
      : tri === "libelle"
        ? l.libelle.toLowerCase()
        : tri === "fournisseur"
          ? fourn(l).toLowerCase()
          : tri === "compte"
            ? l.compte.toLowerCase()
            : tri === "piece"
              ? ORDRE_STATUT[statut(l)]
              : l.date.getTime()
  const signe = sens === "asc" ? 1 : -1
  const visibles = compte_
    .filter((l) => voir === "tout" || statut(l) === voir || l.id === garde)
    .sort((a, b) => {
      const x = cle(a),
        y = cle(b)
      const c = typeof x === "string" ? x.localeCompare(y as string, "fr") : x - (y as number)
      return c * signe || b.date.getTime() - a.date.getTime()
    })
    .slice(0, 500)
  // toutes les lignes, dans l'ordre du tableau, pour la fenêtre (◀ ▶)
  const liees = visibles.filter((l) => l.transactionId)
  const [tx, categories, projets, settings] = await Promise.all([
    prisma.transaction.findMany({ where: { userId: user.id, id: { in: liees.map((l) => l.transactionId!) } } }),
    getCategories(user.id),
    getProjects(user.id),
    getSettings(user.id),
  ])
  const ids = (f: unknown) => (Array.isArray(f) ? f.filter((x): x is string => typeof x === "string") : [])
  const fichiers = await prisma.file.findMany({
    where: { userId: user.id, id: { in: tx.flatMap((t) => ids(t.files)) } },
    select: { id: true, filename: true },
  })
  const nomFichier = new Map(fichiers.map((f) => [f.id, f.filename]))
  const parId = new Map(tx.map((t) => [t.id, t]))
  const pieces: Piece[] = visibles.map((l) => {
    const t = l.transactionId ? parId.get(l.transactionId) : undefined
    return {
      cle: l.id,
      ligneId: l.id,
      libelle: l.libelle,
      compte: l.compte,
      montant: l.montant,
      devise: l.devise,
      date: l.date.toISOString(),
      tx: t
        ? {
            id: t.id,
            name: t.name,
            merchant: t.merchant,
            categoryCode: t.categoryCode,
            projectCode: t.projectCode,
            note: t.note,
            erreur: t.erreur,
            erreurCorrigee: t.erreurCorrigee,
            correctionId: t.correctionId,
            fichiers: ids(t.files).map((id) => ({ id, nom: nomFichier.get(id) || "fichier" })),
          }
        : null,
    }
  })
  // séparateurs par mois (tri par date seulement) ; un mois validé (tous ses comptes) se replie
  const valides = new Set<string>(JSON.parse(settings.releves_mois_valides || "[]"))
  const moisDe = (l: (typeof lignes)[number]) => l.date.toISOString().slice(0, 7)
  const parMois = new Map<string, typeof visibles>()
  for (const l of visibles) parMois.set(moisDe(l), [...(parMois.get(moisDe(l)) || []), l])
  const comptesDuMois = (m: string) => [...new Set(compte_.filter((l) => moisDe(l) === m).map((l) => l.compte))]
  const estValide = (m: string) => comptesDuMois(m).every((c) => valides.has(`${c}|${m}`))
  const ouverts = new Set((ouvert || "").split(",").filter(Boolean))
  const parMoisActif = tri === "date" && rangerMois !== "0"
  const lien = (v: string, c = compte, t = tri, s = sens, o = ouvert, rm = rangerMois) =>
    `/releves?voir=${v}${c ? "&compte=" + encodeURIComponent(c) : ""}&tri=${t}&sens=${s}${o ? "&ouvert=" + o : ""}${rm === "0" ? "&mois=0" : ""}${q ? "&q=" + encodeURIComponent(q) : ""}`
  const basculerOuvert = (m: string) => {
    const o = new Set(ouverts)
    if (!o.delete(m)) o.add(m)
    return lien(voir, compte, tri, sens, [...o].join(","))
  }
  // en-tête cliquable : 1er clic = du plus grand au plus petit (Z→A pour le texte : A→Z), 2e clic = inverse
  const Tri = ({ t, children }: { t: string; children: React.ReactNode }) => {
    const premier = t === "libelle" || t === "compte" || t === "fournisseur" ? "asc" : "desc"
    const actif = tri === t
    return (
      <Link
        href={lien(voir, compte, t, actif ? (sens === "asc" ? "desc" : "asc") : premier)}
        className="hover:underline"
        title="Trier"
      >
        {children}{" "}
        <span className={actif ? "" : "text-muted-foreground/50"}>{actif ? (sens === "asc" ? "↑" : "↓") : "↕"}</span>
      </Link>
    )
  }

  return (
    <div className="space-y-6">
      <header>
        <h2 className="text-3xl font-bold tracking-tight">Relevés bancaires</h2>
        <p className="text-muted-foreground">
          Importe l&apos;export de la banque : chaque paiement est relié à sa pièce. Ce qui reste « sans pièce » est un
          ticket à retrouver.
        </p>
      </header>

      <FormulaireImport comptes={comptes} />
      <FormulaireCaisse comptes={comptes} />

      {lignes.length > 0 && (
        <>
          <div className="flex flex-wrap gap-2 text-sm">
            <Link
              href={lien(voir, "")}
              className={`rounded-full border px-3 py-1 ${!compte ? "bg-primary text-primary-foreground" : ""}`}
            >
              Tous les comptes
            </Link>
            {comptes.map((c) => (
              <Link
                key={c}
                href={lien(voir, c)}
                className={`rounded-full border px-3 py-1 ${compte === c ? "bg-primary text-primary-foreground" : ""}`}
              >
                {c}
              </Link>
            ))}
            <RechercheDirecte initiale={q} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {Object.entries(FILTRES).map(([k, t]) => (
              <Link
                key={k}
                href={lien(k)}
                className={`rounded-md border px-3 py-2 text-sm ${voir === k ? "bg-primary text-primary-foreground" : ""}`}
              >
                {k === "pointe" ? "✔ " : k === "manquant" ? "✖ " : k === "propose" ? "? " : ""}
                {t} <b>{nb[k as keyof typeof nb]}</b>
              </Link>
            ))}
            {/* rangement par mois : seulement avec le tri par date (l'activer y revient) */}
            <Link
              href={
                parMoisActif
                  ? lien(voir, compte, tri, sens, ouvert, "0")
                  : lien(voir, compte, "date", "desc", ouvert, "1")
              }
              role="checkbox"
              aria-checked={parMoisActif}
              className="ml-3 flex items-center gap-2 rounded-md border px-3 py-2 text-sm"
            >
              <span
                className={`flex h-5 w-5 items-center justify-center rounded border-2 text-xs ${parMoisActif ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/50"}`}
              >
                {parMoisActif ? "✔" : ""}
              </span>
              Ranger par mois
              {!parMoisActif && rangerMois !== "0" && (
                <span className="text-muted-foreground">(avec le tri par date)</span>
              )}
            </Link>
          </div>

          <div className="overflow-x-auto rounded-md border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="w-px p-2">
                    <CocherTout />
                  </th>
                  <th className="w-px whitespace-nowrap p-2">
                    <Tri t="date">Date</Tri>
                  </th>
                  {!compte && (
                    <th className="w-px whitespace-nowrap p-2">
                      <Tri t="compte">Compte</Tri>
                    </th>
                  )}
                  <th className="whitespace-nowrap p-2">
                    <Tri t="fournisseur">Fournisseur</Tri>
                  </th>
                  <th className="whitespace-nowrap p-2">
                    <Tri t="libelle">Libellé de la banque</Tri>
                  </th>
                  <th className="w-px whitespace-nowrap p-2 text-right">
                    <Tri t="montant">Montant</Tri>
                  </th>
                  <th className="w-full p-2">
                    <Tri t="piece">Pièce</Tri>{" "}
                    <span className="font-normal text-muted-foreground">
                      · glisse un ticket sur sa ligne pour le joindre
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visibles.map((l, n) => {
                  const c = candidates.get(l.id) || []
                  const m = moisDe(l)
                  const debutMois = parMoisActif && (n === 0 || moisDe(visibles[n - 1]) !== m)
                  const replie = parMoisActif && estValide(m) && !ouverts.has(m)
                  const duMois = parMois.get(m) || []
                  return (
                    <Fragment key={l.id}>
                      {debutMois && (
                        <EnteteMois
                          mois={m}
                          replie={replie}
                          titre={l.date.toLocaleDateString("fr-CH", {
                            month: "long",
                            year: "numeric",
                            timeZone: "UTC",
                          })}
                          comptes={comptesDuMois(m)}
                          nb={duMois.length}
                          sansPiece={duMois.filter((x) => statut(x) === "manquant").length}
                          valide={estValide(m)}
                          ouvert={ouverts.has(m)}
                          lienOuvrir={basculerOuvert(m)}
                          colonnes={compte ? 6 : 7}
                        />
                      )}
                      {!replie && (
                        <LigneDepot
                          ligneId={l.id}
                          mois={m}
                          valide={!!l.transaction}
                          recherche={[
                            fourn(l),
                            l.libelle,
                            l.compte,
                            (Math.abs(l.montant) / 100).toFixed(2),
                            l.transaction?.name,
                          ].join(" ")}
                        >
                          <td className="p-2">
                            <input type="checkbox" name="sel" value={l.id} className="h-4 w-4 accent-primary" />
                          </td>
                          <td className="whitespace-nowrap p-2">{l.date.toLocaleDateString("fr-CH")}</td>
                          {!compte && <td className="whitespace-nowrap p-2 text-muted-foreground">{l.compte}</td>}
                          <td className="whitespace-nowrap p-2 font-medium">
                            <LienPiece ligneId={l.id} className="text-left hover:underline">
                              {fourn(l) || "—"}
                            </LienPiece>
                          </td>
                          <td className="min-w-56 max-w-sm p-2 text-xs text-muted-foreground">{l.libelle}</td>
                          <td
                            className={`whitespace-nowrap p-2 text-right font-medium ${l.montant < 0 ? "text-red-600" : "text-green-700"}`}
                          >
                            {/* triangles pleins : lisibles sans les couleurs */}
                            {l.montant < 0 ? "▲ " : "▼ "}
                            {formatCurrency(Math.abs(l.montant), l.devise)}
                          </td>
                          <td className="p-2">
                            <span className="flex items-center gap-2">
                              <span className="flex min-w-0 flex-1 flex-col gap-1">
                                {l.transaction ? (
                                  <span className="flex flex-wrap items-center gap-2">
                                    ✔{" "}
                                    <LienPiece ligneId={l.id}>
                                      {l.transaction.merchant || l.transaction.name || "Transaction"}
                                    </LienPiece>
                                    {l.transaction.erreur !== null && (
                                      <span
                                        className="cursor-help whitespace-nowrap text-xs"
                                        title={`${l.transaction.erreurCorrigee ? "Erreur rectifiée" : "Erreur signalée"}${l.transaction.erreur ? ` : ${l.transaction.erreur}` : ""}`}
                                      >
                                        {l.transaction.erreurCorrigee ? "⚠✔" : "⚠"}
                                      </span>
                                    )}
                                    <span className="text-xs text-muted-foreground">
                                      {Array.isArray(l.transaction.files) && l.transaction.files.length
                                        ? "· reçu joint"
                                        : "· validé sans ticket"}
                                    </span>
                                  </span>
                                ) : c.length ? (
                                  c.slice(0, 3).map((t) => (
                                    <span key={t.id} className="flex flex-wrap items-center gap-2">
                                      ? <span>{t.merchant || t.name}</span>
                                      <span className="text-xs text-muted-foreground">
                                        {t.issuedAt?.toLocaleDateString("fr-CH")}
                                      </span>
                                    </span>
                                  ))
                                ) : (
                                  <span>✖ sans pièce</span>
                                )}
                              </span>
                              <MenuLigne
                                ligneId={l.id}
                                libelle={l.libelle}
                                etat={statut(l)}
                                peutSupprimer={
                                  !!l.transaction &&
                                  Array.isArray(l.transaction.files) &&
                                  l.transaction.files.length === 0
                                }
                                candidats={
                                  l.transaction
                                    ? []
                                    : c.slice(0, 3).map((t) => ({ id: t.id, nom: t.merchant || t.name || "?" }))
                                }
                              />
                            </span>
                          </td>
                        </LigneDepot>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
          <BarreSelection categories={categories} />
          <Visionneuse pieces={pieces} categories={categories} projets={projets} toutes={await listeCourte(user.id)} />
          {visibles.length === 500 && (
            <p className="text-sm text-muted-foreground">Affichage limité aux 500 premières lignes.</p>
          )}
        </>
      )}
    </div>
  )
}
