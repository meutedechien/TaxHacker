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
      await lier(userId, l.id, candidates.get(l.id)![0].id)
      n++
    }
  return n
}

// relie (ou délie, transactionId null) une ligne ; une facture « pas encore payée » devient payée à la date de la banque
export async function lier(userId: string, ligneId: string, transactionId: string | null) {
  const l = await prisma.ligneBancaire.findFirst({ where: { id: ligneId, userId } })
  if (!l) return
  await prisma.ligneBancaire.update({ where: { id: l.id }, data: { transactionId } })
  if (transactionId)
    await prisma.transaction.updateMany({ where: { id: transactionId, userId, enAttente: true }, data: { enAttente: false, payeLe: l.date } })
  else if (l.transactionId)
    // délier annule le « payée » qu'avait mis cette ligne
    await prisma.transaction.updateMany({ where: { id: l.transactionId, userId, enAttente: false, payeLe: l.date }, data: { enAttente: true, payeLe: null } })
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
      OR: [{ issuedAt: { gte: new Date(Math.min(...dates) - 5 * JOUR), lte: new Date(Math.max(...dates) + 5 * JOUR) } }, { enAttente: true }],
    },
    select: { id: true, name: true, merchant: true, issuedAt: true, total: true, convertedTotal: true, currencyCode: true, convertedCurrencyCode: true, type: true, enAttente: true },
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
            // facture pas encore payée : réglée jusqu'à 6 mois après son émission
            (t.enAttente
              ? l.date.getTime() - t.issuedAt.getTime() >= -5 * JOUR && l.date.getTime() - t.issuedAt.getTime() <= 180 * JOUR
              : Math.abs(t.issuedAt.getTime() - l.date.getTime()) <= 5 * JOUR)
        )
        .sort((a, b) => Math.abs(a.issuedAt!.getTime() - l.date.getTime()) - Math.abs(b.issuedAt!.getTime() - l.date.getTime()))
    )
  }
  return { lignes, candidates }
}
