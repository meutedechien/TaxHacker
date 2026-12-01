"use server"

import { getCurrentUser } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { importerReleve } from "@/models/releves"
import { getSettings } from "@/models/settings"
import { createTransaction } from "@/models/transactions"
import { revalidatePath } from "next/cache"

const erreur = (e: unknown) => ({ ok: false as const, erreur: e instanceof Error ? e.message.slice(0, 300) : String(e) })

export async function importerReleveAction(formData: FormData) {
  const user = await getCurrentUser()
  const compte = String(formData.get("compte") || "").trim() || "Compte"
  try {
    let lues = 0,
      nouvelles = 0
    for (const f of formData.getAll("fichiers") as File[]) {
      if (f.size > 10 * 1024 * 1024) throw new Error(`${f.name} : plus de 10 Mo, est-ce bien un relevé ?`)
      const r = await importerReleve(user.id, compte, Buffer.from(await f.arrayBuffer()))
      lues += r.lues
      nouvelles += r.nouvelles
    }
    revalidatePath("/releves")
    return { ok: true as const, lues, nouvelles }
  } catch (e) {
    return erreur(e)
  }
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
