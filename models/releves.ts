import { prisma } from "@/lib/db"
import { empreintes, lireReleve } from "@/lib/releves"

const JOUR = 24 * 3600 * 1000

export async function importerReleve(userId: string, compte: string, contenu: Buffer) {
  const lignes = lireReleve(contenu)
  const e = empreintes(compte, lignes)
  const r = await prisma.ligneBancaire.createMany({
    data: lignes.map((l, i) => ({ userId, compte, ...l, empreinte: e[i] })),
    skipDuplicates: true, // même relevé réimporté, ou périodes qui se chevauchent
  })
  await pointerAuto(userId)
  return { lues: lignes.length, nouvelles: r.count }
}

// Pointage automatique : une seule transaction candidate (même montant, même sens, ±5 jours) → liée.
// S'il y en a plusieurs, on laisse choisir à la main.
export async function pointerAuto(userId: string) {
  const { lignes, candidates } = await rapprochement(userId)
  let n = 0
  for (const l of lignes)
    if (!l.transactionId && candidates.get(l.id)?.length === 1) {
      await prisma.ligneBancaire.update({ where: { id: l.id }, data: { transactionId: candidates.get(l.id)![0].id } })
      n++
    }
  return n
}

// ponytail: tout en mémoire, une association = quelques milliers de lignes par an ; filtrer par année au-delà
export async function rapprochement(userId: string) {
  const lignes = await prisma.ligneBancaire.findMany({
    where: { userId },
    orderBy: [{ date: "desc" }, { montant: "asc" }],
    include: { transaction: { select: { id: true, name: true, merchant: true, files: true } } },
  })
  const libres = lignes.filter((l) => !l.transactionId)
  const candidates = new Map<string, { id: string; name: string | null; merchant: string | null; issuedAt: Date | null }[]>()
  if (!libres.length) return { lignes, candidates }
  const dates = libres.map((l) => l.date.getTime())
  const deja = new Set(lignes.map((l) => l.transactionId).filter(Boolean))
  const tx = await prisma.transaction.findMany({
    where: {
      userId,
      issuedAt: { gte: new Date(Math.min(...dates) - 5 * JOUR), lte: new Date(Math.max(...dates) + 5 * JOUR) },
    },
    select: { id: true, name: true, merchant: true, issuedAt: true, total: true, convertedTotal: true, currencyCode: true, convertedCurrencyCode: true, type: true },
  })
  for (const l of libres) {
    const sens = l.montant < 0 ? "expense" : "income"
    const abs = Math.abs(l.montant)
    candidates.set(
      l.id,
      tx
        .filter(
          (t) =>
            !deja.has(t.id) &&
            t.type === sens &&
            ((t.total === abs && t.currencyCode === l.devise) || (t.convertedTotal === abs && t.convertedCurrencyCode === l.devise)) &&
            t.issuedAt &&
            Math.abs(t.issuedAt.getTime() - l.date.getTime()) <= 5 * JOUR
        )
        .sort((a, b) => Math.abs(a.issuedAt!.getTime() - l.date.getTime()) - Math.abs(b.issuedAt!.getTime() - l.date.getTime()))
    )
  }
  return { lignes, candidates }
}
