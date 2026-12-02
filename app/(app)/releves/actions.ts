"use server"

import { getCurrentUser } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { importerReleve } from "@/models/releves"
import { getSettings } from "@/models/settings"
import { createTransaction, deleteTransaction } from "@/models/transactions"
import { revalidatePath } from "next/cache"

export async function importerReleveAction(formData: FormData) {
  const user = await getCurrentUser()
  const compte = String(formData.get("compte") || "").trim() || "Compte"
  // fichiers choisis un par un, ou tout un dossier (on n'y garde que les CSV et XML)
  const fichiers = [...formData.getAll("fichiers"), ...formData.getAll("dossier")].filter(
    (f): f is File => f instanceof File && f.size > 0 && /\.(csv|xml|txt)$/i.test(f.name)
  )
  if (!fichiers.length) return { ok: false as const, erreur: "Aucun relevé CSV ou XML dans ce qui a été choisi." }
  let lues = 0,
    nouvelles = 0
  const refus: string[] = []
  for (const f of fichiers) {
    try {
      if (f.size > 10 * 1024 * 1024) throw new Error("plus de 10 Mo, est-ce bien un relevé ?")
      const r = await importerReleve(user.id, compte, Buffer.from(await f.arrayBuffer()))
      lues += r.lues
      nouvelles += r.nouvelles
    } catch (e) {
      refus.push(`${f.name} : ${e instanceof Error ? e.message : e}`)
    }
  }
  revalidatePath("/releves")
  if (refus.length && !lues) return { ok: false as const, erreur: refus.join("\n") }
  return { ok: true as const, lues, nouvelles, fichiers: fichiers.length, refus }
}

// transactionId null = délier
export async function lierAction(ligneId: string, transactionId: string | null) {
  const user = await getCurrentUser()
  await prisma.ligneBancaire.updateMany({ where: { id: ligneId, userId: user.id }, data: { transactionId } })
  revalidatePath("/releves")
}

// paiement sans ticket (frais bancaires, virement reçu…) : crée la transaction depuis la ligne
export async function creerDepuisLigneAction(ligneId: string) {
  const user = await getCurrentUser()
  const l = await prisma.ligneBancaire.findFirst({ where: { id: ligneId, userId: user.id } })
  if (!l || l.transactionId) return
  const settings = await getSettings(user.id)
  const t = await createTransaction(user.id, {
    name: l.libelle.slice(0, 120),
    merchant: l.libelle.slice(0, 120),
    total: Math.abs(l.montant),
    currencyCode: l.devise,
    type: l.montant < 0 ? "expense" : "income",
    issuedAt: l.date,
    categoryCode: settings.default_category || null,
    note: `Créée depuis le relevé ${l.compte}, sans justificatif.`,
  })
  await prisma.ligneBancaire.update({ where: { id: l.id }, data: { transactionId: t.id } })
  revalidatePath("/releves")
}

// ✕ : annule une transaction créée depuis le relevé (sans justificatif) → la ligne redevient « sans pièce ».
// Une transaction avec un ticket n'est jamais supprimée d'ici (seulement « Délier »).
export async function annulerCreeeAction(ligneId: string) {
  const user = await getCurrentUser()
  const l = await prisma.ligneBancaire.findFirst({ where: { id: ligneId, userId: user.id }, include: { transaction: true } })
  const t = l?.transaction
  if (!t || (Array.isArray(t.files) && t.files.length > 0)) return
  await deleteTransaction(t.id, user.id)
  revalidatePath("/releves")
}
