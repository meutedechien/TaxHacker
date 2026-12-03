"use server"

import { analyserFichier } from "@/ai/analyze-file"
import { getCurrentUser } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { getFileById } from "@/models/files"
import {
  appliquerRegles,
  ecrireRegles,
  importerReleve,
  lier,
  lireRegles,
  pointerAuto,
  transactionDepuisLigne,
} from "@/models/releves"
import { getSettings, updateSettings } from "@/models/settings"
import { deleteTransaction } from "@/models/transactions"
import { revalidatePath } from "next/cache"
import { uploadTransactionFilesAction } from "../transactions/actions"

export async function importerReleveAction(formData: FormData) {
  const user = await getCurrentUser()
  const compte = String(formData.get("compte") || "").trim() || "Compte"
  // fichiers choisis un par un, ou tout un dossier (on n'y garde que les CSV et XML)
  const fichiers = [...formData.getAll("fichiers"), ...formData.getAll("dossier")].filter(
    (f): f is File => f instanceof File && f.size > 0 && /\.(csv|xml|txt)$/i.test(f.name)
  )
  if (!fichiers.length) return { ok: false as const, erreur: "Aucun relevé CSV ou XML dans ce qui a été choisi." }
  let lues = 0,
    nouvelles = 0,
    regles = 0
  const refus: string[] = []
  for (const f of fichiers) {
    try {
      if (f.size > 10 * 1024 * 1024) throw new Error("plus de 10 Mo, est-ce bien un relevé ?")
      const r = await importerReleve(user.id, compte, Buffer.from(await f.arrayBuffer()))
      lues += r.lues
      nouvelles += r.nouvelles
      regles += r.regles
    } catch (e) {
      refus.push(`${f.name} : ${e instanceof Error ? e.message : e}`)
    }
  }
  revalidatePath("/releves")
  if (refus.length && !lues) return { ok: false as const, erreur: refus.join("\n") }
  return { ok: true as const, lues, nouvelles, regles, fichiers: fichiers.length, refus }
}

// transactionId null = délier
export async function lierAction(ligneId: string, transactionId: string | null) {
  const user = await getCurrentUser()
  await lier(user.id, ligneId, transactionId)
  revalidatePath("/releves")
}

// paiement sans ticket (frais bancaires, virement reçu…) : crée la transaction depuis la ligne
export async function creerDepuisLigneAction(ligneId: string) {
  await creerDepuisLigne(ligneId, "sans justificatif")
  revalidatePath("/releves")
}

async function creerDepuisLigne(ligneId: string, precision: string) {
  const user = await getCurrentUser()
  return transactionDepuisLigne(user.id, ligneId, precision)
}

// ticket glissé sur une ligne du relevé : joint à sa transaction (créée depuis la ligne s'il n'y en a pas)
export async function deposerSurLigneAction(ligneId: string, formData: FormData) {
  const fichiers = formData.getAll("files").filter((f): f is File => f instanceof File && f.size > 0)
  if (!fichiers.length) return { success: false, error: "Aucun fichier" }
  if (fichiers.some((f) => !/^(image\/|application\/pdf)/.test(f.type)))
    return { success: false, error: "Seulement des images ou des PDF" }
  const id = await creerDepuisLigne(ligneId, "ticket ajouté depuis le relevé")
  if (!id) return { success: false, error: "Ligne introuvable" }
  const fd = new FormData()
  fd.set("transactionId", id)
  fichiers.forEach((f) => fd.append("files", f))
  const r = await uploadTransactionFilesAction(fd)
  revalidatePath("/releves")
  return { success: r.success, error: r.error }
}

// ✕ : annule une transaction créée depuis le relevé (sans justificatif) → la ligne redevient « sans pièce ».
// Une transaction avec un ticket n'est jamais supprimée d'ici (seulement « Délier »).
export async function annulerCreeeAction(ligneId: string) {
  const user = await getCurrentUser()
  const l = await prisma.ligneBancaire.findFirst({
    where: { id: ligneId, userId: user.id },
    include: { transaction: true },
  })
  const t = l?.transaction
  if (!t || (Array.isArray(t.files) && t.files.length > 0)) return
  await deleteTransaction(t.id, user.id)
  revalidatePath("/releves")
}

// fenêtre d'une ligne : enregistre nom, fournisseur, catégorie, projet, note (crée la transaction s'il n'y en a pas)
// (aussi depuis la page Transactions : ligneId null, txId donné)
export async function enregistrerLigneAction(
  ligneId: string | null,
  d: { name: string; merchant: string; categoryCode: string; projectCode: string; note: string },
  txId: string | null = null
) {
  const user = await getCurrentUser()
  const id = ligneId ? await creerDepuisLigne(ligneId, "complétée depuis le relevé") : txId
  if (!id) return { ok: false, erreur: "Ligne introuvable" }
  await prisma.transaction.updateMany({
    where: { id, userId: user.id },
    data: {
      name: d.name.trim() || null,
      merchant: d.merchant.trim() || null,
      categoryCode: d.categoryCode || null,
      projectCode: d.projectCode || null,
      note: d.note.trim() || null,
    },
  })
  revalidatePath("/releves")
  revalidatePath("/transactions")
  return { ok: true }
}

// ✨ lit le dernier ticket joint par l'IA et remplit nom, fournisseur, description, catégorie, projet.
// Montant et date restent ceux de la banque (c'est elle qui fait foi).
export async function analyserLigneAction(ligneId: string | null, txId: string | null = null) {
  const user = await getCurrentUser()
  const t = ligneId
    ? (
        await prisma.ligneBancaire.findFirst({
          where: { id: ligneId, userId: user.id },
          include: { transaction: true },
        })
      )?.transaction
    : await prisma.transaction.findFirst({ where: { id: txId ?? "", userId: user.id } })
  const fichiers = Array.isArray(t?.files)
    ? (t!.files as unknown[]).filter((x): x is string => typeof x === "string")
    : []
  if (!t || !fichiers.length) return { ok: false, erreur: "Pas de ticket à analyser" }
  const file = await getFileById(fichiers[fichiers.length - 1], user.id)
  if (!file) return { ok: false, erreur: "Fichier introuvable" }
  const r = await analyserFichier(user, file)
  const o = r.data?.output
  if (!r.success || !o) return { ok: false, erreur: r.error || "L'analyse n'a rien donné" }
  const [cats, projs] = await Promise.all([
    prisma.category.findMany({ where: { userId: user.id }, select: { code: true } }),
    prisma.project.findMany({ where: { userId: user.id }, select: { code: true } }),
  ])
  const texte = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined)
  await prisma.transaction.update({
    where: { id: t.id },
    data: {
      name: texte(o.name),
      merchant: texte(o.merchant),
      description: texte(o.description),
      categoryCode: cats.some((c) => c.code === o.categoryCode) ? o.categoryCode : undefined,
      projectCode: projs.some((p) => p.code === o.projectCode) ? o.projectCode : undefined,
    },
  })
  revalidatePath("/releves")
  revalidatePath("/transactions")
  return { ok: true }
}

// mois validés, par compte : réglage « releves_mois_valides » = liste JSON de « compte|AAAA-MM »
export async function validerMoisAction(mois: string, comptes: string[], valide: boolean) {
  const user = await getCurrentUser()
  const settings = await getSettings(user.id)
  const liste = new Set<string>(JSON.parse(settings.releves_mois_valides || "[]"))
  for (const c of comptes) valide ? liste.add(`${c}|${mois}`) : liste.delete(`${c}|${mois}`)
  await updateSettings(user.id, "releves_mois_valides", JSON.stringify([...liste].sort()))
  revalidatePath("/releves")
}

// ligne saisie à la main (caisse, compte sans export) : comme une ligne importée, empreinte unique
export async function ajouterLigneAction(formData: FormData) {
  const user = await getCurrentUser()
  const v = (k: string) => String(formData.get(k) ?? "").trim()
  const montant = Math.round(
    parseFloat(
      v("montant")
        .replace(",", ".")
        .replace(/['’\s]/g, "")
    ) * 100
  )
  const date = v("date")
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, erreur: "Date manquante" }
  if (!montant || montant <= 0) return { ok: false, erreur: "Montant manquant" }
  if (!v("libelle")) return { ok: false, erreur: "Écris ce que c'est" }
  await prisma.ligneBancaire.create({
    data: {
      userId: user.id,
      compte: v("compte") || "Caisse",
      date: new Date(date + "T00:00:00Z"),
      montant: v("sens") === "entree" ? montant : -montant,
      devise: "CHF",
      libelle: v("libelle"),
      empreinte: "main-" + crypto.randomUUID(),
    },
  })
  await pointerAuto(user.id)
  revalidatePath("/releves")
  return { ok: true }
}

// raccourci du menu ⋯ : « Toujours valider ce genre de ligne »
export async function regleAction(motif: string) {
  const user = await getCurrentUser()
  const m = motif.trim()
  if (!m) return { ok: false, erreur: "Écris le texte à reconnaître", n: 0 }
  const regles = (await lireRegles(user.id)).filter((r) => r.motif.toLowerCase() !== m.toLowerCase())
  regles.push({
    id: crypto.randomUUID(),
    motif: m,
    valider: true,
    fournisseur: null,
    categorie: null,
    projet: null,
    note: null,
  })
  await ecrireRegles(user.id, regles)
  const n = await appliquerRegles(user.id)
  revalidatePath("/releves")
  return { ok: true, n }
}

// coches : même action sur plusieurs lignes
export async function groupeAction(
  ids: string[],
  quoi: "valider" | "delier" | "categorie",
  categorie: string | null = null
) {
  const user = await getCurrentUser()
  for (const id of ids) {
    if (quoi === "delier") await lier(user.id, id, null)
    else {
      const tx = await transactionDepuisLigne(user.id, id, "validée en groupe depuis le relevé")
      if (quoi === "categorie" && tx)
        await prisma.transaction.updateMany({
          where: { id: tx, userId: user.id },
          data: { categoryCode: categorie || null },
        })
    }
  }
  revalidatePath("/releves")
  return { ok: true, n: ids.length }
}
