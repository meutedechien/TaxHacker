import { getCurrentUser } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { formatCurrency } from "@/lib/utils"
import { Metadata } from "next"
import Link from "next/link"
import { BoutonRembourser } from "./bouton"

export const metadata: Metadata = { title: "À rembourser" }

export default async function RemboursementsPage() {
  const user = await getCurrentUser()
  const [attente, faits] = await Promise.all([
    prisma.transaction.findMany({ where: { userId: user.id, aRembourser: true, rembourseLe: null }, include: { membre: true }, orderBy: { issuedAt: "asc" } }),
    prisma.transaction.findMany({ where: { userId: user.id, aRembourser: true, rembourseLe: { not: null } }, include: { membre: true }, orderBy: { rembourseLe: "desc" }, take: 30 }),
  ])
  const parMembre = new Map<string, typeof attente>()
  for (const t of attente) parMembre.set(t.membre?.nom || "Membre supprimé", [...(parMembre.get(t.membre?.nom || "Membre supprimé") || []), t])
  // ponytail: total par devise affiché séparément ; pas de conversion
  const total = (ts: typeof attente) =>
    Object.entries(ts.reduce<Record<string, number>>((a, t) => ({ ...a, [t.currencyCode || "CHF"]: (a[t.currencyCode || "CHF"] || 0) + (t.total || 0) }), {}))
      .map(([d, n]) => formatCurrency(n, d))
      .join(" + ")

  return (
    <div className="space-y-6">
      <header>
        <h2 className="text-3xl font-bold tracking-tight">À rembourser</h2>
        <p className="text-muted-foreground">
          Les dépenses que les membres ont payées avec leur argent. Ils voient le statut sur leur page. Membres et liens :{" "}
          <Link className="underline" href="/settings/membres">Réglages → Membres</Link>.
        </p>
      </header>
      {!attente.length && <p>✔ Rien en attente.</p>}
      {[...parMembre].map(([nom, ts]) => (
        <section key={nom} className="rounded-md border">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/40 p-3">
            <b className="text-lg">{nom}</b>
            <span className="flex items-center gap-3">
              <b>{total(ts)}</b>
              <BoutonRembourser ids={ts.map((t) => t.id)} fait>Tout est remboursé</BoutonRembourser>
            </span>
          </div>
          {ts.map((t) => (
            <div key={t.id} className="flex flex-wrap items-center gap-3 border-b p-3 last:border-0">
              <span className="w-24 text-sm text-muted-foreground">{t.issuedAt?.toLocaleDateString("fr-CH")}</span>
              <Link className="flex-1 underline" href={`/transactions/${t.id}`}>{t.merchant || t.name}</Link>
              <b>{formatCurrency(t.total || 0, t.currencyCode || "CHF")}</b>
              <BoutonRembourser ids={[t.id]} fait>Remboursé</BoutonRembourser>
            </div>
          ))}
        </section>
      ))}
      {faits.length > 0 && (
        <details className="rounded-md border p-3">
          <summary className="cursor-pointer">Derniers remboursements ({faits.length})</summary>
          {faits.map((t) => (
            <div key={t.id} className="flex flex-wrap items-center gap-3 border-t py-2 text-sm">
              <span className="w-24">{t.rembourseLe?.toLocaleDateString("fr-CH")}</span>
              <span className="flex-1">{t.membre?.nom} · {t.merchant || t.name}</span>
              <b>{formatCurrency(t.total || 0, t.currencyCode || "CHF")}</b>
              <BoutonRembourser ids={[t.id]} fait={false}>Annuler</BoutonRembourser>
            </div>
          ))}
        </details>
      )}
    </div>
  )
}
