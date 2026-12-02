import { prisma } from "@/lib/db"
import { bloque, noterEssai, verifier } from "@/lib/secret"

export const trouverMembre = (jeton: string) => prisma.membre.findFirst({ where: { jeton, actif: true } })

// membre + code exact, sinon null (essais limités par lien)
export async function membreAutorise(jeton: string, code: string) {
  if (!/^[A-Za-z0-9_-]{20,}$/.test(jeton) || bloque(jeton)) return null
  const m = await trouverMembre(jeton)
  if (!m) return null
  const ok = verifier(code, m.code)
  noterEssai(jeton, ok)
  return ok ? m : null
}

// ce que le membre voit : ses tickets en attente, validés, remboursés
export async function ticketsDuMembre(membreId: string, userId: string) {
  const [attente, valides] = await Promise.all([
    prisma.file.findMany({
      where: { userId, isReviewed: false, metadata: { path: ["membreId"], equals: membreId } },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.transaction.findMany({ where: { userId, membreId }, orderBy: { issuedAt: "desc" }, take: 50 }),
  ])
  return [
    ...attente.map((f) => ({ quoi: f.filename, date: f.createdAt, montant: null as number | null, devise: "", statut: "⏳ en attente de validation" })),
    ...valides.map((t) => ({
      quoi: t.merchant || t.name || "Ticket",
      date: t.issuedAt ?? t.createdAt,
      montant: t.total,
      devise: t.currencyCode || "CHF",
      statut: t.rembourseLe
        ? `✔ remboursé le ${t.rembourseLe.toLocaleDateString("fr-CH")}`
        : t.aRembourser
          ? "◐ validé, à rembourser"
          : "✔ validé",
    })),
  ]
}
