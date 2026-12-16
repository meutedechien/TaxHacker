import { prisma } from "@/lib/db"
import { empreintes, fournisseurDe, lireReleve } from "@/lib/releves"
import { getSettings, updateSettings } from "@/models/settings"
import { createTransaction } from "@/models/transactions"

const JOUR = 24 * 3600 * 1000

export async function importerReleve(userId: string, compte: string, contenu: Buffer) {
  const lignes = lireReleve(contenu)
  const e = empreintes(compte, lignes)
  const r = await prisma.ligneBancaire.createMany({
    data: lignes.map((l, i) => ({ userId, compte, ...l, empreinte: e[i] })),
    skipDuplicates: true, // même relevé réimporté, ou périodes qui se chevauchent
  })
  await pointerAuto(userId)
  const regles = await appliquerRegles(userId)
  return { lues: lignes.length, nouvelles: r.count, regles }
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
    await prisma.transaction.updateMany({
      where: { id: transactionId, userId, enAttente: true },
      data: { enAttente: false, payeLe: l.date },
    })
  else if (l.transactionId)
    // délier annule le « payée » qu'avait mis cette ligne
    await prisma.transaction.updateMany({
      where: { id: l.transactionId, userId, enAttente: false, payeLe: l.date },
      data: { enAttente: true, payeLe: null },
    })
}

// ponytail: tout en mémoire, une association = quelques milliers de lignes par an ; filtrer par année au-delà
export async function rapprochement(userId: string) {
  const lignes = await prisma.ligneBancaire.findMany({
    where: { userId },
    orderBy: [{ date: "desc" }, { montant: "asc" }],
    include: { transaction: { select: { id: true, name: true, merchant: true, files: true, erreur: true, erreurCorrigee: true } } },
  })
  const libres = lignes.filter((l) => !l.transactionId)
  const candidates = new Map<
    string,
    { id: string; name: string | null; merchant: string | null; issuedAt: Date | null }[]
  >()
  if (!libres.length) return { lignes, candidates }
  const dates = libres.map((l) => l.date.getTime())
  const deja = new Set(lignes.map((l) => l.transactionId).filter(Boolean))
  const tx = await prisma.transaction.findMany({
    where: {
      userId,
      OR: [
        { issuedAt: { gte: new Date(Math.min(...dates) - 5 * JOUR), lte: new Date(Math.max(...dates) + 5 * JOUR) } },
        { enAttente: true },
      ],
    },
    select: {
      id: true,
      name: true,
      merchant: true,
      issuedAt: true,
      total: true,
      convertedTotal: true,
      currencyCode: true,
      convertedCurrencyCode: true,
      type: true,
      enAttente: true,
    },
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
            ((t.total === abs && t.currencyCode === l.devise) ||
              (t.convertedTotal === abs && t.convertedCurrencyCode === l.devise)) &&
            t.issuedAt &&
            // facture pas encore payée : réglée jusqu'à 6 mois après son émission
            (t.enAttente
              ? l.date.getTime() - t.issuedAt.getTime() >= -5 * JOUR &&
                l.date.getTime() - t.issuedAt.getTime() <= 180 * JOUR
              : Math.abs(t.issuedAt.getTime() - l.date.getTime()) <= 5 * JOUR)
        )
        .sort(
          (a, b) =>
            Math.abs(a.issuedAt!.getTime() - l.date.getTime()) - Math.abs(b.issuedAt!.getTime() - l.date.getTime())
        )
    )
  }
  return { lignes, candidates }
}

// transaction créée depuis une ligne (sans ticket, ou avant d'en joindre un) ; renvoie l'id, existant ou nouveau.
// Si une règle automatique touche la ligne, ses réglages sont repris (fournisseur, catégorie, projet, note).
export async function transactionDepuisLigne(userId: string, ligneId: string, precision: string) {
  const l = await prisma.ligneBancaire.findFirst({ where: { id: ligneId, userId } })
  if (!l) return null
  if (l.transactionId) return l.transactionId
  const [settings, regles] = await Promise.all([getSettings(userId), lireRegles(userId)])
  const r = regles.find((r) => regleTouche(r, l.libelle))
  const nom = (r?.fournisseur || fournisseurDe(l.libelle) || l.libelle).slice(0, 120)
  const t = await createTransaction(userId, {
    name: nom,
    merchant: nom,
    total: Math.abs(l.montant),
    currencyCode: l.devise,
    type: l.montant < 0 ? "expense" : "income",
    issuedAt: l.date,
    categoryCode: r?.categorie || settings.default_category || null,
    projectCode: r?.projet || null,
    note: [r?.note, `Créée depuis le relevé ${l.compte}, ${precision}.`].filter(Boolean).join("\n"),
  })
  await prisma.ligneBancaire.update({ where: { id: l.id }, data: { transactionId: t.id } })
  return t.id
}

// règles automatiques (Réglages → Règles automatiques) : « le libellé contient … » →
// fournisseur, catégorie, projet, note ; et, si « valider », la ligne est validée sans pièce à chaque import
export type Regle = {
  id: string
  motif: string
  valider: boolean
  fournisseur: string | null
  categorie: string | null
  projet: string | null
  note: string | null
}
export async function lireRegles(userId: string): Promise<Regle[]> {
  try {
    const brut: Partial<Regle>[] = JSON.parse((await getSettings(userId)).releves_regles || "[]")
    // anciennes règles { motif, categorie } : elles validaient toujours
    return brut.map((r) => ({
      id: r.id || r.motif || String(Math.random()),
      motif: r.motif || "",
      valider: r.valider ?? true,
      fournisseur: r.fournisseur || null,
      categorie: r.categorie || null,
      projet: r.projet || null,
      note: r.note || null,
    }))
  } catch {
    return []
  }
}
export async function ecrireRegles(userId: string, regles: Regle[]) {
  await updateSettings(userId, "releves_regles", JSON.stringify(regles))
}
export const regleTouche = (r: Regle, libelle: string) =>
  !!r.motif.trim() && libelle.toLowerCase().includes(r.motif.trim().toLowerCase())

// lignes libres qu'une règle « valider » touche → validées ; une ligne qui a une transaction proposée (un vrai ticket) est laissée
export async function appliquerRegles(userId: string) {
  const regles = (await lireRegles(userId)).filter((r) => r.valider)
  if (!regles.length) return 0
  const { lignes, candidates } = await rapprochement(userId)
  let n = 0
  for (const l of lignes) {
    if (l.transactionId || candidates.get(l.id)?.length) continue
    const r = regles.find((r) => regleTouche(r, l.libelle))
    if (!r) continue
    await transactionDepuisLigne(userId, l.id, `validée par la règle « ${r.motif} »`)
    n++
  }
  return n
}
